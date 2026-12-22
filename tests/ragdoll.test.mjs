import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Ragdoll } from '../js/ragdoll.js';
const still = new THREE.Quaternion();
const run = (doll, car, seconds, fps = 60, each) => { for (let t = 0; t < seconds; t += 1 / fps) { each?.(1 / fps, t); doll.update(car, still, 1 / fps); } };

test('bodies are thrown the opposite way, at any frame rate, and settle again', () => {
  const seen = [30, 60, 144].map((fps) => {
    const doll = new Ragdoll(), car = { velocity: new THREE.Vector3() };
    run(doll, car, 1, fps, (dt) => { car.velocity.x += 25 * dt; }); // pulled to the left
    assert.ok(doll.spine.roll > 0.05, `leans right: ${doll.spine.roll}`);
    const lean = doll.spine.roll;
    run(doll, car, 3, fps);
    assert.ok(Math.abs(doll.spine.roll) < 0.005 && Math.abs(doll.neck.roll) < 0.005);
    return lean;
  });
  assert.ok(Math.max(...seen) - Math.min(...seen) < 0.03, seen.join());
});
test('a crash makes the driver limp, paws come off, and he recovers', () => {
  const doll = new Ragdoll(1.5), car = { velocity: new THREE.Vector3(0, 0, 25) };
  run(doll, car, 0.2);
  car.velocity.set(0, 0, 2); doll.knock(20);
  let furthest = 0;
  const shoulder = new THREE.Vector3(0.115, 0.3, 0), chest = new THREE.Vector3(0, 0.22, 0), grip = new THREE.Vector3(0.17, 0.3, 0.3);
  run(doll, car, 2.5, 60, (dt, t) => {
    const goal = grip.clone();
    doll.hand('L', goal, shoulder, 0.36, chest, dt);
    assert.ok(Number.isFinite(goal.length()));
    furthest = Math.max(furthest, goal.distanceTo(grip));
  });
  assert.ok(furthest > 0.1, `hand moved ${furthest}`);
  assert.equal(doll.loose, 0);
});
