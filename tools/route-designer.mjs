// Helps to draw a route: give it where to leave and join the main road and how long it may take, and it bends a line into a road
// that fits. It keeps clear of every other road and of what stands in the way, wants bends instead of straights, gentle ways in
// and out, and about the same time as the main road. What it finds is a first drawing: look at it, change it, then time it with
// tools/route-lab.mjs. Used by hand while making maps, the game itself never runs it.
import * as THREE from 'three';

const { clamp, lerp } = THREE.MathUtils, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const VMAX = 34, TURN = 1.9; // metres a second flat out, and for every metre of a bend's radius

export function speedTime(points, closed = false, top = VMAX, step = null) { // seconds along a list of [x, z]
  const n = points.length; let time = 0, v = 0;
  const lim = points.map((p, i) => {
    const a = points[clamp(i - 3, 0, n - 1)], b = points[clamp(i + 3, 0, n - 1)], ab = Math.hypot(p[0] - a[0], p[1] - a[1]), bc = Math.hypot(b[0] - p[0], b[1] - p[1]), ac = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const area = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])), r = area > 1e-3 ? ab * bc * ac / (2 * area) : 1e4;
    return Math.min(top, TURN * (r + 2));
  });
  for (let i = n - 2; i >= 0; i--) lim[i] = Math.min(lim[i], Math.sqrt(lim[i + 1] ** 2 + 2 * 20 * 2));
  for (let i = 1; i < n; i++) { const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]); v = Math.min(lim[i], i === 1 ? lim[0] : Math.sqrt(v * v + 2 * 14 * d)); time += d / Math.max(6, v); }
  return time;
}

// keepOut: [{ x, z, r }] in the game's own coordinates. others: other routes, [{ samples, half }]
export function makeField(track, keepOut = [], others = []) {
  const { x0, z0, size, nx, nz } = track.ground, cell = 2, w = Math.ceil(nx * size / cell), h = Math.ceil(nz * size / cell), field = new Float32Array(w * h).fill(99), away = new Float32Array(w * h).fill(99);
  const stamp = (to, x, z, r) => { const reach = r + 30; for (let j = Math.max(0, Math.floor((z - z0 - reach) / cell)); j < Math.min(h, (z - z0 + reach) / cell); j++) for (let i = Math.max(0, Math.floor((x - x0 - reach) / cell)); i < Math.min(w, (x - x0 + reach) / cell); i++) { const d = Math.hypot(x0 + (i + 0.5) * cell - x, z0 + (j + 0.5) * cell - z) - r, k = j * w + i; if (d < to[k]) to[k] = d; } };
  for (const p of track.main.samples) stamp(field, p.x, p.z, track.main.edge);
  for (const { samples, half } of others) for (const p of samples) stamp(away, p.x, p.z, half);
  for (const { x, z, r } of keepOut) stamp(away, x, z, r);
  const read = (f) => (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 6 || j < 6 || i >= w - 6 || j >= h - 6 ? -20 : f[j * w + i]; };
  return { main: read(field), other: read(away) };
}

