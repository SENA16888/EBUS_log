import {readFileSync} from 'node:fs';
import {nativeReference} from '../server/education/native.mjs';
import {eligible} from '../server/education/workflow.mjs';
import {openStore} from '../server/education/store.mjs';
const [input,dbFile]=process.argv.slice(2);
if(!input)throw Error('node scripts/edu-references.mjs export.json [local.sqlite]');
if(dbFile&&!dbFile.endsWith('.sqlite'))throw Error('File đích phải là SQLite');
const source=JSON.parse(readFileSync(input,'utf8').replace(/^\uFEFF/,''));
const s=openStore(dbFile||':memory:');
try{s.tx(()=>{for(const [key,kind] of Object.entries({events:'event',makerClasses:'course',inventory:'inventory',packages:'package',interactiveDevices:'device',learningTracks:'track',rdProjects:'rdProject',quotations:'quotation'})){
 if(!Object.hasOwn(source,key))continue;
 if(!Array.isArray(source[key]))throw Error('Danh mục không hợp lệ: '+key);
 const ids=new Set();
 for(const r of source[key]){
   if(typeof r.id!=='string'||!r.id||ids.has(r.id))throw Error('Thiếu hoặc trùng ID '+key);
   ids.add(r.id);
   s.put(nativeReference(kind,r.id,r,source.asOf || null));
 }
 if(source.fullSnapshot===true)for(const old of s.all(kind)){
   if(!ids.has(old.id))s.put({...old,inactive:true});
 }
 console.log(key,ids.size);}
 for(const policy of source.approvedEducationPolicies || []){
   if(!policy.approved || typeof policy.id!=='string' || !policy.approvedBy || !policy.asOf || !policy.currency || !Number.isFinite(policy.amount) || policy.amount<0)throw Error('Thiếu xác nhận chính sách giá');
   eligible(s,policy.revision,'variant');
   const row={kind:'policy',id:policy.id,approved:true,approvedBy:String(policy.approvedBy),asOf:String(policy.asOf),currency:String(policy.currency),amount:policy.amount,revision:policy.revision};
   const old=s.get('policy',row.id);
   if(old && JSON.stringify(old)!==JSON.stringify(row))throw Error('Chính sách đã tồn tại. Cần ID cho lần phê duyệt mới.');
   s.put(row);
 }
 s.log('migration','catalog-reference','local');});}finally{s.db.close();}
