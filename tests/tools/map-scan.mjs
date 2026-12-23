// Looks at a finished map the way a kart meets it: is there anything in the road, can you drive through something you can see, and do you
// bump into something you can't? It compares the triangles that are drawn with the walls the karts feel, and knows nothing about how either was made.
//   node tests/tools/map-scan.mjs [track] [--full]      prints everything it finds
// tests/moonlight-map.test.mjs runs it too, so a new pillar in the wrong place fails a test.
import * as THREE from 'three';
globalThis.self ??= globalThis;
const pen = new Proxy({}, { get: (_, k) => (/Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}) });
globalThis.document ??= { createElement() { return { getContext() { return pen; } }; } };

export const KART = { half: 0.62, long: 0.95, low: 0.28, high: 1.65 }; // the biggest kart with its driver, metres; low: wheels roll over anything lower
const CELL = 2, key = (i, j) => (i + 4000) * 8192 + j + 4000;
const SOFT = /glow|ground|cobble|flag wet|flora|cloth|mist|lake|water|portal|tavern name|raven/; // not a hard thing: paving, land, leaves, cloth (trunks are looked at apart)

// every triangle that stands still, in map squares. kinds: names of materials
export function triangles(track) {
  const P = [], K = [], kinds = [], cells = new Map(), v = new THREE.Vector3(), M = new THREE.Matrix4(); track.group.updateMatrixWorld(true);
  track.group.traverse((o) => {
    if (!o.isMesh || o.userData.moves || o === track.waves || !o.geometry.attributes.position) return;
    const name = o.material.name || o.name || 'prop', { position: p, uv } = o.geometry.attributes, { index } = o.geometry, n = index ? index.count : p.count;
    let k = kinds.indexOf(name); if (k < 0) k = kinds.push(name) - 1;
    let bark = -1; if (/flora/.test(name)) { bark = kinds.indexOf('bark'); if (bark < 0) bark = kinds.push('bark') - 1; }
    for (let c = 0; c < (o.isInstancedMesh ? o.count : 1); c++) {
      if (o.isInstancedMesh) { o.getMatrixAt(c, M); M.premultiply(o.matrixWorld); } else M.copy(o.matrixWorld);
      for (let i = 0; i + 2 < n; i += 3) {
        const at = P.length / 9; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let q = 0; q < 3; q++) { v.fromBufferAttribute(p, index ? index.getX(i + q) : i + q).applyMatrix4(M); P.push(v.x, v.y, v.z); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
        const n1 = at * 9, land = /rock/.test(name) && [0, 3, 6].every((q) => Math.abs(P[n1 + q + 1] - track.groundHeight(P[n1 + q], P[n1 + q + 2])) < 0.02); // a cliff, not a boulder
        if (land) { let g = kinds.indexOf('ground cliff'); if (g < 0) g = kinds.push('ground cliff') - 1; K.push(g); } else K.push(bark >= 0 && uv.getX(i) > 0.505 && uv.getX(i + 1) > 0.505 ? bark : k);
        for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) { const q = key(a, b), l = cells.get(q); if (l) l.push(at); else cells.set(q, [at]); }
      }
    }
  });
  const hard = kinds.map((k) => k === 'bark' || !SOFT.test(k)), leaf = kinds.map((k) => /flora/.test(k)), floor = kinds.map((k) => /ground|cobble|flag|timber|rock|wall/.test(k));
  return { P, K, kinds, cells, hard, leaf, floor };
}

