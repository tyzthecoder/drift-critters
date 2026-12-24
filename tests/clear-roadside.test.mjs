import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Track } from '../js/track.js';
import { TRACKS } from '../js/tracks.js';
import { Car } from '../js/car.js';

const pen = new Proxy({}, { get: (_, k) => (/Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}) });
globalThis.document ??= { createElement() { return { getContext() { return pen; } }; } };

test('nothing you can smash stands on or right beside a road, and the roadside is not bare either', () => {
  for (const plan of TRACKS) {
    const track = new Track(plan);
    for (const [name, spots] of Object.entries(track.spots)) for (const s of spots) {
      if (!s.breakable) continue;
      for (const road of track.ribbons) for (const p of road.samples) {
        if (Math.abs(p.y - s.y) > 3.5) continue;
        const room = Math.hypot(p.x - s.x, p.z - s.z) - road.edge - s.breakable.radius * s.size;
        assert.ok(room > 2, `${plan.id}: a ${name} ${room.toFixed(1)} m from the road at ${s.x.toFixed()}, ${s.z.toFixed()}`);
      }
    }
    const wanted = (plan.scatter ?? []).reduce((n, [name, count]) => n + (track.spots[name]?.[0]?.breakable ? count : 0), 0);
    assert.ok(track.breakables.length >= wanted * 0.8, `${plan.id}: ${track.breakables.length} of ${wanted} left`);
    assert.equal(track.breakables.length, Object.values(track.spots).flat().filter((s) => s.breakable).length, plan.id);
  }
});

test('clipping a hay bale costs next to nothing, passing close by costs nothing', () => {
  const track = new Track(TRACKS.find((t) => t.id === 'windmill')), hay = track.spots.hay[0];
  const pass = (away) => {
    Object.assign(hay, { flying: null, mesh: {}, quaternion: new THREE.Quaternion() });
    const car = new Car();
    car.position.set(hay.x + away, hay.y, hay.z);
    car.velocity.set(0, 0, 30);
    track.smash(car);
    return car.velocity.z;
  };
  assert.ok(pass(0) >= 28.4 && pass(0) < 30);
  assert.equal(pass(hay.breakable.radius * hay.size + 0.6), 30);
});
