import { forget, keep } from './storage.js?v=20261229-worldwide';
// Remembers what went wrong, on this device only: nothing is sent anywhere. Settings > Copy crash report puts it on the clipboard,
// so a friend whose game broke can paste it in a message. No names, scores or anything typed in are kept.
const STORE = 'drift-critters-crashes', MOST = 25;
let about = () => ({}); // what the game is doing right now, set by main.js
const read = () => { try { const list = JSON.parse(localStorage.getItem(STORE)); return Array.isArray(list) ? list : []; } catch { return []; } };
let lastText = '', repeats = 0;

export function describe(f) { about = f; }
export function logCrash(kind, detail = '') {
  const text = `${kind}: ${detail?.stack ?? detail?.message ?? detail}`.slice(0, 700);
  if (text === lastText && ++repeats > 3) return; // the same thing every frame: three times is enough
  if (text !== lastText) { lastText = text; repeats = 0; }
  let now = {};
  try { now = about(); } catch { /* the game may not have started yet */ }
  const list = [...read(), { when: new Date().toISOString(), text, ...now }].slice(-MOST);
  keep(STORE, JSON.stringify(list));
  console.warn('Drift Critters:', text, now);
}
export function crashReport() {
  const list = read(), screen = `${innerWidth}x${innerHeight} at ${devicePixelRatio}`;
  return [`Drift Critters crash report`, navigator.userAgent, `screen ${screen}, ${navigator.hardwareConcurrency ?? '?'} cores, ${navigator.deviceMemory ?? '?'} GB`,
    ...(list.length ? list.map(({ when, text, ...rest }) => `\n${when}  ${text}\n  ${Object.entries(rest).map(([k, v]) => `${k}: ${v}`).join(', ')}`) : ['\nNothing has gone wrong so far.'])].join('\n');
}
export function watchErrors(onTrouble = () => {}) {
  addEventListener('error', (e) => { if (e.error || e.message) { logCrash('error', e.error ?? e.message); onTrouble(e.error); } });
  addEventListener('unhandledrejection', (e) => logCrash('promise', e.reason ?? 'unknown'));
}

// ---- a race that was cut off by a crash. Saved every few seconds while racing by yourself, thrown away when you finish or leave.
const RACE = 'drift-critters-unfinished', FRESH = 30 * 60 * 1000;
export function saveUnfinished(race) { if (race) keep(RACE, JSON.stringify({ ...race, at: Date.now() })); else forget(RACE); }
export function unfinished() {
  try {
    const race = JSON.parse(localStorage.getItem(RACE));
    return race && Date.now() - race.at < FRESH && typeof race.track === 'string' && Number.isFinite(race.progress) && race.time > 0 && race.time < 3600 && Array.isArray(race.laps) && race.laps.every((t) => t > 0 && t < 3600) ? race : null;
  } catch { return null; }
}
// puts a fresh race where the old one was: same lap, same time, same drift points, the others as far ahead or behind as they were
export function carryOn(race, saved) {
  const you = race.player, { track } = race, step = track.length / track.checkpoints;
  // the laps, the checkpoint and the place on the road have to agree: otherwise the next checkpoint counts as a lap, or one lap never does
  const taken = [], place = (racer, progress, laps) => {
    const from = laps.length * track.length, free = (p) => taken.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > 1.5);
    let s = race.safeSpot(Math.max(from, Math.min(progress, from + track.length - 5))), at;
    for (let k = 0; k < 9 && !at; k++) { // side by side, and a row further back when it's full
      if (k) s = race.safeSpot(s - 3);
      at = [0, -1.7, 1.7, -3.4, 3.4].map((d) => track.main.point(s, d, 0.4)).find(free);
    }
    taken.push(at ??= track.main.point(s, 0, 0.4));
    racer.progress = s; racer.laps = laps; racer.checkpoint = Math.max(laps.length * track.checkpoints, Math.floor(s / step));
    racer.car.placeAt(at, track.main.sample(s + 0.01).heading);
  };
  race.resumed = true; // up to two seconds are driven again, so it isn't a time for the records
  race.time = Math.max(0, saved.time);
  place(you, Math.min(saved.progress, race.lapLimit * track.length - 5), saved.laps.slice(0, race.lapLimit - 1));
  you.lapStart = Math.min(race.time, saved.lapStart ?? race.time);
  race.racers.filter((r) => r !== you).forEach((r, i) => {
    const progress = Math.min(race.lapLimit * track.length - 10, you.progress + (saved.gaps?.[i] ?? (i + 1) * -12)), laps = Math.floor(Math.max(0, progress) / track.length);
    place(r, progress, Array.from({ length: laps }, () => race.time / Math.max(1, laps)));
    r.lapStart = race.time;
  });
  Object.assign(race.stats, saved.stats ?? {});
  if (race.driftScore && saved.drift) Object.assign(race.driftScore, { score: saved.drift.score, lapBase: saved.drift.lapBase, laps: saved.drift.laps, bestChain: saved.drift.bestChain, frontier: you.progress });
  race.rank();
}
