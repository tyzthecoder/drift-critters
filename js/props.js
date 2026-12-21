import * as THREE from 'three';
import { Builder, COLORED } from './builder.js';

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
  crate: geometry((b) => {
    box(b, -0.5, 0.5, 0, 1, -0.5, 0.5, '#c9975f');
    for (const y of [0.02, 0.86]) box(b, -0.52, 0.52, y, y + 0.14, -0.52, 0.52, '#9c6a3c');
    for (const x of [-0.5, 0.36]) box(b, x - 0.02, x + 0.16, 0, 1, -0.52, 0.52, '#9c6a3c');
  }),
  barrel: geometry((b) => {
    round(b, 0.38, 0.45, 0, 0.5, '#b07a4a');
    round(b, 0.45, 0.38, 0.5, 1.0, '#b07a4a');
    for (const y of [0.15, 0.78]) round(b, 0.44, 0.45, y, y + 0.08, '#5e5652', 8, false);
  }),
  bin: geometry((b) => { // a city rubbish bin
    round(b, 0.3, 0.34, 0, 0.85, '#4f8f6a', 8, false);
    round(b, 0.37, 0.37, 0.85, 0.95, '#3d7356');
  }),
  pot: geometry((b) => { // a clay pot
    round(b, 0.2, 0.42, 0, 0.45, '#c9774a', 7, false);
    round(b, 0.42, 0.22, 0.45, 0.85, '#c9774a', 7, false);
    round(b, 0.26, 0.28, 0.85, 1.0, '#a85f38');
  }),
  hay: geometry((b) => { // a round hay bale on its side
    for (let k = 0; k < 8; k++) {
      const a0 = k / 8 * Math.PI * 2, a1 = (k + 1) / 8 * Math.PI * 2, r = 0.6;
      const p = (a, x) => v(x, 0.6 + Math.cos(a) * r, Math.sin(a) * r);
      b.quad(p(a0, -0.6), p(a1, -0.6), p(a1, 0.6), p(a0, 0.6), k % 2 ? '#e8c46a' : '#d9b257', v(0, Math.cos(a0 + 0.4), Math.sin(a0 + 0.4)));
      b.tri(v(0.6, 0.6, 0), p(a1, 0.6), p(a0, 0.6), '#c9a24a');
      b.tri(v(-0.6, 0.6, 0), p(a0, -0.6), p(a1, -0.6), '#c9a24a');
    }
  }),
  // corner signs: a red board on two legs with three white chevrons pointing the way round (left or right as you look at it)
  chevron_l: geometry((b) => chevron(b, -1)),
  chevron_r: geometry((b) => chevron(b, 1)),
  // a stack of three old tyres with a painted band, at the apex of a big corner
  tyres: geometry((b) => {
    for (let t = 0; t < 3; t++) {
      round(b, 0.42, 0.42, t * 0.3, t * 0.3 + 0.28, t === 1 ? '#d66a60' : '#2f2836', 9, false);
      round(b, 0.2, 0.2, t * 0.3 + 0.27, t * 0.3 + 0.29, '#4a4452', 9);
    }
  }),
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
