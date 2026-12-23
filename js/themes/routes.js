import * as THREE from 'three';
import { Builder, COLORED } from '../builder.js?v=20261225-moonlight';
import * as S from '../shapes.js?v=20261225-moonlight';
import { LIT } from './landscape.js?v=20261225-moonlight';

// Every route besides the main road gets a face of its own: a gate where it starts, things beside it that belong together, and one
// landmark on the inside of its biggest bend. A route in tracks.js picks a style: { style: 'woods' }. A style is a list of small
// models (they stand beside the road) and a landmark. Each is drawn as (d) => { ... } round the origin, facing the road (+z).
export const ROUTES = {
  every: 8.5,        // metres between two things, left and right in turn
  out: [2.9, 5.4],   // metres from the edge of the route
  landmarkRoom: 5.5, // metres of clear ground a landmark needs
};

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const TURN = Math.PI * 2;
const wood = '#8f6748', plank = '#b58d68', stone = '#a9a5a0', cream = '#f7efdf', red = '#d66a60';

// drawing kit: shapes round the origin, put in the right place afterwards. glow goes to a second pile that shines by itself
const kit = (random, look) => kitOf(new Builder(), new Builder(), random, look);
export function kitOf(solid, glow, random, look) {
  const d = {
    solid, glow, random, look,
    box: (x0, x1, y0, y1, z0, z1, c, b = 0.03) => S.block(solid, x0, x1, y0, y1, z0, z1, c, b),
    pole: (x, z, h, r, c, y = 0, top = r) => S.lathe(solid, [[r, y - 0.3], [top, y + h]], c, { sides: 7, at: v(x, 0, z) }),
    lathe: (x, z, profile, c, sides = 9) => S.lathe(solid, profile, c, { sides, at: v(x, 0, z) }),
    ball: (x, y, z, size, c, o) => S.ball(solid, v(x, y, z), size, c, { sides: 8, rings: 4, ...o }),
    tube: (points, c, sides = 6) => S.tube(solid, points, c, sides),
    light: (x, y, z, size, c, power = 1.6) => S.ball(glow, v(x, y, z), size, new THREE.Color(c).multiplyScalar(power), { sides: 7, rings: 3 }),
    glowTube: (points, c, power = 1.5) => S.tube(glow, points, new THREE.Color(c).multiplyScalar(power), 5),
    rock: (x, y, z, size, c, o) => S.ball(solid, v(x, y, z), size, c, { sides: 6, rings: 3, shape: (p) => p.multiplyScalar(0.8 + 0.35 * Math.abs(Math.sin(p.x * 7 + p.z * 5 + size[0]))), ...o }),
    spike: (x, z, h, r, c, lean = 0) => S.tube(solid, [[x, -0.4, z, r], [x + lean * 0.4, h * 0.55, z, r * 0.7], [x + lean, h, z, 0.03]], c, 6),
  };
  return d;
}
const pick = (d, list) => list[Math.floor(d.random() * list.length)];

