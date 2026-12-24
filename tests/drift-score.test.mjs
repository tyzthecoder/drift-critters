import test from 'node:test';
import assert from 'node:assert/strict';
import { DriftScore, DRIFT_RULES } from '../js/drift-score.js';
const DT = 1 / 60, slide = { spinLeft: 0, carryLeft: 0, rough: 0, slip: 0.7, drifting: 1, grounded: true, airTime: 0, speed: 30 };
// drives on for so many seconds; rate: metres of progress per metre driven
const go = (score, seconds, car = {}, rate = 1) => { const c = { ...slide, ...car }; let at = score.at ?? 0; for (let i = 0; i < Math.round(seconds * 60); i++) { at += c.speed * DT * rate; score.step(c, at, DT); } score.at = at; };

test('a chain runs on over the line and counts for the lap it is banked in', () => {
  const score = new DriftScore();
  go(score, 4); const { multiplier, pending } = score;
  score.finishLap();
  assert.deepEqual([score.laps, score.multiplier, score.pending], [[0], multiplier, pending]);
  go(score, 1); assert.ok(score.multiplier >= multiplier && score.pending > pending);
  score.breakChain(); // lost in the second lap: no lap is ever worth less than nothing
  score.finishLap();
  go(score, 2); score.finishLap(true);
  assert.equal(score.pending, 0);
  assert.ok(score.score > 0 && score.laps.every((n) => n >= 0));
  assert.equal(score.laps.reduce((a, b) => a + b), score.score);
});
test('a jump keeps the chain, drift hops in a row do not', () => {
  const score = new DriftScore(), air = { grounded: false, drifting: 0, airTime: 0.6 };
  go(score, 2); go(score, 3, air);
  assert.ok(score.pending > 0 && !score.score);
  go(score, DRIFT_RULES.grace + 0.1, { drifting: 0 });
  assert.ok(!score.pending && score.score > 0, 'and it still ends when you just drive on');
  go(score, 2); const { score: before } = score;
  for (let i = 0; i < 12; i++) { go(score, 0.1, { drifting: 0, grounded: false, airTime: 0.1 }); go(score, 0.05, { drifting: 0 }); }
  assert.ok(score.score > before);
});
test('the inside of a corner earns as much as the outside, but skipping road does not', () => {
  const points = (rate) => { const score = new DriftScore(); go(score, 1, {}, rate); return score.pending; };
  assert.ok(Math.abs(points(1.6) / points(1) - 1.6) < 0.01);
  assert.ok(points(20) <= points(2) + 1e-6);
});
