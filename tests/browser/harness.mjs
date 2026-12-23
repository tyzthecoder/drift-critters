// Runs the real game in a real (headless) Chromium. The two downloads from the internet come out of node_modules, so it also works offline:
//   npm install --no-save three@0.187.0 peerjs@1.5.5 peer esbuild     and Playwright with its Chromium
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
export const { chromium, devices, webkit, firefox } = require('playwright');
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };

export async function serve() {
  const server = http.createServer((q, a) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { a.writeHead(404); a.end(); return; }
    a.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=3600' });
    fs.createReadStream(file).pipe(a);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}
let peerjs = null;
async function peerModule() {
  peerjs ??= (await require('esbuild').build({ entryPoints: [require.resolve('peerjs').replace(/[^/]+$/, 'bundler.mjs')], bundle: true, format: 'esm', write: false })).outputFiles[0].text;
  return peerjs;
}
// noise that says nothing about the game
const FINE = [/GPU stall/, /swiftshader/i, /WebGL.*(fallback|deprecated)/i, /GL Driver Message/, /AudioContext was not allowed/, /drift-critters-leaderboard/];
export async function newPage(browser, options = {}) {
  const context = await browser.newContext({ viewport: { width: 640, height: 360 }, ...options }), page = await context.newPage();
  page.problems = [];
  const note = (t) => { if (!FINE.some((r) => r.test(t))) page.problems.push(t); };
  page.on('pageerror', (e) => note(`exception: ${e.stack ?? e}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) note(`console: ${m.text()}`); });
  page.on('response', (r) => { if (r.status() >= 400) note(`${r.status()} ${r.url()}`); });
  await context.route(/cdn\.jsdelivr\.net/, async (route) => {
    const url = route.request().url();
    if (url.includes('peerjs')) return route.fulfill({ contentType: 'text/javascript', body: await peerModule() });
    return route.fulfill({ contentType: 'text/javascript', path: path.join(ROOT, 'node_modules/three', url.split('three@0.187.0/')[1].split('?')[0]) });
  });
  await context.route(/leaderboard/, (route) => route.abort()); // never test scores on the real board
  return page;
}
export const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
export const screen = (page) => page.evaluate(() => document.querySelector('.screen:not([hidden])')?.id ?? null);
export const until = (page, what, arg, timeout = 15000) => page.waitForFunction(what, arg, { timeout, polling: 50 });
export const onScreen = (page, id, timeout) => until(page, (id) => (document.querySelector('.screen:not([hidden])')?.id ?? null) === id, id, timeout);
export const press = (page, what) => page.evaluate((what) => { const b = [...document.querySelectorAll(`[data-do="${what}"]`)].find((x) => x.getClientRects().length && !x.disabled) ; if (!b) throw new Error(`no button ${what} on ${document.querySelector('.screen:not([hidden])')?.id}`); b.click(); }, what);
// drives the race to its end quickly: ?test pages only
export const finish = (page, seconds = 400) => page.evaluate((seconds) => {
  const { game } = window; const you = game.race.player; you.autopilot = true;
  for (let t = 0; t < seconds && you.finished === null; t += 1) game.advance(1, false);
  you.autopilot = true; return you.finished;
}, seconds);
export async function check(name, f) { const t = Date.now(); try { await f(); console.log(`ok   ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); return true; } catch (e) { console.log(`FAIL ${name}\n     ${String(e.stack ?? e).split('\n').slice(0, 6).join('\n     ')}`); process.exitCode = 1; return false; } }
