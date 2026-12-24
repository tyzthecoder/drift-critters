import * as THREE from 'three';
import { Builder, COLORED } from '../builder.js?v=20261228-clubhouse';
import * as S from '../shapes.js?v=20261228-clubhouse';

// Cows, sheep and crabs that really walk: a body with a head, ears, a tail and legs that move on their own. Every kind of part
// is one instanced mesh for the whole track, so forty legs are one thing to draw. Feet stay where they are put down: how far
// a leg has swung only depends on how far the animal has walked, never on the clock.
// All of them face +Z and stand on y = 0.
const v = (x, y, z) => new THREE.Vector3(x, y, z), { clamp, lerp } = THREE.MathUtils;
const TAU = Math.PI * 2;

// a body through rings [z, height of the middle, half width, half height, flat top 0..1], painted by where a face is
function barrel(b, rough, paint, sides = 14) {
  const rings = rough.flatMap((r, i) => { // one more ring between every two, on a smooth curve, so the patches get round edges
    if (i + 1 === rough.length) return [r];
    const n = rough[i + 1], before = rough[i - 1] ?? r, after = rough[i + 2] ?? n;
    return [0, 1 / 2].map((t) => Array.from({ length: 5 }, (_, k) => { const [a, c, d, e] = [before[k] ?? 0, r[k] ?? 0, n[k] ?? 0, after[k] ?? 0]; return k ? 0.5 * (2 * c + (d - a) * t + (2 * a - 5 * c + 4 * d - e) * t * t + (3 * c - a - 3 * d + e) * t ** 3) : lerp(c, d, t); }));
  });
  const list = rings.map(([z, y, w, h, flat = 0]) => Array.from({ length: sides }, (_, j) => {
    const a = (j + 0.5) / sides * TAU, up = Math.cos(a);
    return v(Math.sin(a) * w * (1 + flat * 0.12 * Math.abs(up)), y + (up > 0 ? up * h * (1 - flat * 0.18 * up) : up * h), z);
  }));
  for (let i = 0; i + 1 < list.length; i++) {
    const middle = v(0, (rings[i][1] + rings[i + 1][1]) / 2, (rings[i][0] + rings[i + 1][0]) / 2);
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides, f = [list[i][j], list[i][k], list[i + 1][k], list[i + 1][j]], c = f[0].clone().add(f[1]).add(f[2]).add(f[3]).divideScalar(4), out = c.clone().sub(middle);
      paint(b, f[0], f[1], f[2], out); paint(b, f[0], f[2], f[3], out);
    }
  }
  for (const [ring, i, dir] of [[list[0], 0, -1], [list.at(-1), rings.length - 1, 1]]) {
    const m = v(0, rings[i][1], rings[i][0] + dir * 0.03);
    for (let j = 0; j < sides; j++) paint(b, m, ring[j], ring[(j + 1) % sides], v(0, 0, dir));
  }
}
// a ball painted the same way
function lump(b, x, y, z, [w, h, l], paint, sides = 8, rings = 4) {
  const spot = (i, j) => { const t = Math.PI * i / rings, a = j / sides * TAU; return v(x + Math.sin(t) * Math.sin(a) * w, y + Math.cos(t) * h, z + Math.sin(t) * Math.cos(a) * l); };
  const middle = v(x, y, z);
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const [p, q, r, s] = [spot(i, j), spot(i, j + 1), spot(i + 1, j + 1), spot(i + 1, j)], out = p.clone().add(r).multiplyScalar(0.5).sub(middle);
    if (i) paint(b, p, q, r, out);
    if (i < rings - 1) paint(b, p, r, s, out);
  }
}
const eye = (b, x, y, z, r, side) => { // white, a big dark pupil and a glint
  S.ball(b, v(x, y, z), [r * 0.7, r, r], '#fffaf0', { sides: 8, rings: 4 });
  S.ball(b, v(x + side * r * 0.38, y - r * 0.05, z + r * 0.22), [r * 0.5, r * 0.74, r * 0.7], '#2a2230', { sides: 7, rings: 3 });
  S.ball(b, v(x + side * r * 0.72, y + r * 0.3, z + r * 0.46), r * 0.2, '#ffffff', { sides: 5, rings: 2 });
};

