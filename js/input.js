const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  drift: ['ShiftLeft', 'ShiftRight', 'Space'],
  lookBack: ['KeyC'],
};
const ACTIONS = { KeyR: 'reset', Escape: 'pause', KeyP: 'pixels', KeyV: 'camera', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const PAD_ACTIONS = { 0: 'accept', 1: 'back', 3: 'reset', 9: 'pause', 11: 'camera', 12: 'up', 13: 'down', 14: 'left', 15: 'right' }; // A, B, Y, Start, d-pad

// onAction(name) is called once per press: the actions above.
// inMenu() tells whether the keys belong to the menu right now, then Space presses buttons as usual.
export function listen(onAction, inMenu) {
  const held = new Set();
  addEventListener('keydown', (e) => {
    if (e.target?.matches?.('input, textarea, select')) return;
    if (e.code.startsWith('Arrow') || (e.code === 'Space' && !inMenu())) e.preventDefault();
    held.add(e.code);
    if (!e.repeat && ACTIONS[e.code]) onAction(ACTIONS[e.code]);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  const wasDown = {};
  const press = (key, down, action) => {
    if (down && !wasDown[key]) onAction(action);
    wasDown[key] = down;
  };
  return function readInput() {
    const on = (name) => (KEYS[name].some((code) => held.has(code)) ? 1 : 0);
    const input = { throttle: on('up'), brake: on('down'), steer: on('left') - on('right'), drift: on('drift') === 1, lookBack: on('lookBack') === 1 };
    const pad = Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.connected);
    if (!pad) return input;
    const [x, y] = pad.axes;
    if (Math.abs(x) > 0.15) input.steer = -Math.sign(x) * (Math.abs(x) - 0.15) / 0.85;
    const b = (i) => pad.buttons[i]?.value ?? 0;
    input.throttle = Math.max(input.throttle, b(7), b(0));        // RT or A
    input.brake = Math.max(input.brake, b(6), b(1));              // LT or B
    input.drift ||= b(5) > 0.5 || b(4) > 0.5 || b(2) > 0.5;       // RB, LB or X
    input.lookBack ||= b(10) > 0.5; // click the left stick
    for (const [button, action] of Object.entries(PAD_ACTIONS)) press(button, pad.buttons[button]?.pressed ?? false, action);
    if (inMenu()) {
      press('stick left', x < -0.6, 'left');
      press('stick right', x > 0.6, 'right');
      press('stick up', y < -0.6, 'up');
      press('stick down', y > 0.6, 'down');
    }
    return input;
  };
}

