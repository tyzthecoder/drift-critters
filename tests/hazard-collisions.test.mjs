import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Car } from '../js/car.js';
import { ANIMALS, bumpInto, hitBox } from '../js/themes/animals.js';
const UP = new THREE.Vector3(0, 1, 0), GAS = { throttle: 1, brake: 0, steer: 0, drift: false };
// a flat world with one animal in it, or a bus driving away from you at 8 m/s
function drive(size, { bus = false, x = 0, z = -12, heading = 0, speed = 34, input = GAS, seconds = 1.5 }) {
  const car = new Car(), at = { x: 0, z: 0 }, out = { car, hits: 0, inside: 0 };
  car.placeAt(new THREE.Vector3(x, 0, z), heading); car.velocity.set(Math.sin(heading) * speed, 0, Math.cos(heading) * speed);
  const world = { pads: [], raycastDown: (_x, y, _z, reach) => (y <= reach ? { y: 0, normal: UP, surface: 'road' } : null), pushOut: () => null,
    affect: (c) => (bus ? hitBox(c, c.position.x - at.x, c.position.z - at.z, 0, 0.7, 3.2, 1.15, 0.25, false, 0, 8) : bumpInto(c, 0, 0, 0, Math.PI / 2, size, 0.4)) };
  for (let i = 0; i < seconds * 60; i++) {
    if (bus) at.z += 8 / 60;
    car.step(input, 1 / 60, world);
    out.hits += car.events.splice(0).filter((e) => e.type === 'hit').length;
    if (bus && Math.abs(car.position.x - at.x) < 1.25 && Math.abs(car.position.z - at.z) < 3.75) out.inside++;
  }
  return out;
}
test('you go round a sheep you hit, instead of running on the spot against it', () => {
  for (const x of [0.05, 0.3, -0.3, 0.7]) { const { car, hits } = drive(ANIMALS.sheep, { x, z: -10 }); assert.ok(car.position.z > 10, `${x}: ${car.position.z}`); assert.equal(hits, 1); }
});
test('no kart ends up inside a bus, from behind or from the side', () => {
  const behind = drive(null, { bus: true, x: 0.2, speed: 40 });
  assert.equal(behind.inside, 0); assert.equal(behind.hits, 1);
  assert.ok(behind.car.position.z > 12, 'and you get past it');
  assert.ok(drive(null, { bus: true, x: 12, z: 2, heading: -Math.PI / 2, speed: 48 }).inside <= 1);
});
test('right in the middle of a bus you come out at the nearest side', () => {
  const pushed = (x, z) => { const car = new Car(); car.placeAt(new THREE.Vector3(x, 0, z), 0); assert.ok(hitBox(car, x, z, 0, 0.7, 3.2, 1.15, 0.25)); return car.position; };
  const side = pushed(0.5, 1), end = pushed(0.1, 3.1);
  assert.ok(side.x >= 1.84 && Math.abs(side.z - 1) < 0.01);
  assert.ok(end.z >= 4.34 && Math.abs(end.x - 0.1) < 0.01);
});