const COW = { white: '#fbf4e6', shade: '#e9ddc8', black: '#2d2733', pink: '#eaa3a6', deep: '#c97c84', horn: '#efe0be', hoof: '#4a3f47' };
// big uneven patches: a place is black when it is inside one of these [x, y, z, size]
const PATCHES = [[0.5, 1.42, 0.42, 0.42], [-0.55, 1.2, 0.05, 0.44], [0.3, 1.7, -0.5, 0.4], [0.6, 1.02, -0.72, 0.3], [-0.45, 1.5, -0.85, 0.36], [-0.3, 1.62, 0.62, 0.24], [0.5, 1.0, 0.62, 0.2]];
// above 0 inside a patch. A triangle on the edge of one is cut exactly along it
const patch = (p) => PATCHES.reduce((most, [x, y, z, r]) => Math.max(most, r * (1 + 0.12 * Math.sin(p.z * 9 + p.y * 6)) - Math.sqrt((p.x - x) ** 2 + (p.y - y) ** 2 * 1.2 + (p.z - z) ** 2)), -9);
function hide(b, p, q, r, out) {
  const at = [p, q, r], deep = at.map(patch), in_ = deep.map((d) => d > 0), many = in_.filter(Boolean).length, white = (p.y + q.y + r.y) / 3 < 0.86 ? COW.shade : COW.white;
  if (many === 0 || many === 3) { S.tri(b, p, q, r, many ? COW.black : white, out); return; }
  const k = in_.indexOf(many === 1), [a, c, d] = [0, 1, 2].map((n) => (k + n) % 3), cut = (m) => at[a].clone().lerp(at[m], deep[a] / (deep[a] - deep[m])), one = cut(c), two = cut(d);
  S.tri(b, at[a], one, two, many === 1 ? COW.black : white, out);
  const rest = many === 1 ? white : COW.black;
  S.tri(b, one, at[c], at[d], rest, out); S.tri(b, one, at[d], two, rest, out);
}

