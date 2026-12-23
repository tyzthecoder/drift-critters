// How long does every way round really take? Real karts, real physics, no shortcuts in the maths.
//   node tools/route-lab.mjs                 every map, a table on the screen
//   node tools/route-lab.mjs autumn coral    just these
//   node tools/route-lab.mjs --write         also saves it to design/route-times.md
// Each driver goes round alone, once down the main road and once down every route. Timed from 40 metres before a route leaves
// the main road to 40 metres after it is back. Minus = the route is quicker.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const pen = new Proxy({}, { get: (_, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
const { Track } = await import('../js/track.js');
const { TRACKS } = await import('../js/tracks.js');
const { Race } = await import('../js/race.js');
const { DRIVERS, VEHICLES, DIFFICULTIES, combine } = await import('../js/roster.js');

export const RIDERS = [ // who, in what: one for every way of driving
  ['all-round', 'cat', 'kart'], ['top speed', 'sloth', 'rally'], ['drift', 'skeleton', 'roadster'], ['launch', 'toucan', 'truck'],
].map(([style, d, v]) => ({ style, stats: combine(DRIVERS.find((x) => x.id === d), VEHICLES.find((x) => x.id === v)) }));
const level = (id) => DIFFICULTIES.find((l) => l.id === id);

const dice = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// drives `laps` laps with one way chosen every time. Gives the seconds between two places on each lap, and how often it was put back
export function drive(track, { stats, skill = 'normal', way = null, from, to, laps = 2, seed = 1 }) {
  const real = Math.random; Math.random = dice(seed + 77);
  try {
    const race = new Race(track, [{ stats }], { ...level(skill), mistakes: 0 }, dice(seed)), racer = race.racers[0], times = [];
    racer.bot.force = way; racer.bot.plan(true);
    race.lapLimit = laps + 1; race.time = 0;
    let started = null, on = 0, seen = 0, rescues = 0;
    const L = track.length;
    for (let n = 0; n < 60 * 400 && times.length < laps; n++) {
      const before = racer.progress;
      race.step({ throttle: 0, brake: 0, steer: 0, drift: false }, 1 / 60);
      for (const e of race.events.splice(0)) if (e.type === 'respawn') rescues++;
      const lap = times.length, a = from + lap * L, b = to + lap * L;
      if (started === null && before < a && racer.progress >= a) started = race.time;
      if (started !== null && racer.progress >= b) { times.push(race.time - started); started = null; }
      if (started !== null) { seen++; if (way && track.locate(racer.car.position.x, racer.car.position.z, racer.progress)?.ribbon === way) on++; }
      racer.car.events.length = 0;
    }
    return { times, rescues, share: seen ? on / seen : 0 };
  } finally { Math.random = real; }
}

// the time in the middle: one unlucky lap into a mummy doesn't count
const middle = (list) => { const l = [...list].sort((x, y) => x - y), n = l.length; return (l[(n - 1) >> 1] + l[n >> 1]) / 2; };

export function measure(track, cut, { skills = ['easy', 'normal', 'hard'], riders = RIDERS, seeds = [31, 62, 93] } = {}) {
  const from = Math.max(2, cut.from - 40), to = Math.min(track.length * 2 - 2, cut.from + cut.span + 40), rows = [];
  for (const skill of skills) for (const { style, stats } of riders) {
    const a = [], b = []; let put = 0, share = 0;
    for (const seed of seeds) {
      const one = drive(track, { stats, skill, from, to, seed }), two = drive(track, { stats, skill, way: cut, from, to, seed });
      a.push(...one.times); b.push(...two.times); put += two.rescues; share += two.share / seeds.length;
    }
    rows.push({ skill, style, main: middle(a), route: middle(b), diff: middle(b) - middle(a), put, share });
  }
  return rows;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const only = process.argv.slice(2).filter((x) => !x.startsWith('--')), out = [];
  out.push('| Map | Route | Road / route | Main, s | Easy | Normal | Hard | By style: ' + RIDERS.map((r) => r.style).join(', ') + ' | Put back |', '|---|---|---|---|---|---|---|---|---|');
  if (only.length !== 1 || !process.argv.includes('--rows')) console.log(out.join('\n'));
  for (const plan of TRACKS.filter((t) => !only.length || only.includes(t.id))) {
    const track = new Track(plan);
    for (const cut of track.cuts) {
      const rows = measure(track, cut), avg = (f, what = 'diff') => { const l = rows.filter(f); return l.reduce((s, r) => s + r[what], 0) / l.length; }, s = (x) => (x > 0 ? '+' : '') + x.toFixed(1);
      const line = `| ${plan.id} | ${cut.plan.name ?? track.cuts.indexOf(cut) + 1} | ${cut.span.toFixed(0)} / ${cut.length.toFixed(0)} m | ${avg(() => true, 'main').toFixed(1)} | ${['easy', 'normal', 'hard'].map((k) => s(avg((r) => r.skill === k))).join(' | ')} | ${RIDERS.map((r) => s(avg((x) => x.style === r.style && x.skill !== 'easy'))).join(' ')} | ${rows.reduce((n, r) => n + r.put, 0)} |${avg(() => true, 'share') < 0.3 ? ' MISSED' : ''}`;
      out.push(line); console.log(line);
    }
  }
  if (process.argv.includes('--write')) {
    writeFileSync(new URL('../design/route-times.md', import.meta.url), `# How long every route takes\n\nMade by \`node tools/route-lab.mjs --write\`: ${RIDERS.length} kinds of kart at 3 levels, alone on the road, 6 laps each way, the middle time.\nSeconds compared with the main road, from 40 m before the fork to 40 m after the routes meet. Minus = the route is quicker.\n\n${out.join('\n')}\n`);
  }
}
