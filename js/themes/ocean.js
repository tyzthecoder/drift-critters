import * as THREE from 'three';
import { Builder, COLORED, onMap, seeded } from '../builder.js?v=20261225-moonlight';
import * as S from '../shapes.js?v=20261225-moonlight';
import { CAUSTICS } from '../shading.js?v=20261225-moonlight';
import { kitOf as kitFrom, STYLES } from './routes.js?v=20261225-moonlight';
import { shared } from '../cleanup.js?v=20261225-moonlight';

const kitOf = (solid, glow, random, look, colors) => Object.assign(kitFrom(solid, glow, random, look), colors && { colors }); // the box of bricks the routes use

// The bottom of the sea: rippling light, swaying kelp, corals, wrecks, temples and everything that swims.
// A map says what lives there in plan.sea: { corals, kelp, starfish, fish: schools, turtles, rays, sharks, jellies, anglers, whale,
//   glow: glowing plants, spires, shafts: beams of light, chests, ships: [[right, up, turn, size]], temples: [[right, up, size]],
//   columns, domes }. All of it only depends on the clock, and nothing that swims can be bumped into.
export const OCEAN = {
  surface: 72,        // metres up to the surface of the sea
  sway: 0.085,        // how far kelp bends with the swell
  school: 13,         // fish in a school
  low: 4.2,           // nothing big swims lower than this over a road
};

const { lerp, clamp } = THREE.MathUtils, TURN = Math.PI * 2;
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const LIT = shared(new THREE.MeshBasicMaterial({ vertexColors: true }));