const lantern = (color) => (d) => { d.pole(0, 0, 2.5, 0.09, wood); d.box(0, 0.75, 2.36, 2.46, -0.05, 0.05, wood); d.box(0.45, 0.85, 1.68, 1.77, -0.2, 0.2, '#4a4048'); d.light(0.65, 1.98, 0, [0.19, 0.24, 0.19], color); d.box(0.4, 0.9, 2.2, 2.3, -0.25, 0.25, '#3a323c'); };
const crates = (d) => { d.box(-0.7, 0.3, 0, 1, -0.5, 0.5, plank); d.box(0.35, 1.1, 0, 0.75, -0.3, 0.45, '#a87b57'); d.box(-0.5, 0.2, 1, 1.6, -0.35, 0.35, '#c49a6c'); };
const bush = (c, dots) => (d) => { for (let k = 0; k < 4; k++) d.ball(Math.sin(k * 1.9) * 0.6, 0.45 + (k % 2) * 0.25, Math.cos(k * 1.9) * 0.45, [0.62, 0.55, 0.6], pick(d, c)); if (dots) for (let k = 0; k < 7; k++) d.ball(Math.sin(k * 0.9) * 0.95, 0.5 + (k % 3) * 0.2, Math.cos(k * 0.9) * 0.8, 0.12, dots, { sides: 5, rings: 2 }); };
const crystal = (colors) => (d) => { for (let k = 0; k < 5; k++) { const a = k * 1.3, h = 0.9 + d.random() * 1.7, r = 0.2 + d.random() * 0.18; S.tube(d.glow, [[Math.sin(a) * 0.35, -0.2, Math.cos(a) * 0.35, r], [Math.sin(a) * 0.6, h * 0.8, Math.cos(a) * 0.6, r * 0.8], [Math.sin(a) * 0.7, h, Math.cos(a) * 0.7, 0.02]], new THREE.Color(pick(d, colors)).multiplyScalar(0.95), 5); } d.rock(0, 0.1, 0, [0.9, 0.35, 0.8], '#5d5870'); };
const column = (c, broken) => (d) => { const h = broken ? 1.4 + d.random() * 1.6 : 4; d.box(-0.65, 0.65, -0.2, 0.35, -0.65, 0.65, c[1]); d.lathe(0, 0, [[0.5, 0.35], [0.42, 0.6], [0.4, h - 0.3], [0.46, h]], (i, j) => c[j % 2], 12); if (!broken) d.box(-0.62, 0.62, h, h + 0.4, -0.62, 0.62, c[1]); else d.box(0.9, 1.7, -0.1, 0.55, -0.3, 0.6, c[0], 0.1); };
const statue = (c, head) => (d) => { d.box(-0.7, 0.7, -0.2, 0.8, -0.7, 0.7, c[1]); d.lathe(0, 0, [[0.55, 0.8], [0.62, 1.5], [0.4, 2.2], [0.2, 2.45]], c[0], 9); d.ball(0, 2.8, 0.05, [0.46, 0.44, 0.44], c[0]); for (const s of [-1, 1]) { d.lathe(s * 0.28, 0, [[0.16, 3.05], [0.02, 3.5]], c[1], 5); d.ball(s * 0.17, 2.86, 0.44, [0.07, 0.1, 0.05], head, { sides: 6, rings: 2 }); } d.tube([[0.4, 1.7, 0.2, 0.15], [0.62, 1.4, 0.5, 0.13]], c[0]); d.tube([[-0.4, 1.7, 0.2, 0.15], [-0.62, 1.4, 0.5, 0.13]], c[0]); };
const stall = (d) => { const a = pick(d, [[red, cream], ['#58aea6', cream], ['#e8bd66', cream], ['#8573a8', cream]]); for (const x of [-1.3, 1.3]) for (const z of [-0.7, 0.7]) d.pole(x, z, 2.4, 0.06, wood); d.box(-1.4, 1.4, 0.75, 0.95, -0.7, 0.8, plank); d.box(-1.35, 1.35, 0, 0.75, -0.6, 0.7, '#8f6748'); for (let k = 0; k < 6; k++) { d.solid.quad(v(-1.6 + k * 0.533, 2.3, 1.15), v(-1.067 + k * 0.533, 2.3, 1.15), v(-1.067 + k * 0.533, 2.8, -0.9), v(-1.6 + k * 0.533, 2.8, -0.9), a[k % 2]); d.ball(-1.1 + k * 0.44, 1.05, 0.2, 0.17, pick(d, ['#d66a60', '#e8a04e', '#8db96b', '#f0d35e'])); } };
const tent = (d) => { const c = pick(d, [red, '#58aea6', '#e8bd66']); for (let k = 0; k < 4; k++) { const a = k * TURN / 4 + 0.785, b = a + TURN / 4; S.tri(d.solid, v(Math.sin(a) * 1.7, 0, Math.cos(a) * 1.7), v(Math.sin(b) * 1.7, 0, Math.cos(b) * 1.7), v(0, 2.3, 0), k === 3 ? new THREE.Color(c).multiplyScalar(0.6) : k % 2 ? c : cream, v(Math.sin(a + 0.785), 0.4, Math.cos(a + 0.785))); } d.pole(0, 0, 2.6, 0.05, wood); };
const fire = (d) => { for (let k = 0; k < 7; k++) d.rock(Math.sin(k * 0.9) * 0.65, 0.05, Math.cos(k * 0.9) * 0.65, [0.2, 0.17, 0.2], '#7f7a78'); d.tube([[-0.5, 0.1, 0, 0.09], [0.5, 0.25, 0.1, 0.09]], wood); d.tube([[0, 0.1, -0.5, 0.09], [0.1, 0.25, 0.5, 0.09]], '#7d5a43'); S.lathe(d.glow, [[0.3, 0.15], [0.34, 0.4], [0.16, 0.85], [0.02, 1.25]], '#ff9a4a', { sides: 6 }); d.light(0, 0.4, 0, [0.18, 0.3, 0.18], '#ffe08a', 1.8); };
const signpost = (d) => { d.pole(0, 0, 2.3, 0.1, wood); for (const [y, s, c] of [[1.95, 1, cream], [1.5, -1, '#e8bd66']]) { d.box(Math.min(0, s * 1.1), Math.max(0, s * 1.1), y - 0.17, y + 0.17, 0.08, 0.15, c); S.tri(d.solid, v(s * 1.1, y - 0.26, 0.12), v(s * 1.1, y + 0.26, 0.12), v(s * 1.45, y, 0.12), c, v(0, 0, 1)); } };
const stump = (d) => { d.lathe(0, 0, [[0.7, -0.2], [0.55, 0.15], [0.5, 0.65]], (i, j) => (j % 2 ? '#7d5a43' : '#8f6b52'), 9); d.lathe(0, 0, [[0.46, 0.65], [0.05, 0.68]], '#d9b98c', 9); d.ball(0.6, 0.35, 0.2, [0.2, 0.1, 0.2], red, { rings: 3 }); d.ball(0.52, 0.55, -0.15, [0.15, 0.08, 0.15], red, { rings: 3 }); };
const logs = (d) => { for (const [x, y] of [[-0.55, 0.3], [0, 0.3], [0.55, 0.3], [-0.28, 0.78], [0.28, 0.78], [0, 1.26]]) { d.tube([[x, y, -1.2, 0.28], [x, y, 1.2, 0.28]], pick(d, ['#8f6748', '#7d5a43', '#a87b57']), 8); for (const z of [-1.21, 1.21]) d.ball(x, y, z, [0.2, 0.2, 0.03], '#e0c398', { rings: 2 }); } };
const scarecrow = (d) => { d.pole(0, 0, 2.2, 0.07, wood); d.box(-0.95, 0.95, 1.5, 1.62, -0.05, 0.05, wood); d.lathe(0, 0, [[0.42, 0.75], [0.36, 1.2], [0.3, 1.7]], '#6f8fb5', 8); d.box(-0.95, -0.25, 1.42, 1.7, -0.12, 0.12, '#6f8fb5'); d.box(0.25, 0.95, 1.42, 1.7, -0.12, 0.12, '#6f8fb5'); d.ball(0, 2.02, 0, 0.3, '#ecd09a'); d.lathe(0, 0, [[0.6, 2.2], [0.28, 2.25], [0.2, 2.6], [0.03, 2.65]], '#b98a4a', 9); };
const pots = (d) => { for (const [x, z, k] of [[0, 0, 1.3], [0.8, 0.25, 0.9], [-0.7, 0.3, 0.75]]) d.lathe(x, z, [[0.25 * k, 0], [0.48 * k, 0.45 * k], [0.4 * k, 0.8 * k], [0.2 * k, 0.95 * k], [0.28 * k, 1.1 * k]], (i) => (i === 1 ? '#f0dcae' : '#c9704a'), 9); };
const boat = (d) => { const c = pick(d, ['#d66a60', '#58aea6', '#7fb2cc']); const r = (z, w, y) => [v(-w, y + 0.62, z), v(-w * 0.6, y, z), v(w * 0.6, y, z), v(w, y + 0.62, z)]; S.loft(d.solid, [r(-1.6, 0.55, 0), r(0, 0.75, -0.05), r(1.2, 0.5, 0.02), r(1.9, 0.08, 0.22)], (i, j) => (j === 3 ? '#e8d6b4' : c)); d.box(-0.6, 0.6, 0.5, 0.6, -0.4, -0.1, plank); };
const boards = (d) => { for (const [x, c, t] of [[-0.6, '#e8bd66', 0.12], [0, '#58aea6', -0.05], [0.6, '#e5959e', 0.1]]) S.ball(d.solid, v(x + t, 1.25, 0), [0.27, 1.4, 0.07], c, { sides: 8, rings: 7 }); d.box(-1, 1, 0.75, 0.87, -0.2, -0.08, wood); };
const rockpile = (c) => (d) => { d.rock(0, 0.5, 0, [1.1, 0.9, 1], c[0]); d.rock(0.9, 0.25, 0.4, [0.6, 0.5, 0.6], c[1]); d.rock(-0.8, 0.2, 0.5, [0.5, 0.4, 0.5], c[1]); };
const spire = (c) => (d) => { const h = 3 + d.random() * 2.5; let y = -0.4, r = 1.3; while (y < h) { const t = 0.7 + d.random() * 0.5; d.lathe(0, 0, [[r, y], [r * 0.94, y + t]], pick(d, c), 7); y += t; r *= 0.86; } };
const barrier = (d) => { for (const x of [-0.8, 0.8]) d.box(x - 0.06, x + 0.06, 0, 1.05, -0.3, 0.3, '#4f5f7d'); for (let k = 0; k < 5; k++) for (const y of [0.45, 0.8]) d.box(-1 + k * 0.4, -0.6 + k * 0.4, y, y + 0.24, -0.06, 0.06, (k + (y > 0.5 ? 1 : 0)) % 2 ? cream : '#e8a03c', 0); d.light(0.8, 1.15, 0, 0.11, '#ffb347'); };
const girders = (d) => { for (let k = 0; k < 4; k++) { const y = 0.1 + Math.floor(k / 2) * 0.4, x = (k % 2) * 0.7 - 0.35; d.box(x - 0.16, x + 0.16, y, y + 0.07, -1.8, 1.8, '#c9704a', 0); d.box(x - 0.04, x + 0.04, y + 0.07, y + 0.27, -1.8, 1.8, '#b0603e', 0); d.box(x - 0.16, x + 0.16, y + 0.27, y + 0.34, -1.8, 1.8, '#c9704a', 0); } };
const mixer = (d) => { d.box(-0.7, 0.7, 0.35, 0.6, -0.5, 0.5, '#4f5f7d'); S.ball(d.solid, v(0, 1.35, 0), [0.75, 0.75, 0.75], '#e8a03c', { sides: 9, rings: 5 }); d.tube([[0.4, 1.6, 0, 0.5], [0.95, 1.95, 0, 0.3]], '#e8a03c', 9); S.wheel(d.solid, -0.8, 0.35, 0, 0.35, 0.15); S.wheel(d.solid, 0.8, 0.35, 0, 0.35, 0.15); };
const neonSign = (d) => { const c = pick(d, ['#ff6fa8', '#5ce1e6', '#ffd97a', '#b56bff']); d.pole(0, 0, 3, 0.09, '#2f2c48'); d.box(-0.9, 0.9, 1.9, 3.3, -0.1, 0.1, '#28243f'); d.glowTube([[-0.8, 2, 0.13, 0.045], [0.8, 2, 0.13, 0.045], [0.8, 3.2, 0.13, 0.045], [-0.8, 3.2, 0.13, 0.045], [-0.8, 2, 0.13, 0.045]], c); const w = pick(d, [[[-0.4, 2.6], [0, 2.95], [0.4, 2.6], [0, 2.25], [-0.4, 2.6]], [[-0.45, 2.3], [-0.2, 2.9], [0.05, 2.3], [0.3, 2.9], [0.5, 2.3]], [[0.4, 2.9], [-0.35, 2.75], [0.35, 2.45], [-0.4, 2.3]]]); d.glowTube(w.map(([x, y]) => [x, y, 0.14, 0.05]), '#fff3c4'); };
const vending = (d) => { d.box(-0.55, 0.55, 0, 2, -0.4, 0.4, pick(d, ['#d66a60', '#4f6f9a', '#58aea6'])); S.block(d.glow, -0.42, 0.42, 0.85, 1.8, 0.4, 0.43, '#d8f3ff', 0); for (let k = 0; k < 9; k++) d.box(-0.34 + (k % 3) * 0.26, -0.18 + (k % 3) * 0.26, 0.95 + Math.floor(k / 3) * 0.28, 1.15 + Math.floor(k / 3) * 0.28, 0.42, 0.47, ['#d66a60', '#e8bd66', '#58aea6'][k % 3], 0); };
const cactus = (d) => { d.lathe(0, 0, [[0.36, -0.2], [0.42, 1.4], [0.3, 2.3], [0.05, 2.5]], (i, j) => (j % 2 ? '#6f9a58' : '#5d8549'), 8); d.tube([[0.35, 1, 0, 0.2], [0.85, 1.1, 0, 0.2], [0.9, 1.8, 0, 0.16]], '#6f9a58', 7); d.tube([[-0.3, 1.3, 0, 0.18], [-0.75, 1.4, 0, 0.18], [-0.8, 1.95, 0, 0.14]], '#5d8549', 7); d.ball(0, 2.55, 0, [0.2, 0.12, 0.2], '#f08aa8'); };
const bones = (d) => { d.ball(0, 0.4, 0.5, [0.45, 0.4, 0.55], '#efe6d2'); for (const s of [-1, 1]) { d.tube([[s * 0.35, 0.65, 0.4, 0.09], [s * 0.85, 1, 0.5, 0.07], [s * 1, 1.45, 0.7, 0.02]], '#efe6d2'); d.ball(s * 0.2, 0.45, 0.95, [0.1, 0.12, 0.08], '#4a4048', { sides: 6, rings: 2 }); } for (let k = 0; k < 4; k++) for (const s of [-1, 1]) d.tube([[0, 0.15, -0.3 - k * 0.45, 0.06], [s * 0.5, 0.75, -0.3 - k * 0.45, 0.06], [s * 0.25, 1.15, -0.3 - k * 0.45, 0.04]], '#e4d8bf', 5); };
const candles = (d) => { d.box(-0.6, 0.6, -0.1, 0.6, -0.35, 0.35, '#8d8a99', 0.06); for (const [x, h] of [[-0.35, 0.45], [0, 0.7], [0.32, 0.35]]) { d.lathe(x, 0, [[0.1, 0.6], [0.09, 0.6 + h]], cream, 7); S.lathe(d.glow, [[0.05, 0.62 + h], [0.09, 0.72 + h], [0.01, 0.9 + h]], '#ffd27a', { sides: 5, at: v(x, 0, 0) }); } };
const brokenWall = (c) => (d) => { for (let k = 0; k < 6; k++) for (let y = 0; y < 3 - Math.abs(k - 2) * 0.6; y++) d.box(-1.8 + k * 0.6 + (y % 2) * 0.12, -1.24 + k * 0.6 + (y % 2) * 0.12, y * 0.5, y * 0.5 + 0.46, -0.25, 0.25, c[(k + y) % c.length], 0.04); };
const umbrella = (d) => { const c = pick(d, [red, '#58aea6', '#e8bd66', '#7fb2cc']); d.pole(0, 0, 2.3, 0.05, cream); for (let k = 0; k < 8; k++) { const a = k / 8 * TURN, b = a + TURN / 8; S.tri(d.solid, v(0, 2.65, 0), v(Math.sin(a) * 1.5, 2.05, Math.cos(a) * 1.5), v(Math.sin(b) * 1.5, 2.05, Math.cos(b) * 1.5), k % 2 ? cream : c, v(0, 1, 0)); } d.box(0.5, 1.2, 0, 0.12, -0.8, 0.9, c); };
// ---- under water
const coral = (colors) => (d) => { const c = pick(d, d.colors ?? colors), dark = new THREE.Color(c).multiplyScalar(0.75), kind = Math.floor(d.random() * 4);
  if (kind === 0) { const grow = (x, y, z, r, a, n) => { const h = 0.55 + d.random() * 0.4, x1 = x + Math.sin(a) * 0.35 * (3 - n), z1 = z + Math.cos(a) * 0.35 * (3 - n); d.tube([[x, y, z, r], [x1, y + h, z1, r * 0.75]], n > 1 ? c : dark, 6); if (n) for (const k of [-1, 1]) grow(x1, y + h, z1, r * 0.72, a + k * (0.8 + d.random() * 0.5), n - 1); else d.ball(x1, y + h, z1, r * 0.95, cream, { sides: 5, rings: 2 }); }; for (const a of [0, 2.1, 4.2]) grow(Math.sin(a) * 0.2, -0.1, Math.cos(a) * 0.2, 0.19, a, 2); }
  else if (kind === 1) { for (let k = 0; k < 5; k++) { const a = k * 1.4, r = 0.45 * Math.min(k, 1), h = 0.8 + d.random() * 1.3; d.lathe(Math.sin(a) * r * 1.4, Math.cos(a) * r * 1.4, [[0.22, -0.2], [0.3, h * 0.7], [0.36, h], [0.2, h - 0.12], [0.12, h - 0.4]], (i) => (i < 2 ? c : dark), 9); } }
  else if (kind === 2) { d.ball(0, 0.35, 0, [1, 0.75, 0.95], (i, j) => ((i + j) % 2 ? c : dark), { sides: 14, rings: 7 }); d.ball(0.95, 0.15, 0.4, [0.5, 0.4, 0.5], (i, j) => ((i + j) % 2 ? c : dark), { sides: 10, rings: 5 }); }
  else for (const [x, t] of [[0, 0], [0.5, 0.7], [-0.5, -0.6]]) for (let k = 0; k < 6; k++) { const a = -1.1 + k * 0.37, b = a + 0.37, h = 1.9 - Math.abs(t), q = (g, r) => v(x + Math.sin(g) * r * Math.cos(t), 0.1 + Math.cos(g) * r, Math.sin(g) * r * Math.sin(t) + t * 0.3); d.solid.tri(q(a, 0.05), q(a, h * (0.8 + (k % 2) * 0.2)), q(b, h * (0.8 + ((k + 1) % 2) * 0.2)), k % 2 ? c : dark); d.solid.tri(q(a, 0.05), q(b, h * (0.8 + ((k + 1) % 2) * 0.2)), q(a, h * (0.8 + (k % 2) * 0.2)), k % 2 ? c : dark); } };
