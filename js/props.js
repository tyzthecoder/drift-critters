import * as THREE from 'three';
import { Builder, COLORED } from './builder.js?v=20261224-moonlight';
import * as S from './shapes.js?v=20261224-moonlight';

// Small props made in code instead of Blender: smashable bits to put beside the road.
// Each returns one geometry with colours, standing on y = 0, about a metre big.
const v = (x, y, z) => new THREE.Vector3(x, y, z);
function box(b, x0, x1, y0, y1, z0, z1, color) {
  b.box([v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1)], [v(x0, y1, z0), v(x1, y1, z0), v(x1, y1, z1), v(x0, y1, z1)], color);
}
function round(b, r0, r1, y0, y1, color, sides = 8, lid = true) {
  for (let k = 0; k < sides; k++) {
    const a0 = k / sides * Math.PI * 2, a1 = (k + 1) / sides * Math.PI * 2;
    const p = (r, a, y) => v(Math.sin(a) * r, y, Math.cos(a) * r);
    b.quad(p(r0, a0, y0), p(r0, a1, y0), p(r1, a1, y1), p(r1, a0, y1), color, v(Math.sin(a0 + 0.2), 0, Math.cos(a0 + 0.2)));
    if (lid) b.tri(v(0, y1, 0), p(r1, a0, y1), p(r1, a1, y1), color);
  }
}
const geometry = (draw) => () => { const b = new Builder(); draw(b); return b.mesh(COLORED).geometry; };

