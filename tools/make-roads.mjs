// What the worldwide server has to know about every map: where the start line is and which places nobody can leave out.
// Run after changing a road, a route or the top speed:   node tools/make-roads.mjs     (needs three, see NOTES.md)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const pen = new Proxy({}, { get: (_, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
const { Track } = await import('../js/track.js'), { TRACKS } = await import('../js/tracks.js'), { TUNING } = await import('../js/car.js');
const GAP = 25, round = (n) => Math.round(n * 100) / 100;
export function roads() {
  const tracks = {};
  for (const plan of TRACKS) {
    const track = new Track(plan), { main } = track, first = main.samples[0], gates = [];
    for (let s = GAP; s < track.length - GAP / 2; s += GAP) { // where another route runs beside it, the main road can be left out
      if (track.cuts.some((c) => (s - c.from + track.length) % track.length < c.span)) continue;
      const p = main.sample(s); gates.push([Math.round(p.x) || 0, Math.round(p.z) || 0]);
    }
    tracks[plan.id] = { length: Math.round(track.length), edge: round(main.edge), start: [first.x, first.z, first.tx, first.tz].map((n) => Math.round(n * 1e4) / 1e4 || 0), gates };
  }
  return { topSpeed: TUNING.topSpeed, boost: Math.max(...TUNING.boostSpeed), tracks };
}
if (process.argv[1]?.endsWith('make-roads.mjs')) writeFileSync(fileURLToPath(new URL('../server/roads.json', import.meta.url)), JSON.stringify(roads()).replaceAll('"length"', '\n"length"') + '\n');
