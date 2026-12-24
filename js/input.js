import { touchState, isTouchDevice, bindTouchControls } from './touch-input.js?v=20270104-records';
import { TouchDrive } from './touch-drive.js?v=20270104-records';
import { Tilt } from './tilt.js?v=20270104-records';
const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  drift: ['ShiftLeft', 'ShiftRight', 'Space'],
  lookBack: ['KeyC'],
  special: ['KeyE'], // your driver's own trick, off a jump
};
const ACTIONS = { KeyR: 'reset', Escape: 'pause', KeyP: 'pixels', KeyV: 'camera', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
// Consoles may send pointer clicks until their browser hands the controller to the game.
// Prefer actual input over device guesses; a desktop with a controller works the same way.
// A stick never rests exactly in the middle: a small dead zone, then a gentle start so tiny corrections are easy, and all of it at the end.
const DEAD = 0.1, FINE = 1.25;
export const stick = (x) => (Math.abs(x) <= DEAD ? 0 : Math.sign(x) * Math.min(1, (Math.abs(x) - DEAD) / (0.97 - DEAD)) ** FINE);
export const isConsole = (ua = '') => /Xbox|PlayStation|Nintendo/i.test(ua);
export function controlState(consoleDevice, touchDevice = false) {
  const fallback = consoleDevice ? 'gamepad' : touchDevice ? 'touch' : 'keyboard';
  let mode = fallback;
  let ready = !consoleDevice;
  return {
    get mode() { return mode; },
    get ready() { return ready; },
    use(device) { mode = device; ready = true; },
    disconnect() { if (mode === 'gamepad') { ready = !consoleDevice; mode = fallback; } },
  };
}
const PAD_ACTIONS = { 0: 'accept', 1: 'back', 3: 'reset', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' }; // A, B, Y, Start, d-pad
export const CAMERA_HOLD = 450; // milliseconds the right stick is held in for another camera: in a hard corner it is pressed by accident all the time, and the view jumped
const part = (v, least) => (Number.isFinite(v) ? Math.max(least, Math.min(1, v)) : 0); // some browsers give odd numbers just after a controller connects

// onAction(name) is called once per press: the actions above.
// inMenu() tells whether the keys belong to the menu right now, then Space presses buttons as usual.
export function listen(onAction, inMenu, touchRoot = null) {
  const held = new Set(), tapped = new Set(); // tapped: went down since the last look, so a tap shorter than one slow picture still counts
  const consoleDevice = isConsole(navigator.userAgent);
  const touchDevice = !consoleDevice && isTouchDevice(navigator.userAgent,navigator.maxTouchPoints ?? 0,
    globalThis.matchMedia?.('(pointer: coarse)')?.matches ?? false);
  const controls = controlState(consoleDevice,touchDevice);
  const touch = touchState();
  const tilt = new Tilt(), drive = new TouchDrive(tilt);
  const touchUI = bindTouchControls(touchRoot,touch,()=>controls.use('touch'),onAction,globalThis.document,(what)=>readInput.onPress?.(what));
  let touchEnabled=false;
  // Menu taps on a touch-capable hybrid select touch controls before a race.
  addEventListener('pointerdown',e=>{if(!consoleDevice && e.pointerType==='touch')controls.use('touch');});
  let padBlocked = false, padIndex = null;
  addEventListener('gamepadconnected', () => { padBlocked = false; });
  addEventListener('focus', () => { padBlocked = false; });
  addEventListener('keydown', (e) => {
    if (e.target?.matches?.('input, textarea, select')) { // typing, or moving a slider: only Escape is for us, and up and down go on to the next one (not in a list: there they choose)
      if (!(e.code === 'Escape' || (e.target.matches('input') && (e.code === 'ArrowUp' || e.code === 'ArrowDown')))) return;
      e.preventDefault();
      if (!e.repeat) onAction(ACTIONS[e.code]);
      return;
    }
    if (e.code.startsWith('Arrow') || (e.code === 'Space' && !inMenu())) e.preventDefault();
    // Pointer-generated clicks on a console don't establish that driving input works.
    const keyboardInput = Object.values(KEYS).some((keys) => keys.includes(e.code)) || ACTIONS[e.code] || e.code === 'Enter';
    // Console browser navigation may synthesize arrows/Enter; a letter key proves a keyboard is present.
    if (keyboardInput && (!consoleDevice || /^Key[A-Z]$/.test(e.code))) { controls.use('keyboard'); touchUI.clear(); }
    held.add(e.code); tapped.add(e.code);
    // a console may send arrow keys as well for the d-pad we already read ourselves: that moved two cards at a time
    if (consoleDevice && controls.mode === 'gamepad' && controls.ready && e.code.startsWith('Arrow')) return;
    if (!e.repeat && ACTIONS[e.code]) onAction(ACTIONS[e.code]);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => { held.clear(); tapped.clear(); touchUI.clear(); });
  globalThis.document?.addEventListener?.('visibilitychange',()=>{if(document.hidden){held.clear();tapped.clear();touchUI.clear();}});
  const wasDown = {};
  const press = (key, down, action) => {
    if (down && !wasDown[key]) onAction(action);
    wasDown[key] = down;
  };
  let cameraSince = null; // since when the right stick is held in, Infinity once it has counted
  function readInput(now = performance.now()) {
    const on = (name) => (KEYS[name].some((code) => held.has(code) || tapped.has(code)) ? 1 : 0);
    const input = { device: 'keyboard', throttle: on('up'), brake: on('down'), steer: on('left') - on('right'), drift: on('drift') === 1, lookBack: on('lookBack') === 1,
      front: on('down') ? -1 : on('up'), special: on('special') === 1 }; // which way a trick goes
    tapped.clear();
    if(inMenu() && touch.active)touchUI.clear();
    let pad;
    if (!padBlocked) {
      try {
        const connected = Array.from(navigator.getGamepads?.() ?? []).filter((p) => p?.connected);
        const active = (p) => p.buttons.some((b) => b.value > 0.2 || b.pressed) || p.axes.some((a) => Math.abs(a) > 0.25);
        pad = connected.find((p) => p.index === padIndex && active(p)) ?? connected.find(active) ?? connected.find((p) => p.index === padIndex) ?? connected[0];
        if (pad && active(pad) && !touch.active) { controls.use('gamepad'); touchUI.clear(); }
      } catch { padBlocked = true; } // Browser denied/unavailable: keyboard must keep working.
    }
    if (padIndex !== (pad?.index ?? null)) {
      if (!pad) controls.disconnect();
      for (const key of Object.keys(wasDown)) delete wasDown[key];
      padIndex = pad?.index ?? null;
    }
    if(controls.mode==='touch')return touchEnabled && !inMenu() ? drive.read(touch.read(), now) : {throttle:0,brake:0,steer:0,drift:false,lookBack:false};
    if (!pad) return input;
    const x = part(pad.axes[0], -1), y = part(pad.axes[1], -1);
    if (controls.mode === 'gamepad') { input.device = 'gamepad'; input.front = Math.abs(y) > 0.45 ? -Math.sign(y) : 0; } // see assist.js: only a stick can be turned halfway
    if (stick(x)) { input.device = 'gamepad'; input.steer = -stick(x); }
    const b = (i) => part(pad.buttons[i]?.value, 0);
    input.throttle = Math.max(input.throttle, b(7), b(0));        // RT or A
    input.brake = Math.max(input.brake, b(6), b(1));              // LT or B
    input.drift ||= b(5) > 0.5 || b(4) > 0.5 || b(2) > 0.5;       // RB, LB or X
    input.special ||= b(2) > 0.5;                                 // X: also your driver's own trick
    input.lookBack ||= b(10) > 0.5; // click the left stick
    for (const [button, action] of Object.entries(PAD_ACTIONS)) press(button, pad.buttons[button]?.pressed ?? false, action);
    if (!pad.buttons[11]?.pressed || inMenu()) cameraSince = pad.buttons[11]?.pressed ? Infinity : null;
    else if (now - (cameraSince ??= now) >= CAMERA_HOLD) { cameraSince = Infinity; onAction('camera'); }
    if (inMenu()) {
      press('stick left', x < -0.6, 'left');
      press('stick right', x > 0.6, 'right');
      press('stick up', y < -0.6, 'up');
      press('stick down', y > 0.6, 'down');
      press('left shoulder', pad.buttons[4]?.pressed ?? false, 'viewleft'); // turns the kart in the clubhouse
      press('right shoulder', pad.buttons[5]?.pressed ?? false, 'viewright');
    } else {
      for (const key of ['stick left', 'stick right', 'stick up', 'stick down']) wasDown[key] = false;
    }
    return input;
  }
  readInput.setTouchEnabled=value=>{if(touchEnabled===!!value)return;touchEnabled=!!value;drive.reset();touchUI.setEnabled(touchEnabled);};
  readInput.clearTouch=()=>touchUI.clear();
  readInput.controls = controls;
  readInput.touchDevice = touchDevice;
  readInput.drive = drive; // touch-drive.js: sensitivity, automatic acceleration
  readInput.tilt = tilt;
  readInput.consoleDevice = consoleDevice;
  return readInput;
}

