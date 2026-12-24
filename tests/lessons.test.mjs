// What new players are told, and when it stops
import test from 'node:test';
import assert from 'node:assert/strict';
import { ENOUGH, keysFor, ROCKET, startLesson, teaches, trickLesson } from '../js/lessons.js';
import { Race } from '../js/race.js';
import { TUNING } from '../js/car.js';
import { readFileSync } from 'node:fs';

test('the hint says "now" exactly when a rocket start works', () => {
  for (let at = -3; at < 0; at += 0.01) {
    const { mood } = startLesson(at, undefined, keysFor('keyboard')), you = { revAt: at, car: { boost() { you.rocket = true; }, spinOut() { you.spun = true; } }, player: true };
    Race.prototype.launch.call({ racers: [you], stats: { rocketStarts: 0, hardHits: 0 }, events: [], random: () => 1, level: {} });
    assert.equal(mood === 'now', !!you.rocket, `at ${at.toFixed(2)}`); if (you.spun) assert.equal(startLesson(at + 0.1, at, keysFor('keyboard')).mood, 'bad');
    if (you.rocket) assert.equal(startLesson(-1, at, keysFor('keyboard')).mood, 'good');
  }
  assert.ok(ROCKET.spin < ROCKET.from);
});
test('the right button for what you are holding', () => {
  assert.deepEqual(['keyboard', 'gamepad', 'touch', 'tilt'].map((c) => [keysFor(c).gas, keysFor(c).drift]), [['W', 'Space'], ['RT', 'RB'], ['Gas', 'Drift'], ['Gas', 'Drift']]);
  assert.equal(keysFor('touch', true).gas, 'Drift', 'automatic gas'); assert.equal(keysFor('keyboard', true).gas, 'W'); assert.equal(keysFor('something else').gas, 'W');
});
test('it stops once you can do it, were told often enough or have raced a lot', () => {
  assert.ok(teaches('start', {}) && teaches('trick', { done: 1, told: 2, races: 3 }));
  for (const what of ['start', 'trick']) for (const k of ['done', 'told']) assert.ok(!teaches(what, { [k]: ENOUGH[what][k] }));
  assert.ok(!teaches('start', { races: ENOUGH.races }));
});
test('tricks: before the ramp, in the air, after landing, and never for a hop', () => {
  const track = { ramps: [{ from: 100 }], gap: (a, b) => b - a }, keys = keysFor('gamepad'), car = { grounded: true, speed: 30, airTime: 0 }, says = (more, progress = 0, landed) => trickLesson({ car: { ...car, ...more }, progress, on: null }, track, keys, landed);
  assert.equal(says({}), null); assert.match(says({}, 50).words, /Ramp ahead/); assert.equal(says({}, 50).key, 'RB'); assert.equal(says({}, 120), null);
  assert.equal(says({ grounded: false, airTime: 0.2 }).mood, 'now'); assert.equal(says({ grounded: false, airTime: 0.2, hopped: true }), null);
  assert.match(says({ grounded: false, trick: {} }).words, /land it/); assert.match(says({}, 0, 0.5).words, /boost/); assert.equal(says({ speed: TUNING.driftMinSpeed - 1 }, 80), null);
});
test('the page has the card, and it is hidden until there is something to say', () => assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /id="lesson"[^>]*hidden/));