export const ANIMALS = {
  cow: {
    hip: { y: 0.87, x: 0.3, front: 0.56, back: -0.7 }, upper: 0.47, lower: 0.5, // where the legs hang and how long they are
    reach: 0.38, lift: 0.17, duty: 0.64,       // half a stride, how high a hoof comes up, share of the time it is on the ground
    neck: [0, 1.4, 0.74], graze: { turn: 1.12, down: 0.27, forward: 0.08 }, ear: [0.23, 0.36, 0.5], tail: [0, 1.62, -1.06],
    half: 0.52, long: 1.0,                     // the box you bump into: half its width and half its length
    body(b) {
      barrel(b, [[-1.12, 1.4, 0.2, 0.2], [-1.05, 1.36, 0.38, 0.36, 0.4], [-0.86, 1.32, 0.5, 0.43, 0.8], [-0.55, 1.27, 0.53, 0.46, 0.7], [-0.2, 1.22, 0.59, 0.52, 0.5], [0.15, 1.22, 0.59, 0.52, 0.5],
        [0.45, 1.27, 0.53, 0.48, 0.5], [0.68, 1.34, 0.44, 0.43, 0.3], [0.86, 1.4, 0.3, 0.32, 0.2], [0.94, 1.42, 0.16, 0.18]], hide);
for (const s of [-1, 1]) { lump(b, s * 0.27, 1.62, -0.86, [0.13, 0.08, 0.15], hide); lump(b, s * 0.35, 1.12, 0.55, [0.19, 0.34, 0.26], hide); lump(b, s * 0.35, 1.13, -0.72, [0.21, 0.38, 0.3], hide); } // hip bones, shoulders, thighs
      S.ball(b, v(0, 0.76, -0.5), [0.25, 0.16, 0.27], COW.pink, { sides: 10, rings: 4 }); // udder
      for (const [x, z] of [[-0.1, -0.4], [0.1, -0.4], [-0.1, -0.6], [0.1, -0.6]]) S.tube(b, [[x, 0.66, z, 0.036], [x, 0.56, z, 0.026]], COW.deep, 5);
      S.ball(b, v(0, 0.92, 0.72), [0.1, 0.24, 0.22], COW.white, { sides: 7, rings: 4 }); // the loose skin under her neck
    },
    head(b) { // seen from where the neck joins the body
      S.tube(b, [[0, -0.02, -0.16, 0.3], [0, 0.08, 0.12, 0.27], [0, 0.22, 0.34, 0.215], [0, 0.29, 0.5, 0.2]], (i, j) => (i === 1 && j < 5 ? COW.black : COW.white), 10);
      S.loft(b, [[0.42, 0.33, 0.13, 0.15], [0.5, 0.33, 0.22, 0.21], [0.68, 0.3, 0.215, 0.2], [0.86, 0.24, 0.165, 0.165], [1.0, 0.2, 0.165, 0.15], [1.1, 0.185, 0.17, 0.135], [1.16, 0.18, 0.12, 0.09]].map(([z, y, w, h]) =>
        Array.from({ length: 10 }, (_, j) => { const a = (j + 0.5) / 10 * TAU; return v(Math.sin(a) * w, y + Math.cos(a) * h, z); })), (i, j) => (i >= 4 ? COW.pink : (j < 1 || j > 8) ? COW.white : i < 3 ? COW.black : COW.white)); // black cheeks, a white blaze, a pink nose
      for (const s of [-1, 1]) {
        eye(b, s * 0.19, 0.38, 0.68, 0.062, s);
        S.tube(b, [[s * 0.17, 0.45, 0.63, 0.018], [s * 0.225, 0.45, 0.7, 0.018], [s * 0.2, 0.42, 0.76, 0.012]], COW.black, 4); // lashes
        S.ball(b, v(s * 0.075, 0.225, 1.155), [0.034, 0.028, 0.02], COW.deep, { sides: 6, rings: 3 }); // nostrils
        S.tube(b, [[s * 0.12, 0.5, 0.5, 0.05], [s * 0.24, 0.56, 0.49, 0.042], [s * 0.31, 0.66, 0.52, 0.028], [s * 0.3, 0.75, 0.56, 0.01]], (i) => (i > 1 ? '#8d7a68' : COW.horn), 6);
      }
      S.tube(b, [[-0.11, 0.105, 1.09, 0.012], [0, 0.085, 1.13, 0.014], [0.11, 0.105, 1.09, 0.012]], COW.deep, 4); // a little smile
      for (const [x, z] of [[-0.05, 0.56], [0.05, 0.58], [0, 0.52]]) S.ball(b, v(x, 0.53, z), [0.065, 0.06, 0.09], COW.white, { sides: 6, rings: 3 }); // a tuft between the horns
      S.tube(b, [[-0.25, 0.06, 0.2, 0.03], [-0.2, -0.12, 0.27, 0.03], [0, -0.2, 0.3, 0.03], [0.2, -0.12, 0.27, 0.03], [0.25, 0.06, 0.2, 0.03]], '#b5483c', 5); // collar with a bell
      S.lathe(b, [[0.03, -0.2], [0.06, -0.23], [0.075, -0.33], [0.095, -0.36], [0.05, -0.36]], '#e8b84a', { sides: 9, at: v(0, 0, 0.3) });
    },
    ears(b) { // the left one, pointing left; the other is the same mirrored
      S.loft(b, [[0, 0.03, 0.04], [0.08, 0.05, 0.075], [0.19, 0.045, 0.085], [0.28, 0.02, 0.03]].map(([x, h, w]) => [v(x, h, 0), v(x, 0, w), v(x, -h, 0), v(x, 0, -w)]), (i, j) => (j < 2 && i < 2 ? COW.pink : COW.black));
    },
    tailShape(b) {
      S.tube(b, [[0, 0, 0, 0.05], [0, -0.06, -0.08, 0.042], [0, -0.35, -0.13, 0.03], [0, -0.68, -0.12, 0.026]], COW.white, 6);
      S.ball(b, v(0, -0.8, -0.12), [0.07, 0.17, 0.07], COW.black, { sides: 7, rings: 4 });
    },
    thigh(b) { S.tube(b, [[0, 0.1, 0, 0.17], [0, -0.12, 0, 0.145], [0, -0.34, 0, 0.105], [0, -0.5, 0, 0.085]], COW.white, 8); },
    shin(b) {
      S.tube(b, [[0, 0.07, 0, 0.06], [0, 0, 0, 0.094], [0, -0.2, 0, 0.066], [0, -0.35, 0, 0.074]], COW.white, 8);
      S.lathe(b, [[0.074, -0.34], [0.09, -0.42], [0.1, -0.5], [0.02, -0.5]], COW.hoof, { sides: 8 });
    },
  },
  sheep: {
    hip: { y: 0.505, x: 0.19, front: 0.28, back: -0.36 }, upper: 0.27, lower: 0.29,
    reach: 0.21, lift: 0.1, duty: 0.6,
    neck: [0, 0.98, 0.42], graze: { turn: 1.0, down: 0.27, forward: 0.1 }, ear: [0.13, 0.17, 0.22], tail: [0, 0.98, -0.66],
    half: 0.44, long: 0.66,
    body(b) {
      const wool = ['#fdf8ee', '#f3ebdc', '#e6dcc9'], lump = (p) => p.multiplyScalar(1 + 0.07 * Math.sin(p.x * 9) * Math.sin(p.y * 8 + 1) * Math.sin(p.z * 9 + 2));
      S.ball(b, v(0, 0.84, -0.08), [0.42, 0.38, 0.6], wool[1], { sides: 14, rings: 8, shape: lump });
      const random = S.seededRandom(4);
      for (let k = 0; k < 34; k++) { // curls all over
        const t = Math.acos(1 - 1.55 * (k + 0.5) / 34), a = k * 2.4, r = 0.13 + random() * 0.05;
        S.ball(b, v(Math.sin(t) * Math.sin(a) * 0.37, 0.86 + Math.cos(t) * 0.34, -0.08 + Math.sin(t) * Math.cos(a) * 0.54), [r, r * 0.9, r], wool[k % 5 === 0 ? 1 : 0], { sides: 7, rings: 3 });
      }
    },
    head(b) {
      const face = '#3a3340';
      S.tube(b, [[0, -0.04, -0.1, 0.17], [0, 0.06, 0.1, 0.13], [0, 0.12, 0.2, 0.12]], '#f3ebdc', 8);
      S.loft(b, [[0.1, 0.14, 0.1, 0.11], [0.2, 0.14, 0.13, 0.14], [0.34, 0.09, 0.115, 0.12], [0.47, 0.03, 0.085, 0.085], [0.52, 0.02, 0.05, 0.05]].map(([z, y, w, h]) =>
        Array.from({ length: 9 }, (_, j) => { const a = (j + 0.5) / 9 * TAU; return v(Math.sin(a) * w, y + Math.cos(a) * h, z); })), face);
      for (const s of [-1, 1]) { eye(b, s * 0.105, 0.15, 0.32, 0.04, s); S.ball(b, v(s * 0.03, 0.05, 0.525), [0.016, 0.013, 0.01], '#e5a0a4', { sides: 5, rings: 2 }); }
      for (const [x, y, z, r] of [[0, 0.27, 0.17, 0.1], [0.08, 0.25, 0.13, 0.085], [-0.08, 0.25, 0.13, 0.085], [0, 0.26, 0.26, 0.07]]) S.ball(b, v(x, y, z), r, '#fdf8ee', { sides: 7, rings: 4 });
    },
    ears(b) { S.loft(b, [[0, 0.02, 0.025], [0.07, 0.028, 0.045], [0.16, 0.01, 0.018]].map(([x, h, w]) => [v(x, h, 0), v(x, 0, w), v(x, -h, 0), v(x, 0, -w)]), (i, j) => (j < 2 ? '#c98a90' : '#3a3340')); },
    tailShape(b) { S.ball(b, v(0, -0.03, -0.04), [0.08, 0.11, 0.08], '#fdf8ee', { sides: 7, rings: 4 }); },
    thigh(b) { S.tube(b, [[0, 0.05, 0, 0.1], [0, -0.12, 0, 0.075], [0, -0.27, 0, 0.05]], (i) => (i ? '#3a3340' : '#f3ebdc'), 7); },
    shin(b) { S.tube(b, [[0, 0.02, 0, 0.048], [0, -0.22, 0, 0.038]], '#3a3340', 7); S.lathe(b, [[0.04, -0.2], [0.052, -0.29], [0.01, -0.29]], '#1f1a24', { sides: 7 }); },
  },
};

