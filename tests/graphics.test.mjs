import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Graphics, GOVERNOR, LEVELS } from '../js/graphics.js';
import { rayDistance } from '../js/ray-grid.js';
const store = (data = {}) => { const m = new Map(Object.entries(data)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const drive = (g, ms, windows) => { for (let i = 0; i < GOVERNOR.frames * windows; i++) g.frame(ms); };

test('consoles start light, computers start on high', () => {
  assert.equal(new Graphics({ weak: true, storage: store() }).level, 'low');
  assert.equal(new Graphics({ storage: store() }).level, 'high');
});
test('a slow game steps down and stays there next time, a smooth one or one bad moment does not', () => {
  const storage = store(), g = new Graphics({ storage });
  drive(g, 16.7, 20); assert.equal(g.level, 'high');
  drive(g, 40, 1); drive(g, 16.7, 1); drive(g, 40, 1); assert.equal(g.level, 'high');
  drive(g, 40, GOVERNOR.windows); assert.equal(g.level, 'medium');
  assert.equal(new Graphics({ storage }).level, 'medium');
  drive(g, 90, 30); assert.equal(g.level, 'lowest');
});
test('a level picked by hand is left alone, however slow', () => {
  const g = new Graphics({ choice: 'high', storage: store() });
  drive(g, 60, 20); assert.equal(g.level, 'high');
});
test('a start that never finished comes back lighter, once', () => {
  const storage = store(), g = new Graphics({ choice: 'high', storage });
  g.starting();
  const next = new Graphics({ choice: 'high', storage });
  assert.ok(next.crashed); assert.equal(next.level, 'medium');
  next.starting(); next.running();
  assert.ok(!new Graphics({ storage }).crashed);
});
test('shadows never go above what the level allows or the player wants', () => {
  const g = new Graphics({ choice: 'high' });
  assert.equal(g.shadows('low'), 'low'); assert.equal(g.shadows('off'), 'off');
  assert.equal(new Graphics({ choice: 'low' }).shadows('high'), LEVELS.low.shadows);
});
test('the quick wall check gives the same answers as three.js', () => {
  const meshes = [new THREE.Mesh(new THREE.TorusKnotGeometry(12, 4, 60, 8)), new THREE.Mesh(new THREE.BoxGeometry(80, 6, 3).toNonIndexed())];
  meshes[1].position.set(5, 0, 20); meshes[1].rotation.y = 0.4;
  meshes.forEach((m) => m.updateMatrixWorld());
  const ray = new THREE.Raycaster();
  let seed = 3, hits = 0; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
  for (let i = 0; i < 1500; i++) {
    ray.set(new THREE.Vector3(random() * 60, random() * 12, random() * 60), new THREE.Vector3(random(), random() * 0.4, random()).normalize());
    ray.far = 12;
    const real = ray.intersectObjects(meshes, false)[0]?.distance ?? null, quick = rayDistance(ray.ray, ray.far, meshes);
    if (real === null) assert.equal(quick, null); else { hits++; assert.ok(Math.abs(real - quick) < 1e-3, `${real} ${quick}`); }
  }
  assert.ok(hits > 100);
});
test('the one-file game for older browsers was rebuilt after the last change', async () => {
  const { createHash } = await import('node:crypto'), { readdirSync } = await import('node:fs');
  const hash = createHash('sha256'), walk = (at) => readdirSync(at, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).forEach((f) => {
    if (f.isDirectory()) walk(`${at}/${f.name}`);
    else if (f.name.endsWith('.js') && f.name !== 'old-browsers.js') hash.update(f.name).update(readFileSync(`${at}/${f.name}`, 'utf8').replaceAll('\r\n', '\n'));
  });
  walk(fileURLToPath(new URL('../js', import.meta.url)));
  assert.ok(readFileSync(new URL('../js/old-browsers.js', import.meta.url), 'utf8').slice(0, 200).includes(hash.digest('hex').slice(0, 16)), 'run node tools/build-old-browsers.mjs');
});

test('aims for 120 a second on fast screens and 60 on normal ones, and never blames the screen', () => {
  const normal = new Graphics({ storage: store() }); drive(normal, 16.7, 30);
  assert.equal(normal.level, 'high'); assert.ok(Math.abs(normal.goal - 16.67) < 0.1);
  const fast = new Graphics({ storage: store() }); drive(fast, 8.3, 30);
  assert.equal(fast.level, 'high'); assert.ok(fast.goal < 8.5);
  drive(fast, 13, 6); assert.notEqual(fast.level, 'high'); // 77 a second on a 120 screen isn't good enough
});
test('when even the lightest picture crawls, it gives up on WebGL', () => {
  const g = new Graphics({ storage: store() }); drive(g, 90, 40);
  assert.equal(g.level, 'lowest'); assert.ok(g.now.rows < LEVELS.lowest.rows); assert.ok(g.hopeless);
});