const shells = (d) => { const c = pick(d, ['#f6c3b0', '#f3dfae', '#e5b5d0']); d.lathe(0, 0, [[0.6, 0], [0.7, 0.3], [0.45, 0.75], [0.2, 1.1], [0.03, 1.4]], (i, j) => ((i + j) % 2 ? c : cream), 9); d.ball(0.9, 0.12, 0.4, [0.42, 0.18, 0.4], c); for (let k = 0; k < 5; k++) { const a = k * TURN / 5; d.tube([[-0.9, 0.12, 0.5, 0.16], [-0.9 + Math.sin(a) * 0.6, 0.1, 0.5 + Math.cos(a) * 0.6, 0.05]], '#f08a5c', 5); } };
const chest = (d) => { d.box(-0.75, 0.75, 0, 0.62, -0.48, 0.48, '#8a5a34', 0.05); for (let k = 0; k < 6; k++) d.ball(-0.5 + k * 0.2, 0.66 + (k % 2) * 0.08, 0, [0.2, 0.13, 0.28], '#ffd65a', { sides: 6, rings: 3 }); d.tube([[-0.75, 0.95, -0.55, 0.32], [0.75, 0.95, -0.55, 0.32]], '#9c6a3c', 8); for (const x of [-0.55, 0.55]) d.box(x - 0.06, x + 0.06, 0, 0.66, -0.5, 0.52, '#d9a63c', 0); d.light(0.15, 0.85, 0.15, 0.1, '#ff6f8a'); d.light(-0.25, 0.85, 0.2, 0.09, '#6fe3ff'); };
const anchor = (d) => { const c = '#6f7484'; d.tube([[0, 0, 0, 0.13], [0.3, 2.6, 0, 0.12]], c); d.tube([[-0.45, 2.15, 0, 0.1], [0.95, 2.0, 0, 0.1]], '#8a6a4c'); d.tube([[-1.1, 0.85, 0, 0.05], [-0.8, 0.3, 0, 0.13], [0, 0, 0, 0.16], [0.85, 0.12, 0, 0.13], [1.2, 0.6, 0, 0.05]], c); d.lathe(0.3, 0, [[0.26, 2.6], [0.26, 2.75]], c, 8); };
const cannon = (d) => { d.tube([[0, 0.7, -0.9, 0.34], [0, 0.85, 0.2, 0.28], [0, 1.0, 1.2, 0.22]], '#4f5462', 10); d.tube([[0, 1.0, 1.2, 0.29], [0, 1.03, 1.35, 0.29]], '#3f4452', 10); d.box(-0.5, 0.5, 0.15, 0.55, -0.9, 0.5, '#7a5236'); for (const z of [-0.6, 0.3]) for (const s of [-1, 1]) S.wheel(d.solid, s * 0.58, 0.28, z, 0.28, 0.14, { tyre: '#6b4630', rim: '#8a5a34' }); for (let k = 0; k < 4; k++) d.ball(1 + (k % 2) * 0.36, 0.18 + (k === 3 ? 0.3 : 0), 0.3 + Math.floor(k / 2) * 0.3, 0.19, '#3f4452', { sides: 7 }); };
const ribs = (d) => { for (let k = 0; k < 3; k++) for (const s of [-1, 1]) d.tube([[s * 0.3, -0.2, -1.4 + k * 1.3, 0.14], [s * 1.5, 0.9, -1.4 + k * 1.3, 0.13], [s * 1.55, 2.3 - (k + (s > 0 ? 1 : 0)) % 3 * 0.5, -1.4 + k * 1.3, 0.1]], k % 2 ? '#7a5236' : '#6b4630', 6); d.box(-0.2, 0.2, -0.1, 0.2, -1.9, 1.7, '#5f3f2b'); };
const kegs = (d) => { for (const [x, y, z, t] of [[-0.5, 0.45, 0, 0], [0.55, 0.45, 0.1, 0], [0.05, 1.2, 0, 1]]) S.tube(d.solid, [[x, y, z - 0.55, 0.34], [x, y, z - 0.25, 0.44], [x, y, z + 0.25, 0.44], [x, y, z + 0.55, 0.34]], t ? '#a87b57' : '#8f6748', 9); };
const urn = (d) => { d.box(-0.5, 0.5, -0.1, 0.7, -0.5, 0.5, '#b9cfca'); d.lathe(0, 0, [[0.2, 0.7], [0.5, 1.2], [0.42, 1.65], [0.18, 1.8], [0.34, 1.98]], (i) => (i === 1 ? '#e6c25a' : '#5aa7a0'), 10); };
const orb = (d) => { d.lathe(0, 0, [[0.55, -0.1], [0.4, 0.25], [0.2, 1.4], [0.42, 1.65]], '#cfe0d6', 9); d.light(0, 2.05, 0, 0.36, '#7ff5e6', 1.4); d.tube([[-0.42, 1.65, 0, 0.05], [-0.5, 2.1, 0, 0.05], [-0.25, 2.5, 0, 0.03]], '#e6c25a'); d.tube([[0.42, 1.65, 0, 0.05], [0.5, 2.1, 0, 0.05], [0.25, 2.5, 0, 0.03]], '#e6c25a'); };
const trident = (d) => { d.box(-0.4, 0.4, -0.1, 0.5, -0.4, 0.4, '#a9c2bb'); d.tube([[0, 0.5, 0, 0.08], [0, 3.2, 0, 0.07]], '#e6c25a'); d.tube([[-0.55, 3.9, 0, 0.02], [-0.5, 3.3, 0, 0.07], [0, 3.05, 0, 0.08], [0.5, 3.3, 0, 0.07], [0.55, 3.9, 0, 0.02]], '#e6c25a'); d.tube([[0, 3, 0, 0.08], [0, 4.1, 0, 0.02]], '#e6c25a'); };
const glowPlant = (colors) => (d) => { for (let k = 0; k < 6; k++) { const a = k * 1.05 + d.random(), h = 1 + d.random() * 1.6, x = Math.sin(a) * 0.55, z = Math.cos(a) * 0.55; d.tube([[x * 0.4, -0.1, z * 0.4, 0.07], [x * 0.8, h * 0.6, z * 0.8, 0.05], [x * 1.3, h, z * 1.3, 0.03]], '#2f4a66', 5); d.light(x * 1.3, h, z * 1.3, 0.13 + d.random() * 0.1, pick(d, colors), 1.5); } };
const tubeworms = (d) => { for (let k = 0; k < 8; k++) { const a = k * 2.4, r = 0.18 * Math.sqrt(k) * 1.4, h = 0.8 + d.random() * 1.6; d.tube([[Math.sin(a) * r, -0.2, Math.cos(a) * r, 0.12], [Math.sin(a) * r * 1.5, h, Math.cos(a) * r * 1.5, 0.11]], '#d9d3e6', 6); d.light(Math.sin(a) * r * 1.5, h + 0.12, Math.cos(a) * r * 1.5, [0.15, 0.24, 0.15], '#ff5f86', 1.15); } };
const chimney = (d) => { let y = -0.4, r = 1; for (let k = 0; k < 5; k++) { const h = 0.7 + d.random() * 0.4; d.lathe(Math.sin(k * 2) * 0.12, Math.cos(k * 2) * 0.12, [[r, y], [r * 0.85, y + h]], k % 2 ? '#3a3f58' : '#454b66', 7); y += h; r *= 0.82; } S.lathe(d.glow, [[r * 0.9, y - 0.1], [r * 0.5, y + 0.02]], '#ff8a4a', { sides: 7 }); };