// metres an animal walks for one whole round of all four legs
export const strideOf = (kind) => ANIMALS[kind].reach * 2 / ANIMALS[kind].duty;

const mirror = (side, angle) => (side > 0 ? angle : Math.PI - angle); // the same part for the other side: turned over, because a real mirror would show its inside
const PARTS = [['body', 1], ['head', 1], ['ears', 2], ['tailShape', 1], ['thigh', 4], ['shin', 4]];
// left and right take turns, a hind leg a quarter of a round before the front one on its side
const LEGS = [[1, 1, 0.25], [-1, 1, 0.75], [1, -1, 0], [-1, -1, 0.5]]; // side, front or back, when
const base = new THREE.Matrix4(), part = new THREE.Matrix4(), move = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(1, 1, 1), angles = new THREE.Euler(0, 0, 0, 'YXZ');

// all the cows of a track together are one herd, whether they cross the road or graze: `first` is where the new ones begin
export function herdOn(track, kind, count) {
  const herd = (track.herds ??= {})[kind] ??= new Herd(track, kind, 48), first = herd.used;
  herd.used = Math.min(48, first + count);
  for (const [name, each] of PARTS) herd.meshes[name].count = herd.used * each;
  return { herd, first };
}

export class Herd {
  constructor(track, kind, count) {
    this.kind = ANIMALS[kind];
    this.used = 0;
    this.meshes = {};
    for (const [name, each] of PARTS) {
      const b = new Builder();
      this.kind[name](b);
      const mesh = new THREE.InstancedMesh(b.mesh(COLORED).geometry, COLORED, count * each);
      mesh.castShadow = name !== 'ears' && name !== 'tailShape'; // too small to miss
      mesh.frustumCulled = false;
      mesh.userData.moves = true;
      track.group.add(mesh);
      this.meshes[name] = mesh;
    }
  }