export const PROPS = {
  // a wooden crate: light boards in a dark frame, a cross brace on every side
  crate: geometry((b) => {
    const light = '#d0a067', dark = '#8f5f36', seam = '#b07f4d';
    S.block(b, -0.48, 0.48, 0.02, 0.98, -0.48, 0.48, (i, j) => (j % 2 ? light : '#c89660'), 0.02);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S.block(b, x * 0.5 - 0.07, x * 0.5 + 0.07, 0, 1, z * 0.5 - 0.07, z * 0.5 + 0.07, dark, 0.02); // corner posts
    for (const y of [0, 0.88]) {
      S.block(b, -0.5, 0.5, y, y + 0.12, -0.52, -0.42, dark, 0.02); S.block(b, -0.5, 0.5, y, y + 0.12, 0.42, 0.52, dark, 0.02);
      S.block(b, -0.52, -0.42, y, y + 0.12, -0.5, 0.5, dark, 0.02); S.block(b, 0.42, 0.52, y, y + 0.12, -0.5, 0.5, dark, 0.02);
    }
    // braces corner to corner, and board seams, laid just on each face
    const face = (o, ax, bx) => (u, w) => o.clone().addScaledVector(ax, u).addScaledVector(bx, w);
    for (const [o, ax, bx, n] of [[v(0, 0.5, 0.505), v(1, 0, 0), v(0, 1, 0), v(0, 0, 1)], [v(0, 0.5, -0.505), v(-1, 0, 0), v(0, 1, 0), v(0, 0, -1)],
      [v(0.505, 0.5, 0), v(0, 0, -1), v(0, 1, 0), v(1, 0, 0)], [v(-0.505, 0.5, 0), v(0, 0, 1), v(0, 1, 0), v(-1, 0, 0)]]) {
      const at = face(o, ax, bx);
      b.quad(at(-0.4, -0.3), at(-0.3, -0.38), at(0.4, 0.3), at(0.3, 0.38), dark, n);
      for (const u of [-0.14, 0.14]) b.quad(at(u - 0.008, -0.38), at(u + 0.008, -0.38), at(u + 0.008, 0.38), at(u - 0.008, 0.38), seam, n);
    }
    for (const x of [-0.2, 0, 0.2]) b.quad(v(x - 0.008, 1.005, -0.42), v(x + 0.008, 1.005, -0.42), v(x + 0.008, 1.005, 0.42), v(x - 0.008, 1.005, 0.42), seam);
  }),
  // an oak barrel: bulging staves, iron hoops, a lid with a bung
  barrel: geometry((b) => {
    const staves = (i, j) => (j % 2 ? '#b98352' : '#a87244');
    S.lathe(b, [[0.36, 0], [0.42, 0.12], [0.46, 0.3], [0.48, 0.5], [0.46, 0.7], [0.42, 0.88], [0.36, 1.0]], staves, { sides: 14 });
    for (const [y, r] of [[0.08, 0.41], [0.3, 0.468], [0.66, 0.468], [0.88, 0.43]]) S.lathe(b, [[r + 0.012, y], [r + 0.022, y + 0.035], [r + 0.012, y + 0.07]], '#55505a', { sides: 14 });
    S.lathe(b, [[0.33, 0.985], [0.33, 1.01]], '#8f5f36', { sides: 14 });
    S.lathe(b, [[0.06, 1.0], [0.05, 1.03]], '#5e3f26', { sides: 6, at: v(0.15, 0, 0.05) });
  }),
  // a wheelie bin: tapered tub, ridges, a lid with a handle, two little wheels at the back
  bin: geometry((b) => {
    const green = '#4f8f6a', dark = '#3d7356';
    S.lathe(b, [[0.26, 0.04], [0.3, 0.3], [0.33, 0.82]], (i) => green, { sides: 12, squash: 0.85 });
    for (const y of [0.3, 0.55]) S.lathe(b, [[0.3 + y * 0.06, y], [0.315 + y * 0.06, y + 0.03], [0.3 + y * 0.06, y + 0.06]], dark, { sides: 12, squash: 0.85 });
    S.lathe(b, [[0.36, 0.82], [0.37, 0.86], [0.34, 0.92], [0.2, 0.95]], dark, { sides: 12, squash: 0.85 });
    S.tube(b, [[-0.16, 0.86, -0.27, 0.025], [-0.16, 0.9, -0.34, 0.025], [0.16, 0.9, -0.34, 0.025], [0.16, 0.86, -0.27, 0.025]], '#2f2836', 5);
    for (const x of [-0.2, 0.2]) S.wheel(b, x, 0.09, -0.26, 0.09, 0.06);
  }),
  // a clay pot with a rim and a painted band
  pot: geometry((b) => {
    S.lathe(b, [[0.18, 0], [0.32, 0.14], [0.42, 0.42], [0.38, 0.66], [0.24, 0.82], [0.22, 0.9], [0.29, 0.95], [0.29, 1.0], [0.2, 1.0]],
      (i) => (i === 2 ? '#e8bd66' : i === 3 ? '#a85f38' : i >= 5 ? '#b5653d' : '#c9774a'), { sides: 12 });
  }),
  // a round hay bale on its side, wrapped in two green straps, a swirl on each end
  hay: geometry((b) => {
    const sides = 14, ring = (x, r) => Array.from({ length: sides }, (_, j) => { const a = (j + 0.5) / sides * Math.PI * 2; return v(x, 0.6 + Math.cos(a) * r, Math.sin(a) * r); });
    const xs = [-0.62, -0.6, -0.36, -0.3, 0.3, 0.36, 0.6, 0.62], straps = [2, 4];
    S.loft(b, xs.map((x, i) => ring(x, i === 0 || i === xs.length - 1 ? 0.54 : 0.6)), (i, j) => (straps.includes(i) ? '#5d9b4f' : j % 2 ? '#e8c46a' : '#dcb658'));
    for (const s of [-1, 1]) for (const [r, color, out] of [[0.42, '#c9a24a', 0.006], [0.24, '#b8913f', 0.012]]) S.loft(b, [ring(s * (0.62 + out), r), ring(s * (0.626 + out), r * 0.92)], color);
  }),
  // a stack of three old tyres with a painted band, at the apex of a big corner
  tyres: geometry((b) => {
    for (let t = 0; t < 3; t++) {
      const y = t * 0.3, turn = t * 0.4;
      S.lathe(b, [[0.3, y], [0.4, y + 0.02], [0.44, y + 0.14], [0.4, y + 0.27], [0.3, y + 0.29]], (i) => (t === 1 && i === 1 || t === 1 && i === 2 ? '#d66a60' : '#2f2836'), { sides: 12, turn });
      S.lathe(b, [[0.23, y + 0.291], [0.0, y + 0.292]], '#17131c', { sides: 12 });
    }
  }),
  // under water: a big sea snail's shell, and a painted jar from the drowned city
  shell: geometry((b) => {
    const cream = '#fbefdc', pink = '#f2b3a0';
    S.lathe(b, [[0.3, 0], [0.46, 0.18], [0.42, 0.4], [0.3, 0.48], [0.32, 0.6], [0.2, 0.74], [0.21, 0.84], [0.1, 0.96], [0.02, 1.12]], (i, j) => ((i + (j >> 1)) % 2 ? cream : pink), { sides: 12 });
    S.ball(b, v(0, 0.18, 0.42), [0.24, 0.2, 0.12], '#e58f86', { sides: 8, rings: 3 });
  }),
  urn: geometry((b) => {
    S.lathe(b, [[0.2, 0], [0.16, 0.08], [0.36, 0.36], [0.4, 0.58], [0.28, 0.82], [0.14, 0.92], [0.15, 1.04], [0.26, 1.12]], (i, j) => (i === 3 ? '#e6c25a' : i === 2 ? (j % 2 ? '#3f8f9a' : '#e9efe2') : '#5aa7a0'), { sides: 12 });
    for (const s of [-1, 1]) S.tube(b, [[s * 0.15, 1.0, 0, 0.035], [s * 0.38, 0.98, 0, 0.035], [s * 0.36, 0.72, 0, 0.035]], '#e6c25a', 5);
  }),
  // corner signs: a red board on two legs with three white chevrons pointing the way round (left or right as you look at it)
  chevron_l: geometry((b) => chevron(b, -1)),
  chevron_r: geometry((b) => chevron(b, 1)),
  // the sign before a shortcut: a big arrow pointing to it
  arrow_l: geometry((b) => arrowSign(b, -1)),
  arrow_r: geometry((b) => arrowSign(b, 1)),
};