export function design(track, field, { from, to, width = 9, top = VMAX * 0.94, bias = 0, wiggle = 0.034, knots = 8, tries = 9000, random = Math.random, side = 0, room = 4.6, rmin = 11, run = 0 }) {
  const { main } = track, L = track.length, span = ((to - from) % L + L) % L, a = main.sample(from), b = main.sample(to);
  const start = [a.x, a.z], end = [b.x, b.z], half = width / 2;
  const mains = []; for (let s = 0; s <= span; s += 2) { const p = main.sample((from + s) % L); mains.push([p.x, p.z]); }
  const goal = speedTime(mains) + bias, need = half + room;
  // a first line: straight over, or the main road moved sideways
  let line = Array.from({ length: knots }, (_, i) => {
    const t = (i + 1) / (knots + 1), p = main.sample((from + span * t) % L), off = Math.sin(t * Math.PI) ** 0.5 * side;
    return side ? [p.x + p.lx * off, p.z + p.lz * off] : [lerp(start[0], end[0], t), lerp(start[1], end[1], t)];
  });
  const sample = (knotsNow) => {
    const curve = new THREE.CatmullRomCurve3([start, ...knotsNow, end].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    curve.arcLengthDivisions = 160;
    const n = clamp(Math.round(curve.getLength() / 3), 12, 200);
    return curve.getSpacedPoints(n).map((p) => [p.x, p.z]);
  };
  const cost = (k) => {
    const pts = sample(k), n = pts.length, step = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), length = step * (n - 1);
    let bad = 0, straight = 0, turned = 0, sharp = 0;
    const heads = []; for (let i = 0; i + 1 < n; i++) heads.push(Math.atan2(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]));
    // leave and join the main road at a gentle angle
    for (const [h, m] of [[heads[2], a.heading], [heads[n - 4], b.heading]]) { const off = Math.abs(wrap(h - m)); bad += Math.max(0, off - 0.52) * 30; }
    for (let i = 1; i < heads.length; i++) {
      const c = Math.abs(wrap(heads[i] - heads[i - 1])) / step;
      if (c > 1 / rmin) sharp += (c - 1 / rmin) * step * 60;
      turned += c * step;
      if (c < 1 / 90) straight += step; else straight = Math.max(0, straight - step * 2);
      if (straight > (run ? run + 6 : 26)) bad += 0.25;
    }
    if (run) { // room for a jump: somewhere in the middle a stretch of `run` metres that is nearly straight
      const many = Math.ceil(run / step), bends = heads.map((h, i) => (i ? Math.abs(wrap(h - heads[i - 1])) / step : 0)); let least = 1;
      for (let i = Math.ceil(24 / step); i + many < heads.length - 28 / step; i++) { let most = 0; for (let k = 0; k < many; k++) most = Math.max(most, bends[i + k]); least = Math.min(least, most); }
      bad += Math.max(0, least - 1 / 75) * 160;
    }
    for (let i = 0; i < n; i++) {
      const s = i * step, e = Math.min(s, length - s), [x, z] = pts[i];
      const want = e > 34 ? need : e < 12 ? -99 : lerp(-half * 0.8, need, (e - 12) / 22), d = field.main(x, z);
      if (d < want) bad += (want - d) * 0.8;
      const o = field.other(x, z); if (o < need && e > 8) bad += (need - o) * 0.8;
      for (let j = i + Math.ceil(26 / step); j < n; j += 2) { const q = Math.hypot(pts[j][0] - x, pts[j][1] - z); if (q < width + 7) bad += (width + 7 - q) * 0.3; }
    }
    const time = speedTime(pts, false, top);
    return { cost: bad + sharp + Math.abs(time - goal) * 9 + Math.max(0, wiggle - turned / length) * length * 1.2, bad: bad + sharp, time, goal, length, turned };
  };
  let now = cost(line), best = now, bestLine = line;
  for (let n = 0; n < tries; n++) {
    const heat = (1 - n / tries) ** 2, next = line.map((p) => [...p]), i = Math.floor(random() * knots), reach = 2 + heat * 26, dx = (random() - 0.5) * reach, dz = (random() - 0.5) * reach;
    next[i][0] += dx; next[i][1] += dz;
    if (random() < 0.4 && i + 1 < knots) { next[i + 1][0] += dx; next[i + 1][1] += dz; }
    const c = cost(next);
    if (c.cost < now.cost || random() < Math.exp((now.cost - c.cost) / (0.02 + heat * 4))) { line = next; now = c; if (c.cost < best.cost) { best = c; bestLine = next; } }
  }
  return { ...best, from, to, span, width, points: [start, ...bestLine, end].map(([x, z]) => [Math.round(-x), Math.round(z)]), fine: sample(bestLine).map(([x, z]) => [-x, z]) };
}