  put(name, i, x, y, z, rx, ry, rz) {
    move.compose(at.set(x, y, z), turn.setFromEuler(angles.set(rx, ry, rz)), size.set(1, 1, 1));
    this.meshes[name].setMatrixAt(i, part.multiplyMatrices(base, move));
  }

  // where: Vector3 on the ground. walked: metres since the start. going 0..1: walking or standing. graze 0..1: head down.
  // look: radians the head is turned. pitch: the slope it stands on.
  pose(i, where, facing, { walked = 0, going = 1, graze = 0, look = 0, pitch = 0, time = 0, shuffle = 0 }) {
    const K = this.kind, n = i * 4, round = walked / (K.reach * 2 / K.duty) + shuffle, step = Math.max(going, shuffle ? 0.6 : 0);
    const tall = (K.upper + K.lower - K.hip.y - 0.012) * (1 - Math.min(1, step * 1.6)); // standing still: legs straight
    const bob = tall + Math.sin(round * TAU * 2) * 0.018 * step + Math.sin(time * 1.6 + i) * 0.006, sway = Math.sin(round * TAU) * 0.025 * step;
    base.compose(at.set(where.x, where.y, where.z), turn.setFromEuler(angles.set(pitch, facing, 0)), size.set(1, 1, 1));
    this.put('body', i, 0, bob, 0, 0, sway * 0.6, sway);
    const [nx, ny, nz] = K.neck, chew = graze > 0.6 ? Math.sin(time * 5 + i * 2) * 0.05 : Math.sin(time * 3.1 + i) * 0.012;
    const down = K.graze.turn * graze + Math.sin(round * TAU * 2 + 0.8) * 0.05 * step + chew, hx = nx + sway * 0.4, hy = ny + bob - K.graze.down * graze, hz = nz + K.graze.forward * graze, side = look * (1 - graze * 0.7);
    this.put('head', i, hx, hy, hz, down, side, 0);
    // ears hang off the head
    move.compose(at.set(hx, hy, hz), turn.setFromEuler(angles.set(down, side, 0)), size.set(1, 1, 1));
    const keep = headAt.multiplyMatrices(base, move), flick = Math.max(0, Math.sin(time * 0.9 + i * 1.7) - 0.9) * 10; // a flick now and then
    for (const s of [1, -1]) {
      move.compose(at.set(K.ear[0] * s, K.ear[1], K.ear[2] - 0.08), turn.setFromEuler(angles.set(0, s * 0.35, mirror(s, -0.12 - graze * 0.25 + flick * Math.sin(time * 38) * 0.45))), size.set(1, 1, 1));
      this.meshes.ears.setMatrixAt(i * 2 + (s > 0 ? 0 : 1), part.multiplyMatrices(keep, move));
    }
    const swish = Math.sin(time * 1.7 + i * 2.3), hard = Math.max(0, Math.sin(time * 0.37 + i * 1.3));
    this.put('tailShape', i, K.tail[0], K.tail[1] + bob, K.tail[2], 0.08 + 0.05 * step, 0, swish * (0.1 + 0.45 * hard));
    LEGS.forEach(([s, front, when], leg) => {
      const u = (((round + when) % 1) + 1) % 1, on = u < K.duty, w = on ? 0 : (u - K.duty) / (1 - K.duty);
      const z = (on ? lerp(K.reach, -K.reach, u / K.duty) : lerp(-K.reach, K.reach, w * w * (3 - 2 * w))) * step * (shuffle ? 0.4 : 1), lift = on ? 0 : Math.sin(w * Math.PI) * K.lift * step;
      // hip to hoof with two bones: front knees bend forwards, hocks backwards
      const hipY = K.hip.y + bob, hipZ = front > 0 ? K.hip.front : K.hip.back, a = K.upper, c = K.lower, dy = lift - hipY, far = clamp(Math.hypot(z, dy), 0.05, a + c - 0.002);
      const lean = Math.atan2(-z, -dy), bend = Math.acos(clamp((a * a + far * far - c * c) / (2 * a * far), -1, 1)) * (front > 0 ? -1 : 1), upper = lean + bend;
      const kneeY = hipY - Math.cos(upper) * a, kneeZ = hipZ - Math.sin(upper) * a, lower = Math.atan2(-(hipZ + z - kneeZ), -(lift - kneeY));
      this.put('thigh', n + leg, K.hip.x * s, hipY, hipZ, upper, 0, 0);
      this.put('shin', n + leg, K.hip.x * s, kneeY, kneeZ, lower, 0, 0);
    });
  }

