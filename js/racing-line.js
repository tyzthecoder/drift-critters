import { TUNING } from './car.js?v=20261223-animals';

// The line a good driver takes round a road, and how fast each piece of it can be driven. Worked out once per road, from its
// shape alone: start in the middle and keep straightening until it can't get any straighter inside the edges.
export const LINE = {
  edge: 2.65,     // metres it stays away from the edge of the road
  brakes: 24,    // metres a second squared a good driver counts on when braking
  gentle: 0.46,  // 1 = the gentlest bends, 0 = the shortest way
  grip: 0.9,     // share of what the wheel can do that a corner is planned with
};
const lines = new WeakMap();

// the fastest a kart can go round a bend of this radius: the wheel turns it less quickly the faster it goes
export function cornerSpeed(radius, T = TUNING) {
  return LINE.grip * T.steerSlow * radius / (1 + LINE.grip * (T.steerSlow - T.steerFast) * radius / T.topSpeed);
}

// gives { step, d: metres left of the middle, curve: 1/radius with a sign, v: metres a second }, one number for every piece of road
export function racingLine(ribbon) {
  if (lines.has(ribbon) && lines.get(ribbon).key === ribbon.lineKey) return lines.get(ribbon);
  const { samples, closed } = ribbon, n = closed ? samples.length : samples.length, room = Math.max(0.2, ribbon.half - LINE.edge);
  const x = new Float64Array(n), z = new Float64Array(n), at = (i) => (closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i)));
  for (let i = 0; i < n; i++) { x[i] = samples[i].x; z[i] = samples[i].z; }
  for (let reach = 6; reach >= 1; reach = Math.floor(reach / 2)) for (let k = 0; k < 160; k++) for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
    const a = at(i - reach), b = at(i + reach), a2 = at(i - 2 * reach), b2 = at(i + 2 * reach);
    // halfway between "the shortest way" and "the gentlest bend"
    const sx = (x[a] + x[b]) / 2, sz = (z[a] + z[b]) / 2, gx = (4 * (x[a] + x[b]) - x[a2] - x[b2]) / 6, gz = (4 * (z[a] + z[b]) - z[a2] - z[b2]) / 6;
    const p = samples[i], wantX = x[i] + (sx + (gx - sx) * LINE.gentle - x[i]) * 0.6, wantZ = z[i] + (sz + (gz - sz) * LINE.gentle - z[i]) * 0.6;
    const d = Math.max(-room, Math.min(room, (wantX - p.x) * p.lx + (wantZ - p.z) * p.lz)); // only ever sideways
    x[i] = p.x + p.lx * d; z[i] = p.z + p.lz * d;
  }
  const d = new Float32Array(n), curve = new Float32Array(n), v = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = samples[i], a = at(i - 3), b = at(i + 3);
    d[i] = (x[i] - p.x) * p.lx + (z[i] - p.z) * p.lz;
    const ax = x[i] - x[a], az = z[i] - z[a], bx = x[b] - x[i], bz = z[b] - z[i], cx = x[b] - x[a], cz = z[b] - z[a];
    const area = ax * bz - az * bx, size = Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(cx, cz);
    curve[i] = size > 1e-6 ? -2 * area / size : 0; // + = left, like the road's own
    v[i] = cornerSpeed(1 / Math.max(1e-4, Math.abs(curve[i])));
  }
  for (let round = 0; round < 2; round++) for (let i = n - 1; i >= 0; i--) { // brake in time for what comes next
    const next = at(i + 1);
    if (next !== i) v[i] = Math.min(v[i], Math.sqrt(v[next] ** 2 + 2 * LINE.brakes * ribbon.step));
  }
  const line = { key: ribbon.lineKey, step: ribbon.step, n, closed, d, curve, v };
  lines.set(ribbon, line);
  return line;
}

export function lineAt(line, s, what = 'd') {
  const k = s / line.step, i = Math.floor(k), u = k - i, at = (j) => (line.closed ? ((j % line.n) + line.n) % line.n : Math.max(0, Math.min(line.n - 1, j)));
  return line[what][at(i)] * (1 - u) + line[what][at(i + 1)] * u;
}

// seconds a shortcut saves for somebody who drives both ways well (negative: it costs time)
export function shortcutGain(track, cut) {
  if (cut.gain !== undefined) return cut.gain;
  const T = TUNING, drive = (ribbon, from, to, top) => {
    const line = racingLine(ribbon);
    let time = 0, v = 0;
    for (let s = from; s < to; s += 2) {
      const pad = (cut.plan.pads ?? []).some((p) => ribbon === cut && s > p * cut.length && s < p * cut.length + 45);
      v = Math.min(top + (pad ? T.cutPadSpeed : 0), lineAt(line, s, 'v'), v ? v + (pad ? 1.6 : 0.8) : 99);
      time += 2 / v;
    }
    return time;
  };
  return (cut.gain = drive(track.main, cut.from, cut.from + cut.span, T.topSpeed) - drive(cut, 0, cut.length, T.topSpeed * (cut.dirt ? T.dirtSpeed : 1)));
}
