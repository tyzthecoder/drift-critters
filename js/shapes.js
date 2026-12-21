import * as THREE from 'three';

// Shapes for the models made in code (props, animals, buses, mummies...), all drawn into a Builder.
// Every face is turned to point away from the middle of its own shape, so nothing shows up inside out.
// A colour can be a string or color(ring, side) for stripes and patches.
export const v = (x, y, z) => new THREE.Vector3(x, y, z);
const centre = (points) => points.reduce((m, p) => m.add(p), v(0, 0, 0)).divideScalar(points.length);
const paint = (color, i, j) => (typeof color === 'function' ? color(i, j) : color);

// rings of points (all the same count) joined into a skin, with both ends capped
export function loft(b, rings, color, { caps = true } = {}) {
  const n = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i], c = rings[i + 1], mid = centre([...a, ...c]);
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n, face = [a[j], a[k], c[k], c[j]];
      b.quad(...face, paint(color, i, j), centre(face).sub(mid));
    }
  }
  if (!caps) return;
  for (const [ring, other, i] of [[rings[0], rings[1], 0], [rings.at(-1), rings.at(-2), rings.length - 2]]) {
    const mid = centre(ring), out = mid.clone().sub(centre(other));
    for (let j = 0; j < n; j++) tri(b, mid, ring[j], ring[(j + 1) % n], paint(color, i, j), out);
  }
}

// a triangle facing `towards`
export function tri(b, p, q, r, color, towards) {
  const n = q.clone().sub(p).cross(r.clone().sub(p));
  if (n.dot(towards) < 0) b.tri(p, r, q, color); else b.tri(p, q, r, color);
}

// a box with its edges cut off; bevel in metres
export function block(b, x0, x1, y0, y1, z0, z1, color, bevel = 0.04) {
  const ring = (y, inset) => {
    const e = bevel, X0 = x0 + inset, X1 = x1 - inset, Z0 = z0 + inset, Z1 = z1 - inset;
    return [v(X0 + e, y, Z0), v(X1 - e, y, Z0), v(X1, y, Z0 + e), v(X1, y, Z1 - e), v(X1 - e, y, Z1), v(X0 + e, y, Z1), v(X0, y, Z1 - e), v(X0, y, Z0 + e)];
  };
  loft(b, bevel > 0 ? [ring(y0, bevel), ring(y0 + bevel, 0), ring(y1 - bevel, 0), ring(y1, bevel)] : [ring(y0, 0), ring(y1, 0)], color);
}

// spin (radius, height) points round the y axis; `at` moves it, `sides` round
export function lathe(b, profile, color, { sides = 10, at = v(0, 0, 0), squash = 1, turn = 0 } = {}) {
  const rings = profile.map(([r, y]) => Array.from({ length: sides }, (_, j) => {
    const a = (j + 0.5) / sides * Math.PI * 2 + turn;
    return v(at.x + Math.sin(a) * r, at.y + y, at.z + Math.cos(a) * r * squash);
  }));
  loft(b, rings, color);
}

// a squashed sphere; shape(p) may push the unit-sphere points about first (for lumps)
export function ball(b, at, size, color, { sides = 8, rings = 5, shape = (p) => p } = {}) {
  const [sx, sy, sz] = Array.isArray(size) ? size : [size, size, size];
  const list = [];
  for (let i = 0; i <= rings; i++) {
    const t = Math.PI * (i + 0.5) / (rings + 1);
    list.push(Array.from({ length: sides }, (_, j) => {
      const a = (j + 0.5) / sides * Math.PI * 2, p = shape(v(Math.sin(t) * Math.sin(a), Math.cos(t), Math.sin(t) * Math.cos(a)));
      return v(at.x + p.x * sx, at.y + p.y * sy, at.z + p.z * sz);
    }));
  }
  loft(b, list, color);
}

// a round limb or pipe through points [x, y, z, radius]
export function tube(b, points, color, sides = 6) {
  const path = points.map(([x, y, z]) => v(x, y, z));
  const rings = path.map((p, i) => {
    const ahead = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
    const side = Math.abs(ahead.y) > 0.9 ? v(1, 0, 0) : v(0, 1, 0).cross(ahead).normalize();
    const up = ahead.clone().cross(side).normalize();
    return Array.from({ length: sides }, (_, j) => {
      const a = (j + 0.5) / sides * Math.PI * 2, r = points[i][3];
      return p.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
    });
  });
  loft(b, rings, color);
}

// a wheel standing upright, turning about the x axis: tyre, rim and hub
export function wheel(b, x, y, z, radius, width, { tyre = '#2f2836', rim = '#a5aebb', hub = '#6e7486' } = {}) {
  const ring = (r, dx) => Array.from({ length: 12 }, (_, j) => { const a = (j + 0.5) / 12 * Math.PI * 2; return v(x + dx, y + Math.sin(a) * r, z + Math.cos(a) * r); });
  const w = width / 2;
  loft(b, [ring(radius * 0.8, -w), ring(radius, -w * 0.7), ring(radius, w * 0.7), ring(radius * 0.8, w)], tyre);
  for (const s of [-1, 1]) loft(b, [ring(radius * 0.62, s * w * 0.9), ring(radius * 0.55, s * (w + 0.02))], (i) => (i ? hub : rim));
}

// a little seeded random, so code-made models come out the same every time
export function seededRandom(seed = 7) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}
