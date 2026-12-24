/**
 * Echtzeit-Screenshots über das Chrome DevTools Protocol (System-Chromium, SwiftShader-WebGL).
 *
 *   node scripts/dev/screenshot.mjs <baseUrl> <outDir> [width] [height] <befehle…>
 *
 * Befehle (der Reihe nach):
 *   goto:/pfad|wartezeitMs   Seite öffnen und warten (Standard 4500 ms)
 *   js:<ausdruck>            JavaScript im Seitenkontext ausführen (z. B. localStorage setzen, Button klicken)
 *   sleep:<ms>               warten
 *   shot:<name>              Screenshot nach <outDir>/<name>-<width>.png
 *
 * Beispiel:
 *   node scripts/dev/screenshot.mjs http://localhost:3077 /tmp/shots 1400 900 "goto:/|6000" shot:home "goto:/tour|6000" shot:tour
 */
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const [, , base, outDir, w = '1440', h = '900', ...cmds] = process.argv;
mkdirSync(outDir, { recursive: true });
const port = 9900 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROMIUM_PATH ?? 'chromium', [
  '--headless=new', '--no-sandbox', '--hide-scrollbars', '--enable-unsafe-swiftshader',
  '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist',
  `--remote-debugging-port=${port}`, `--window-size=${w},${h}`, 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver;
for (let i = 0; i < 80; i++) {
  try { ver = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; } catch { await sleep(150); }
}
const page = ver.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) console.log('console.' + m.params.type + ':', m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 600));
  if (m.method === 'Runtime.exceptionThrown') console.log('exception:', (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text ?? '').slice(0, 900));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: +w < 600 });
for (const cmd of cmds) {
  if (cmd.startsWith('goto:')) {
    const [path, wait = '4500'] = cmd.slice(5).split('|');
    await send('Page.navigate', { url: base + path });
    await sleep(+wait);
  } else if (cmd.startsWith('js:')) {
    const r = await send('Runtime.evaluate', { expression: cmd.slice(3), awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) console.log('js-error:', r.result.exceptionDetails.text, r.result.exceptionDetails.exception?.description ?? '');
    else console.log('js', JSON.stringify(r.result?.result?.value ?? null));
  } else if (cmd.startsWith('sleep:')) {
    await sleep(+cmd.slice(6));
  } else if (cmd.startsWith('shot:')) {
    const name = cmd.slice(5);
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${outDir}/${name}-${w}.png`, Buffer.from(r.result.data, 'base64'));
    console.log('shot', name);
  }
}
ws.close();
chrome.kill();