// does triangle t touch the box standing at (x, y, z), turned to `heading`? (separating axes)
function touches(P, t, x, y, z, s, c, hx, hy, hz) {
  const q = []; for (let k = 0; k < 3; k++) { const dx = P[t * 9 + k * 3] - x, dz = P[t * 9 + k * 3 + 2] - z; q.push(dx * c - dz * s, P[t * 9 + k * 3 + 1] - y, dx * s + dz * c); }
  const H = [hx, hy, hz];
  for (let a = 0; a < 3; a++) if (Math.min(q[a], q[3 + a], q[6 + a]) > H[a] || Math.max(q[a], q[3 + a], q[6 + a]) < -H[a]) return false;
  const E = [[q[3] - q[0], q[4] - q[1], q[5] - q[2]], [q[6] - q[3], q[7] - q[4], q[8] - q[5]], [q[0] - q[6], q[1] - q[7], q[2] - q[8]]];
  const apart = (nx, ny, nz) => { const r = hx * Math.abs(nx) + hy * Math.abs(ny) + hz * Math.abs(nz), a = q[0] * nx + q[1] * ny + q[2] * nz, b = q[3] * nx + q[4] * ny + q[5] * nz, d = q[6] * nx + q[7] * ny + q[8] * nz; return Math.min(a, b, d) > r || Math.max(a, b, d) < -r; };
  const [e, f] = E; if (apart(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0])) return false;
  for (const [ex, ey, ez] of E) if (apart(0, -ez, ey) || apart(ez, 0, -ex) || apart(-ey, ex, 0)) return false;
  return true;
}
// the first kind of thing that touches a kart-sized box here, or null
export function inKart(T, x, y, z, heading, { half = KART.half, long = KART.long, low = KART.low, high = KART.high, want = T.hard } = {}) {
  const s = Math.sin(heading), c = Math.cos(heading), r = Math.hypot(half, long);
  for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) for (const t of T.cells.get(key(a, b)) ?? []) {
    if (want[T.K[t]] && touches(T.P, t, x, y + (low + high) / 2, z, s, c, half, (high - low) / 2, long)) return T.kinds[T.K[t]];
  }
  return null;
}
// everything you'd see looking straight down from (x, top, z): [{ y, kind }], highest first
export function below(T, x, z, top, want = T.floor) {
  const out = [], { P } = T;
  for (const t of T.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
    if (!want[T.K[t]]) continue;
    const i = t * 9, ax = P[i] - x, az = P[i + 2] - z, bx = P[i + 3] - x, bz = P[i + 5] - z, cx = P[i + 6] - x, cz = P[i + 8] - z, all = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (all > -1e-6) continue; // on its side, or seen from underneath
    const u = (bx * cz - bz * cx) / all, w = (cx * az - cz * ax) / all, q = 1 - u - w; if (u < -1e-6 || w < -1e-6 || q < -1e-6) continue;
    const y = u * P[i + 1] + w * P[i + 4] + q * P[i + 7]; if (y <= top) out.push({ y, kind: T.kinds[T.K[t]] });
  }
  return out.sort((a, b) => b.y - a.y);
}

// ---------------------------------------------------------------- the questions
const probe = new THREE.Vector3();
const onRamp = (r, s) => r.ramps.some((q) => s > q.from - 2.2 && s < q.to + 1.2);
const felt = (track, x, y, z, r = 0.8) => { probe.set(x, y, z); return !!track.pushOut(probe, r); };