  // after all of them are posed
  done() { for (const name in this.meshes) this.meshes[name].instanceMatrix.needsUpdate = true; }
}
const headAt = new THREE.Matrix4();

// a kart against a box with round corners, turned the way the animal faces
export function bumpInto(car, x, y, z, facing, { half, long }, slow, spin) {
  const dx = car.position.x - x, dz = car.position.z - z;
  if (dx * dx + dz * dz > (long + 2) ** 2 || Math.abs(car.position.y - y) > 1.7) return false;
  const round = Math.min(half, 0.3);
  return hitBox(car, dx, dz, facing, half - round, long - round, round + 0.55, slow, spin);
}
// dx, dz: from its middle to the kart. half, long: the box without its round corners, reach: those and half a kart
export function hitBox(car, dx, dz, facing, half, long, reach, slow, spin = false, vx = 0, vz = 0) {
  const sin = Math.sin(facing), cos = Math.cos(facing), along = dx * sin + dz * cos, aside = dx * cos - dz * sin;
  let a = along - clamp(along, -long, long), c = aside - clamp(aside, -half, half);
  if (a * a + c * c >= reach * reach) return false;
  if (!a && !c) { // right inside: out through the nearest side
    const deepA = long - Math.abs(along), deepC = half - Math.abs(aside);
    if (deepA < deepC) a = along < 0 ? -0.001 : 0.001; else c = aside < 0 ? -0.001 : 0.001;
    reach += Math.min(deepA, deepC);
  }
  car.hitHazard(a * sin + c * cos, a * cos - c * sin, reach, slow, spin, { vx, vz, ox: dx, oz: dz });
  return true;
}

