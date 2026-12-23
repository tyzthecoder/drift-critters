import * as THREE from 'three';

// What you see is what you hit. A Mason (retro.js) remembers every piece of stone and wood it drew; this turns the ones a kart can get to into
// solid shapes for the physics (World.addBlock), cut out at exactly the height where a kart is, and the big ones into walls for the camera.
// Nothing has to be measured twice, so a pillar that is moved takes its collision with it.
export const SOLID = {
  low: 0.3, high: 1.5,  // metres above the road: only what's in here can be bumped into
  step: 0.55,           // lower than this: wheels roll over it
  reach: 24,            // metres beside the road where karts still come
  view: 13,             // and how far away a wall can still get between the camera and the kart
};
const AIRY = /glow|window|banner|ground|cobble/; // not a thing
const CELL = 4, key = (i, j) => (i + 2000) * 8192 + j + 2000;

// smallest convex outline round a set of [x, z]
export function outline(points) {
  const p = points.sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const o = []; for (const q of list) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (q[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (q[0] - o.at(-2)[0]) <= 1e-7) o.pop(); o.push(q); } o.pop(); return o; };
  return [...half(p), ...half([...p].reverse())];
}
// the outline of a piece between two heights
function slice({ p, from, to }, y0, y1) {
  const out = [];
  for (let i = from; i < to; i += 9) for (let k = 0; k < 3; k++) {
    const a = i + k * 3, b = i + ((k + 1) % 3) * 3, ya = p[a + 1], yb = p[b + 1];
    if (ya >= y0 && ya <= y1) out.push([p[a], p[a + 2]]);
    for (const y of [y0, y1]) if ((ya - y) * (yb - y) < 0) { const u = (y - ya) / (yb - ya); out.push([p[a] + (p[b] - p[a]) * u, p[a + 2] + (p[b + 2] - p[a + 2]) * u]); }
  }
  const c = out.length > 1 ? outline(out) : [];
  if (c.length !== 2) return c;
  const [[a, b], [u, w]] = c, long = Math.hypot(u - a, w - b) / 0.12, x = (w - b) / long, z = (a - u) / long; // a wall drawn as one sheet still has some thickness
  return outline([[a + x, b + z], [a - x, b - z], [u + x, w + z], [u - x, w - z]]);
}
const inside = (c, [x, z]) => c.every(([a, b], i) => { const [u, w] = c[(i + 1) % c.length]; return (u - a) * (z - b) - (w - b) * (x - a) >= -0.02 * Math.hypot(u - a, w - b); });

export function harden(track, parts) {
  // which roads come past here, and is it near one at all?
  const near = new Map(), off = new Map();
  for (const r of track.ribbons) r.samples.forEach((q) => {
    const far = r.edge + SOLID.reach, i0 = Math.floor((q.x - far) / CELL), i1 = Math.floor((q.x + far) / CELL), j0 = Math.floor((q.z - far) / CELL), j1 = Math.floor((q.z + far) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = key(i, j), d = Math.hypot((i + 0.5) * CELL - q.x, (j + 0.5) * CELL - q.z) - r.edge;
      if (d < 4.5) { if (!near.has(k)) near.set(k, []); near.get(k).push(q, r.edge); }
      if (!q.deck && !q.tunnel && d < (off.get(k) ?? SOLID.reach)) off.set(k, d);
    }
  });
  const blocks = [], view = [];
  for (const part of parts) {
    if (AIRY.test(part.kind)) continue;
    const { p, from, to } = part; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = from; i < to; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); }
    // the heights a kart can be at round here: on the grass, and on every road that comes past
    const levels = [], wide = Math.max(x1 - x0, z1 - z0); let beside = Infinity;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const k = key(i, j), list = near.get(k) ?? []; beside = Math.min(beside, off.get(k) ?? Infinity);
      for (let n = 0; n < list.length; n += 2) { const q = list[n], ex = Math.max(x0 - q.x, 0, q.x - x1), ez = Math.max(z0 - q.z, 0, q.z - z1); if (ex * ex + ez * ez < (list[n + 1] + 0.9) ** 2 && y1 > q.y + SOLID.step && y0 < q.y + SOLID.high + 1) levels.push([q.y, q.y]); }
    }
    if (beside < SOLID.reach) { const g = [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2]].map(([x, z]) => track.groundHeight(x, z)), lo = Math.min(...g), hi = Math.max(...g); if (y1 > lo + SOLID.step && y0 < hi + SOLID.high && hi > track.water - 0.6) levels.push([lo, hi]); }
    if (levels.length && !part.road) { // (a road is something to drive on)
      levels.sort((a, b) => a[0] - b[0]); const floors = [];
      for (const [lo, hi] of levels) { const last = floors.at(-1); if (last && lo < last[1] + 1.8) last[1] = Math.max(last[1], hi); else floors.push([lo, hi]); }
      floors.forEach(([lo, hi], n) => {
        const c = slice(part, lo + SOLID.low, Math.max(lo + SOLID.step + 0.05, hi + SOLID.high)); if (c.length < 3) return;
        const xs = c.map((q) => q[0]), zs = c.map((q) => q[1]), size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)); if (size < 0.12) return;
        blocks.push({ c, size, bottom: Math.max(y0, n ? lo - 1.2 : -1e9), top: Math.min(y1, floors[n + 1] ? floors[n + 1][0] - 1.3 : 1e9), x: (Math.max(...xs) + Math.min(...xs)) / 2, z: (Math.max(...zs) + Math.min(...zs)) / 2 });
      });
    }
    // the camera: only things big enough to stand behind, and nothing high above every road
    if (part.big ?? (Math.min(Math.hypot(x1 - x0, z1 - z0), y1 - y0) > 1.25 && wide > 0.9 && !/steel|gold|flora/.test(part.kind))) {
      let close = beside < SOLID.view, low = Infinity; for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const list = near.get(key(i, j)) ?? []; for (let n = 0; n < list.length; n += 2) if (y1 > list[n].y + 0.8 && y0 < list[n].y + 7) { close = true; low = Math.min(low, list[n].y); } }
      if (close && (low < Infinity || y0 < track.groundHeight((x0 + x1) / 2, (z0 + z1) / 2) + 6)) view.push(part);
    }
  }
  // a window sill in a wall, a stone inside a tower: whatever is all inside something bigger doesn't have to be looked at again
  blocks.sort((a, b) => b.size - a.size); const cells = new Map(), kept = [];
  for (const b of blocks) {
    const k = (x, z) => key(Math.floor(x / 8), Math.floor(z / 8));
    if ((cells.get(k(b.x, b.z)) ?? []).some((o) => o.top >= b.top - 0.4 && o.bottom <= b.bottom + 0.4 && b.c.every((q) => inside(o.c, q)))) continue;
    kept.push(b); const r = b.size / 2 + 1; for (let i = Math.floor((b.x - r) / 8); i <= Math.floor((b.x + r) / 8); i++) for (let j = Math.floor((b.z - r) / 8); j <= Math.floor((b.z + r) / 8); j++) { const q = key(i, j); if (!cells.has(q)) cells.set(q, []); cells.get(q).push(b); }
    track.addBlock(b.c, b.top, b.bottom);
  }
  const P = new Float32Array(view.reduce((n, { from, to }) => n + to - from, 0)); let at = 0;
  for (const { p, from, to } of view) for (let i = from; i < to; i++) P[at++] = p[i];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); track.solids.push(new THREE.Mesh(g));
  return { blocks: kept.length, parts: parts.length, view: P.length / 9 };
}
