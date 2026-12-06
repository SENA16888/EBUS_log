// Real App navigation and module UI, local fixture persistence only, no production account.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const dir = mkdtempSync(join(tmpdir(), 'printing3d-browser-'));
const tailwindScript = process.env.TAILWIND_TEST_SCRIPT || join(tmpdir(), 'printing3d-tailwind-test.js');
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
const until = async fn => { for (let i = 0; i < 150; i++) { const result = await fn(); if (result) return result; await sleep(100); } throw Error(`Timeout: ${fn}`); };
const server = await createServer({ configFile: false, envDir: false, root: process.cwd(),
  optimizeDeps: { include: ['react', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime'] },
  resolve: { dedupe: ['react', 'react-dom'], alias: [
    { find: /^.*\/services\/firebaseService$/, replacement: resolve('tests/fixtures/education-offline-firebase.mjs') },
    { find: /^.*\/services\/printing3dPersistence$/, replacement: resolve('tests/fixtures/printing3d-offline-persistence.ts') },
    { find: /^.*\/services\/printing3dPublicPersistence$/, replacement: resolve('tests/fixtures/printing3d-offline-persistence.ts') }
  ] },
  define: { 'import.meta.env.VITE_EDUCATION_V2': 'false', 'process.env.API_KEY': '""', 'process.env.GEMINI_API_KEY': '""' },
  server: { host: '127.0.0.1', port: 0, hmr: false },
  plugins: [{ name: 'local-test-page', configureServer(vite) {
    vite.middlewares.use(async (req, res, next) => {
      if (req.url === '/printing3d-test-tailwind.js' && existsSync(tailwindScript)) {
        res.setHeader('Content-Type', 'application/javascript'); return res.end(readFileSync(tailwindScript));
      }
      if (req.url !== '/printing3d-test') return next();
      const html = readFileSync('index.html', 'utf8').replace('https://cdn.tailwindcss.com', existsSync(tailwindScript) ? '/printing3d-test-tailwind.js' : 'https://cdn.tailwindcss.com').replace('<div id="root"></div>', '<div id="root"></div><script>if(!location.hash.includes("printing3d="))localStorage.setItem("ebus_current_user","pilot-editor")</script>');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(await vite.transformIndexHtml(req.url, html));
    });
  } }]
});
let browser;
let debug;
try {
  await server.listen();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/printing3d-test`;
  const executable = [process.env.CHROME_BIN, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium'].find(path => path && existsSync(path));
  assert(executable, 'CHROME_BIN required');
  browser = spawn(executable, ['--headless', '--no-sandbox', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--remote-debugging-pipe', '--user-data-dir=' + dir, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
  const pending = new Map(); let sequence = 0, buffer = '';
  const errors = [];
  browser.stdio[4].setEncoding('utf8').on('data', chunk => {
    buffer += chunk; let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const message = JSON.parse(buffer.slice(0, end)); buffer = buffer.slice(end + 1);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description);
      if (pending.has(message.id)) { const [ok, no, timer] = pending.get(message.id); pending.delete(message.id); clearTimeout(timer); message.error ? no(Error(message.error.message)) : ok(message.result); }
    }
  });
  function call(method, params = {}, sessionId) { return new Promise((ok, no) => {
    const id = ++sequence; const timer = setTimeout(() => { pending.delete(id); no(Error(`CDP timeout ${method}`)); }, 30000);
    pending.set(id, [ok, no, timer]); browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  }); }
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  const run = async expression => { const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || 'Browser error'); return r.result.value; };
  const body = () => run("document.body?.innerText || ''");
  debug = async () => ({ body: (await body()).slice(-7000), errors, input: await run(`({scan:document.querySelector('#printing3d-scan')?.value,active:document.activeElement?.outerHTML})`) });
  const click = async (text, scope = 'document') => {
    const found = await run(`Array.from(${scope}.querySelectorAll('button')).find(b=>b.textContent.trim()===${JSON.stringify(text)} && !b.disabled)?.click() ?? false`);
    await sleep(80); return found;
  };
  const fill = async (selector, value) => {
    assert(await run(`!!document.querySelector(${JSON.stringify(selector)})`), `Missing field ${selector}`);
    await run(`document.querySelector(${JSON.stringify(selector)}).focus();document.querySelector(${JSON.stringify(selector)}).select()`);
    await call('Input.insertText', { text: value }, sessionId);
  };
  const field = async (label, value) => {
    const selector = await run(`(()=>{const labels=Array.from(document.querySelectorAll('[role="dialog"] label'));const el=labels.find(el=>el.querySelector('span')?.textContent===${JSON.stringify(label)})?.querySelector('input,textarea,select');if(!el)throw Error('Field missing: '+${JSON.stringify(label)});el.setAttribute('data-test-field','active');return '[data-test-field="active"]';})()`);
    await fill(selector, value); await run(`document.querySelector(${JSON.stringify(selector)}).removeAttribute('data-test-field')`);
  };
  const submit = async () => { await run(`document.querySelector('[role="dialog"] form').requestSubmit()`); await until(() => run(`!document.querySelector('[role="dialog"]')`)); };
  const fixture = () => run(`JSON.parse(localStorage.getItem('printing3d-browser-fixture'))`);
  await call('Runtime.enable', {}, sessionId);
  await call('Network.enable', {}, sessionId);
  await call('Network.setBlockedURLs', { urls: ['https://*.googleapis.com/*', 'https://*.firebaseio.com/*', 'https://*.firebaseapp.com/*'] }, sessionId);
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1050, deviceScaleFactor: 1, mobile: false }, sessionId);
  await call('Page.navigate', { url }, sessionId);
  await until(() => run(`!!document.querySelector('input[placeholder="So dien thoai"]:not(:disabled)')`));
  await fill('input[placeholder="So dien thoai"]', '0000000001'); await click('Dang nhap');
  await until(async () => (await body()).includes('Thành viên in 3D')); await click('Thành viên in 3D');
  await until(async () => (await body()).includes('Chưa phát hành thẻ nào'));
  await click('Phát hành thẻ'); await field('Số barcode', '0012345678901'); await field('Tên thành viên (không bắt buộc)', 'An thử nghiệm'); await field('SĐT bố mẹ (nếu có)', '0901234567'); await submit();
  assert.equal((await fixture()).cards.length, 1);
  await click('Thu tiền / Gia hạn'); await field('Số tiền đã thu (đồng)', '300000');
  await run(`document.querySelector('[role="dialog"] input[type="checkbox"]').click()`); await submit();
  assert.equal((await fixture()).cards[0].balanceGrams, 1000);
  await click('Ghi nhận in'); await field('Tổng nhựa đã dùng (g)', '350'); await field('Số lần in', '2'); await field('Bạn ấy đã in gì? (ghi chú)', 'Robot và móc khóa');
  await run('window.__printing3dFailWrite=true'); await run(`document.querySelector('[role="dialog"] form').requestSubmit()`);
  await until(async () => (await body()).includes('Lỗi kết nối mô phỏng'));
  assert.equal((await fixture()).cards[0].balanceGrams, 1000);
  assert.equal(await run(`document.querySelector('[role="dialog"] textarea').value`), 'Robot và móc khóa');
  await run('window.__printing3dFailWrite=false'); await submit();
  assert.equal((await fixture()).cards[0].balanceGrams, 650);
  assert.equal((await fixture()).cards[0].printCount, 2);
  console.log('PASS issue, paid activation, print, save failure retains draft and retry');

  await call('Page.reload', {}, sessionId);
  await until(() => run(`!!document.querySelector('input[placeholder="So dien thoai"]:not(:disabled)')`));
  await fill('input[placeholder="So dien thoai"]', '0000000001'); await click('Dang nhap');
  await until(async () => (await body()).includes('Thành viên in 3D')); await click('Thành viên in 3D');
  await until(async () => (await body()).includes('An thử nghiệm'));
  await fill('#printing3d-scan', '0012345678901');
  await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', unmodifiedText: '\r', windowsVirtualKeyCode: 13 }, sessionId);
  await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, sessionId);
  await until(async () => (await body()).includes('Robot và móc khóa'));
  assert.equal(await run(`document.querySelector('#printing3d-scan').value`), '');
  assert.equal((await fixture()).cards[0].balanceGrams, 650);
  await click('Thu tiền / Gia hạn'); await field('Số tiền đã thu (đồng)', '300000'); await run(`document.querySelector('[role="dialog"] input[type="checkbox"]').click()`); await submit();
  assert.equal((await fixture()).cards[0].balanceGrams, 1650);
  await fill('#printing3d-scan', '999999'); await click('Tra cứu');
  assert((await body()).includes('Không tìm thấy thẻ 999999'));
  await fill('#printing3d-scan', '0012345678901'); await click('Tra cứu');
  await until(async () => (await body()).includes('Robot và móc khóa'));
  console.log('PASS reload, scanner Enter lookup, history, rollover and missing barcode');

  // Verify print output contains only codes, not personal data; no OS print dialog.
  await run(`window.realOpen=window.open;window.open=()=>{const output=document.implementation.createHTMLDocument();window.printingOutput=output;return {document:output,focus(){},print(){},opener:null};}`);
  await click('In barcode');
  assert.equal(await run('window.printingOutput.querySelectorAll("main svg").length'), 1);
  assert.equal(await run('window.printingOutput.querySelector("main").textContent'), '0012345678901');
  await run('window.open=window.realOpen');
  // Tailwind must be loaded to make responsive/visual checks meaningful.
  await until(() => run(`getComputedStyle(document.querySelector('aside')).display==='flex'`));
  await run(`document.querySelector('#printing3d-scan').value='';document.querySelector('#printing3d-scan').blur()`);
  const screenshotPath = join(tmpdir(), 'printing3d-desktop-preview.png');
  writeFileSync(screenshotPath, Buffer.from((await call('Page.captureScreenshot', { format: 'png' }, sessionId)).data, 'base64'));
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
  assert(await run('document.documentElement.scrollWidth<=window.innerWidth+1'), 'Mobile horizontal overflow');
  assert(await run(`Array.from(document.querySelectorAll('main')).every(el=>el.scrollWidth<=el.clientWidth+1)`), 'Mobile main content overflow');
  writeFileSync(join(tmpdir(), 'printing3d-mobile-preview.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' }, sessionId)).data, 'base64'));
  await click('Gửi thẻ / Zalo');
  await until(() => run(`!!document.querySelector('input[aria-label="Liên kết theo dõi thẻ"]')?.value`));
  const parentUrl = await run(`document.querySelector('input[aria-label="Liên kết theo dõi thẻ"]').value`);
  assert.match(parentUrl, /#printing3d=[a-f0-9]{64}$/);
  assert((await run(`document.querySelector('textarea[aria-label="Nội dung gửi phụ huynh"]').value`)).includes('1.650g'));
  await run(`Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText:async text=>window.copiedMessage=text}})`);
  await click('Sao chép tin nhắn');
  assert((await run('window.copiedMessage')).includes(parentUrl));
  assert((await run('window.copiedMessage')).includes('0012345678901'));
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  await click('Tải ảnh barcode (PNG)');
  await until(() => existsSync(join(dir, 'the-in-3d-0012345678901.png')));
  assert.equal(readFileSync(join(dir, 'the-in-3d-0012345678901.png')).subarray(1, 4).toString(), 'PNG');
  await run(`document.querySelector('button[aria-label="Đóng chia sẻ"]')?.click()`);
  const parentNavigate = async link => {
    await call('Page.navigate', { url: 'about:blank' }, sessionId);
    await call('Page.navigate', { url: link }, sessionId);
    await until(async () => (await body()).includes('Trang theo dõi dành cho phụ huynh'));
    await until(async () => !(await body()).includes('Đang tải thẻ'));
  };
  await run(`localStorage.removeItem('ebus_current_user')`);
  await parentNavigate(parentUrl);
  assert((await body()).includes('Robot và móc khóa'));
  assert((await body()).includes('1.650g'));
  assert(!(await body()).includes('0901234567'));
  assert(!(await body()).includes('Ghi nhận in'));
  assert(!(await body()).includes('Dang nhap'));
  assert.equal(await run('window.__printing3dPrivateReads || 0'), 0);
  assert.equal(await run(`localStorage.getItem('ebus_current_user')`), null);
  assert(await run(`!!document.querySelector('svg[aria-label="Barcode 0012345678901"]')`));
  assert(await run('document.documentElement.scrollWidth<=window.innerWidth+1'));
  writeFileSync(join(tmpdir(), 'printing3d-parent-preview.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' }, sessionId)).data, 'base64'));
  await click('Phóng to barcode'); assert(await run(`!!document.querySelector('[role="dialog"]')`));
  await run(`document.querySelector('button[aria-label="Đóng barcode phóng to"]').click()`);
  await parentNavigate(url + '#printing3d=invalid');
  assert((await body()).includes('Liên kết không còn khả dụng'));
  assert(!(await body()).includes('Robot và móc khóa'));
  assert.equal(await run('window.__printing3dPrivateReads || 0'), 0);
  await call('Page.navigate', { url }, sessionId);
  await until(() => run(`!!document.querySelector('input[placeholder="So dien thoai"]:not(:disabled)')`));
  await fill('input[placeholder="So dien thoai"]', '0000000001'); await click('Dang nhap');
  await until(async () => (await body()).includes('Thành viên in 3D')); await click('Thành viên in 3D');
  await until(async () => (await body()).includes('An thử nghiệm'));
  await fill('#printing3d-scan', '0012345678901'); await click('Tra cứu');
  await until(async () => (await body()).includes('Robot và móc khóa'));
  console.log('PASS Zalo message copy, PNG download, no-login parent route and invalid link isolation');
  await click('Reset thẻ'); await field('Tên người dùng mới (không bắt buộc)', 'Bình thử nghiệm');
  await field('Nhập 0012345678901 để xác nhận reset', '000000');
  await run(`document.querySelector('[role="dialog"] form').requestSubmit()`); await until(async () => (await body()).includes('Nhập đúng barcode'));
  assert.equal((await fixture()).cards[0].balanceGrams, 1650);
  await field('Nhập 0012345678901 để xác nhận reset', '0012345678901'); await submit();
  assert.equal((await fixture()).cards.length, 1);
  assert.equal((await fixture()).cards[0].balanceGrams, 0);
  assert.equal((await fixture()).cards[0].printCount, 0);
  await until(() => run(`!document.body.innerText.includes('Đang tải lịch sử')`));
  assert(!(await body()).includes('Robot và móc khóa'));
  await run(`Array.from(document.querySelectorAll('label')).find(el=>el.textContent.includes('Gồm cả người dùng trước')).querySelector('input').click()`);
  assert((await body()).includes('Robot và móc khóa'));
  await parentNavigate(parentUrl);
  assert((await body()).includes('Liên kết không còn khả dụng'));
  assert(!(await body()).includes('Bình thử nghiệm'));
  assert(!(await body()).includes('Robot và móc khóa'));
  console.log('PASS barcode-only output, responsive layout, reset confirmation and historical owners');
  assert.deepEqual(errors, []);
  console.log(`Preview: ${screenshotPath}`);
} catch (error) {
  if (debug) console.error(await debug().catch(() => 'Browser unavailable'));
  throw error;
} finally {
  if (browser) { const done = once(browser, 'exit'); browser.kill(); await Promise.race([done, sleep(2000)]); }
  await server.close();
  // The freshly created temporary browser profile is the only recursive deletion target.
  assert(resolve(dir).startsWith(resolve(tmpdir()) + '\\') || resolve(dir).startsWith(resolve(tmpdir()) + '/'));
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
}
