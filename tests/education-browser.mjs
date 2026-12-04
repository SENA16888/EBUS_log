// Local fixture only. Drive Chromium's DevTools pipe without external browser dependencies.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,existsSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const dir=mkdtempSync(join(tmpdir(),'edu-browser-'));
const legacyFlag=process.argv.includes('--legacy');
const nonmember=process.argv.includes('--nonmember');
const legacy=legacyFlag || nonmember;
const p4=process.argv.includes('--p4');
const evidence=p4 || process.argv.includes('--evidence');
let stagingPreview;
const port=legacy?14318:14317;
const pilot=spawn(process.execPath,['server/education/main.mjs','--pilot',...(legacyFlag?['--legacy']:[]),...(p4?['--cohort-member']:nonmember?['--cohort-other']:[])],{env:{...process.env,EDU_DB:'',EDU_PORT:String(port)},stdio:'pipe',windowsHide:true});
const url='http://127.0.0.1:'+port;
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
const until=async(fn)=>{for(let i=0;i<300;i++){const r=await fn();if(r)return r;await sleep(100);}throw Error('Timeout: '+fn.toString());};
let browser;
pilot.stderr.on('data',chunk=>process.stderr.write(chunk));
try{
 await until(()=>fetch(url+'/api/education/catalog').then(r=>r.status===401).catch(()=>false));
 const executable=[process.env.CHROME_BIN,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(p=>p&&existsSync(p));
 assert(executable,'CHROME_BIN required');
 browser=spawn(executable,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-pipe','--user-data-dir='+dir,'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
 const pending=new Map();let seq=0,buffer='';
 browser.stdio[4].setEncoding('utf8').on('data',chunk=>{buffer+=chunk;let end;while((end=buffer.indexOf('\0'))>=0){const m=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);if(m.method==='Runtime.exceptionThrown')console.error(m.params.exceptionDetails.exception?.description);if(m.method==='Network.responseReceived' && m.params.response.status>=400)console.error(m.params.response.status,m.params.response.url.split('?')[0]);if(pending.has(m.id)){const [ok,no,timer]=pending.get(m.id);pending.delete(m.id);clearTimeout(timer);m.error?no(Error(m.error.message)):ok(m.result);}}});
 function call(method,params={},sessionId){return new Promise((ok,no)=>{const id=++seq;const timer=setTimeout(()=>no(Error('CDP timeout '+method+' '+JSON.stringify(params))),30000);pending.set(id,[ok,no,timer]);browser.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');});}
 const {targetId}=await call('Target.createTarget',{url:'about:blank'});const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
 const run=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'Browser error');return r.result.value;};
 await call('Runtime.enable',{},sessionId);await call('Network.enable',{},sessionId);await call('Network.setBlockedURLs',{urls:['https://*','http://invalid.example/*']},sessionId); const body=()=>run("document.body?.innerText || ''");const click=async text=>run("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes("+JSON.stringify(text)+"))?.click()");
 const viewport=(width,height,mobile=false)=>call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile},sessionId);
 const capture=async(name)=>{
   if(!evidence)return;
   await run("document.fonts.ready.then(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))");
   assert(await run('document.documentElement.scrollWidth<=window.innerWidth+1'),'horizontal overflow '+name);
   const {data}=await call('Page.captureScreenshot',{format:'png'},sessionId);
   const folder=p4?'docs/evidence/education-p4':'docs/evidence/education-p3';mkdirSync(folder,{recursive:true});
   writeFileSync(join(folder,name+'.png'),Buffer.from(data,'base64'));
 };
 if(!legacy){
 await viewport(1440,900);
 await call('Page.navigate',{url:url+'/pilot/pilot-editor'},sessionId);
 await until(async()=> (await body()).includes('Xem như nhân viên')).catch(async e=>{console.error('Pilot render:',(await body()).slice(0,1000));throw e;});
 await capture('01-desktop-library');await click('Xem như nhân viên');
 await until(async()=> (await body()).includes('Quay lại quản trị'));await click('Đèn giấy');
 await until(async()=> (await body()).includes('An toàn trước khi triển khai'));assert(!(await body()).includes('Biên tập bản nháp'));assert((await body()).includes('Quan sát'));
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true},sessionId);
 assert(await run('document.documentElement.scrollWidth<=window.innerWidth+1'));
 await capture('02-mobile-detail');
 await click('Thư viện');await until(async()=> (await body()).includes('Tìm nội dung'));
 await until(()=>run("!!document.querySelector('img[hidden]')"));
 await call('Page.navigate',{url:url+'/pilot/pilot-staff'},sessionId);
 await until(async()=> (await body()).includes('Đèn giấy'));assert(!(await body()).includes('Xem như nhân viên'));
 console.log('AC-14 PASS desktop preview, mobile, fallback image, staff detail');
 await click('Đèn giấy');await until(async()=> (await body()).includes('Mở bài học'));assert((await body()).includes('Giấy'));
 await run("window.alert=v=>window.lessonOpened=v");await click('Mở bài học');assert((await run('window.lessonOpened')).includes('pilot-lesson'));
 await call('Emulation.clearDeviceMetricsOverride',{},sessionId);
 await call('Page.navigate',{url:url+'/pilot/pilot-editor'},sessionId);
 await until(async()=> (await body()).includes('Đèn giấy'));
 await run("document.querySelector('input[placeholder^=\"Tên, mã\"]').focus()");
 await call('Input.insertText',{text:'den giay'},sessionId);
 await until(async()=> (await body()).includes('2 kết quả'));
 assert((await run('location.hash')).includes('q=den+giay'));
 await click('Xóa bộ lọc');await until(()=>run("!location.hash.includes('q=')"));
 console.log('AC-05 PASS search without accents, URL and reset');
 await click('Hàng đợi R&D');await click('Đèn giấy');
 await until(async()=> (await body()).includes('Biên tập bản nháp'));
 await viewport(834,1112);
 await click('Biên tập bản nháp');
 await until(()=>run("!!document.querySelector('form[data-draft] textarea')"));
 await run("document.querySelector('form[data-draft]').scrollIntoView({block:'start'})");await capture('03-tablet-editor');
 await run("const title=document.querySelector('form[data-draft] textarea');title.focus();title.select()");
 await call('Input.insertText',{text:'Pilot giữ nháp'},sessionId);
 await until(async()=> (await body()).includes('Đã lưu'));
 await until(()=>run("!!document.querySelector('form[data-draft] textarea:not(:disabled)')"));
 await run("window.realFetch=window.fetch;window.fetch=(url,init)=>String(url).endsWith('/change')?Promise.resolve(new Response(JSON.stringify({error:'Lỗi ghi fixture'}),{status:503})):window.realFetch(url,init);title.focus();title.select()");
 await call('Input.insertText',{text:'Sửa khi dịch vụ lỗi'},sessionId);
 await until(async()=> (await body()).includes('Lỗi ghi fixture'));
 assert.equal(await run('title.value'),'Sửa khi dịch vụ lỗi');
 await run("window.fetch=window.realFetch");
 const network=offline=>call('Network.emulateNetworkConditions',{offline,latency:0,downloadThroughput:-1,uploadThroughput:-1},sessionId);
 await network(true);await click('Lưu nháp');
 await until(()=>run("document.querySelector('[role=alert]')?.textContent.includes('Failed to fetch')"));
 assert.equal(await run('title.value'),'Sửa khi dịch vụ lỗi');
 await network(false);await click('Lưu nháp');
 await until(async()=> (await body()).includes('Đã lưu'));
 await call('Page.reload',{},sessionId);
 await until(async()=> (await body()).includes('Sửa khi dịch vụ lỗi'));
 console.log('AC-06/11 PASS triage, autosave, 503, offline, draft retained, reconnect, retry, reload');
 await viewport(1440,900);
 await call('Page.navigate',{url:url+'/pilot/pilot-editor'},sessionId);
 await until(async()=> (await body()).includes('+ Mô-đun lõi'));await click('+ Mô-đun lõi');
 await until(()=>run("!!document.querySelector('form input[required]')"));
 await run("document.querySelector('form input[required]').focus()");
 await call('Input.insertText',{text:'Ý tưởng gấp hình giấy'},sessionId);
 await capture('04-quick-idea');
 await run("document.querySelector('form input[required]').form.requestSubmit()");
 await until(async()=> (await body()).includes('An toàn trước khi triển khai') && (await body()).includes('Ý tưởng gấp hình giấy'));
 const sessions={};
 const request=async(role,path,command)=>{
   if(!sessions[role]) sessions[role]=(await fetch(url+'/pilot/pilot-'+role)).headers.get('set-cookie').split(';')[0];
   const response=await fetch(url+'/api/education/'+path,{method:command?'POST':'GET',headers:{cookie:sessions[role],'Content-Type':'application/json'},body:command&&JSON.stringify(command)});
   const data=await response.json();assert(response.ok,data.error);return data;
 };
 const {operationalScenario}=await import('./education-scenario.mjs');
 await operationalScenario(request);
 await call('Page.navigate',{url:url+'/pilot/pilot-reviewer#edu?kind=program'},sessionId);
 await until(async()=> (await body()).includes('Cần thêm thời gian để so sánh hai nửa hình.'));
 await run("Array.from(document.querySelectorAll('summary')).find(s=>s.textContent.includes('Nhu cầu dự kiến'))?.click()");
 await capture('05-program-feedback');
 await run("Array.from(document.querySelectorAll('h3')).find(h=>h.textContent.includes('Phản hồi cho R&D'))?.scrollIntoView({block:'center'})");await capture('06-review-feedback');
 console.log('P3 PASS quick idea; core → reviewed variant → program → event snapshot → staff feedback → R&D');
 }

 await call('Page.navigate',{url:url+'/app-pilot'},sessionId);
 await until(()=>run("!!document.querySelector('input[placeholder=\"So dien thoai\"]:not(:disabled)')"));
 await run("document.querySelector('input[placeholder=\"So dien thoai\"]').focus()");
 await call('Input.insertText',{text:'0000000001'},sessionId);
 await click('Dang nhap');
 await until(async()=> (await body()).includes('Nội dung GD')).catch(async e=>{console.error((await body()).slice(0,800));throw e;});await click('Nội dung GD');
 if(legacy){
   await until(async()=> (await body()).includes('Xem như nhân viên')); await click('Xem như nhân viên');
   await until(async()=> (await body()).includes('Học bằng cách'));
   assert((await body()).includes('Đá bóng'));
   console.log(nonmember?'P4 PASS account outside enabled cohort sees V1 in the App':'AC-22 PASS legacy flag renders original App library');
 } else {
 await until(async()=> (await body()).includes('Thư viện nội dung giáo dục'));
 await click('Kho hàng');await until(async()=> (await body()).toLocaleLowerCase().includes('hệ thống kho thiết bị'));
 await click('Elearning');await until(async()=> (await body()).includes('Kênh Học Tập'));
 for(const [tab,heading] of [['Gói thiết bị','Quản Lý Gói Thiết Bị'],['Báo giá','Quản Lý Báo Giá'],['Khóa học STEM','Quản lý khóa học 3D Maker'],['Sự kiện & vận hành','Danh sách sự kiện dạng line'],['Thiết bị tương tác','Phát thanh trung tâm Einstein House']]){
   await click(tab);await until(async()=> (await body()).toLocaleLowerCase('vi').includes(heading.toLocaleLowerCase('vi'))).catch(async e=>{console.error('Module',tab,(await body()).slice(-800));throw e;});
 }
 console.log('P3 PASS modules: packages, quotations, STEM classes, events, interactive devices');
 await click('Nội dung GD');await until(async()=> (await body()).includes('Đèn giấy'));
 console.log('AC-15 PASS actual App navigation education → inventory → Elearning → education, fixture-only persistence');
 }
 if(p4){
   const {preview}=await import('vite');
   stagingPreview=await preview({configFile:false,build:{outDir:'.edu-p4.local/staging'},preview:{host:'127.0.0.1',port:14321,strictPort:true}});
   for(const [name,width,height] of [['desktop',1440,900],['tablet',834,1112],['mobile',390,844]]){
     await viewport(width,height,name==='mobile');
     await call('Page.navigate',{url:'http://127.0.0.1:14321/'},sessionId);
     await until(async()=> (await body()).includes('Đăng nhập bằng Google'));
     assert(!(await body()).includes('Tìm nội dung'));
     await capture('07-staging-login-'+name);
   }
   console.log('P4 PASS compiled staging sign-in gate on desktop, tablet and mobile; Google OAuth requires live UAT');
 }
} finally{if(stagingPreview)await new Promise(ok=>stagingPreview.httpServer.close(ok));if(browser){const done=once(browser,'exit');browser.kill();await Promise.race([done,sleep(2000)]);}pilot.kill();try{rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});}catch{}}

