// Is this a run that somebody can really have driven? The same questions for a fresh run and for an imported one.
// It looks at the recording: was every part of the road passed, in the right order, three times, and never faster than this very car can go.
// This keeps out made-up times and edited recordings; it can't prove that a person held the wheel.
import { decodeReplay, REPLAY_RATE } from '../js/replay.js';
import { combine, DRIVERS, VEHICLES } from '../js/roster.js';
import { cleanMods, fitUpgrades } from '../js/garage-economy.js';
import roads from './roads.json' with { type: 'json' };

export const VERSION = 'handling-8'; // the driving that new times are for: the same as VERSION in js/world-trials.js
// Still taken as well: somebody may have a game from before the update open. Those times go on that driving's own list, never on the new one.
// handling-7 never reached a player, so it has no list. handling-6 and handling-8 have the same top speed and strongest boost, so roads.json is right for both
export const TAKEN = [VERSION, 'handling-6'];
export const LAPS = 3;
export const LIMITS = {
  gate: 45,     // metres from a gate that still count as passing it, on top of half the road
  line: 14,     // metres before or behind the start line at the end of a lap, on top of 0.1 s of driving
  second: 1.15, // how much faster than flat out with the strongest boost anybody goes for a whole second: downhill, currents
  whole: 1,     // and over the whole race
};
const ids = (list) => new Set(list.map((x) => x.id)), drivers = ids(DRIVERS), vehicles = ids(VEHICLES);
const fail = (why) => { throw Object.assign(Error(why), { status: 400 }); };
export const knownTrack = (track) => typeof track === 'string' && Object.hasOwn(roads.tracks, track);
// the car: { track, driver, vehicle, mods }. Upgrades that don't exist or are too many are refused here, not quietly dropped
export function checkCar({ track, driver, vehicle, mods = [] }) {
  if (!knownTrack(track)) fail('Unknown track');
  if (!drivers.has(driver)) fail('Unknown driver');
  if (!vehicles.has(vehicle)) fail('Unknown vehicle');
  if (!Array.isArray(mods) || cleanMods(mods).length !== mods.length) fail('Invalid upgrades');
  return { track, driver, vehicle, mods };
}
export function flatOut({ driver, vehicle, mods }) { // metres per second, with the strongest boost there is
  const stats = combine(DRIVERS.find((d) => d.id === driver), fitUpgrades(VEHICLES.find((v) => v.id === vehicle), mods));
  return roads.topSpeed * stats.topSpeed + roads.boost;
}
// what the recording says, in numbers: also used to find out how wide the limits have to be
export function measureRun(car, { time, laps, replay, rescues }) {
  let frames;
  try { frames = decodeReplay(replay, time, rescues); } catch (e) { fail(e.message); }
  const road = roads.tracks[car.track], [x0, z0, tx, tz] = road.start, last = frames.length - 1;
  const moved = frames.map((f, i) => { const d = i ? Math.hypot(f[0] - frames[i - 1][0], f[2] - frames[i - 1][2]) : 0; return d > 13 ? 0 : d; }); // over 13 m is a rescue, decodeReplay counts those
  let second = 0, sum = 0, metres = 0;
  moved.forEach((d, i) => { metres += d; sum += d - (moved[i - REPLAY_RATE] ?? 0); second = Math.max(second, sum); });
  const lines = [], missed = []; let at = 0, end = 0;
  laps.forEach((lap, n) => {
    end += lap;
    const stop = n === laps.length - 1 ? last : Math.min(last, Math.round(end * REPLAY_RATE)), f = frames[stop], dx = f[0] - x0, dz = f[2] - z0;
    lines.push({ along: Math.abs(dx * tx + dz * tz) - f[8] / REPLAY_RATE, aside: Math.abs(dx * tz - dz * tx) - road.edge });
    let far = 0;
    for (const [x, z] of road.gates) { // the next gate has to come after the one before
      let best = Infinity, i = at;
      for (; i <= stop; i++) { const d = Math.hypot(frames[i][0] - x, frames[i][2] - z) - road.edge; best = Math.min(best, d); if (d <= LIMITS.gate) break; }
      far = Math.max(far, best); if (best > LIMITS.gate) break;
      at = i;
    }
    missed.push(far); at = stop;
  });
  return { second, average: metres / time, lines, missed, fastest: flatOut(car) };
}
export function checkRun(car, run) {
  const { time, laps, rescues } = run;
  if (!Number.isFinite(time) || !Array.isArray(laps) || laps.length !== LAPS || laps.some((t) => !Number.isFinite(t) || t <= 0) ||
      Math.abs(laps.reduce((a, b) => a + b, 0) - time) > 0.02) fail('Invalid lap times');
  if (!Number.isInteger(rescues) || rescues < 0) fail('Invalid rescues');
  const m = measureRun(car, run);
  if (m.second > m.fastest * LIMITS.second || m.average > m.fastest * LIMITS.whole) fail('Faster than this car can go');
  if (m.missed.some((far) => far > LIMITS.gate)) fail('Part of the road was left out');
  if (m.lines.some((l) => l.along > LIMITS.line || l.aside > LIMITS.gate)) fail('Lap times and recording disagree');
}
