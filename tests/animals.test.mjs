import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ANIMALS, Herd, bumpInto, strideOf } from '../js/themes/animals.js?v=20261228-clubhouse';
import { Track } from '../js/track.js';
import { TRACKS } from '../js/tracks.js';

const pen = new Proxy({}, { get: (_, k) => (/Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}) });
globalThis.document ??= { createElement() { return { getContext() { return pen; } }; } };

for (const kind of ['cow', 'sheep']) test(`a walking ${kind} puts its feet down and keeps them there`, () => {
  const herd = new Herd({ group: new THREE.Group() }, kind, 1), m = new THREE.Matrix4(), K = ANIMALS[kind], foot = new THREE.Vector3();
  const feet = (walked) => { // walks along +Z
    herd.pose(0, new THREE.Vector3(0, 0, walked), 0, { walked, going: 1, time: 0 });
    return [0, 1, 2, 3].map((leg) => { herd.meshes.shin.getMatrixAt(leg, m); return foot.set(0, -K.lower, 0).applyMatrix4(m).clone(); });
  };
  let before = feet(0), planted = 0;
  for (let w = 0.01; w < strideOf(kind) * 2; w += 0.01) {
    const now = feet(w);
    let down = 0;
    now.forEach((p, k) => {
      assert.ok(p.y > -0.03, `foot ${k} in the ground: ${p.y}`);
      if (p.y < 0.03 && before[k].y < 0.03) { down++; if (Math.abs(p.z - before[k].z) < 0.004) planted++; }
    });
    assert.ok(down >= 1, 'never in the air');
    before = now;
  }
  assert.ok(planted > 200, `feet that stay put: ${planted}`);
});

test('animals crossing the road walk at one steady speed on it, stay on the ground and are the same for everybody', () => {
  for (const id of ['windmill', 'cove']) {
    const plan = TRACKS.find((t) => t.id === id), a = new Track(plan), b = new Track(plan);
    const last = new Map();
    for (let time = 0; time < 60; time += 1 / 30) {
      a.advanceHazards(time, 1 / 30); b.advanceHazards(time, 1 / 60);
      a.crossers.forEach((c, i) => {
        assert.ok(c.at.distanceTo(b.crossers[i].at) < 1e-6);
        const here = a.main.sample(c.s), d = (c.at.x - here.x) * here.lx + (c.at.z - here.z) * here.lz, was = last.get(i);
        if (was !== undefined) {
          assert.ok(Math.abs(d - was) * 30 < c.kind.speed + 0.05, 'no sudden rush');
          if (Math.abs(d) < a.main.half - 1 && Math.abs(was) < a.main.half - 1 && c.kind.size) assert.ok(Math.abs(d - was) * 30 > c.kind.speed - 0.05, 'does not stop in the road');
        }
        last.set(i, d);
      });
    }
  }
});

test('you bump into a cow where it is, not into the air round it', () => {
  const hits = (x, z, facing) => { let hit = false; bumpInto({ position: new THREE.Vector3(x, 0, z), hitHazard: () => { hit = true; } }, 0, 0, 0, facing, ANIMALS.cow, 0.4, true); return hit; };
  assert.equal(hits(0.9, 0, 0), true);
  assert.equal(hits(1.25, 0, 0), false); // beside it
  assert.equal(hits(0, 1.4, 0), true);
  assert.equal(hits(0, 1.7, 0), false); // in front of it
  assert.equal(hits(1.4, 0, Math.PI / 2), true); // turned round, long side the other way
});