const SANDSTONE = ['#e2be82', '#d3ad72'], MARBLE = ['#d6e4dc', '#b9cfca'], TOMB = ['#9a97a8', '#86839a'];
const CORALS = ['#ff7f8e', '#ffb05c', '#b98cf0', '#f57fc0', '#5fd0c0', '#ffd35e'], DEEP = ['#5ff2ff', '#8f7bff', '#ff6fd0', '#7dffb0'];

export const STYLES = {
  bailey: { own: true }, rest: { own: true }, // Moonlight Tavern builds its own sights beside its routes, see moonlight.js
  woods: { gate: '#8f6748', things: [logs, stump, lantern('#ffcf7a'), signpost, bush(['#d68a43', '#c4583f', '#c9a23a'])], landmark: (d) => { // a sawmill with a big blade
    d.box(-2.4, 2.4, 0, 2.6, -1.8, 1.8, '#a87b57', 0.05); for (let k = 0; k < 9; k++) d.box(-2.45 + k * 0.55, -2.37 + k * 0.55, 0, 2.6, -1.85, 1.85, '#8f6748', 0); for (const s of [-1, 1]) d.solid.quad(v(-2.8, 2.5, s * 2.2), v(2.8, 2.5, s * 2.2), v(2.8, 4, 0), v(-2.8, 4, 0), s > 0 ? '#b5553f' : '#a04a37'); d.box(-0.8, 0.8, 0, 1.9, 1.8, 1.9, '#5f4433'); S.wheel(d.solid, 3.1, 1.2, 0.4, 1.1, 0.08, { tyre: '#c9d3dc', rim: '#a5aebb' }); d.box(2.5, 3.9, 0, 0.8, -1.4, 1.6, plank); } },
  farm: { gate: '#d66a60', things: [scarecrow, crates, bush(['#7aa26b', '#8fb87a'], '#e2435a'), signpost, logs], landmark: (d) => { // a red barn
    d.box(-2.6, 2.6, 0, 3, -2, 2, '#c4583f', 0.05); for (const x of [-2.62, 2.42]) d.box(x, x + 0.2, 0, 3.05, 1.95, 2.08, cream, 0); d.box(-1.1, 1.1, 0, 2.2, 2, 2.1, cream, 0); d.box(-0.95, 0.95, 0, 2.05, 2.05, 2.16, '#a5452f', 0); d.tube([[-0.9, 0.1, 2.2, 0.07], [0.9, 2, 2.2, 0.07]], cream); d.tube([[0.9, 0.1, 2.2, 0.07], [-0.9, 2, 2.2, 0.07]], cream); for (const s of [-1, 1]) { d.solid.quad(v(s * 2.9, 2.9, -2.4), v(s * 2.9, 2.9, 2.4), v(s * 1.7, 4.3, 2.4), v(s * 1.7, 4.3, -2.4), '#6e6470', v(s, 1, 0)); d.solid.quad(v(s * 1.7, 4.3, -2.4), v(s * 1.7, 4.3, 2.4), v(0, 4.9, 2.4), v(0, 4.9, -2.4), '#7d7380', v(0, 1, 0)); } S.loft(d.solid, [[v(-2.6, 3, 2), v(2.6, 3, 2), v(1.65, 4.25, 2), v(0, 4.8, 2), v(-1.65, 4.25, 2)], [v(-2.6, 3, -2), v(2.6, 3, -2), v(1.65, 4.25, -2), v(0, 4.8, -2), v(-1.65, 4.25, -2)]], '#c4583f'); d.box(-0.5, 0.5, 3, 3.8, 2, 2.1, '#5f3f33', 0); } },
  crypt: { gate: '#8573a8', things: [candles, brokenWall(TOMB), column(TOMB, true), lantern('#9dffc8'), statue(TOMB, '#9dffc8')], landmark: (d) => { // a ruined chapel tower
    d.box(-1.8, 1.8, -0.3, 0.4, -1.8, 1.8, TOMB[1]); for (const [x, z, h] of [[-1.5, -1.5, 5.6], [1.5, -1.5, 5.2], [1.5, 1.5, 3.4], [-1.5, 1.5, 4.6]]) d.box(x - 0.35, x + 0.35, 0, h, z - 0.35, z + 0.35, TOMB[0], 0.05); d.box(-1.5, 1.5, 3, 3.5, -1.8, -1.3, TOMB[1]); d.box(-1.8, -1.3, 3.2, 3.7, -1.5, 1.5, TOMB[1]); d.lathe(0, 0, [[0.9, 1.4], [0.8, 1.7], [0.55, 2.3], [0.2, 2.6]], '#b59a5a', 10); d.light(0, 0.8, 0, 0.45, '#8dffd0', 1.3); } },
  market: { gate: '#e8bd66', things: [stall, crates, stall, lantern('#ffe08a'), kegs], landmark: (d) => { // a fountain
    d.lathe(0, 0, [[2.5, -0.1], [2.5, 0.6], [2.2, 0.6], [2.15, 0.25]], '#c9c1b4', 14); d.lathe(0, 0, [[2.15, 0.42], [0.1, 0.44]], '#7fc3cf', 14); d.lathe(0, 0, [[0.4, 0.3], [0.3, 1.4], [1.1, 1.65], [1.1, 1.8], [0.2, 1.75], [0.18, 2.6], [0.5, 2.75], [0.05, 2.9]], '#d8d0c4', 10); } },
  works: { gate: '#e8a03c', things: [barrier, girders, mixer, crates, barrier], landmark: (d) => { // a digger
    for (const s of [-1, 1]) d.box(s * 0.95 - 0.3, s * 0.95 + 0.3, 0, 0.75, -1.4, 1.4, '#3a3640', 0.2); d.box(-0.95, 0.95, 0.75, 1.5, -1.3, 1, '#e8a03c', 0.08); d.box(-0.9, 0.05, 1.5, 2.8, -0.4, 0.9, '#4f6f8a', 0.06); d.box(-0.95, 0.1, 2.75, 2.9, -0.5, 1, '#e8a03c', 0.03); d.tube([[0.5, 1.4, 0.8, 0.22], [0.5, 3.3, 2.2, 0.2], [0.5, 2.4, 3.8, 0.16]], '#e8a03c', 6); d.box(0.05, 0.95, 1.5, 2.4, 3.5, 4.2, '#4f5f7d', 0.1); } },
  neon: { gate: '#ff6fa8', glow: true, things: [neonSign, vending, neonSign, crates, lantern('#5ce1e6')], landmark: (d) => { // a giant noodle bowl
    d.pole(0, 0, 3, 0.35, '#2f2c48'); d.lathe(0, 0, [[0.9, 3], [1.9, 3.8], [2.2, 4.7], [2, 4.7]], (i, j) => (j % 2 ? '#d8486a' : '#c23a5c'), 14); d.lathe(0, 0, [[2, 4.6], [0.1, 4.65]], '#f0b96a', 14); for (let k = 0; k < 5; k++) d.glowTube([[-1.2 + k * 0.5, 4.7, -0.8, 0.09], [-1 + k * 0.5, 5.1, 0.1, 0.09], [-1.3 + k * 0.6, 4.7, 0.9, 0.09]], '#ffe9a8', 1.1); for (const x of [0.6, 1]) d.glowTube([[x, 4.6, 0.3, 0.07], [x + 1.4, 7, -0.5, 0.07]], '#5ce1e6'); d.light(-0.6, 4.75, 0.2, [0.5, 0.2, 0.5], '#ff9ac2', 1.2); } },
  ruins: { gate: '#d3ad72', things: [column(SANDSTONE, true), pots, statue(SANDSTONE, '#4fb3e8'), column(SANDSTONE, false), brokenWall(SANDSTONE)], landmark: (d) => { // a sleepy cat sphinx
    d.box(-1.6, 1.6, -0.3, 0.7, -2.4, 3, SANDSTONE[1]); d.box(-1.1, 1.1, 0.7, 2.1, -2.2, 0.8, SANDSTONE[0], 0.3); for (const s of [-1, 1]) d.box(s * 0.75 - 0.32, s * 0.75 + 0.32, 0.7, 1.2, 0.6, 2.8, SANDSTONE[0], 0.12); d.ball(0, 3, 0.9, [1, 0.95, 0.9], SANDSTONE[0], { sides: 10, rings: 6 }); for (const s of [-1, 1]) { d.lathe(s * 0.6, 0.8, [[0.35, 3.5], [0.03, 4.5]], SANDSTONE[1], 5); d.tube([[s * 0.55, 3.05, 1.68, 0.05], [s * 0.35, 2.98, 1.78, 0.05], [s * 0.18, 3.05, 1.8, 0.05]], '#6b4a30', 4); d.box(s * 0.95 - 0.12, s * 0.95 + 0.12, 1.7, 3.2, 0.2, 1.1, '#4fa0b8', 0.05); } } },
  canyon: { gate: '#b8935c', things: [spire(['#b8764f', '#c98d55', '#a6653f']), bones, cactus, rockpile(['#b8764f', '#a6653f']), signpost], landmark: (d) => { // a mine entrance
    for (let k = 0; k < 6; k++) d.rock(Math.sin(k) * 2.2, 1.4, -1.2 + Math.cos(k * 1.7) * 0.8, [1.7, 2.4, 1.5], ['#b8764f', '#a6653f', '#c98d55'][k % 3]); d.box(-1.4, -1.05, 0, 2.7, 0.8, 1.6, wood); d.box(1.05, 1.4, 0, 2.7, 0.8, 1.6, wood); d.box(-1.7, 1.7, 2.6, 3, 0.8, 1.6, '#7d5a43'); d.box(-1.05, 1.05, 0, 2.6, 0.7, 0.9, '#2f2630', 0); d.box(-0.6, 0.6, 0.35, 1.1, 1.8, 2.9, '#6f7484', 0.06); for (const x of [-0.65, 0.65]) for (const z of [2, 2.7]) S.wheel(d.solid, x, 0.28, z, 0.28, 0.1); d.light(1.5, 2.2, 1.7, 0.16, '#ffd27a'); } },
  camp: { gate: '#c9654a', things: [tent, fire, pots, cactus, lantern('#ffcf7a')], landmark: (d) => { // a tall striped tent
    d.lathe(0, 0, [[2.6, 0], [2.4, 2.2]], (i, j) => (j % 2 ? '#c9654a' : cream), 12); d.lathe(0, 0, [[2.8, 2.1], [1.2, 3.4], [0.1, 5]], (i, j) => (j % 2 ? '#b25640' : '#f6e6c6'), 12); d.box(-0.7, 0.7, 0, 1.9, 2.1, 2.55, '#6b4a3a', 0.05); d.pole(0, 0, 0.9, 0.05, wood, 4.9); S.tri(d.solid, v(0, 5.75, 0), v(0, 5.25, 0), v(1, 5.5, 0), '#e8bd66', v(0, 0, 1)); } },
  shrooms: { gate: '#e2435a', glow: true, things: [stump, crystal(['#ff9ae0', '#9d8cff', '#7fe8ff']), lantern('#ffb3e0'), logs, bush(['#6a8f9a', '#8a6fb5'], '#ffe98a')], landmark: (d) => { // a house in a toadstool
    d.lathe(0, 0, [[1.5, -0.2], [1.25, 1.2], [1.35, 2.7]], (i, j) => (j % 2 ? '#f6ebd4' : '#ecdfc4'), 12); d.lathe(0, 0, [[1.3, 2.7], [3, 2.4], [2.9, 3.2], [2, 4.2], [0.8, 4.8], [0.05, 4.9]], (i) => (i < 1 ? '#f0d9b5' : '#8a6fb5'), 14); for (let k = 0; k < 7; k++) d.ball(Math.sin(k * 0.9) * 2.35, 3.75, Math.cos(k * 0.9) * 2.35, [0.4, 0.25, 0.4], '#f3e6ff', { sides: 7, rings: 3 }); d.box(-0.5, 0.5, 0, 1.6, 1.1, 1.45, '#8a5a3c', 0.05); d.light(0.95, 1.9, 1.02, 0.24, '#ffe08a', 1.3); d.light(-0.95, 1.9, 1.02, 0.24, '#ffe08a', 1.3); } },
  beach: { gate: '#58aea6', things: [umbrella, boards, boat, crates, signpost], landmark: (d) => { // a lifeguard hut
    for (const x of [-1.2, 1.2]) for (const z of [-1, 1]) d.pole(x, z, 2, 0.12, wood); d.box(-1.7, 1.7, 2, 2.2, -1.4, 1.9, plank); d.box(-1.2, 1.2, 2.2, 4, -1.1, 0.9, '#f7efdf', 0.04); for (let k = 0; k < 3; k++) d.box(-1.23, 1.23, 2.4 + k * 0.55, 2.62 + k * 0.55, -1.12, 0.93, '#58aea6', 0); d.box(-0.45, 0.45, 2.2, 3.7, 0.9, 1, '#4f6f8a', 0); for (const s of [-1, 1]) d.solid.quad(v(s * 1.6, 3.9, -1.5), v(s * 1.6, 3.9, 1.5), v(0, 4.9, 1.5), v(0, 4.9, -1.5), red, v(s, 1, 0)); d.tube([[-0.7, 0, 3, 0.07], [-0.7, 2.1, 1.8, 0.07]], wood); d.tube([[0.1, 0, 3, 0.07], [0.1, 2.1, 1.8, 0.07]], wood); for (let k = 1; k < 5; k++) d.box(-0.7, 0.1, k * 0.42, k * 0.42 + 0.08, 2.95 - k * 0.24, 3.1 - k * 0.24, plank, 0); } },
  reef: { gate: '#ff8f7a', things: [coral(CORALS), coral(CORALS), shells, coral(CORALS), rockpile(['#c9a58a', '#b58f7a'])], landmark: (d) => { // a giant clam with a pearl
    for (const s of [0, 1]) for (let k = 0; k < 9; k++) { const a = -1.45 + k * 0.322, b = a + 0.322, r = (g, o) => 2.4 * (1 + 0.13 * Math.cos(g * 10)) * o, lift = s ? 1.5 : 0.35, p = (g, o) => v(Math.sin(g) * r(g, o), s ? 0.6 + o * lift : 0.55 - Math.sin(o * 2.2) * 0.3 + o * 0.25, Math.cos(g) * r(g, o) * (s ? 0.55 : 0.9) - 1); for (const [o0, o1] of [[0, 0.5], [0.5, 1]]) for (const up of [1, -1]) d.solid.quad(p(a, o0), p(b, o0), p(b, o1), p(a, o1), up > 0 === !s ? '#f3c9e6' : k % 2 ? '#b98cc9' : '#a57ab8', v(0, up, up * (s ? 1 : 0))); } d.light(0, 0.95, 0.1, 0.55, '#fff3f8', 1.1); } },
  wreck: { gate: '#8a5a34', things: [kegs, anchor, chest, ribs, cannon], landmark: (d) => { // a broken mast with a crow's nest
    d.tube([[-0.3, -0.3, 0, 0.45], [0.5, 4, 0, 0.36], [1.1, 7.5, 0.2, 0.26]], '#7a5236', 9); d.lathe(0.9, 0.1, [[0.4, 5.3], [1.1, 5.6], [1.15, 6.4], [1, 6.4], [0.95, 5.7]], (i, j) => (j % 2 ? '#8f6748' : '#7a5236'), 10); d.tube([[-1.6, 3.4, 0, 0.16], [2.6, 3.0, 0, 0.16]], '#6b4630'); for (let k = 0; k < 4; k++) d.solid.quad(v(-1.4 + k * 0.95, 3.3, 0.1), v(-0.5 + k * 0.95, 3.25, 0.1), v(-0.55 + k * 0.95, 1.1 + (k * 7 % 5) * 0.2, 0.5), v(-1.3 + k * 0.95, 1.3 + (k * 3 % 4) * 0.2, 0.5), k % 2 ? '#d9d2bf' : '#c9c0aa', v(0, 0, 1)); } },
  atlantis: { gate: '#e6c25a', things: [column(MARBLE, false), urn, orb, statue(MARBLE, '#7ff5e6'), column(MARBLE, true), trident], landmark: (d) => { // a round temple
    d.lathe(0, 0, [[3.3, -0.2], [3.3, 0.3], [2.9, 0.3], [2.9, 0.65], [0.1, 0.65]], (i) => (i % 2 ? '#cfe0d6' : '#b9cfca'), 16); for (let k = 0; k < 8; k++) { const a = k * TURN / 8; d.lathe(Math.sin(a) * 2.35, Math.cos(a) * 2.35, [[0.32, 0.65], [0.25, 0.9], [0.23, 3.5], [0.33, 3.8]], (i, j) => MARBLE[j % 2], 9); } d.lathe(0, 0, [[2.8, 3.8], [2.8, 4.25], [2.4, 4.6], [1.4, 5.5], [0.2, 5.9]], (i) => (i < 1 ? '#e6c25a' : '#5aa7a0'), 16); d.light(0, 1.9, 0, 0.6, '#7ff5e6', 1.3); d.lathe(0, 0, [[0.6, 0.65], [0.4, 1.3]], '#cfe0d6', 9); } },
  abyss: { gate: '#5ff2ff', glow: true, things: [glowPlant(DEEP), tubeworms, crystal(DEEP), chimney, spire(['#343a58', '#3d4463', '#2c3150'])], landmark: (d) => { // the skull of something very big
    d.ball(0, 1.7, 0, [1.9, 1.7, 2.3], '#cfd6e6', { sides: 11, rings: 6 }); d.box(-1.2, 1.2, 0, 0.8, 0.6, 3.1, '#bcc4d8', 0.25); for (const s of [-1, 1]) { d.ball(s * 0.85, 2.05, 1.75, [0.55, 0.6, 0.45], '#1d2240'); d.light(s * 0.85, 2.05, 2.05, 0.22, '#5ff2ff', 1.6); for (let k = 0; k < 4; k++) d.spike(s * (0.25 + k * 0.27), 3.1 - k * 0.12, 1.1, 0.13, '#eef1f8'); d.tube([[s * 1.3, 2.8, -0.5, 0.35], [s * 2.6, 3.9, -1.2, 0.2], [s * 3, 5.2, -0.8, 0.03]], '#aab3cc', 7); } } },
};

