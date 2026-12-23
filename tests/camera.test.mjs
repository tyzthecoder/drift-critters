// The camera and the controller: one wrong number may never stay. "It zooms in randomly and turns bright white until refresh"
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Car } from '../js/car.js';
import { ChaseCamera } from '../js/camera.js';
import { CAMERA_HOLD, listen } from '../js/input.js';

const world = { barriers: [], solids: [], raycastDown: (x, y, z) => ({ y: 0 }) };
const setting = () => { const camera = new THREE.PerspectiveCamera(60, 16 / 9), car = new Car(); car.placeAt(new THREE.Vector3(5, 0, 7), 1); return { camera, car, chase: new ChaseCamera(camera) }; };
const drive = ({ camera, car, chase }, frames, dt = 1 / 60) => { for (let i = 0; i < frames; i++) { car.velocity.set(12, 0, 12); car.position.addScaledVector(car.velocity, 1 / 60); chase.update(car, car.position, world, dt); } return camera; };
const good = ({ camera, car }) => { const d = camera.position.distanceTo(car.position); assert.ok(d > 2 && d < 12, `${d} m away`); assert.ok(camera.fov > 45 && camera.fov < 90, `fov ${camera.fov}`); assert.ok(camera.matrixWorldInverse.elements.every(Number.isFinite) && camera.projectionMatrix.elements.every(Number.isFinite)); };

test('whatever goes wrong with one of the numbers of the camera, the next picture is fine again', () => {
  for (const key of ['yaw', 'look', 'tilt', 'dip', 'dipSpeed', 'kick', 'rise', 'back', 'smoothFov', 'punchFov', 'shakePower', 'shakeTime', 'orbit']) for (const wrong of [NaN, Infinity, -Infinity]) {
    const s = setting(); drive(s, 60); s.chase[key] = wrong; drive(s, 2); s.camera.updateMatrixWorld(); good(s);
  }
  const s = setting(); drive(s, 60); s.chase.position.x = NaN; drive(s, 2); good(s); s.camera.aspect = NaN; drive(s, 2); good(s); s.chase.smoothFov = 1; drive(s, 2); good(s);
});
test('time that runs backwards or jumps does not throw the camera away', () => {
  for (const dt of [-0.5, -30, NaN, 1e9]) { const s = setting(); drive(s, 60); drive(s, 1, dt); drive(s, 1); good(s); }
});
test('a kart without a place: the camera waits', () => { const s = setting(); drive(s, 60); s.car.steer = NaN; const was = s.camera.position.clone(); s.chase.update(s.car, s.car.position, world, 1 / 60); assert.ok(was.equals(s.camera.position)); s.car.steer = 0; drive(s, 2); good(s); });

test('a controller: nonsense counts as nothing, and the camera only changes when the stick is held in', () => {
  const pad = { index: 0, connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) }, done = [];
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), add = globalThis.addEventListener;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'Windows', getGamepads: () => [pad] } }); globalThis.addEventListener = () => {};
  try {
    const read = listen((a) => done.push(a), () => false);
    pad.axes = [NaN, Infinity]; for (const b of pad.buttons) b.value = NaN; pad.buttons[7].value = Infinity;
    const odd = read(0); assert.deepEqual([odd.throttle, odd.brake, odd.steer], [0, 0, 0]);
    for (const b of pad.buttons) b.value = 0; pad.axes = [-7, 0]; pad.buttons[7].value = 9; const much = read(10); assert.equal(much.steer, 1); assert.equal(much.throttle, 1);
    const stick = pad.buttons[11]; stick.pressed = true; read(100); read(100 + CAMERA_HOLD / 2); stick.pressed = false; read(900); assert.deepEqual(done, []);
    stick.pressed = true; for (let t = 1000; t < 4000; t += 16) read(t); assert.deepEqual(done, ['camera']);
  } finally { if (was) Object.defineProperty(globalThis, 'navigator', was); else delete globalThis.navigator; globalThis.addEventListener = add; }
});
