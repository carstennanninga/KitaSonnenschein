// Browser run for the Leitung screens in demo mode (not part of `npm test`: needs Chrome).
//   node web/tests/leitung-ablauf.mjs            (CHROME=/path/to/chrome to override the default)
// Covers the sequence that once broke: save something -> switch the person's tabs -> press the
// buttons of the lists. Every step must leave the screen usable and raise no script error.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPEN = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  const pfad = normalize(join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')));
  if (!pfad.startsWith(ROOT) || !existsSync(pfad)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPEN[extname(pfad)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(readFileSync(pfad));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html?demo=leitung&heute=2026-12-10`;
const chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=9344', `--user-data-dir=${process.env.TMPDIR ?? '/tmp'}/kita-leitung-ablauf`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pend = new Map();
for (let i = 0; i < 60 && !ws; i++) {
  try {
    const t = await (await fetch('http://127.0.0.1:9344/json')).json();
    ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl);
    await new Promise((a, b) => { ws.onopen = a; ws.onerror = b; });
  } catch { ws = null; await sleep(200); }
}
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send('Page.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 1200, deviceScaleFactor: 1, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__errs=[];addEventListener('error',e=>__errs.push(String(e.message)));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason&&e.reason.message||e.reason)));
  window.w=(ms)=>new Promise(r=>setTimeout(r,ms));window.c=(s)=>{const e=document.querySelector(s);if(!e)throw new Error('missing '+s);e.click()};
  window.set=(s,v)=>{const e=document.querySelector(s);if(!e)throw new Error('missing '+s);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};` });
await send('Page.navigate', { url: base }); await sleep(1200);

let fehler = 0;
const schritt = async (name, js, erwarte) => {
  let r;
  try { r = await ev(`(async()=>{try{${js};await w(500);return JSON.stringify({ok:(${erwarte}),errs:__errs})}catch(e){return JSON.stringify({ok:false,errs:[String(e.message)].concat(__errs)})}})()`); } catch (e) { r = JSON.stringify({ ok: false, errs: [String(e)] }); }
  const o = JSON.parse(r ?? '{"ok":false,"errs":["no answer"]}');
  const gut = o.ok && !o.errs.length;
  if (!gut) fehler += 1;
  console.log(`${gut ? 'ok  ' : 'FAIL'} ${name}${o.errs.length ? ' -> ' + o.errs.join(' | ') : ''}`);
};
const personOffen = "c('[data-tab=leitung]');await w(400);if(!document.querySelector('[data-sub]')) c('[data-id]');await w(300);";
const inhaltDa = "!!document.querySelector('#detailCol .card, #detailCol .seg')";

await schritt('Person öffnen', personOffen, "!!document.querySelector('[data-sub=woche]')");
await schritt('Schließzeit buchen (zwei Tipps)', "c('[data-tab=leitung]');await w(300);set('#szVon','2027-02-01');set('#szBis','2027-02-05');c('#szBtn');await w(200);c('#szBtn');await w(900)", "document.querySelectorAll('#szListe li [data-szedit]').length===1");
await schritt('danach Reiter Woche', "c('[data-sub=woche]');await w(300)", inhaltDa);
await schritt('danach Reiter Monat', "c('[data-sub=monat]');await w(300)", inhaltDa);
await schritt('danach Reiter Abwesenheit', "c('[data-sub=abw]');await w(300)", "!!document.querySelector('#zrBuchen')");
await schritt('Schließzeit „Ändern“', "c('[data-tab=leitung]');await w(300);c('[data-szedit=\"0\"]');await w(200)", "document.querySelector('#szBtn').textContent.includes('Änderung')");
await schritt('Schließzeit ändern speichern', "set('#szBis','2027-02-06');c('#szBtn');await w(200);c('#szBtn');await w(900)", "document.querySelector('#szListe li').textContent.includes('06.02.2027')");
await schritt('Schließzeit löschen', "c('[data-szdel=\"0\"]');await w(200);c('[data-szdel=\"0\"]');await w(900)", "!document.querySelector('#szListe [data-szdel]')");
await schritt('Feiertag speichern, dann Reiter', "set('#fhDatum','2027-05-05');set('#fhName','Testfeiertag');c('#fhAdd');await w(900);c('[data-sub=woche]');await w(300)", inhaltDa);
await schritt('Feiertag löschen, dann Reiter', "c('[data-tab=leitung]');await w(300);document.querySelector('[data-fh]').click();await w(900);c('[data-sub=monat]');await w(300)", inhaltDa);
await schritt('Feiertage vorschlagen und übernehmen', "set('#fvJahr','2028');set('#fvLand','SN');c('#fvBtn');await w(300);c('#fvUebernehmen');await w(1500);c('[data-sub=woche]');await w(300)", inhaltDa);
await schritt('Abwesenheit buchen, dann Reiter, Ändern, Löschen', "c('[data-sub=abw]');await w(300);set('#zrVon','2027-06-07');set('#zrBis','2027-06-09');c('#zrBuchen');await w(900);c('[data-sub=woche]');await w(300);c('[data-sub=abw]');await w(300);c('[data-zredit]');await w(300);c('#zrAbbruch');await w(200);c('[data-zrdel]');await w(200);c('[data-zrdel]');await w(900)", "!!document.querySelector('#zrBuchen')");
await schritt('stammdaten speichern, dann Reiter', "c('[data-sub=stamm]');await w(300);c('#fSave');await w(1200);c('[data-sub=woche]');await w(300)", inhaltDa);

ws.close(); chrome.kill(); server.close();
console.log(fehler ? `${fehler} Schritt(e) fehlgeschlagen` : 'alle Schritte ok');
process.exit(fehler ? 1 : 0);