// ---- crabs scuttle sideways, so they never have to turn round: six legs and two claws on a flat red shell
const CRAB = { red: '#e8604f', light: '#f28b6b', dark: '#b9402f', belly: '#f8d9b8' };
export const crabSize = { half: 0.62, long: 0.42 };
const CRAB_PARTS = {
  body(b) {
    S.ball(b, v(0, 0.46, 0), [0.62, 0.25, 0.44], (i, j) => (i < 2 ? CRAB.light : CRAB.red), { sides: 14, rings: 7, shape: (p) => p.multiplyScalar(1 + 0.05 * Math.max(0, p.z)) });
    S.ball(b, v(0, 0.36, 0.03), [0.52, 0.17, 0.38], CRAB.belly, { sides: 12, rings: 4 });
    for (const [x, z, r] of [[0.22, -0.1, 0.07], [-0.24, -0.06, 0.08], [0, -0.22, 0.06], [-0.05, 0.08, 0.05]]) S.ball(b, v(x, 0.68 - Math.abs(x) * 0.12, z), [r, 0.03, r], CRAB.light, { sides: 7, rings: 3 });
    for (const s of [-1, 1]) {
      S.tube(b, [[s * 0.15, 0.56, 0.32, 0.035], [s * 0.17, 0.8, 0.4, 0.03]], CRAB.red, 6); // eyes on stalks
      S.ball(b, v(s * 0.17, 0.87, 0.4), 0.095, '#fffaf0', { sides: 9, rings: 5 }); S.ball(b, v(s * 0.165, 0.875, 0.462), [0.05, 0.058, 0.045], '#2a2230', { sides: 8, rings: 4 }); S.ball(b, v(s * 0.165 + 0.022, 0.9, 0.5), 0.014, '#ffffff', { sides: 5, rings: 2 });
      S.tube(b, [[s * 0.42, 0.42, 0.24, 0.085], [s * 0.72, 0.5, 0.42, 0.08]], CRAB.dark, 7); // upper arms
      for (let k = 0; k < 3; k++) S.ball(b, v(s * (0.5 - k * 0.09), 0.36, 0.18 - k * 0.2), 0.07, CRAB.dark, { sides: 6, rings: 3 }); // where the legs join
    }
    S.tube(b, [[-0.09, 0.47, 0.425, 0.014], [0, 0.44, 0.455, 0.016], [0.09, 0.47, 0.425, 0.014]], CRAB.dark, 4);
  },
  leg(b) { S.tube(b, [[0, 0, 0, 0.055], [0.26, 0.16, 0, 0.05], [0.38, 0.05, 0, 0.04], [0.5, -0.34, 0, 0.018]], (i) => (i > 1 ? CRAB.dark : CRAB.red), 6); }, // pointing right
  claw(b) { // from the elbow
    S.tube(b, [[0, 0, 0, 0.08], [0.03, 0.04, 0.16, 0.08]], CRAB.dark, 7);
    S.ball(b, v(0.02, 0.06, 0.32), [0.17, 0.15, 0.22], CRAB.red, { sides: 9, rings: 5 });
    S.tube(b, [[-0.08, 0.06, 0.45, 0.075], [-0.1, 0.07, 0.6, 0.055], [-0.02, 0.07, 0.72, 0.015]], CRAB.light, 6);
    S.tube(b, [[0.11, 0.05, 0.45, 0.055], [0.15, 0.05, 0.58, 0.042], [0.06, 0.05, 0.7, 0.012]], CRAB.light, 6);
  },
};
export class Crabs {
  constructor(track, count) {
    this.meshes = {};
    for (const [name, each] of [['body', 1], ['leg', 6], ['claw', 2]]) {
      const b = new Builder();
      CRAB_PARTS[name](b);
      const mesh = new THREE.InstancedMesh(b.mesh(COLORED).geometry, COLORED, count * each);
      mesh.castShadow = true; mesh.frustumCulled = false; mesh.userData.moves = true;
      track.group.add(mesh);
      this.meshes[name] = mesh;
    }
  }
  pose(i, where, facing, { walked = 0, going = 1, time = 0 }) {
    const step = walked * 2.1 * TAU / 2, hop = Math.abs(Math.sin(step)) * 0.035 * going, breathe = Math.sin(time * 2 + i) * 0.012;
    base.compose(at.set(where.x, where.y, where.z), turn.setFromEuler(angles.set(0, facing, 0)), size.set(1, 1, 1));
    this.put('body', i, 0, hop + breathe, 0, 0, 0, Math.sin(step) * 0.04 * going);
    for (const s of [1, -1]) {
      for (let k = 0; k < 3; k++) {
        const turnOf = step + k * 2.1 + (s > 0 ? 0 : Math.PI), up = Math.max(0, Math.sin(turnOf)) * going;
        this.put('leg', i * 6 + k + (s > 0 ? 0 : 3), s * (0.5 - k * 0.09) + Math.cos(turnOf) * 0.05 * going, 0.36 + up * 0.09, 0.18 - k * 0.2, 0, (k - 0.7) * 0.5 * s + (s < 0 ? Math.PI : 0), up * 0.3);
      }
      const snap = Math.max(0, Math.sin(time * 0.8 + i * 2 + s)) * (1 - going); // waves its claws while it waits
      this.put('claw', i * 2 + (s > 0 ? 0 : 1), s * 0.72, (s > 0 ? 0.5 : 0.6) + hop + breathe, 0.42, -0.15 - snap * (0.7 + Math.sin(time * 6 + s) * 0.15), -s * 0.45, mirror(s, 0));
    }
  }
  put(...all) { Herd.prototype.put.apply(this, all); }
  done() { Herd.prototype.done.call(this); }
}

