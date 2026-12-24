import test from 'node:test';
import assert from 'node:assert/strict';
import { listen, controlState, isConsole } from '../js/input.js';

function setup(ua, menu = true) {
  const listeners = new Map(), actions = [];
  let pads = [], denied = false;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
    userAgent: ua,
    getGamepads() { if (denied) throw new Error('Gamepad permission denied'); return pads; },
  } });
  globalThis.addEventListener = (name, callback) => {
    if (!listeners.has(name)) listeners.set(name, []);
    listeners.get(name).push(callback);
  };
  const emit = (name, data = {}) => listeners.get(name)?.forEach(fn => fn(data));
  const key = (code, name = 'keydown', target = null) => emit(name, { code, preventDefault() {}, target });
  const read = listen(action => actions.push(action), () => menu);
  const pad = (index = 0) => ({ index, connected: true, axes: [0, 0], buttons: Array.from({length: 16}, () => ({value: 0, pressed: false})) });
  const press = (p, i, value = 1) => Object.assign(p.buttons[i], {value, pressed: value > 0.5});
  return { read, actions, emit, key, pad, press, setPads: value => { pads = value; }, deny: value => { denied = value; } };
}

test('console identifiers and desktop default', () => {
  for (const ua of ['Mozilla Xbox One', 'PlayStation 5', 'Nintendo Switch']) assert(isConsole(ua));
  assert(!isConsole('Windows NT 10.0'));
  assert.equal(controlState(false).ready, true);
  assert.equal(controlState(true).ready, false);
});

test('console browsing navigation cannot make the race ready', () => {
  const s = setup('Xbox');
  s.key('ArrowUp'); s.key('Enter');
  s.read();
  assert.equal(s.read.controls.ready, false);
  assert.equal(s.read.controls.mode, 'gamepad');
  s.key('KeyW');
  assert.equal(s.read().throttle, 1);
  assert.equal(s.read.controls.ready, true);
  assert.equal(s.read.controls.mode, 'keyboard');
});

test('console waits for actual controller input; no separate selection', () => {
  const s = setup('Xbox');
  const p = s.pad();
  s.setPads([p]);
  s.read();
  assert.equal(s.read.controls.ready, false);
  s.press(p, 7);
  assert.equal(s.read().throttle, 1);
  assert.equal(s.read.controls.ready, true);
  assert.equal(s.read.controls.mode, 'gamepad');
});

test('PC switches automatically between driving inputs', () => {
  const s = setup('Windows');
  assert.equal(s.read.controls.ready, true);
  s.key('KeyW'); assert.equal(s.read().throttle, 1);
  s.key('KeyW', 'keyup');
  const p = s.pad(); s.setPads([null, p]); p.axes[0] = 1;
  assert.equal(s.read().steer, -1);
  assert.equal(s.read.controls.mode, 'gamepad');
  p.axes[0] = 0; s.key('KeyA');
  assert.equal(s.read().steer, 1);
  assert.equal(s.read.controls.mode, 'keyboard');
});

test('controller buttons remain edge-triggered and work after reconnect', () => {
  const s = setup('Xbox');
  const p = s.pad(); s.setPads([p]); s.press(p, 0);
  s.read(); s.read();
  assert.deepEqual(s.actions, ['accept']);
  s.setPads([]); s.read();
  assert.equal(s.read.controls.ready, false);
  s.setPads([p]); s.read();
  assert.deepEqual(s.actions, ['accept', 'accept']);
  assert.equal(s.read.controls.ready, true);
});

test('denied Gamepad API does not stop keyboard input; focus retries', () => {
  const s = setup('Windows');
  s.deny(true); s.key('KeyW');
  assert.equal(s.read().throttle, 1);
  s.key('KeyW', 'keyup');
  s.deny(false); const p = s.pad(); s.setPads([p]); s.press(p, 7);
  s.emit('focus');
  assert.equal(s.read().throttle, 1);
  assert.equal(s.read.controls.mode, 'gamepad');
});

test('active second controller takes over from idle first controller', () => {
  const s = setup('Windows');
  const p1 = s.pad(0), p2 = s.pad(1);
  s.setPads([p1, p2]); s.press(p2, 7);
  assert.equal(s.read().throttle, 1);
  assert.equal(s.read.controls.mode, 'gamepad');
});

test('typing a name drives nothing, but Escape still works, and up and down leave a slider', () => {
  const s = setup('Windows'), box = (kind) => ({ type: kind === 'range' ? 'range' : 'text', matches: (q) => q.split(', ').includes(kind === 'select' ? 'select' : 'input') });
  s.key('KeyW', 'keydown', box('text')); s.key('KeyR', 'keydown', box('text'));
  assert.equal(s.read().throttle, 0); assert.deepEqual(s.actions, []);
  s.key('ArrowDown', 'keydown', box('select')); assert.deepEqual(s.actions, []);
  s.key('Escape', 'keydown', box('text')); s.key('ArrowDown', 'keydown', box('range'));
  assert.equal(s.actions.length, 2); assert.ok(['back', 'pause'].includes(s.actions[0])); assert.equal(s.actions[1], 'down');
});
test('a tap that is over before the next slow picture still steers once, and is not stuck afterwards', () => {
  const s = setup('Windows NT 10.0', false);
  s.key('KeyA'); s.key('KeyA', 'keyup'); assert.equal(s.read().steer, 1); assert.equal(s.read().steer, 0);
  s.key('ShiftLeft'); s.emit('blur'); assert.equal(s.read().drift, false);
});
