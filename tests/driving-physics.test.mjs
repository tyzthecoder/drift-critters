// The kart alone on a flat road, with a ramp when asked for.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Car, TUNING as T } from '../js/car.js';
const UP = new THREE.Vector3(0, 1, 0), DT = 1 / 60, GAS = { throttle: 1, brake: 0, steer: 0, drift: false }, BRAKE = { ...GAS, throttle: 0, brake: 1 };
const road = (ground = () => 0, pads = []) => ({ pads, pushOut: () => null, raycastDown(x, y, z, reach) {
  const h = ground(z), top = h > 0 && h <= y ? h : 0, slope = top ? (ground(z + 0.01) - ground(z - 0.01)) / 0.02 : 0;
  return y - top <= reach ? { y: top, normal: slope ? new THREE.Vector3(0, 1, -slope).normalize() : UP, surface: 'road' } : null; // only from above, like the real one
} });
function kart(speed = 30, stats) { const car = new Car(stats); car.velocity.z = speed; for (let i = 0; i < 30; i++) car.step(GAS, DT, road()); car.position.z = 0; return car; }
const run = (car, input, seconds, world = road()) => { for (let i = 0; i < Math.round(seconds * 60); i++) car.step(input, DT, world); return car; };

test('a hop just before a steep ramp takes you up it, not through it', () => {
  for (const slope of [0.2, 0.35, 0.5]) for (const speed of [20, 34, 46]) for (let back = 0; back < 6; back += 0.5) {
    const car = kart(speed), world = road((z) => (z > 10 && z < 18 ? (z - 10) * slope : 0)); let top = 0;
    while (car.position.z < 24) { car.step({ ...GAS, drift: car.position.z > 10 - back }, DT, world); top = Math.max(top, car.position.y); }
    assert.ok(top > 8 * slope * 0.9, `slope ${slope}, ${speed} m/s, ${back} m before it: ${top.toFixed(2)} m`);
  }
});
test('a drift hop on the flat is as high and as long as it always was', () => {
  const car = kart(30), world = road(); let top = 0, air = 0;
  for (let i = 0; i < 60; i++) { car.step({ ...GAS, drift: true }, DT, world); top = Math.max(top, car.position.y); if (!car.grounded) air++; }
  assert.ok(Math.abs(top - 0.21) < 0.02 && air >= 12 && air <= 14, `${top} m, ${air} frames`);
});
test('a boost waits while you fly, but hopping along does not make it last', () => {
  const car = kart(); car.boost(10, 1); car.position.y = 8; run(car, GAS, 0.6);
  assert.ok(!car.grounded && car.boostLeft > 0.95);
  const hopper = kart(); hopper.boost(10, 1);
  for (let i = 0; i < 90; i++) hopper.step({ ...GAS, drift: i % 15 < 7 }, DT, road());
  assert.equal(hopper.boostLeft, 0);
});
test('a boost pad tops up a boost you already have, and never makes it weaker', () => {
  const pad = { x: 0, y: 0, z: 0, sin: 0, cos: 1 }, car = kart();
  car.position.z = -4; car.boost(14, 0.95); run(car, GAS, 0.12, road(undefined, [pad]));
  const { boostLeft } = car; assert.ok(boostLeft > 0.8 && car.boostExtra === 14);
  const strong = kart(); strong.position.z = -4; strong.boost(8, 1.0); run(strong, GAS, 0.14, road(undefined, [{ ...pad, cut: {} }]));
  assert.ok(strong.boostLeft > 1.0 && strong.boostExtra === T.cutPadSpeed);
});
test('braking hard with the gas off ends a boost; a tap, half a brake, or a backflip landing does not', () => {
  const left = (input, seconds, before = (c) => c) => { const car = kart(); car.boost(14, 1.8, 3); before(car); return run(car, input, seconds); };
  const braked = left(BRAKE, 0.2); assert.equal(braked.boostLeft, 0); assert.equal(braked.boostTier, 0);
  assert.ok(left(BRAKE, 0.5).speed < 25);
  assert.ok(left(BRAKE, 0.05).boostLeft > 1);
  assert.ok(left({ ...BRAKE, brake: 0.5 }, 0.5).boostLeft > 1);
  assert.ok(left({ ...BRAKE, throttle: 1 }, 0.5).boostLeft > 1);
  const flip = left(BRAKE, 0.3, (c) => { c.position.y = 3; c.grounded = false; });
  let frames = 0; while (!flip.grounded && frames++ < 200) flip.step(BRAKE, DT, road());
  run(flip, BRAKE, 0.2); assert.ok(flip.boostLeft > 0);
  run(flip, BRAKE, 0.4); assert.equal(flip.boostLeft, 0);
});
test('good Handling and Drift turn tighter, and nobody turns worse than before', () => {
  const turned = (stats, drift) => { const car = kart(30, stats); let from = car.heading, sum = 0; for (let i = 0; i < 60; i++) { car.step({ ...GAS, steer: 1, drift }, DT, road()); const to = Math.atan2(car.velocity.x, car.velocity.z); sum += Math.atan2(Math.sin(to - from), Math.cos(to - from)); from = to; } return sum; };
  const plain = turned({}, false), slide = turned({}, true);
  assert.ok(turned({ grip: 1.4 }, false) > plain * 1.1); assert.ok(turned({ grip: 0.8 }, false) > plain * 0.97);
  assert.ok(turned({ drift: 1.6 }, true) > slide * 1.1); assert.ok(Math.abs(turned({ drift: 0.8 }, true) - slide) < 0.01);
});
