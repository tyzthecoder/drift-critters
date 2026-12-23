import test from 'node:test';
import assert from 'node:assert/strict';
import { lean, steerFor, Tilt, TILT } from '../js/tilt.js';
import { TouchDrive } from '../js/touch-drive.js';
import { buttonUnit } from '../js/mobile.js';
import { Pacer } from '../js/pacer.js';
import { Graphics, GOVERNOR, PHONE, phoneLevel } from '../js/graphics.js';

const near = (a, b, by = 0.05) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
test('tilting reads the same however far back the phone is held, and in both landscape directions', () => {
  near(lean(0, -90, 90), 0); near(lean(0, -30, 90), 0); near(lean(0, 90, 270), 0); near(lean(90, 0, 0), 0);
  assert.ok(lean(-15, -60, 90) > 14, 'left'); assert.ok(lean(15, -60, 90) < -14, 'right');
  assert.ok(lean(15, 60, 270) > 14); assert.ok(lean(60, -20, 0) > 0, 'upright'); // the right side is higher
  near(lean(-20, -89.9, 90), lean(-20, -20, 90), 0.2);
});
test('tilt steering: still in the middle, gradual, and all the way at the end', () => {
  assert.equal(steerFor(TILT.dead * 0.9), 0);
  const steps = [3, 6, 10, 16, 40].map((d) => steerFor(d));
  steps.reduce((a, b) => (assert.ok(b > a), b)); assert.equal(steps.at(-1), 1);
  assert.equal(steerFor(-10), -steerFor(10)); assert.ok(steerFor(10, 90) > steerFor(10, 10));
});
const phone = (ask) => { const ls = {}; return { DeviceOrientationEvent: ask ? { requestPermission: ask } : class {}, screen: { orientation: { angle: 90 } },
  addEventListener: (n, f) => { ls[n] = f; }, removeEventListener: (n) => { delete ls[n]; }, tell: (beta, gamma) => ls.deviceorientation?.({ beta, gamma }) }; };
