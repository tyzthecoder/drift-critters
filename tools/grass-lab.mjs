// Does cutting across the grass pay? Every straight line from one piece of road to a later one, driven with the real physics, against
// a hard opponent alone who stays on the road between the same two places.
//   node tools/grass-lab.mjs [maps...] [--set '{"sinkFor":0.9}']      (needs three, see NOTES.md)
// Seconds won at each place, best first. Lines through a wall, over a gap or that the race doesn't count are left out.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const pen = new Proxy({}, { get: (_, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
const { Track } = await import('../js/track.js'), { TRACKS } = await import('../js/tracks.js'), { Race } = await import('../js/race.js');
const { DIFFICULTIES } = await import('../js/roster.js'), stamp = readFileSync(new URL('../js/race.js', import.meta.url), 'utf8').match(/\?v=[\w-]+/)[0];
const { TUNING } = await import(`../js/car.js${stamp}`); // the very same numbers the race uses
const DT = 1 / 60, IDLE = { throttle: 0, brake: 0, steer: 0, drift: false }, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const dice = (seed) => () => (seed = seed * 16807 % 2147483647) / 2147483647, alone = { ...DIFFICULTIES[2], mistakes: 0, shortcut: 0 };
const step = (race, input = IDLE) => { race.step(input, DT); race.racers[0].car.events.length = 0; const back = race.events.some((e) => e.type === 'respawn'); race.events.length = 0; return !back; };

export function cuts(id, { every = 12, boost = 0 } = {}) {
  const track = new Track(TRACKS.find((t) => t.id === id), { shortcuts: false }), L = track.length, S = [];
  { // the second lap of somebody who stays on the road: when, and how fast, at every metre
    const race = new Race(track, [{}], alone, dice(5)), r = race.racers[0]; race.time = 0; race.lapLimit = 9;
    while (r.progress < 2 * L + 260 && race.time < 400) { step(race); const m = Math.floor(r.progress - L); if (m >= 0 && !S[m]) S[m] = { t: race.time, v: r.car.speed, x: r.car.position.x, y: r.car.position.y, z: r.car.position.z }; }
    for (let m = 1; m < S.length; m++) S[m] ??= S[m - 1];
  }
  const at = (from, heading) => { // somebody who is there right now, on lap two
    const race = new Race(track, [{ player: true }], alone, dice(5)), you = race.player, { car } = you, { x, y, z, v } = S[from];
    race.time = 10; race.lapLimit = 9; you.laps = [0]; you.progress = L + from; you.checkpoint = Math.floor(you.progress / (L / track.checkpoints));
    car.placeAt({ x, y, z }, heading); car.velocity.set(Math.sin(heading) * v, 0, Math.cos(heading) * v);
    if (boost) car.boost(TUNING.boostSpeed[boost - 1], TUNING.boostTime[boost - 1], boost);
    return race;
  };
  const found = [];
  for (let from = 0; from < L; from += every) {
    const road = []; if (boost) { // the same boost, used on the road
      const race = at(from, track.main.sample(from).heading), you = race.player; you.autopilot = true;
      while (you.progress < L + from + 242 && race.time < 40) { step(race); const m = Math.floor(you.progress - L - from); if (m >= 0) road[m] ??= race.time - 10; }
      for (let m = 1; m < 242; m++) road[m] ??= road[m - 1];
    }
    for (let ahead = 40; ahead <= 200; ahead += 20) {
    const a = S[from], b = S[from + ahead], far = Math.hypot(b.x - a.x, b.z - a.z);
    if (far > ahead * 0.8 || far < 12 || Math.abs(a.y - b.y) > 4) continue;
    const race = at(from, Math.atan2(b.x - a.x, b.z - a.z)), you = race.player, { car } = you;
    const goal = L + from + ahead + 40, plain = S[from + ahead + 40].t - a.t, most = Math.min(plain, road[ahead + 40] ?? plain); let there = false, grass = 0, ok = true;
    while (ok && you.progress < goal && race.time - 10 < most + 0.5) {
      const dx = b.x - car.position.x, dz = b.z - car.position.z;
      if (!there && (Math.hypot(dx, dz) < 9 || dx * Math.sin(car.heading) + dz * Math.cos(car.heading) < 0)) { there = true; you.autopilot = true; }
      if (car.offShare > 0.5) grass += DT;
      ok = step(race, { throttle: 1, brake: 0, steer: clamp(wrap(Math.atan2(dx, dz) - car.heading) * 3, -1, 1), drift: false });
    }
    if (ok && you.progress >= goal && grass > 0.2) found.push({ from, ahead, won: most - (race.time - 10), grass });
    }
  }
  const best = []; // one for every place: the same corner cut a metre later is not another one
  for (const c of found.sort((x, y) => y.won - x.won)) if (!best.some((o) => Math.abs(o.from + o.ahead / 2 - c.from - c.ahead / 2) < 60)) best.push(c);
  return best;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), at = args.indexOf('--set');
  if (at >= 0) { const { sunk, ...rest } = JSON.parse(args.splice(at, 2)[1]); Object.assign(TUNING, rest); Object.assign(TUNING.sunk, sunk); }
  for (const { id } of TRACKS.filter((t) => !args.length || args.includes(t.id))) for (const boost of [0, 3]) {
    const best = cuts(id, { boost });
    console.log(`${id.padEnd(10)} ${boost ? 'purple boost' : 'no boost    '} ${best.filter((c) => c.won > 0).reduce((n, c) => n + c.won, 0).toFixed(2).padStart(5)} s a lap  ${best.slice(0, 3).map((c) => `${c.won.toFixed(2)} s at ${c.from}+${c.ahead} (${c.grass.toFixed(1)} s off)`).join(', ')}`);
  }
}
