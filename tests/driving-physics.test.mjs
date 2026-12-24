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
const KEYS = { ...GAS, device: 'keyboard' }, way = (c) => Math.atan2(c.velocity.x, c.velocity.z), near = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
test('a drift starts at once but the body swings into it instead of snapping, and turns the path before you land', () => {
  for (const speed of [14, 24, 34, 45]) for (const weight of [0.6, 1, 2.4]) {
    const car = kart(speed, { weight }); let last = car.yawRate, jump = 0, at = 0;
    for (let i = 1; i < 40; i++) { car.step({ ...KEYS, steer: 1, drift: true }, DT, road()); jump = Math.max(jump, Math.abs(car.yawRate - last)); last = car.yawRate; if (!at && car.slip > 0.35) at = i; if (i === 12) assert.ok(way(car) > 0.04, `${way(car)} rad after 0.2 s`); }
    assert.ok(jump < 2.6 && at > 0 && at <= 11, `${speed} m/s, weight ${weight}: ${jump.toFixed(2)} rad/s in one step, 20 degrees after ${at} steps`);
  }
});
test('letting go of a drift: no hook, no spin, no wobble, and steering picks the way out', () => {
  const out = (steer) => { const car = run(kart(34), { ...KEYS, steer: 1, drift: true }, 1.2), from = way(car), nose = car.heading; run(car, { ...KEYS, steer }, 0.35); assert.ok(Math.abs(car.slip) < 0.2, `slip ${car.slip}`); return [near(way(car), from), near(car.heading, nose)]; };
  const [path, nose] = out(0); assert.ok(path > 0.5 && path < 0.76, `path ${path}`); assert.ok(Math.abs(nose) < 0.12, `nose ${nose}`);
  assert.ok(out(1)[0] > path + 0.2 && out(-1)[0] < path - 0.2);
});
test('no steering ever spins the kart round by itself in a drift', () => {
  let seed = 3; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const stats of [{}, { weight: 3, drift: 0.8 }, { weight: 0.5, drift: 1.9, grip: 1.5 }]) { const car = kart(34, stats); let steer = 1; for (let i = 0; i < 6000; i++) { if (i % 9 === 0) steer = random() * 2 - 1; car.step({ ...KEYS, steer, drift: i % 200 < 170 }, DT, road()); assert.ok(Math.abs(car.slip) < 1.1 && Math.abs(car.yawRate) <= 9, `slip ${car.slip}`); } }
});
test('clean driving finds its stride, slowly and never past a boost; a hit, the grass or the brake takes it away', () => {
  const car = run(kart(34), KEYS, 8), top = car.topSpeed; assert.ok(car.stride === 1 && Math.abs(car.speed / top - 1 - T.stride) < 0.004, `${car.speed / top}`);
  assert.ok(run(kart(34), KEYS, 1.2).stride < 0.6); car.boost(14, 1.8, 3); let most = 0; run(car, KEYS, 1); most = car.speed; assert.ok(most <= top + 14.01, `${most}`);
  const braked = run(run(kart(34), KEYS, 8), BRAKE, 0.4); assert.ok(braked.stride < 0.8);
  const hit = run(kart(34), KEYS, 8); hit.hitHazard(0, -0.5, 1, 0.5); assert.equal(hit.stride, 0);
  const off = run(kart(34), KEYS, 8), grass = { ...road(), raycastDown: (x, y, z, reach) => (y <= reach ? { y: 0, normal: UP, surface: 'grass' } : null) }; run(off, KEYS, 1.5, grass); assert.equal(off.stride, 0); assert.ok(off.speed < top * 0.45);
});
test('a slip onto the grass is a warning, staying on it is slow, and a boost is no way across', () => {
  const grass = { ...road(), raycastDown: (x, y, z, reach) => (y <= reach ? { y: 0, normal: UP, surface: 'grass' } : null) }, top = kart(34).topSpeed;
  const slip = run(kart(35), GAS, 0.5, grass).speed / top, stay = run(kart(35), GAS, 2.5, grass).speed / top; assert.ok(slip > 0.62 && stay > 0.36 && stay < 0.42, `${slip} ${stay}`);
  const boosted = kart(35); boosted.boost(T.boostSpeed[2], T.boostTime[2], 3); assert.ok(run(boosted, GAS, 1.5, grass).speed < top * 0.55, `${boosted.speed}`);
});
test('a small knock on the wall costs a drift one colour, a crash all of it', () => {
  const knocked = (into, charge, times = 1) => { const car = run(kart(34), { ...GAS, steer: 1, drift: true }, 0.4), n = { x: -Math.cos(car.heading), z: Math.sin(car.heading) }, wall = { pushOut: () => n }; assert.ok(car.drifting); car.charge = charge;
    for (let i = 0; i < times; i++) { car.velocity.x = -n.x * into + n.z * 30; car.velocity.z = -n.z * into - n.x * 30; car.hitWalls(wall); } return car; };
  const [blue, orange, purple] = T.boostCharge;
  assert.deepEqual([purple + 1, orange + 0.5, blue + 0.1].map((c) => { const car = knocked(8, c); return [car.tier, !!car.drifting]; }), [[2, true], [1, true], [0, true]]);
  assert.equal(knocked(8, purple, 5).tier, 2, 'scraping along the same wall is one knock'); assert.equal(knocked(4, purple).tier, 3, 'a brush costs nothing');
  const crash = knocked(16, purple); assert.deepEqual([crash.tier, crash.drifting, crash.boostLeft], [0, 0, 0]);
});
test('a short tap is a small correction, holding is the whole wheel, on every device', () => {
  const tap = (frames, device) => { const car = kart(34), from = car.heading; run(car, { ...GAS, device, steer: 1 }, frames / 60); run(car, { ...GAS, device }, 0.3); return near(car.heading, from); };
  assert.ok(tap(2, 'keyboard') < 0.035 && tap(4, 'keyboard') < 0.07, `${tap(2, 'keyboard')} ${tap(4, 'keyboard')}`);
  for (const device of ['keyboard', 'gamepad', 'touch', 'tilt']) { const held = tap(30, device); assert.ok(held > 0.75 && held < 0.95, `${device}: ${held}`); } // nobody turns further in half a second than anybody else
});
test('heavy karts carry a boost further, light ones turn in quicker', () => {
  const after = (weight) => { const car = kart(34, { weight }); car.boost(14, 0.6, 3); run(car, KEYS, 1.4); return car.speed; };
  assert.ok(after(2) > after(1) + 0.5 && after(1) > after(0.6) + 0.3);
  const turn = (weight) => run(kart(30, { weight }), { ...KEYS, steer: 1 }, 0.3).heading; assert.ok(turn(0.7) > turn(2) * 1.1);
});
test('good Handling and Drift turn tighter, and nobody turns worse than before', () => {
  const turned = (stats, drift) => { const car = kart(30, stats); let from = car.heading, sum = 0; for (let i = 0; i < 60; i++) { car.step({ ...GAS, steer: 1, drift }, DT, road()); const to = Math.atan2(car.velocity.x, car.velocity.z); sum += Math.atan2(Math.sin(to - from), Math.cos(to - from)); from = to; } return sum; };
  const plain = turned({}, false), slide = turned({}, true);
  assert.ok(turned({ grip: 1.4 }, false) > plain * 1.1); assert.ok(turned({ grip: 0.8 }, false) > plain * 0.97);
  assert.ok(turned({ drift: 1.6 }, true) > slide * 1.1); assert.ok(Math.abs(turned({ drift: 0.8 }, true) - slide) < 0.01);
});
