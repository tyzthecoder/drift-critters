// What stays behind on the graphics chip after races: the same maps twice, the second time round nothing may be added. node tests/browser/memory.mjs
import assert from 'node:assert/strict';
import { check, launch, newPage, serve, until } from './harness.mjs';

const server = await serve(), browser = await launch(), only = process.argv[2];
// counts what the game holds: bytes of buffers and textures, programs, and materials the renderer knows about
const COUNT = () => {
  const held = window.held = { buffers: new Map(), textures: new Map(), programs: 0, materials: new Set() }, gl = WebGL2RenderingContext.prototype, bound = {};
  const wrap = (name, f) => { const old = gl[name]; gl[name] = function (...a) { const out = old.apply(this, a); f(a, out); return out; }; };
  wrap('bindBuffer', ([to, b]) => { bound[to] = b; });
  wrap('bufferData', ([to, data]) => { if (bound[to]) held.buffers.set(bound[to], typeof data === 'number' ? data : data?.byteLength ?? 0); });
  wrap('deleteBuffer', ([b]) => held.buffers.delete(b));
  wrap('bindTexture', ([to, t]) => { bound.texture = t; });
  wrap('texStorage2D', ([, levels, , w, h]) => held.textures.set(bound.texture, w * h * 4 * (levels > 1 ? 4 / 3 : 1)));
  wrap('texImage2D', (a) => { if (a.length > 6 && a[1] === 0) held.textures.set(bound.texture, a[3] * a[4] * 4); });
  wrap('deleteTexture', ([t]) => held.textures.delete(t));
  wrap('createProgram', () => { held.programs++; }); wrap('deleteProgram', () => { held.programs--; });
};
const watchMaterials = async () => { // the renderer listens for the end of every material it has set up
  const { Material } = await import('three'), { materials } = window.held, add = Material.prototype.addEventListener, end = Material.prototype.dispose;
  Material.prototype.addEventListener = function (type, f) { if (type === 'dispose') materials.add(this); return add.call(this, type, f); };
  Material.prototype.dispose = function () { materials.delete(this); return end.call(this); };
};
const heap = async (cdp) => { await cdp.send('HeapProfiler.collectGarbage'); return Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6); };
const now = async (page, cdp) => ({ ...await page.evaluate(() => { const sum = (m) => Math.round([...m.values()].reduce((a, b) => a + b, 0) / 1e5) / 10, h = window.held; return { buffersMB: sum(h.buffers), texturesMB: sum(h.textures), textures: h.textures.size, programs: h.programs, materials: h.materials.size }; }), heapMB: await heap(cdp) });
async function races(mode, maps, driver = 'cat') {
  const page = await newPage(browser); await page.addInitScript(COUNT);
  await page.goto(`${server.url}?test&quick=${maps[0]}&mode=${mode}&driver=${driver}`);
  const going = () => until(page, () => window.game?.race?.player && window.game.race.time < 0 && !document.querySelector('.screen:not([hidden])'), null, 40000); await going();
  await page.evaluate(watchMaterials);
  const cdp = await page.context().newCDPSession(page);
  const after = [];
  for (let round = 0; round < 3; round++) {
    for (const map of maps) {
      await page.evaluate((map) => { window.game.settings.track = map; document.querySelector('[data-do="restart"]').click(); }, map);
      await until(page, (map) => window.game.race?.track.id === map && window.game.race.time <= -2.99 && !document.querySelector('.screen:not([hidden])'), map, 40000);
      await page.evaluate(() => { window.game.race.player.autopilot = true; for (let i = 0; i < 6; i++) window.game.advance(1.5, true); });
    }
    after.push(await now(page, cdp));
  }
  console.log(`     ${mode} ${maps.join(' ')}\n     ${after.map((a) => JSON.stringify(a)).join('\n     ')}`);
  assert.deepEqual(page.problems, []);
  const b = after.pop(), a = Object.fromEntries(Object.keys(b).map((k) => [k, Math.max(...after.map((x) => x[k]))])); // never more than in the rounds before
  assert.ok(b.materials <= a.materials + 4, `materials ${a.materials} -> ${b.materials}`);
  assert.ok(b.heapMB <= a.heapMB + 12, `heap ${a.heapMB} -> ${b.heapMB} MB`);
  assert.ok(b.texturesMB <= a.texturesMB + 2 && b.buffersMB <= a.buffersMB + 2, 'bytes'); // other opponents bring other paint
}
const jobs = {
  'desert and city': () => races('single', ['tomb', 'neon']),
  'under water and up in the air': () => races('single', ['coral', 'skyway']),
  'the tavern': () => races('single', ['moonlight', 'mushroom'], 'merlor'),
  'time trial with a ghost': () => races('trial', ['oasis', 'lakeside']),
};
await Promise.all(Object.entries(jobs).filter(([name]) => !only || name.includes(only)).map(([name, f]) => check(name, f)));
await browser.close(); server.close();