export function buildRouteSights(track) {
  const { look, random } = track, solid = new Builder(), glow = new Builder(), matrix = new THREE.Matrix4(), p = v(0, 0, 0);
  // copies a small model into the big pile, turned and moved
  const place = (d, at, turn, size = 1) => {
    matrix.makeRotationY(turn).scale(v(size, size, size)).setPosition(at.x, at.y, at.z);
    for (const [from, to] of [[d.solid, solid], [d.glow, glow]]) {
      for (let i = 0; i < from.positions.length; i += 3) { p.set(from.positions[i], from.positions[i + 1], from.positions[i + 2]).applyMatrix4(matrix); to.positions.push(p.x, p.y, p.z); }
      for (const c of from.colors) to.colors.push(c);
    }
  };
  const taken = Object.values(track.spots).flat().map((s) => ({ x: s.x, z: s.z, r: 1 }));
  const free = (x, z, room, r) => !track.nearAnyRoad(x, z, room) && track.groundHeight(x, z) > track.water + 0.3 && !taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r);
  // is something already standing there? (buildings, rocks, pyramids)
  const probe = v(0, 0, 0), standing = (x, y, z, r) => { probe.set(x, y + 0.6, z); return !!track.pushOut(probe, r); };
  for (const cut of track.cuts) {
    const style = STYLES[cut.plan.style];
    if (!style || style.own) continue;
    // ---- the landmark: on the inside of the biggest bend that has room for it
    const bends = [];
    for (let s = 14; s < cut.length - 14; s += 4) for (const out of [cut.half + ROUTES.landmarkRoom + 1, cut.half + ROUTES.landmarkRoom + 5]) {
      const here = cut.sample(s), side = Math.sign(here.curve) || 1;
      if (!here.deck && !here.tunnel) for (const k of [side, -side]) bends.push({ s, d: k * out, score: Math.abs(here.curve) * (k === side ? 1 : 0.5) - (out > 13 ? 0.004 : 0) });
    }
    bends.sort((a, b) => b.score - a.score);
    for (const { s, d } of bends) {
      const at = cut.point(s, d), on = cut.point(s, 0);
      if (!free(at.x, at.z, ROUTES.landmarkRoom - 1.2, 3.4) || standing(at.x, track.groundHeight(at.x, at.z), at.z, 3.2)) continue;
      at.y = Math.min(...[[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([x, z]) => track.groundHeight(at.x + x, at.z + z)));
      const k = kit(random, look);
      style.landmark(k);
      place(k, at, Math.atan2(on.x - at.x, on.z - at.z), cut.plan.landmarkSize ?? 1.15);
      track.addPost(at.x, at.z, 2.2, at.y + 6);
      taken.push({ x: at.x, z: at.z, r: 4 });
      cut.landmark = at;
      break;
    }
    // ---- the little things, left and right in turn
    let n = 0;
    for (let s = 12; s < cut.length - 10; s += ROUTES.every * (0.8 + random() * 0.4)) for (const side of random() < 0.55 ? [n % 2 ? 1 : -1] : [1, -1]) {
      const here = cut.sample(s);
      if (here.deck || here.bridge || here.tunnel || here.gap) continue;
      const at = cut.point(s, side * (cut.half + ROUTES.out[0] + random() * (ROUTES.out[1] - ROUTES.out[0]))), on = cut.point(s, 0);
      if (!free(at.x, at.z, ROUTES.out[0] - 0.7, 1.3) || standing(at.x, track.groundHeight(at.x, at.z), at.z, 1.3)) continue;
      at.y = track.groundHeight(at.x, at.z) - 0.05;
      const k = kit(random, look);
      style.things[n++ % style.things.length](k);
      place(k, at, Math.atan2(on.x - at.x, on.z - at.z) + (random() - 0.5) * 0.5, 0.95 + random() * 0.3);
      track.addPost(at.x, at.z, 0.5, at.y + 2.6);
      taken.push({ x: at.x, z: at.z, r: 1.4 });
    }
    // ---- the gate at the start, where both its feet stand clear of the main road
    for (let s = 6; s < 34; s += 2) {
      const here = cut.sample(s), d = cut.half + 1.5, feet = [-d, d].map((x) => cut.point(s, x));
      if (here.tunnel || here.deck || feet.some((f) => track.ribbons.some((r) => r !== cut && r.samples.some((q) => Math.abs(q.y - f.y) < 4 && Math.hypot(q.x - f.x, q.z - f.z) < r.edge + 1.2)) || standing(f.x, f.y, f.z, 0.5))) continue;
      const k = kit(random, look), g = style.gate, pale = new THREE.Color(g).lerp(new THREE.Color('#ffffff'), 0.45), high = 5.6;
      for (const x of [-d, d]) { k.box(x - 0.32, x + 0.32, -1.4, 0.7, -0.32, 0.32, pale, 0.06); k.pole(x, 0, high, 0.17, g); k.ball(x, high + 0.25, 0, 0.32, pale); }
      const seg = 8, arch = (t, y) => [-d + 2 * d * t, y + Math.sin(t * Math.PI) * 0.9, 0];
      for (let i = 0; i < seg; i++) { const a = arch(i / seg, high - 0.9), b = arch((i + 1) / seg, high - 0.9); (style.glow ? k.glowTube : k.tube)([[...a, 0.12], [...b, 0.12]], g); k.tube([[a[0], a[1] + 0.62, 0, 0.12], [b[0], b[1] + 0.62, 0, 0.12]], pale); k.solid.quad(v(a[0], a[1], 0), v(b[0], b[1], 0), v(b[0], b[1] + 0.62, 0), v(a[0], a[1] + 0.62, 0), i % 2 ? g : pale, v(0, 0, -1)); k.solid.quad(v(a[0], a[1], 0.02), v(b[0], b[1], 0.02), v(b[0], b[1] + 0.62, 0.02), v(a[0], a[1] + 0.62, 0.02), i % 2 ? g : pale, v(0, 0, 1)); }
      place(k, cut.point(s, 0), here.heading);
      for (const f of feet) track.addPost(f.x, f.z, 0.3, f.y + 6);
      cut.gate = s;
      break;
    }
  }
  for (const [b, material] of [[solid, COLORED], [glow, LIT]]) {
    if (!b.positions.length) continue;
    const mesh = b.mesh(material);
    mesh.castShadow = material === COLORED;
    track.group.add(mesh);
  }
}
