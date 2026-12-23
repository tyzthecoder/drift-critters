// Pictures of a map out of the real game, to look at by eye.
//   node tests/tools/map-shots.mjs <folder> lap [step]            the normal camera every `step` metres round every road (contact sheets)
//   node tests/tools/map-shots.mjs <folder> at name:road:s:d[:way][:v] ...   standing at s, d of road 0 (main), 1, 2. way: degrees off the road's direction
//   node tests/tools/map-shots.mjs <folder> free name:x,y,z:x,y,z ...    a free camera, from and to
import fs from 'node:fs';
import path from 'node:path';
import { launch, newPage, serve } from '../browser/harness.mjs';
const [folder, what, ...rest] = process.argv.slice(2), W = 800, H = 450, map = process.env.MAP ?? 'moonlight';
fs.mkdirSync(folder, { recursive: true });
const server = await serve(), browser = await launch(), page = await newPage(browser, { viewport: { width: W, height: H } });
await page.goto(`${server.url}?test&quick=${map}&driver=starsky&vehicle=buggy&mode=practice`);
await page.waitForFunction(() => window.game?.track && window.game.race, null, { timeout: 60000 });
await page.evaluate(() => { game.advance(0.5, false); document.querySelectorAll('body > *:not(canvas)').forEach((e) => { if (!e.querySelector('canvas')) e.style.visibility = 'hidden'; }); });
const stand = (road, s, d, way = 0, view = 'chase') => page.evaluate(async ([road, s, d, way, view]) => {
  const { track, race } = game, r = track.ribbons[road], p = r.point(s, d), hit = track.raycastDown(p.x, p.y + 1, p.z, 4), car = race.player.car;  if (hit) p.y = hit.y; car.placeAt(p, r.sample(s).heading + way * Math.PI / 180); race.racers.forEach((x) => { if (x !== race.player) x.car.position.y = -500; });
  game.settings.cameraView = view === 'close' ? 'chase' : 'close'; game.advance(1 / 60, false); // another view and back: the camera starts afresh behind the kart
  game.settings.cameraView = view; car.placeAt(p, r.sample(s).heading + way * Math.PI / 180); car.events.length = 0; game.advance(0.3, true);
}, [road, s, d, way, view]);
const snap = (name) => page.screenshot({ path: path.join(folder, `${name}.png`) });
if (what === 'at') for (const a of rest) { const [name, road, s, d, way, view] = a.split(':'); await stand(+road, +s, +d, +(way ?? 0), view || 'chase'); await snap(name); }
if (what === 'free') for (const a of rest) { const [name, from, to] = a.split(':'), n = (t) => t.split(',').map(Number); await page.evaluate(([f, t]) => { const { camera } = game; camera.position.set(...f); camera.fov = 62; camera.updateProjectionMatrix(); camera.lookAt(...t); camera.updateMatrixWorld(); game.drawAt(); }, [n(from), n(to)]); await snap(name); }
if (what === 'lap') {
  const step = +(rest[0] ?? 25), lengths = await page.evaluate(() => game.track.ribbons.map((r) => r.length)), only = rest[1];
  for (const [road, long] of lengths.entries()) { if (only !== undefined && +only !== road) continue; for (let s = 5; s < long; s += step) { await stand(road, s, 0); await snap(`r${road}-${String(Math.round(s)).padStart(4, '0')}`); } }
}
if (page.problems.length) console.log(page.problems.join('\n'));
await browser.close(); server.close();
