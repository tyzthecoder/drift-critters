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
};
