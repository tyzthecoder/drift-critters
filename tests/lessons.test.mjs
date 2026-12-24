// What new players are told, and when it stops
import test from 'node:test';
import assert from 'node:assert/strict';
import { ENOUGH, keysFor, teaches, trickLesson } from '../js/lessons.js';
import { TUNING } from '../js/car.js';
import { readFileSync } from 'node:fs';

test('the rocket start is a secret: neither the countdown nor a tip tells you how', () => {
  for (const file of ['lessons.js', 'ui.js']) assert.doesNotMatch(readFileSync(new URL('../js/' + file, import.meta.url), 'utf8'), /as the 2 shows|wait for the 2/i);
});
test('the right button for what you are holding', () => {
  assert.deepEqual(['keyboard', 'gamepad', 'touch', 'tilt', 'something else'].map((c) => keysFor(c).drift), ['Space', 'RB', 'Drift', 'Drift', 'Space']);
});
test('it stops once you can do it, were told often enough or have raced a lot', () => {
  assert.ok(teaches('trick', {}) && teaches('trick', { done: 1, told: 2, races: 3 }));
  for (const what of ['trick']) for (const k of ['done', 'told']) assert.ok(!teaches(what, { [k]: ENOUGH[what][k] }));
  assert.ok(!teaches('trick', { races: ENOUGH.races }));
});
test('tricks: before the ramp, in the air, after landing, and never for a hop', () => {
  const track = { ramps: [{ from: 100 }], gap: (a, b) => b - a }, keys = keysFor('gamepad'), car = { grounded: true, speed: 30, airTime: 0 }, says = (more, progress = 0, landed) => trickLesson({ car: { ...car, ...more }, progress, on: null }, track, keys, landed);
  assert.equal(says({}), null); assert.match(says({}, 50).words, /Ramp ahead/); assert.equal(says({}, 50).key, 'RB'); assert.equal(says({}, 120), null);
  assert.equal(says({ grounded: false, airTime: 0.2 }).mood, 'now'); assert.equal(says({ grounded: false, airTime: 0.2, hopped: true }), null);
  assert.match(says({ grounded: false, trick: {} }).words, /land it/); assert.match(says({}, 0, 0.5).words, /boost/); assert.equal(says({ speed: TUNING.driftMinSpeed - 1 }, 80), null);
});
test('the page has the card, and it is hidden until there is something to say', () => assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /id="lesson"[^>]*hidden/));