export function scan(track, { step = 0.5, across = 0.6, beside = 14, T = triangles(track) } = {}) {
  const found = { inRoad: [], leaves: [], low: [], grass: [], sunk: [], flicker: [], ghost: [], invisible: [], stuck: [] }, rows = track.ribbons.map((r) => (r === track.main ? 'main' : r.plan.name));
  track.ribbons.forEach((r, n) => {
    const name = rows[n], most = r.edge - KART.half;
    for (let s = 0; s < r.length; s += step) {
      const { heading, bank, slope } = r.sample(s), low = KART.low + Math.abs(bank) * KART.half + Math.abs(slope) * KART.long; if (onRamp(r, s)) continue;
      for (let d = -Math.floor(most / across) * across; d <= most + 0.01; d += across) {
        const p = r.point(s, d), at = { road: name, s: +s.toFixed(1), d: +d.toFixed(1) }, hit = track.raycastDown(p.x, p.y + 0.8, p.z, 3); if (!hit) { found.sunk.push({ ...at, why: 'nothing to drive on' }); continue; } const { y } = hit;
        const solid = inKart(T, p.x, y, p.z, heading, { low }); if (solid) found.inRoad.push({ ...at, kind: solid, felt: felt(track, p.x, y, p.z) });
        else if (felt(track, p.x, y, p.z, 0.45)) found.invisible.push({ ...at, where: 'on the road' });
        const leaf = inKart(T, p.x, y, p.z, heading, { want: T.leaf, high: 2.6 }); if (leaf) found.leaves.push(at);
        const roof = inKart(T, p.x, y, p.z, heading, { low: 1.7, high: 4.2, half: 0.5, long: 0.5 }); if (roof) found.low.push({ ...at, kind: roof });
        const seen = below(T, p.x, p.z, y + 0.9), top = seen[0]; if (!top) { found.sunk.push({ ...at, why: 'no road drawn' }); continue; }
        if (/ground|rock/.test(top.kind)) found.grass.push({ ...at, up: +(top.y - y).toFixed(2) });
        else if (!solid && Math.abs(top.y - y) > 0.14) found.sunk.push({ ...at, why: `drawn ${(top.y - y).toFixed(2)} m off`, kind: top.kind });
        if (seen[1] && seen[1].kind !== top.kind && top.y - seen[1].y < 0.006) found.flicker.push({ ...at, kinds: `${top.kind} + ${seen[1].kind}` });
      }
    }
  });
  // everything you can reach beside the roads: a kart standing there, turned three ways
  const { x0, z0, size, nx, nz } = track.ground, done = new Set(), spots = [];
  for (const [n, r] of track.ribbons.entries()) for (let s = 0; s < r.length; s += 1) for (const side of [-1, 1]) for (let o = 0; o < beside; o += 1) {
    const here = r.sample(s); if ((here.deck || here.tunnel) && o > 0.3) break;
    const p = r.point(s, side * (r.edge - 0.4 + o)), k = key(Math.floor(p.x), Math.floor(p.z)) + (p.y > 5 ? 0.5 : 0); if (done.has(k)) continue; done.add(k); spots.push({ x: p.x, z: p.z, y: p.y, road: rows[n], s: Math.round(s), side, o });
  }
  for (const q of spots) {
    if (q.x < x0 + 4 || q.z < z0 + 4 || q.x > x0 + nx * size - 4 || q.z > z0 + nz * size - 4) continue;
    if (track.groundHeight(q.x, q.z) > q.y + 1.5) continue; // inside a hill
    const hit = track.raycastDown(q.x, q.y + 1.6, q.z, 9); if (!hit || hit.y < track.water - 0.2) continue; const { y } = hit;
    if (hit.normal.y < 0.7) continue; // too steep to stand on
    if (track.ribbons.some((r) => r.ramps.some((a) => { const p = r.point((a.from + a.to) / 2); return Math.hypot(p.x - q.x, p.z - q.z) < 13; }))) continue; // on or beside a ramp: driven in the test instead
    const kinds = [0, 1.05, 2.1].map((a) => inKart(T, q.x, y, q.z, a, { half: 0.35, long: 0.35, low: 0.45, high: 1.3 })), solid = kinds.find(Boolean), wall = felt(track, q.x, y, q.z, 0.8);
    if (solid && !wall) found.ghost.push({ road: q.road, s: q.s, d: +(q.side * q.o).toFixed(0), kind: solid, x: +q.x.toFixed(1), z: +q.z.toFixed(1), y: +y.toFixed(1) });
    if (wall && felt(track, q.x, y, q.z, 0.4) && !inKart(T, q.x, y, q.z, 0, { half: 1.15, long: 1.15, low: 0.1, high: 2.2 }) && !leafy(T, q, y)) found.invisible.push({ road: q.road, s: q.s, d: +(q.side * q.o).toFixed(0), x: +q.x.toFixed(1), z: +q.z.toFixed(1), y: +y.toFixed(1) });
  }
  return found;
}
const leafy = (T, q, y) => inKart(T, q.x, y, q.z, 0, { half: 1.15, long: 1.15, low: 0.1, high: 2.2, want: T.leaf });

// neighbouring finds as one line
export function groups(list, gap = 3) {
  const out = [];
  for (const f of list) { const near = out.find((g) => g.road === f.road && (f.x === undefined ? f.s - g.s1 <= gap && Math.abs(f.d - g.d) < 3 : Math.hypot(f.x - g.x, f.z - g.z) < gap)); if (near) { near.n++; near.s1 = f.s; near.dMin = Math.min(near.dMin, f.d); near.dMax = Math.max(near.dMax, f.d); near.d = f.d; if (f.x !== undefined) { near.x = f.x; near.z = f.z; } if (f.kind) near.kinds.add(f.kind); } else out.push({ road: f.road, s0: f.s, s1: f.s, d: f.d, dMin: f.d, dMax: f.d, x: f.x, z: f.z, y: f.y, n: 1, kinds: new Set([f.kind ?? f.kinds].filter(Boolean)), why: f.why }); }
  return out;
}

if (process.argv[1]?.endsWith('map-scan.mjs')) {
  const { Track } = await import('../../js/track.js'), { TRACKS } = await import('../../js/tracks.js'), id = process.argv[2] ?? 'moonlight', full = process.argv.includes('--full');
  const began = Date.now(), track = new Track(TRACKS.find((t) => t.id === id)), T = triangles(track), built = Date.now(), found = scan(track, { T });
  console.log(`${id}: ${T.K.length} triangles, built in ${built - began} ms, looked at in ${Date.now() - built} ms`);
  for (const [what, list] of Object.entries(found)) {
    const g = groups(list); console.log(`\n${what}: ${list.length} places in ${g.length} groups`);
    for (const f of g.sort((a, b) => b.n - a.n).slice(0, full ? 999 : 30)) console.log(`  ${f.road} s ${f.s0}-${f.s1} d ${f.dMin}..${f.dMax} x${f.n} ${[...f.kinds].join(', ')} ${f.why ?? ''} ${f.x !== undefined ? `(${f.x}, ${f.y}, ${f.z})` : ''}`);
  }
}