test('the sensor: shaking is smoothed out, a real turn is quick, and straight ahead can be set', async () => {
  const win = phone(), tilt = new Tilt({ win }); await tilt.start();
  assert.equal(tilt.state, 'waiting'); assert.equal(tilt.read(50, 0), 0);
  win.tell(null, null); assert.equal(tilt.state, 'waiting'); win.tell(0, -60); assert.equal(tilt.on, true);
  let most = 0; for (let t = 0; t < 2000; t += 16) { win.tell(t % 32 ? 1.8 : -1.8, -60); most = Math.max(most, Math.abs(tilt.read(50, t))); }
  assert.ok(most < 0.01);
  win.tell(-20, -60); let t = 2000; while (tilt.read(50, t) < 0.6) t += 16; assert.ok(t < 2110, `${t - 2000} ms`);
  for (; t < 3000; t += 16) tilt.read(50, t);
  near(tilt.calibrate(), 20, 0.2); assert.equal(tilt.read(50, t), 0);
  tilt.stop(); assert.equal(tilt.state, 'off');
});
test('iPhone permission: yes, no, and not asked from a tap', async () => {
  let tilt = new Tilt({ win: phone(async () => 'granted') }); await tilt.start(); assert.equal(tilt.state, 'waiting'); tilt.stop();
  tilt = new Tilt({ win: phone(async () => 'denied') }); await tilt.start(); assert.equal(tilt.state, 'denied');
  tilt = new Tilt({ win: phone(async () => { throw new Error('NotAllowedError'); }) }); await tilt.start(); assert.equal(tilt.state, 'tap');
  tilt = new Tilt({ win: {} }); await tilt.start(); assert.equal(tilt.state, 'missing');
  const drive = new TouchDrive(tilt); drive.options.steering = 'tilt'; assert.equal(drive.tilting, false); // back to buttons
  assert.equal(drive.read({ throttle: 1, brake: 0, steer: 1, drift: false }, 0).device, 'touch');
});
test('automatic gas: waits for green, no early spin, the brake wins, a held Drift only drifts when pressed again', () => {
  const d = new TouchDrive(); d.options.autoGas = true;
  const raw = (o) => ({ throttle: 0, brake: 0, steer: 0, drift: false, ...o });
  assert.equal(d.read(raw(), 0).throttle, 0);
  let r = d.read(raw({ throttle: 1, drift: true }), 16); assert.equal(r.throttle, 1); assert.equal(r.drift, false);
  d.racing = true; assert.equal(d.read(raw({ throttle: 1, drift: true }), 32).drift, false);
  assert.equal(d.read(raw(), 48).throttle, 1); assert.equal(d.read(raw({ throttle: 1, drift: true }), 64).drift, true);
  assert.equal(d.read(raw({ brake: 1 }), 80).throttle, 0);
});
test('buttons fit on every phone, also at their biggest', () => {
  for (const [w, h] of [[480, 270], [568, 320], [640, 360], [667, 331], [740, 300], [844, 390], [932, 430], [1024, 768], [390, 844], [320, 568]]) for (const size of [75, 100, 135]) {
    const u = buttonUnit(w, h, size); assert.ok(u >= 38);
    if (w > h) { assert.ok(u * 2.32 + 70 <= h, `${w}x${h} ${size}: too high`); assert.ok(u * 4.4 + 180 <= w, `${w}x${h} ${size}: too wide`); }
    else assert.ok(u * 4.4 + 30 <= w, `${w}x${h}`);
  }
});
test('even pictures on every screen: 60 stays 60, 90 stays 90, 120 becomes 60', () => {
  for (const [hz, every] of [[60, 1], [90, 1], [120, 2], [144, 2]]) {
    const p = new Pacer(); let drawn = 0; for (let i = 0; i < 300; i++) if (p.due(i * 1000 / hz, 'race') && i >= 150) drawn++;
    assert.equal(p.every('race'), every, `${hz} Hz`); assert.equal(drawn, 150 / every); assert.equal(p.every('race', false), 1);
  }
});
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const drive = (g, ms, seconds, work = 5) => { for (let t = 0; t < seconds * 1000; t += ms) g.frame(ms, work); };
test('a warm phone gets less sharp first, then lighter, and sharper again when it has cooled down', () => {
  const g = new Graphics({ mobile: true, weak: true, storage: store() }); g.startPhone('medium'); assert.equal(g.level, 'medium');
  drive(g, 22, 3); assert.equal(g.level, 'medium'); assert.ok(g.scale < 1);
  drive(g, 22, 4); assert.equal(g.level, 'low');
  const rows = g.now.rows; drive(g, 16.7, 30); assert.ok(g.now.rows > rows); assert.equal(g.level, 'low');
});
test('a phone that has it easy gets a better level next race, but not one that was too much before', () => {
  const storage = store(), g = new Graphics({ mobile: true, weak: true, storage });
  assert.equal(g.promote(), false); drive(g, 16.7, PHONE.climb + 3); assert.equal(g.promote(), true); assert.equal(g.level, 'medium');
  drive(g, 24, 7); assert.equal(g.level, 'low'); drive(g, 16.7, 400); assert.equal(g.scale, 1); assert.equal(g.promote(), false);
});
test('battery saver (30 pictures a second whatever we do) does not make the game ugly', () => {
  const g = new Graphics({ mobile: true, weak: true, storage: store() }); drive(g, 33.3, 40, 6);
  assert.equal(g.level, 'low'); assert.equal(g.scale, 1);
  const slow = new Graphics({ mobile: true, weak: true, storage: store() }); drive(slow, 33.3, 40, 28); assert.equal(slow.level, 'lowest'); // busy the whole time: really too slow
});
test('phones start where their chip belongs', () => {
  assert.equal(phoneLevel('Apple GPU'), 'medium'); assert.equal(phoneLevel('ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)'), 'medium');
  assert.equal(phoneLevel('Adreno (TM) 506'), 'lowest'); assert.equal(phoneLevel('Mali-G57 MC2'), 'low'); assert.equal(phoneLevel('Mali-G715'), 'medium'); assert.equal(phoneLevel('Adreno (TM) 740', 2), 'lowest');
});
