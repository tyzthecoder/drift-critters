// Something nobody finds out alone: tricks in the air. Said at the moment you can do them, with the buttons you are holding,
// and no more once you have done it, have been told a few times, or have raced a lot. (The rocket start is a secret: nothing tells you.)
import { TUNING } from './car.js?v=20270104-records';
export const ENOUGH = { trick: { done: 3, told: 5 }, races: 12 };
const KEYS = {
  keyboard: { drift: 'Space', aim: 'an arrow key' }, gamepad: { drift: 'RB', aim: 'the left stick' },
  touch: { drift: 'Drift', aim: 'steering' }, tilt: { drift: 'Drift', aim: 'tilting' },
};
export const keysFor = (controls) => KEYS[controls] ?? KEYS.keyboard;

// is there still something to teach? done: how often it worked, told: in how many races it was shown
export const teaches = (what, { done = 0, told = 0, races = 0 }) => done < ENOUGH[what].done && told < ENOUGH[what].told && races < ENOUGH.races;

// Tricks: before a ramp, in the air, and once it is landed. landed: seconds since the last landed trick
export function trickLesson({ car, progress, on }, track, { drift, aim }, landed = Infinity) {
  if (landed < 2) return { id: 'trick', mood: 'good', words: 'Tricks give you a boost when you land. More tricks, more boost!' };
  if (car.carryLeft > 0 || car.spinLeft > 0) return null;
  if (car.trick) return { id: 'trick', mood: 'good', words: 'Now land it for a boost' };
  if (!car.grounded && !car.hopped && car.airTime > 0.1) return { id: 'trick', mood: 'now', words: `Trick! ${aim[0].toUpperCase()}${aim.slice(1)} +`, key: drift };
  if (!car.grounded || on || car.speed < TUNING.driftMinSpeed) return null;
  const ahead = Math.min(...track.ramps.map((r) => { const m = track.gap(progress, r.from); return m > 0 ? m : Infinity; }));
  return ahead < car.speed * 2.4 ? { id: 'trick', mood: 'wait', words: `Ramp ahead! In the air, use ${aim} and tap`, key: drift } : null;
}
