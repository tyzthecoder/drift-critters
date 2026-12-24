// Two things nobody finds out alone: the rocket start and tricks in the air. Said at the moment you can do them, with the
// buttons you are holding, and no more once you have done it, have been told a few times, or have raced a lot.
import { TUNING } from './car.js?v=20261231-paper';
export const ROCKET = { from: -2.05, to: -1.35, spin: -2.4 }; // seconds before the start: press in here. Held from before `spin`: you spin
export const ENOUGH = { start: { done: 2, told: 4 }, trick: { done: 3, told: 5 }, races: 12 };
const KEYS = {
  keyboard: { gas: 'W', drift: 'Space', aim: 'an arrow key' }, gamepad: { gas: 'RT', drift: 'RB', aim: 'the left stick' },
  touch: { gas: 'Gas', drift: 'Drift', aim: 'steering' }, tilt: { gas: 'Gas', drift: 'Drift', aim: 'tilting' },
};
export const keysFor = (controls, autoGas = false) => { const k = KEYS[controls] ?? KEYS.keyboard; return autoGas && (controls === 'touch' || controls === 'tilt') ? { ...k, gas: k.drift } : k; }; // with automatic gas, Drift is the pedal before the start

// is there still something to teach? done: how often it worked, told: in how many races it was shown
export const teaches = (what, { done = 0, told = 0, races = 0 }) => done < ENOUGH[what].done && told < ENOUGH[what].told && races < ENOUGH.races;

// The rocket start, for the countdown. at: seconds until the start, below 0. revAt: when the gas went down, see Race.rev
export function startLesson(at, revAt, { gas }) {
  const good = revAt !== undefined && revAt >= ROCKET.from && revAt <= ROCKET.to;
  const [mood, words, key] = good ? ['good', 'Perfect! Keep holding'] : revAt !== undefined && revAt < ROCKET.from ? ['bad', at < -1.1 ? 'Too early! Let go, press on the 2' : 'Too early this time']
    : at < ROCKET.from ? ['wait', 'Rocket start: wait for the 2, then hold', gas] : at <= ROCKET.to ? ['now', 'Now! Hold', gas] : ['wait', 'Next time, hold it as the 2 shows', gas];
  return { id: 'start', mood, words, key, clock: Math.max(0, Math.min(1, 1 + at / 3)) };
}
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