// ---- pigeons: a round body, a head that nods, wings that open when it flies
const PIGEON = { grey: '#9aa3b5', pale: '#c3cad6', dark: '#59607a', green: '#5f9a86', purple: '#8a76a8', beak: '#efc06a', feet: '#dd7f6a' };
const PIGEON_PARTS = {
  body(b) {
    S.ball(b, v(0, 0.23, 0), [0.115, 0.115, 0.19], (i) => (i > 2 ? PIGEON.pale : PIGEON.grey), { sides: 8, rings: 4 });
    S.loft(b, [[-0.13, 0.25, 0.06, 0.035], [-0.24, 0.235, 0.075, 0.016], [-0.35, 0.22, 0.085, 0.008]].map(([z, y, w, h]) => [v(-w, y, z), v(0, y + h, z), v(w, y, z), v(0, y - h, z)]), (i) => (i ? PIGEON.dark : PIGEON.grey));
    for (const s of [-1, 1]) {
      S.tube(b, [[s * 0.045, 0.14, 0.02, 0.014], [s * 0.045, 0.015, 0.03, 0.011]], PIGEON.feet, 5);
      for (const x of [-0.025, 0, 0.025]) S.tube(b, [[s * 0.045, 0.012, 0.02, 0.01], [s * 0.045 + x, 0.008, 0.085, 0.006]], PIGEON.feet, 3);
    }
  },
  head(b) { // from the bottom of the neck
    S.tube(b, [[0, -0.03, -0.03, 0.085], [0, 0.05, 0.02, 0.066], [0, 0.12, 0.04, 0.054]], (i) => (i ? PIGEON.green : PIGEON.purple), 7);
    S.ball(b, v(0, 0.155, 0.05), [0.056, 0.056, 0.064], PIGEON.dark, { sides: 7, rings: 3 });
    S.tube(b, [[0, 0.148, 0.1, 0.02], [0, 0.135, 0.165, 0.005]], PIGEON.beak, 5);
    S.ball(b, v(0, 0.165, 0.108), [0.018, 0.012, 0.014], '#fbf6ec', { sides: 5, rings: 3 });
    for (const s of [-1, 1]) { S.ball(b, v(s * 0.047, 0.17, 0.07), 0.017, '#f08a4b', { sides: 5, rings: 2 }); S.ball(b, v(s * 0.056, 0.17, 0.073), 0.011, '#201a26', { sides: 4, rings: 2 }); }
  },
  wing(b) { // the right one, stretched out sideways; folding turns it down along the body
    S.loft(b, [[0, 0.1, -0.12, 0.022], [0.14, 0.09, -0.15, 0.018], [0.27, 0.05, -0.17, 0.012], [0.36, -0.03, -0.16, 0.005]].map(([x, front, back, h]) => [v(x, 0, front), v(x, h, (front + back) / 2), v(x, 0, back), v(x, -h, (front + back) / 2)]), (i, j) => (i === 2 || j === 1 ? PIGEON.dark : i === 1 ? PIGEON.pale : PIGEON.grey));
  },
};
export class Flock {
  constructor(track, count) {
    this.meshes = {};
    for (const [name, each] of [['body', 1], ['head', 1], ['wing', 2]]) {
      const b = new Builder();
      PIGEON_PARTS[name](b);
      const mesh = new THREE.InstancedMesh(b.mesh(COLORED).geometry, COLORED, count * each);
      mesh.castShadow = name === 'body'; mesh.frustumCulled = false; mesh.userData.moves = true;
      track.group.add(mesh);
      this.meshes[name] = mesh;
    }
  }
  // peck 0..1 head down, flying 0..1 wings open
  pose(i, where, facing, { peck = 0, flying = 0, time = 0, scale = 1.6 }) {
    base.compose(at.set(where.x, where.y, where.z), turn.setFromEuler(angles.set(-0.3 * flying + 0.35 * peck, facing, 0)), size.set(scale, scale, scale));
    this.put('body', i, 0, 0, 0, 0, 0, 0);
    this.put('head', i, 0, 0.27 - peck * 0.04, 0.13, peck * 1.15 + flying * 0.5, 0, 0);
    const flap = Math.sin(time * 34 + i * 1.3);
    for (const s of [1, -1]) this.put('wing', i * 2 + (s > 0 ? 0 : 1), s * lerp(0.1, 0.07, flying), 0.28, lerp(0.03, 0.02, flying), 0, s * 1.35 * (1 - flying), mirror(s, flap * 0.85 * flying - 0.35 * (1 - flying)));
  }
  put(...all) { Herd.prototype.put.apply(this, all); }
  done() { Herd.prototype.done.call(this); }
}