// facing +Z; `way` -1 points to the left of whoever looks at it, 1 to the right
function chevron(b, way) {
  for (const x of [-0.9, 0.9]) box(b, x - 0.08, x + 0.08, 0, 2.3, -0.08, 0.08, '#2f2836');
  box(b, -1.3, 1.3, 1.1, 2.4, 0.08, 0.2, '#d66a60');
  const at = (x, y) => v(x * way, y, 0.21);
  for (const k of [-0.75, 0, 0.75]) {
    b.quad(at(k + 0.25, 1.75), at(k + 0.09, 1.75), at(k - 0.21, 2.15), at(k - 0.05, 2.15), '#f7efdf', v(0, 0, 1));
    b.quad(at(k + 0.25, 1.75), at(k - 0.05, 1.35), at(k - 0.21, 1.35), at(k + 0.09, 1.75), '#f7efdf', v(0, 0, 1));
  }
}
function arrowSign(b, way) {
  box(b, -0.1, 0.1, 0, 3.2, -0.1, 0.1, '#8f6748');
  box(b, -1.4, 1.4, 2.0, 3.3, 0.1, 0.22, '#e8bd66');
  const at = (x, y) => v(x * way, y, 0.23);
  b.quad(at(-1.0, 2.53), at(0.3, 2.53), at(0.3, 2.77), at(-1.0, 2.77), '#2f2836', v(0, 0, 1));
  b.tri(at(0.3, 2.23), at(1.05, 2.65), at(0.3, 3.07), '#2f2836');
  b.tri(at(0.3, 3.07), at(1.05, 2.65), at(0.3, 2.23), '#2f2836');
}
