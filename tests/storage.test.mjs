// What is remembered between visits: nothing gets lost when the browser's storage is full, damaged or from another version.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keep, keepBig, packFrames, packGhost, readJson, unpackGhost } from '../js/storage.js';
import { GARAGE_KEY, coins, freshGarage, earn, buyRide, buyUpgrade, loadGarage, saveGarage, salvageGarage } from '../js/garage-economy.js';
import { exportSave, inspectSave } from '../js/save-file.js';
import { loadCareer } from '../js/career.js';
import { loadHistory } from '../js/championship.js';

const P = 'drift-critters-';
export function box(limit = Infinity, start = {}) {
  const map = new Map(Object.entries(start));
  const size = () => [...map].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return { map, size, get length() { return map.size; }, key: (i) => [...map.keys()][i] ?? null, getItem: (k) => map.get(k) ?? null, removeItem: (k) => map.delete(k),
    setItem(k, v) { const old = map.get(k); map.set(k, String(v)); if (size() > limit) { if (old === undefined) map.delete(k); else map.set(k, old); throw new Error('QuotaExceededError'); } } };
}
// a drive as main.js records it
const drive = (n, tricks = false) => Array.from({ length: n }, (_, i) => {
  const r = (x, k) => Math.round(x * k) / k, f = [r(Math.sin(i / 90) * 310.337, 100), r(3 + Math.sin(i / 20), 100), r(Math.cos(i / 90) * 250.91, 100), r(Math.sin(i / 50) * 0.1, 1000), r(Math.sin(i / 80), 1000), 0, r(Math.cos(i / 80), 1000), r(Math.sin(i), 100), r(33 + Math.sin(i / 9) * 5, 10), i % 7 ? 0 : 1, i % 3 ? 0 : 1, r(Math.sin(i / 6), 100), 1, 0, i % 4];
  if (tricks && i % 5 === 0) f.push(1 + i % 6);
  return f;
});
const ghost = (n, tricks) => JSON.parse(JSON.stringify({ driver: 'cat', vehicle: 'kart', time: 91.25, frames: drive(n, tricks) })); // as it is stored: no -0

test('a packed ghost is exactly the same drive, in under half the room', () => {
  const g = ghost(2400, true), packed = packGhost(g);
  assert.deepEqual(unpackGhost(JSON.parse(JSON.stringify(packed))), g);
  assert.ok(JSON.stringify(packed).length < JSON.stringify(g).length / 2);
});
test('anything that is not one of our recordings stays exactly as it is', () => {
  for (const frames of [[], [[1, 2, 3]], [Array(15).fill(0.12345)], [Array(15).fill(NaN)], undefined, 'x']) {
    const g = { time: 3, frames }; assert.equal(packGhost(g), g); assert.equal(unpackGhost(g), g);
  }
  assert.equal(packFrames(null), null);
  assert.deepEqual(unpackGhost({ time: 5, packed: '***' }).frames, []);
});
test('full storage: old ghosts are packed to make room for coins, and no ghost is lost', () => {
  const old = Object.fromEntries(['city', 'cove', 'neon'].map((t) => [`${P}ghost-v5-${t}`, JSON.stringify(ghost(600))])), full = box(Infinity, old), store = box(full.size() + 20, old);
  assert.equal(saveGarage(earn(freshGarage(), 500), store), true);
  assert.equal(coins(loadGarage(store)), 500);
  for (const t of ['city', 'cove', 'neon']) assert.deepEqual(unpackGhost(JSON.parse(store.getItem(`${P}ghost-v5-${t}`))), ghost(600));
});
test('a new ghost never takes the last room, and the one it would have replaced is still there', () => {
  const key = `${P}ghost-v5-city`, small = JSON.stringify(packGhost(ghost(60))), store = box(70000, { [key]: small });
  assert.equal(keepBig(key, 'x'.repeat(30000), store), false);
  assert.equal(store.getItem(key), small);
  assert.equal(keep('coins', 'y'.repeat(50000), store), true);
  assert.equal([...store.map.keys()].some((k) => k.includes('room')), false);
});
test('no storage at all (private window) is no reason to stop', () => {
  const blocked = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); } };
  assert.equal(keep('a', 'b', blocked), false); assert.equal(readJson('a', blocked), null); assert.deepEqual(loadGarage(blocked), freshGarage());
  assert.equal(loadCareer(blocked).finishes, 0); assert.deepEqual(loadHistory(blocked), loadHistory(box()));
});
test('one unknown thing in the garage costs you nothing else', () => {
  let g = earn(freshGarage(), 30000); g = buyRide(g, 'roadster'); g = buyUpgrade(g, 'roadster', 'topSpeed') ?? g;
  const odd = { ...JSON.parse(JSON.stringify(g)), owned: [...g.owned, 'hoverboard'], drivers: ['dragon'] }, raw = JSON.stringify(odd), store = box(Infinity, { [GARAGE_KEY]: raw });
  const back = loadGarage(store);
  assert.deepEqual(back.owned, g.owned); assert.deepEqual(back.mods, g.mods); assert.equal(back.earned, 30000);
  saveGarage(back, store);
  assert.equal(store.getItem(`${GARAGE_KEY}-damaged`), raw, 'what it was is still there to repair');
  assert.deepEqual(salvageGarage('nonsense'), freshGarage());
  assert.ok(coins(salvageGarage({ owned: ['roadster'] })) === 0 && salvageGarage({ owned: ['roadster'] }).owned.length === 1, 'you keep what you bought');
});
test('a half-written save is put aside instead of overwritten', () => {
  const store = box(Infinity, { [GARAGE_KEY]: '{"earned":4000,"ow' });
  assert.deepEqual(loadGarage(store), freshGarage());
  saveGarage(freshGarage(), store);
  assert.equal(store.getItem(`${GARAGE_KEY}-damaged`), '{"earned":4000,"ow');
});
test('one odd record does not make a backup impossible, but a file with one is still refused', () => {
  const store = box(Infinity, { [`${P}best-laps-v2`]: JSON.stringify({ city: 40, oldmap: 33 }), [`${P}best-drifts`]: 'broken{', [`${P}settings`]: JSON.stringify({ pixelSize: 99, haptics: true }), [GARAGE_KEY]: JSON.stringify(earn(freshGarage(), 77)) });
  const { progress } = JSON.parse(exportSave(store));
  assert.deepEqual(progress['best-laps-v2'], { city: 40 }); assert.deepEqual(progress.settings, { haptics: true }); assert.equal(progress['garage-v1'].earned, 77);
  assert.throws(() => inspectSave(JSON.stringify({ format: 'drift-critters-save', version: 1, progress: { 'best-laps-v2': { oldmap: 33 } } })));
});
