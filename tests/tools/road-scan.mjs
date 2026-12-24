// Looks straight down on every road of a map and compares what is drawn with what the wheels feel.
//   node tests/tools/road-scan.mjs [track ...]
// buried: something else than the paving lies over it (grass across a shortcut, a road sticking up through another), or it is drawn lower than you drive
// hole: nothing is drawn where you drive.  fight: two colours at the same height, so they flicker.  step: the ground jumps under the wheels
import './map-scan.mjs';
import * as THREE from 'three';
import { Track } from '../../js/track.js';
import { TRACKS } from '../../js/tracks.js';

const CELL = 2, key = (i, j) => (i + 4000) * 8192 + j + 4000, TOO = { buried: 0.09, hole: 0.12, fight: 0.004, step: 0.13 };

export function scanRoad(id) {
  const track = new Track(TRACKS.find((t) => t.id === id)), P = [], C = [], cells = new Map(), v = new THREE.Vector3(), M = new THREE.Matrix4(); track.group.updateMatrixWorld(true);
  track.group.traverse((o) => { // flat things only, whatever they belong to
    if (!o.isMesh || o.userData.moves || o === track.waves || o.isInstancedMesh || !o.geometry.attributes.position) return;
    const { position: p, color: c } = o.geometry.attributes, { index } = o.geometry, n = index ? index.count : p.count, tint = o.material.color ?? { r: 1, g: 1, b: 1 };
    for (let i = 0; i + 2 < n; i += 3) {
      const at = P.length / 9, t = []; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, index ? index.getX(i + k) : i + k).applyMatrix4(o.matrixWorld); t.push(v.x, v.y, v.z); }
      const ny = (t[5] - t[2]) * (t[6] - t[0]) - (t[3] - t[0]) * (t[8] - t[2]), nx = (t[4] - t[1]) * (t[8] - t[2]) - (t[5] - t[2]) * (t[7] - t[1]), nz = (t[3] - t[0]) * (t[7] - t[1]) - (t[4] - t[1]) * (t[6] - t[0]);
      if (ny < 0.6 * Math.hypot(nx, ny, nz) || ny < 1e-7) continue;
      P.push(...t); const q = index ? index.getX(i) : i; C.push(c ? c.getX(q) * tint.r : tint.r, c ? c.getY(q) * tint.g : tint.g, c ? c.getZ(q) * tint.b : tint.b);
      for (let a = Math.floor(Math.min(t[0], t[3], t[6]) / CELL); a <= Math.floor(Math.max(t[0], t[3], t[6]) / CELL); a++) for (let b = Math.floor(Math.min(t[2], t[5], t[8]) / CELL); b <= Math.floor(Math.max(t[2], t[5], t[8]) / CELL); b++) { const k = key(a, b); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(at); }
    }
  });
  const over = (x, z, y) => { // the layers within half a metre of y, highest first
    const out = [];
    for (const t of cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      const i = t * 9, ax = P[i], az = P[i + 2], bx = P[i + 3] - ax, bz = P[i + 5] - az, cx = P[i + 6] - ax, cz = P[i + 8] - az, D = bx * cz - cx * bz; if (Math.abs(D) < 1e-9) continue;
      const u = ((x - ax) * cz - cx * (z - az)) / D, w = (bx * (z - az) - (x - ax) * bz) / D; if (u < 0 || w < 0 || u + w > 1) continue;
      const h = P[i + 1] + u * (P[i + 4] - P[i + 1]) + w * (P[i + 7] - P[i + 1]); if (Math.abs(h - y) < 0.5) out.push({ h, t });
    }
    return out.sort((a, b) => b.h - a.h);
  };
  const bad = { buried: 0, hole: 0, fight: 0, step: 0 }, at = []; let looked = 0;
  const note = (kind, r, s, d, more) => { bad[kind]++; at.push({ kind, road: r, s, d, more }); };
  for (const [r, road] of track.ribbons.entries()) for (let d = -road.half + 0.3; d <= road.half - 0.25; d += 0.47) {
    let last = null;
    for (let s = 0.37; s < road.length - 0.4; s += 0.83) {
      const here = road.sample(s), p = road.point(s, d), g = here.gap ? null : track.raycastDown(p.x + 1e-4, p.y + 1, p.z + 1e-4, 3); if (!g) { last = null; continue; }
      const y = g.y, ramp = road.ramps?.some((q) => s > q.from - 1 && s < q.to + 1) || here.stairs; looked++;
      if (last !== null && !ramp && Math.abs(y - last.y) > TOO.step + 0.83 * 0.25) note('step', r, s, d, y - last.y); last = ramp ? null : { y };
      if (ramp) continue;
      const list = over(p.x, p.z, y); if (!list.length || list[0].h < y - TOO.hole) { note('hole', r, s, d, list[0]?.h - y); continue; }
      if (Math.abs(list[0].h - y) > TOO.buried) note('buried', r, s, d, list[0].h - y);
      const [a, b] = list; if (b && a.h - b.h < TOO.fight && Math.abs(C[a.t * 3] - C[b.t * 3]) + Math.abs(C[a.t * 3 + 1] - C[b.t * 3 + 1]) + Math.abs(C[a.t * 3 + 2] - C[b.t * 3 + 2]) > 0.03) note('fight', r, s, d, a.h - b.h);
    }
  }
  return { ...bad, looked, at };
}

if (process.argv[1]?.endsWith('road-scan.mjs')) for (const { id } of TRACKS) {
  const only = process.argv.slice(2).filter((a) => a !== '--where'); if (only.length && !only.includes(id)) continue;
  const { at, looked, ...bad } = scanRoad(id); console.log(id.padEnd(10), Object.entries(bad).map(([k, n]) => `${k} ${n}`.padEnd(13)).join(''), `of ${looked}`);
  if (process.argv.includes('--where')) { const seen = {}; for (const b of at) { const k = `${b.kind} road ${b.road} s ${Math.floor(b.s / 10) * 10}`; (seen[k] ??= []).push(b); } for (const [k, l] of Object.entries(seen)) console.log('   ', k, 'x', l.length, 'd', Math.min(...l.map((b) => b.d)).toFixed(1), Math.max(...l.map((b) => b.d)).toFixed(1), 'by', (l.reduce((a, b) => a + (b.more || 0), 0) / l.length).toFixed(3)); }
}
