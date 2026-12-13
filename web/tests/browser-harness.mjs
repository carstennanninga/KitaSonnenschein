import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

// Shared headless-Chrome harness for the browser runs in demo mode (not part of `npm test`, needs Chrome).
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPEN = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

export async function starte(query, PORT = 9344, breite = 800) {
const server = createServer((req, res) => {
  const pfad = normalize(join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')));
  if (!pfad.startsWith(ROOT) || !existsSync(pfad)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPEN[extname(pfad)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(readFileSync(pfad));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${process.env.TMPDIR ?? '/tmp'}/kita-ablauf-${PORT}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pend = new Map();
for (let i = 0; i < 60 && !ws; i++) {
  try {
    const t = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl);
    await new Promise((a, b) => { ws.onopen = a; ws.onerror = b; });
  } catch { ws = null; await sleep(200); }
}
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send('Page.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', { width: breite, height: 1200, deviceScaleFactor: 1, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__errs=[];addEventListener('error',e=>__errs.push(String(e.message)));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason&&e.reason.message||e.reason)));
  window.w=(ms)=>new Promise(r=>setTimeout(r,ms));window.c=(s)=>{const e=document.querySelector(s);if(!e)throw new Error('missing '+s);e.click()};
  window.set=(s,v)=>{const e=document.querySelector(s);if(!e)throw new Error('missing '+s);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};` });
await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/index.html?${query}` }); await sleep(1200);

let fehler = 0;
const schritt = async (name, js, erwarte) => {
  let r;
  try { r = await ev(`(async()=>{try{${js};await w(500);return JSON.stringify({ok:(${erwarte}),errs:__errs})}catch(e){return JSON.stringify({ok:false,errs:[String(e.message)].concat(__errs)})}})()`); } catch (e) { r = JSON.stringify({ ok: false, errs: [String(e)] }); }
  const o = JSON.parse(r ?? '{"ok":false,"errs":["no answer"]}');
  const gut = o.ok && !o.errs.length;
  if (!gut) fehler += 1;
  console.log(`${gut ? 'ok  ' : 'FAIL'} ${name}${o.errs.length ? ' -> ' + o.errs.join(' | ') : ''}`);
};

  const ende = () => { ws.close(); chrome.kill(); server.close(); console.log(fehler ? `${fehler} Schritt(e) fehlgeschlagen` : 'alle Schritte ok'); process.exit(fehler ? 1 : 0); };
  return { schritt, ev, send, ende, sleep };
}