const swell = { value: 0 };
const KELP = shared(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }));
KELP.onBeforeCompile = (shader) => {
  shader.uniforms.swell = swell;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float swell;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 root = instanceMatrix[3].xyz; float up = transformed.y;
        transformed.x += (sin(swell * 0.9 + root.x * 0.13 + up * 0.55) * up + sin(swell * 1.7 + root.z * 0.3 + up) * 0.6) * ${OCEAN.sway.toFixed(3)} * min(1.0, up);
        transformed.z += cos(swell * 0.7 + root.z * 0.11 + up * 0.45) * up * ${(OCEAN.sway * 0.8).toFixed(3)}; }`)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
};
KELP.customProgramCacheKey = () => 'kelp';

const drawn = (draw) => { const b = new Builder(); draw(b); return b.mesh(COLORED).geometry; };

// ---------------------------------------------------------------- the animals, all looking at +z

// a fish: a flat loft of rings, a tail and a fin on top
function fishShape(b, body, belly, stripe) {
  const ring = (z, w, h, y = 0) => Array.from({ length: 6 }, (_, k) => { const a = (k + 0.5) / 6 * TURN; return v(Math.sin(a) * w, y + Math.cos(a) * h, z); });
  S.loft(b, [ring(0.5, 0.02, 0.03), ring(0.34, 0.075, 0.13), ring(0.08, 0.1, 0.2), ring(-0.2, 0.07, 0.14), ring(-0.42, 0.02, 0.05)], (i, j) => (i === 1 && stripe ? stripe : j === 2 || j === 3 ? belly : body));
  for (const n of [v(1, 0, 0), v(-1, 0, 0)]) {
    S.tri(b, v(0, 0, -0.38), v(0, 0.2, -0.66), v(0, 0.02, -0.56), stripe ?? body, n); S.tri(b, v(0, 0, -0.38), v(0, -0.2, -0.66), v(0, -0.02, -0.56), stripe ?? body, n);
    S.tri(b, v(0, 0.17, 0.18), v(0, 0.32, -0.12), v(0, 0.13, -0.22), belly, n);
  }
  for (const s of [-1, 1]) S.ball(b, v(s * 0.072, 0.04, 0.33), 0.03, '#20242f', { sides: 5, rings: 2 });
}
function turtleBody(b) {
  S.ball(b, v(0, 0.16, 0), [0.72, 0.42, 0.9], (i, j) => ((i + (j >> 1)) % 2 ? '#7a8f4a' : '#64783c'), { sides: 14, rings: 6, shape: (p) => p.setY(Math.max(p.y, -0.25)) });
  S.ball(b, v(0, 0, 0), [0.76, 0.12, 0.96], '#d9c88f', { sides: 14, rings: 3 });
  S.tube(b, [[0, 0.02, 0.8, 0.16], [0, 0.1, 1.05, 0.14]], '#8fae6a', 7);
  S.ball(b, v(0, 0.14, 1.2), [0.2, 0.19, 0.25], '#9fbe78');
  for (const s of [-1, 1]) S.ball(b, v(s * 0.16, 0.2, 1.28), 0.045, '#20242f', { sides: 5, rings: 2 });
}
const flipper = (long, wide) => (b) => S.loft(b, [[0, wide * 0.6, 0.06], [long * 0.45, wide, 0.05], [long, wide * 0.25, 0.02]].map(([x, w, h]) => [v(x, h, -w - x * 0.35), v(x, h, w - x * 0.35), v(x, -h, w - x * 0.35), v(x, -h, -w - x * 0.35)]), (i) => (i ? '#7f9e5c' : '#8fae6a'));
function rayBody(b, top, under) {
  S.ball(b, v(0, 0, 0.1), [0.6, 0.26, 1.1], (i) => (i < 3 ? top : under), { sides: 10, rings: 5 });
  S.tube(b, [[0, 0, -0.9, 0.07], [0, 0.03, -2, 0.035], [0, 0, -3.1, 0.01]], top, 5);
  for (const s of [-1, 1]) { S.tube(b, [[s * 0.3, 0, 1, 0.1], [s * 0.28, -0.06, 1.45, 0.05]], top, 5); S.ball(b, v(s * 0.42, 0.1, 0.85), 0.05, '#101420', { sides: 5, rings: 2 }); }
}
const rayWing = (top, under) => (b) => { for (const [up, c] of [[1, top], [-1, under]]) { const q = (x, z, h) => v(x, h * up, z), n = v(0, up, 0); S.tri(b, q(0, 1, 0.12), q(0, -0.9, 0.12), q(1.2, -0.55, 0.05), c, n); S.tri(b, q(0, 1, 0.12), q(1.2, 0.35, 0.05), q(1.2, -0.55, 0.05), c, n); S.tri(b, q(1.2, 0.35, 0.05), q(1.2, -0.55, 0.05), q(2.3, -0.75, 0), c, n); } };
function sharkBody(b) {
  const ring = (z, w, h, y = 0) => Array.from({ length: 9 }, (_, k) => { const a = (k + 0.5) / 9 * TURN; return v(Math.sin(a) * w, y + Math.cos(a) * h, z); });
  S.loft(b, [ring(2.1, 0.05, 0.05, 0.1), ring(1.7, 0.28, 0.24, 0.05), ring(0.8, 0.44, 0.48), ring(-0.3, 0.36, 0.42), ring(-1.2, 0.17, 0.22)], (i, j) => (j >= 3 && j <= 5 ? '#dfe7ea' : '#7f93a3'));
  for (const n of [v(1, 0, 0), v(-1, 0, 0)]) S.tri(b, v(0, 0.42, 0.5), v(0, 1.05, -0.2), v(0, 0.38, -0.35), '#6f8292', n);
  for (const s of [-1, 1]) { for (const n of [1, -1]) S.tri(b, v(s * 0.35, -0.1, 0.8), v(s * 1.25, -0.3, 0.05), v(s * 0.32, -0.12, 0.1), '#6f8292', v(0, n, 0)); S.ball(b, v(s * 0.27, 0.12, 1.5), 0.05, '#101420', { sides: 5, rings: 2 }); }
}
function sharkTail(b) { for (const n of [v(1, 0, 0), v(-1, 0, 0)]) { S.tri(b, v(0, 0, 0.1), v(0, 0.85, -0.85), v(0, 0.05, -0.45), '#6f8292', n); S.tri(b, v(0, 0, 0.1), v(0, -0.5, -0.6), v(0, 0, -0.4), '#7f93a3', n); } }
function whaleBody(b) {
  const ring = (z, w, h, y = 0) => Array.from({ length: 11 }, (_, k) => { const a = (k + 0.5) / 11 * TURN; return v(Math.sin(a) * w, y + Math.cos(a) * h, z); });
  S.loft(b, [ring(9, 0.6, 0.5, -0.2), ring(7.4, 2, 1.9, -0.1), ring(3, 2.7, 2.7), ring(-2, 2.1, 2.1, 0.1), ring(-6, 0.9, 1, 0.3), ring(-8.4, 0.3, 0.35, 0.4)], (i, j) => (j >= 4 && j <= 6 ? '#8fa4d0' : '#3a4a80'));
  for (const s of [-1, 1]) { for (const n of [1, -1]) S.tri(b, v(s * 2, -1, 4), v(s * 5.6, -2.4, 0.6), v(s * 1.9, -1, 1.6), '#34437a', v(0, n, 0)); S.ball(b, v(s * 2.1, 0.1, 6.3), 0.16, '#d8f3ff', { sides: 6, rings: 3 }); }
}
function whaleTail(b) { for (const s of [-1, 1]) for (const n of [1, -1]) S.tri(b, v(0, 0, 0.6), v(s * 3.2, 0, -1.8), v(0, 0, -0.9), '#34437a', v(0, n, 0)); }
function jellyBell(b, color) {
  const c = new THREE.Color(color), pale = c.clone().lerp(new THREE.Color('#ffffff'), 0.4);
  S.lathe(b, [[1, 0], [1.02, 0.22], [0.82, 0.62], [0.45, 0.88], [0.05, 0.96]], (i, j) => (i === 0 ? pale : j % 2 ? c : c.clone().multiplyScalar(0.82)), { sides: 12 });
  S.ball(b, v(0, 0.35, 0), [0.42, 0.3, 0.42], pale.clone().multiplyScalar(1.4), { sides: 8, rings: 4 });
}
function jellyArms(b, color) {
  const c = new THREE.Color(color);
  for (let k = 0; k < 7; k++) { const a = k / 7 * TURN, r = 0.62; S.tube(b, [[Math.sin(a) * r, 0.05, Math.cos(a) * r, 0.05], [Math.sin(a + 0.4) * r * 0.9, -0.9, Math.cos(a + 0.4) * r * 0.9, 0.035], [Math.sin(a) * r * 0.75, -1.8, Math.cos(a) * r * 0.75, 0.025], [Math.sin(a + 0.5) * r * 0.6, -2.7, Math.cos(a + 0.5) * r * 0.6, 0.008]], c.clone().multiplyScalar(k % 2 ? 0.7 : 0.95), 4); }
  for (let k = 0; k < 3; k++) { const a = k * 2.1; S.tube(b, [[Math.sin(a) * 0.2, 0.2, Math.cos(a) * 0.2, 0.13], [Math.sin(a + 0.6) * 0.25, -0.6, Math.cos(a + 0.6) * 0.25, 0.1], [Math.sin(a) * 0.15, -1.4, Math.cos(a) * 0.15, 0.02]], c.clone().lerp(new THREE.Color('#ffffff'), 0.3), 5); }
}
function angler(b, glow) {
  S.ball(b, v(0, 0, 0), [0.62, 0.66, 0.85], (i, j) => (j % 2 ? '#3d3558' : '#463d66'), { sides: 9, rings: 5 });
  S.ball(b, v(0, -0.18, 0.62), [0.46, 0.2, 0.32], '#181427', { sides: 9, rings: 3 });
  for (let k = 0; k < 7; k++) { const x = -0.36 + k * 0.12; S.tube(b, [[x, -0.02, 0.86 - Math.abs(x) * 0.5, 0.04], [x, -0.26, 0.92 - Math.abs(x) * 0.5, 0.005]], '#f3f0e0', 4); }
  for (const s of [-1, 1]) { S.ball(b, v(s * 0.36, 0.28, 0.58), 0.11, '#e9ffd8', { sides: 6, rings: 3 }); for (const n of [1, -1]) S.tri(b, v(s * 0.5, 0, 0), v(s * 1.05, 0.2, -0.4), v(s * 0.5, -0.2, -0.3), '#5a4f80', v(0, 0, n)); }
  for (const n of [v(1, 0, 0), v(-1, 0, 0)]) S.tri(b, v(0, 0, -0.7), v(0, 0.5, -1.35), v(0, -0.5, -1.35), '#5a4f80', n);
  S.tube(b, [[0, 0.6, 0.2, 0.045], [0, 1.15, 0.6, 0.035], [0, 1.05, 1.15, 0.025]], '#5a4f80', 5);
  S.ball(glow, v(0, 0.95, 1.22), 0.17, new THREE.Color('#c8fff0').multiplyScalar(1.7), { sides: 8, rings: 4 });
}

// ---------------------------------------------------------------- big things on the sea floor

// a wooden ship on its side a little, bow to +z, with broken masts and holes in the hull. The road may run past it, never through it
function shipwreck(b, glow, random) {
  const plank = ['#7a5236', '#6b4630', '#86593b'], sections = [[-11, 2.4, 4.6, 0.8], [-7, 3.7, 4.2, 0], [-1, 4.2, 3.7, 0], [5, 3.5, 4, 0.1], [9.5, 1.6, 5, 0.9], [12, 0.2, 6, 2.2]];
  const ring = ([z, w, top, keel]) => [[-w, top], [-w * 1.05, (top + keel) * 0.55], [-w * 0.6, keel + 0.5], [0, keel], [w * 0.6, keel + 0.5], [w * 1.05, (top + keel) * 0.55], [w, top]].map(([x, y]) => v(x, y, z));
  const rings = sections.map(ring);
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < 6; j++) for (let k = 0; k < 3; k++) { // three planks to a panel, some gone
    if ((i === 2 && (j === 1 || j === 4) && k > 0) || random() < 0.05) continue;
    const at = (r, t) => r[j].clone().lerp(r[j + 1], t), n = v(j < 3 ? -1 : 1, -0.2, 0), q = [at(rings[i], k / 3 + 0.02), at(rings[i], (k + 1) / 3 - 0.02), at(rings[i + 1], (k + 1) / 3 - 0.02), at(rings[i + 1], k / 3 + 0.02)];
    b.quad(...q, plank[(i + j + k) % 3], n); b.quad(...q.map((p) => p.clone().multiply(v(0.96, 1, 1)).setY(p.y + 0.05)), '#4a3122', n.clone().negate());
  }
  for (const [z, w, top] of sections.slice(0, 5)) for (const s of [-1, 1]) S.tube(b, [[s * w, top - 2.2, z, 0.18], [s * w * 1.02, top, z, 0.18], [s * w, top + 0.8, z, 0.14]], '#5f3f2b', 5);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const a = sections[i], c = sections[i + 1]; S.tube(b, [[s * a[1], a[2] + 0.75, a[0], 0.12], [s * c[1], c[2] + 0.75, c[0], 0.12]], '#e0b85a', 5); }
  for (let k = 0; k < 7; k++) if (k !== 3) { const z = -9.5 + k * 2.4; b.quad(v(-2.6, 3.4, z), v(2.6, 3.4, z), v(2.6, 3.4, z + 2), v(-2.6, 3.4, z + 2), k % 2 ? '#8f6748' : '#7f5a3d'); }
  S.block(b, -2.2, 2.2, 3.4, 6.2, -10.8, -7.6, '#7a5236', 0.1); S.block(b, -2.5, 2.5, 6.1, 6.4, -11, -7.3, '#5f3f2b', 0.05); // the captain's cabin, a light still on
  for (const x of [-1.3, 0, 1.3]) S.block(glow, x - 0.4, x + 0.4, 4.4, 5.4, -7.58, -7.52, '#ffd98a', 0);
  for (const s of [-1, 1]) S.block(glow, Math.min(s * 2.2, s * 2.24), Math.max(s * 2.2, s * 2.24), 4.4, 5.3, -9.8, -8.6, '#ffd98a', 0);
  for (const [z, h, lean] of [[-4, 12, 1.4], [3.5, 8.5, -1]]) {
    S.tube(b, [[0, 3.2, z, 0.34], [lean * 0.5, h * 0.6, z, 0.28], [lean, h, z + 0.4, 0.18]], '#6b4630', 8);
    S.tube(b, [[-3.4 + lean * 0.5, h * 0.62, z, 0.14], [3.6 + lean * 0.5, h * 0.56, z, 0.14]], '#5f3f2b', 6);
    for (let k = 0; k < 5; k++) { const x = -3 + k * 1.3 + lean * 0.5, d = 2.2 + ((k * 7) % 4) * 0.55; for (const n of [1, -1]) b.quad(v(x, h * 0.6, z), v(x + 1.2, h * 0.59, z), v(x + 1.05, h * 0.6 - d, z + 0.5), v(x + 0.1, h * 0.6 - d * 0.85, z + 0.6), k % 2 ? '#d6cfb8' : '#c5bda4', v(0, 0, n)); }
  }
  S.tube(b, [[0, 5.6, 11.6, 0.24], [0, 7.4, 15.5, 0.1]], '#6b4630', 6);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const z = -5 + k * 2.9; S.block(b, Math.min(s * 3.7, s * 4.3), Math.max(s * 3.7, s * 4.3), 2, 2.8, z, z + 0.8, '#2f2230', 0.04); S.tube(b, [[s * 3.6, 2.4, z + 0.4, 0.2], [s * 4.7, 2.4, z + 0.4, 0.17]], '#4f5462', 7); }
}
// a temple with columns all the way round, some of them broken
function temple(b, glow, random) {
  const white = ['#d6e4dc', '#c6d8d0'], gold = '#e6c25a';
  for (const [k, y] of [[0, 0], [1, 0.45], [2, 0.9]]) S.block(b, -6.4 + k * 0.5, 6.4 - k * 0.5, y - (k ? 0 : 1), y + 0.45, -4.6 + k * 0.5, 4.6 - k * 0.5, white[k % 2], 0.05);
  const spots = []; for (let x = -4.8; x <= 4.9; x += 1.92) spots.push([x, 3], [x, -3]); spots.push([-4.8, 0], [4.8, 0]);
  spots.forEach(([x, z], i) => { const broken = i === 4 || i === 9, h = broken ? 1.5 + random() * 1.5 : 4.4; S.lathe(b, [[0.52, 1.35], [0.4, 1.6], [0.36, 1.35 + h - 0.3], [0.5, 1.35 + h]], (r, j) => white[j % 2], { sides: 10, at: v(x, 0, z) }); });
  S.block(b, -5.6, 5.6, 5.75, 6.5, -3.8, 3.8, white[0], 0.05); S.block(b, -5.65, 5.65, 6.05, 6.2, -3.85, 3.85, gold, 0);
  for (const s of [-1, 1]) b.quad(v(-5.9, 6.5, s * 4.1), v(5.9, 6.5, s * 4.1), v(5.9, 8.4, 0), v(-5.9, 8.4, 0), s > 0 ? '#5aa7a0' : '#4f9690');
  for (const s of [-1, 1]) { S.tri(b, v(s * 5.6, 6.5, 3.8), v(s * 5.6, 6.5, -3.8), v(s * 5.6, 8.25, 0), white[1], v(s, 0, 0)); S.ball(glow, v(s * 5.66, 7.1, 0), [0.06, 0.45, 0.45], new THREE.Color('#7ff5e6').multiplyScalar(1.3), { sides: 10, rings: 4 }); }
  S.lathe(b, [[0.9, 1.35], [0.6, 2.2]], white[1], { sides: 9 }); S.ball(glow, v(0, 3, 0), 0.75, new THREE.Color('#7ff5e6').multiplyScalar(1.4), { sides: 12, rings: 7 });
}
function dome(b, glow, h) { // a tower of the drowned city with a golden dome
  S.lathe(b, [[3, -1], [2.7, h * 0.5], [2.5, h]], (i, j) => (j % 2 ? '#a9c6cc' : '#9ab8c0'), { sides: 12 });
  for (const y of [h * 0.45, h * 0.98]) S.lathe(b, [[2.95, y], [2.95, y + 0.35]], '#e6c25a', { sides: 12 });
  S.lathe(b, [[2.6, h], [2.9, h + 0.8], [2.3, h + 2.4], [1, h + 3.6], [0.1, h + 4.6]], (i, j) => (j % 2 ? '#e6c25a' : '#d3ae48'), { sides: 12 });
  for (let k = 0; k < 6; k++) for (const y of [h * 0.25, h * 0.68]) { const a = k / 6 * TURN; S.ball(glow, v(Math.sin(a) * 2.68, y, Math.cos(a) * 2.68), [0.34, 0.6, 0.34], '#ffe9a0', { sides: 6, rings: 3 }); }
}

export function buildOcean(track) {
  const { plan, look, main } = track, sea = plan.sea ?? {}, random = seeded((plan.seed ?? 1) + 900); // its own dice
  const build = new Builder(), glow = new Builder(), { x0, z0, nx, nz, size } = track.ground, wide = nx * size, deep = nz * size;
  const ground = (x, z) => track.groundHeight(x, z), pick = (list) => list[Math.floor(random() * list.length)];
  const roads = [main, main, ...track.cuts], taken = [];
  const beside = (from, to) => { const r = pick(roads), s = random() * r.length, d = (r.half + 1 + lerp(from, to, random())) * (random() < 0.5 ? -1 : 1); return r.point(s, d); };
  const open = (x, z, room) => !track.nearAnyRoad(x, z, room), clear = (x, z, room) => open(x, z, room) && !taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + room);
  // small models from the routes' box of bricks, or our own, put down anywhere
  const matrix = new THREE.Matrix4(), p = v(0, 0, 0);
  const put = (draw, x, y, z, turn = 0, big = 1, lean = 0) => {
    const b = new Builder(), g = new Builder();
    draw(b, g, random);
    matrix.makeRotationFromEuler(new THREE.Euler(0, turn, lean, 'YXZ')).scale(v(big, big, big)).setPosition(x, y, z);
    for (const [from, to] of [[b, build], [g, glow]]) { for (let i = 0; i < from.positions.length; i += 3) { p.set(from.positions[i], from.positions[i + 1], from.positions[i + 2]).applyMatrix4(matrix); to.positions.push(p.x, p.y, p.z); } for (const c of from.colors) to.colors.push(c); }
  };
  const many = (geometry, material, spots, { sway = false, tint = null, shadow = false } = {}) => { // one shape many times, in map squares so what's behind you isn't drawn
    const cells = new Map();
    for (const s of spots) { const key = `${Math.floor(s.x / 60)},${Math.floor(s.z / 60)}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(s); }
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (const list of cells.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((s, i) => { o.position.set(s.x, s.y, s.z); o.rotation.set(s.lean ?? 0, s.turn, 0); o.scale.set(s.size, s.tall ?? s.size, s.size); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); if (tint) mesh.setColorAt(i, c.set(pick(tint))); });
      mesh.castShadow = shadow;
      if (sway) { mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 2; }
      track.group.add(mesh);
    }
  };

  // ---------------------------------------------------------------- light
  CAUSTICS.value.set(look.caustics ?? 0, 0);
  track.animations.push((time) => { CAUSTICS.value.y = time; swell.value = time; });
  for (let k = 0; k < (sea.shafts ?? 0); k++) (track.shafts ??= []).push({ at: beside(2, 45), turn: random() * TURN, wide: 2 + random() * 4.5, phase: random() * 9 });
  if (track.shafts) { // beams of sunlight that come and go
    const b = new Builder();
    for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2, x = Math.cos(a), z = Math.sin(a), q = (w, y, lean) => v(x * w + lean, y, z * w); b.quad(q(-0.32, 1, 7), q(0.32, 1, 7), q(1, 0, 0), q(-1, 0, 0), '#ffffff', v(z, 0, x)); }
    const g = b.mesh(COLORED).geometry, colors = g.attributes.color, pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const t = pos.getY(i) > 0.5 ? 1 : 0.02; colors.setXYZ(i, t, t, t); }
    const beams = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(look.sun).lerp(new THREE.Color(look.horizon), 0.4), transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), track.shafts.length), o = new THREE.Object3D();
    beams.frustumCulled = false;
    track.group.add(beams);
    track.animations.push((time) => {
      track.shafts.forEach((s, i) => { o.position.set(s.at.x, ground(s.at.x, s.at.z) - 1, s.at.z); o.rotation.y = s.turn; const k = 0.55 + 0.45 * Math.sin(time * 0.35 + s.phase); o.scale.set(s.wide * (0.4 + k), 44, s.wide * (0.4 + k)); o.updateMatrix(); beams.setMatrixAt(i, o.matrix); });
      beams.instanceMatrix.needsUpdate = true;
      beams.material.opacity = 0.17 + 0.04 * Math.sin(time * 0.8);
    });
  }
  if ((look.caustics ?? 0) > 0) { // the surface, seen from below
    const top = new THREE.Mesh(new THREE.CircleGeometry(230, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(look.horizon).lerp(new THREE.Color('#ffffff'), 0.5), transparent: true, opacity: 0.22, depthWrite: false, fog: false }));
    top.material.onBeforeCompile = (shader) => {
      shader.uniforms.caustics = CAUSTICS;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vAt; uniform vec2 caustics;
        float wave(vec2 q) { return sin(q.x + sin(q.y * 1.3 + caustics.y * 0.7)) * cos(q.y + cos(q.x * 0.8 - caustics.y * 0.5)); }`)
        .replace('#include <opaque_fragment>', `float w = pow(1.0 - abs(wave(vAt * 0.11) * 0.6 + wave(vAt.yx * 0.23 + 4.0) * 0.4), 5.0); float away = length(vAt) / 230.0;
        diffuseColor.a = (0.10 + w * 0.75) * (1.0 - smoothstep(0.25, 1.0, away));
        #include <opaque_fragment>`);
    };
    top.material.customProgramCacheKey = () => 'sea-surface';
    top.position.set(x0 + wide / 2, OCEAN.surface, z0 + deep / 2);
    track.group.add(top);
  }

  // ---------------------------------------------------------------- the big things first
  for (const [right, up, turn = 0, big = 1] of sea.ships ?? []) {
    const { x, z } = onMap([right, up]), y = ground(x, z) - 1.6 * big;
    put(shipwreck, x, y, z, turn, big, 0.16);
    for (let k = -10; k <= 10; k += 4) { const px = x + Math.sin(turn) * k * big, pz = z + Math.cos(turn) * k * big; track.addPost(px, pz, 3.6 * big, y + 7 * big); taken.push({ x: px, z: pz, r: 5 * big }); }
  }
  for (const [right, up, big = 1] of sea.temples ?? []) {
    const { x, z } = onMap([right, up]), y = ground(x, z) - 0.15, near = main.point(main.nearest({ x, z })), turn = Math.atan2(near.x - x, near.z - z);
    put(temple, x, y, z, turn, big);
    const cos = Math.cos(turn), sin = Math.sin(turn), c = [[-6.4, -4.6], [6.4, -4.6], [6.4, 4.6], [-6.4, 4.6]].map(([a, b]) => [x + (a * cos + b * sin) * big, z + (b * cos - a * sin) * big]);
    c.forEach(([ax, az], i) => track.addWall(ax, az, ...c[(i + 1) % 4], y + 9 * big, y + 9 * big));
    taken.push({ x, z, r: 8.5 * big });
  }
  for (let placed = 0, tries = 0; placed < (sea.domes ?? 0) && tries < 900; tries++) {
    const q = beside(24, 64), big = 1 + random() * 1.1;
    if (!clear(q.x, q.z, 9 * big)) continue;
    put((b, g) => dome(b, g, 6 + random() * 9), q.x, ground(q.x, q.z), q.z, random() * TURN, big);
    track.addPost(q.x, q.z, 3 * big, 60);
    taken.push({ x: q.x, z: q.z, r: 4 * big }); placed++;
  }
  // ---- things from the routes' box: spires, columns, chests
  const brick = (style, which) => (b, g) => STYLES[style].things[which](kitOf(b, g, random, look));
  const strew = (n, from, to, room, draws, [s0, s1], post = 0) => {
    for (let placed = 0, tries = 0; placed < n && tries < n * 30; tries++) {
      const q = beside(from, to);
      if (!clear(q.x, q.z, room)) continue;
      const big = lerp(s0, s1, random());
      put(pick(draws), q.x, ground(q.x, q.z) - 0.05, q.z, random() * TURN, big);
      if (post) track.addPost(q.x, q.z, post * big, ground(q.x, q.z) + 4 * big);
      taken.push({ x: q.x, z: q.z, r: 0.9 * big }); placed++;
    }
  };
  if (sea.spires) strew(sea.spires, 5, 44, 5, [brick('abyss', 4), brick('abyss', 3), brick('abyss', 4)], [1.2, 3.4], 1);
  if (sea.columns) strew(sea.columns, 2.6, 34, 2.8, [brick('atlantis', 0), brick('atlantis', 4), brick('atlantis', 4), brick('atlantis', 3), brick('atlantis', 2)], [0.9, 1.6], 0.6);
  if (sea.chests) strew(sea.chests, 2.4, 12, 2.6, [brick('wreck', 2)], [1, 1.5], 0.8);

  // ---------------------------------------------------------------- plants, corals and starfish
  const spots = (n, from, to, room, s0, s1, tall) => { const out = []; for (let tries = 0; out.length < n && tries < n * 12; tries++) { const q = beside(from, to); if (!clear(q.x, q.z, room)) continue; const k = lerp(s0, s1, random()); out.push({ x: q.x, y: ground(q.x, q.z) - 0.1, z: q.z, turn: random() * TURN, size: k, tall: tall ? k * lerp(0.7, 1.5, random()) : undefined }); } return out; };
  if (sea.corals) for (let kind = 0; kind < 9; kind++) {
    const g = drawn((b) => STYLES.reef.things[0](kitOf(b, b, random, look, look.corals))), list = spots(Math.round(sea.corals / 9), 1.8, 40, 2, 0.8, 2.3);
    many(g, COLORED, list, { shadow: true });
    for (const s of list) if (s.size > 1.2) track.addPost(s.x, s.z, 0.55 * s.size, s.y + 1.6 * s.size);
  }
  if (sea.kelp) {
    const g = drawn((b) => { for (let k = 0; k < 5; k++) { const a = k * 1.26, bx = Math.sin(a) * 0.35, bz = Math.cos(a) * 0.35, h = 5 + (k * 1.7) % 3.5; for (let s = 0; s < 7; s++) { const y0 = h * s / 7, y1 = h * (s + 1) / 7, w = (t) => 0.24 * Math.sin(Math.PI * (0.12 + t * 0.84)) + 0.03, side = v(Math.cos(a), 0, -Math.sin(a)), q = (y, k2) => v(bx, y, bz).addScaledVector(side, w(y / h) * k2 + Math.sin(y * 1.6 + k) * 0.14); b.quad(q(y0, -1), q(y0, 1), q(y1, 1), q(y1, -1), s % 2 ? look.kelp[0] : look.kelp[1], v(0, 0, 1)); } } });
    many(g, KELP, spots(sea.kelp, 3.2, 36, 3, 0.7, 1.5, true), { sway: true });
    const grass = drawn((b) => { for (let k = 0; k < 6; k++) { const a = k * 1.05, x = Math.sin(a) * 0.2, z = Math.cos(a) * 0.2, h = 0.6 + (k % 3) * 0.3; b.tri(v(x - 0.06, 0, z), v(x + 0.06, 0, z), v(x * 1.8, h, z * 1.8), look.kelp[k % 2]); } });
    many(grass, KELP, spots(sea.kelp * 3, 0.5, 20, 0.6, 0.8, 1.7), { sway: true });
  }
  if (sea.starfish) { const g = drawn((b) => { for (let k = 0; k < 5; k++) { const a = k * TURN / 5; S.tube(b, [[0, 0.12, 0, 0.17], [Math.sin(a) * 0.62, 0.1, Math.cos(a) * 0.62, 0.05]], '#ffffff', 5); } }); many(g, COLORED, spots(sea.starfish, 0.8, 9, 0.8, 0.7, 1.4), { tint: ['#f08a5c', '#e2556a', '#ffd35e', '#b98cf0'] }); }
  if (sea.glow) for (const color of look.corals) { // the only light down here
    const g = drawn((b) => { const stalk = new THREE.Color(color).multiplyScalar(0.3); for (let k = 0; k < 4; k++) { const a = k * 1.6, h = 0.8 + (k % 3) * 0.7; S.tube(b, [[Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1, 0.045], [Math.sin(a) * 0.35, h * 0.6, Math.cos(a) * 0.35, 0.035], [Math.sin(a) * 0.5, h, Math.cos(a) * 0.5, 0.02]], stalk, 4); S.ball(b, v(Math.sin(a) * 0.5, h, Math.cos(a) * 0.5), 0.12 + (k % 2) * 0.05, new THREE.Color(color).multiplyScalar(1.5), { sides: 6, rings: 3 }); } });
    many(g, LIT, spots(Math.round(sea.glow / look.corals.length), 0.7, 30, 0.8, 0.8, 2));
    const pool = drawn((b) => { const c = new THREE.Color(color); for (let k = 0; k < 12; k++) { const a = k / 12 * TURN, e = (k + 1) / 12 * TURN; b.tri(v(0, 0, 0), v(Math.sin(a), 0, Math.cos(a)), v(Math.sin(e), 0, Math.cos(e)), c); } });
    { const c = pool.attributes.color; for (let i = 0; i < c.count; i++) if (i % 3) c.setXYZ(i, 0, 0, 0); }
    const pools = spots(26, 2, 16, 1, 5, 9).map((s) => ({ ...s, y: s.y + 0.35 }));
    many(pool, track.poolPaint ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), pools);
  }

  // ---------------------------------------------------------------- everybody who swims
  const swimmers = []; // { meshes: [{ mesh, each, pose(o, k, time) }], list: [{ where(time, out), ... }] }
  const o = new THREE.Object3D(), root = new THREE.Matrix4(), now = v(0, 0, 0), next = v(0, 0, 0), lookAt = new THREE.Object3D();
  // a slow loop round some place beside the road; high enough to pass over it
  const loop = (reach, low, high) => { const c = beside(6, 30), a = random() * TURN, r1 = reach * (0.7 + random() * 0.6), r2 = reach * (0.45 + random() * 0.5), base = Math.max(ground(c.x, c.z), main.sample(main.nearest(c)).y) + lerp(low, high, random()), bob = 0.6 + random() * 1.4, way = random() < 0.5 ? 1 : -1;
    return (t, out) => { const u = t * way + a, x = Math.sin(u) * r1, z = Math.cos(u * 1) * r2; return out.set(c.x + x * Math.cos(a) - z * Math.sin(a), base + Math.sin(u * 2.3) * bob, c.z + x * Math.sin(a) + z * Math.cos(a)); }; };
  const group = (parts, list, speed) => {
    if (!list.length) return;
    const meshes = parts.map(({ geometry, material = COLORED, each = 1, shadow = false }) => { const m = new THREE.InstancedMesh(geometry, material, list.length * each); m.frustumCulled = false; m.castShadow = shadow; track.group.add(m); return m; });
    swimmers.push((time) => {
      list.forEach((one, i) => {
        const t = time * speed * (one.fast ?? 1) + (one.phase ?? 0);
        one.where(t, now); one.where(t + 0.03, next);
        lookAt.position.copy(now); lookAt.lookAt(next); if (one.upright) lookAt.rotation.set(0, i, 0); lookAt.scale.setScalar(one.size ?? 1); lookAt.updateMatrix(); root.copy(lookAt.matrix);
        parts.forEach(({ each = 1, pose }, n) => { for (let k = 0; k < each; k++) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); pose?.(o, k, time * (one.fast ?? 1) + i * 1.7, one); o.updateMatrix(); meshes[n].setMatrixAt(i * each + k, o.matrix.premultiply(root)); } });
      });
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    });
  };
  for (let n = 0; n < (sea.fish ?? 0); n++) { // schools, in one colour each
    const body = look.fish[n % look.fish.length], path = loop(16, 1.6, 7), geometry = drawn((b) => fishShape(b, body, new THREE.Color(body).lerp(new THREE.Color('#ffffff'), 0.55), n % 3 === 1 ? '#2f3f6a' : n % 3 === 2 ? '#ffffff' : null)), big = 0.9 + random() * 0.8;
    const seats = Array.from({ length: OCEAN.school }, (_, k) => ({ a: k * 2.4, r: 0.5 + 0.55 * Math.sqrt(k), lag: (k % 5) * 0.022, y: ((k * 0.618) % 1 - 0.5) * 2.4 }));
    group([{ geometry, pose: (q, k, time) => { q.rotation.y = Math.sin(time * 9) * 0.22; } }], seats.map((s) => ({ size: big * (0.8 + random() * 0.4), where: (t, out) => { path(t - s.lag, out); out.x += Math.sin(s.a + t * 2) * s.r; out.z += Math.cos(s.a + t * 2) * s.r; out.y += s.y; return out; } })), 0.22);
  }
  const list = (n, reach, low, high, more = {}) => Array.from({ length: n ?? 0 }, () => ({ where: loop(reach, low, high), phase: random() * 9, size: 1 + random() * 0.5, ...more }));
  const flap = (time, k, power) => Math.sin(time * 2.2 + (k > 1 ? 1.2 : 0)) * power;
  group([{ geometry: drawn(turtleBody), shadow: true }, { geometry: drawn(flipper(1.05, 0.26)), each: 2, pose: (q, k, time) => { q.position.set(k ? 0.55 : -0.55, 0, 0.5); q.rotation.set(0, k ? 0 : Math.PI, 0); q.rotation.z = flap(time, 0, 0.55); if (!k) q.scale.z = -1; } },
    { geometry: drawn(flipper(0.55, 0.2)), each: 2, pose: (q, k, time) => { q.position.set(k ? 0.42 : -0.42, 0, -0.65); q.rotation.set(0, k ? 0.5 : Math.PI - 0.5, 0); q.rotation.z = flap(time, 2, 0.3); if (!k) q.scale.z = -1; } }], list(sea.turtles, 24, OCEAN.low, 8, { size: 1.5 }), 0.085);
  group([{ geometry: drawn((b) => rayBody(b, '#4f6f9a', '#dfeaf2')), shadow: true }, { geometry: drawn(rayWing('#567aa8', '#e6eff5')), each: 2, pose: (q, k, time) => { q.position.x = k ? 0.4 : -0.4; q.scale.x = k ? 1 : -1; q.rotation.z = Math.sin(time * 1.5) * 0.42 * (k ? 1 : -1); } }], list(sea.rays, 34, OCEAN.low + 2, 13, { size: 1.6 }), 0.1);
  group([{ geometry: drawn(sharkBody), shadow: true }, { geometry: drawn(sharkTail), pose: (q, k, time) => { q.position.z = -1.15; q.rotation.y = Math.sin(time * 3.2) * 0.45; } }], list(sea.sharks, 30, OCEAN.low + 0.6, 10, { size: 1.35 }), 0.13);
  { const lamps = new Builder(), body = drawn((b) => angler(b, lamps)); group([{ geometry: body }, { geometry: lamps.mesh(LIT).geometry, material: LIT }], list(sea.anglers, 15, OCEAN.low, 7.5, { size: 1.4 }), 0.12); }
  if (sea.whale) { const c = { x: x0 + wide / 2, z: z0 + deep / 2 }, top = Math.max(...main.samples.map((q) => q.y)); group([{ geometry: drawn(whaleBody) }, { geometry: drawn(whaleTail), pose: (q, k, time) => { q.position.set(0, 0.4, -8.2); q.rotation.x = Math.sin(time * 0.9) * 0.4; } }], [{ size: 1.7, where: (t, out) => out.set(c.x + Math.sin(t) * 86, top + 21 + Math.sin(t * 3) * 4, c.z + Math.cos(t) * 74) }], 0.055); }
  if (sea.jellies) for (const [n, color] of look.corals.entries()) {
    const count = Math.round(sea.jellies / look.corals.length), jelly = Array.from({ length: count }, () => { const c = beside(1.5, 24), h = Math.max(ground(c.x, c.z), track.roadBelow(c.x, c.z, 99) ? c.y : -99) + 3.6 + random() * 7, phase = random() * 9, a = random() * TURN; return { size: 0.7 + random() * 1.1, upright: true, phase, where: (t, out) => out.set(c.x + Math.sin(t * 0.3 + a) * 2, h + Math.sin(t * 0.55) * 1.6, c.z + Math.cos(t * 0.24 + a) * 2) }; });
    const beat = (time) => Math.sin(time * 2.4) * 0.5 + 0.5, skin = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.82, depthWrite: true });
    group([{ geometry: drawn((b) => jellyBell(b, color)), material: skin, pose: (q, k, time) => { const w = 0.86 + beat(time) * 0.22; q.scale.set(w, 1.2 - beat(time) * 0.3, w); } }, { geometry: drawn((b) => jellyArms(b, color)), material: LIT, pose: (q, k, time) => { q.scale.set(1, 0.85 + beat(time - 0.5) * 0.25, 1); q.rotation.x = Math.sin(time * 0.7) * 0.1; } }], jelly, 1);
  }
  if (sea.whale) { let next = 12; track.animations.push((time) => { if (time > next && time < next + 1) track.call = 'whale'; if (time > next || time < next - 60) next = time + 24 + random() * 20; }); } // sings now and then
  let turn = 0;
  track.animations.push((time) => { const slow = track.lean ? (track.lean.how === 'medium' ? 2 : 3) : 1; swimmers.forEach((swim, i) => { if (slow === 1 || (turn + i) % slow === 0) swim(time); }); turn++; });
  for (const swim of swimmers) swim(0);

  for (const [b, material] of [[build, COLORED], [glow, LIT]]) {
    if (!b.positions.length) continue;
    const mesh = b.mesh(material);
    mesh.castShadow = material === COLORED;
    track.group.add(mesh);
    if (material === COLORED) track.solids.push(mesh);
  }
}
