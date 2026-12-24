import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DRIVERS } from '../js/roster.js';
import { Acting, PARTS } from '../js/acting.js';
import { FILES, onInk } from '../js/club-files.js';
import { icon } from '../js/icons.js';

const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };

test('every driver has a club file, a sticker, habits of their own and a colour you can read on', () => {
  for (const { id } of DRIVERS) {
    assert.ok(FILES[id] && PARTS[id], `${id} has no file or no habits`);
    assert.ok(existsSync(new URL(`../models/portraits/face-${id}.webp`, import.meta.url)), `${id} has no sticker`);
    assert.ok(contrast(FILES[id].ink, onInk(FILES[id].ink)) >= 3, `text on ${id}'s colour is hard to read`);
    assert.ok(PARTS[id].habits.length >= 2);
  }
  assert.equal(new Set(DRIVERS.map((d) => FILES[d.id].number)).size, DRIVERS.length, 'two drivers share a number');
});
test('everybody keeps moving within reason, without jumps, and gives the wheel back', () => {
  for (const { id } of DRIVERS) {
    let seed = 7; const acting = new Acting(id, () => (seed = seed * 16807 % 2147483647) / 2147483647), seen = new Set();
    acting.hello();
    for (let i = 0, before = null; i < 60 * 90; i++) {
      const now = acting.update(1 / 60, Math.sin(i / 200));
      for (const k of ['roll', 'pitch', 'yaw', 'headRoll', 'headPitch', 'slide', 'lift']) {
        assert.ok(Number.isFinite(now[k]) && Math.abs(now[k]) < 1.2, `${id} ${k} ${now[k]}`);
        if (before) assert.ok(Math.abs(now[k] - before[k]) < .2, `${id} jumps: ${k}`);
      }
      before = { ...now }; seen.add(acting.lastHabit);
    }
    assert.ok(seen.size > PARTS[id].habits.length, `${id} never does some of the habits`);
    const calm = new Acting(id, () => .5); calm.hello();
    for (let i = 0; i < 120; i++) calm.update(1 / 60, 0, true);
    assert.deepEqual(calm.now.hands, {}, `${id} waves with reduced motion on`);
  }
});
test('every icon the page asks for exists', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const [, name] of page.matchAll(/data-icon="([^"]+)"/g)) assert.match(icon(name), /<svg/, name);
});
