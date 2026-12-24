import * as THREE from 'three';
import { onMap, seeded } from '../builder.js?v=20261229-worldwide';
import { Mason, WINDOWS, retro, shine, tileAt } from './retro.js?v=20261229-worldwide';
import { shared } from '../cleanup.js?v=20261229-worldwide';

// Everything in Moonlight Tavern that moves: fire, smoke, embers, cloth, water, mist, ravens and everybody who lives there.
// It only depends on the clock and nothing here can be bumped into. Each kind of thing is one mesh, however many there are.
export const LIFE = {
  smoke: 14,       // puffs above a chimney
  embers: 14,      // above a campfire
  ravens: 16,
  stones: 26,      // floating over the ruins
};
const { lerp, clamp, smoothstep } = THREE.MathUtils, TURN = Math.PI * 2;
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const FRONT = [{ x: 0, y: 0.7, z: 2.3, reach: 4.4, power: 2.6 }];

const wind = { value: 0 }; let CLOTH = null, DOT = null, SWIRL = null, FALL = null, NAME = null; const BOARDS = {};
// gold letters painted on dark planks
function lettering(text) {
  const canvas = document.createElement('canvas'); canvas.width = 384; canvas.height = 56; const pen = canvas.getContext('2d');
  pen.fillStyle = '#2a1a16'; pen.fillRect(0, 0, 384, 56); for (let k = 0; k < 7; k++) { pen.fillStyle = k % 2 ? '#33201a' : '#241612'; pen.fillRect(0, k * 8, 384, 7); }
  pen.strokeStyle = '#d9a441'; pen.lineWidth = 3; pen.strokeRect(4, 4, 376, 48); pen.font = 'bold 32px "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle';
  pen.fillStyle = '#5a2f10'; pen.fillText(text, 194, 32, 360); pen.fillStyle = '#ffe2a0'; pen.fillText(text, 192, 30, 360);
  const material = shared(new THREE.MeshLambertMaterial({ name: 'tavern name', map: new THREE.CanvasTexture(canvas), emissive: '#5a3a14' })); material.map.colorSpace = THREE.SRGBColorSpace; material.map.magFilter = THREE.NearestFilter; material.map.userData.mean = [0.2, 0.12, 0.05]; return material;
}
function cloth() {
  if (CLOTH) return CLOTH;
  CLOTH = shared(new THREE.MeshLambertMaterial({ name: 'retro cloth', map: retro('trim').map, vertexColors: true, side: THREE.DoubleSide }));
  CLOTH.onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float loose = 1.0 - fract(uv.y * 4.0); loose = min(loose, 0.97); float at = position.x * 0.9 + position.z * 0.9;
          transformed += objectNormal * (sin(wind * 2.3 + at + loose * 4.0) * 0.16 + sin(wind * 1.1 + at * 0.4) * 0.14 + 0.12) * loose * loose * 1.6; }`);
  };
  CLOTH.customProgramCacheKey = () => 'retro-cloth';
  return CLOTH;
}
const data = (n, draw, repeat = false) => { const p = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) p.set(draw((i + 0.5) / n, (j + 0.5) / n).map((c) => clamp(Math.round(c), 0, 255)), (j * n + i) * 4); const t = new THREE.DataTexture(p, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
const dot = () => (DOT ??= data(32, (x, y) => { const r = Math.hypot(x - 0.5, y - 0.5) * 2; return [255, 255, 255, 255 * (1 - smoothstep(r, 0, 1)) ** 2.2]; }));

// ---------------------------------------------------------------- the people, all looking at +z

function helm(m, y, kind = 'steel') { // a bucket helm with a point, a slit and a cross of holes
  m.color(1.25).round(0, 0, [[0.17, y], [0.2, y + 0.08], [0.215, y + 0.26], [0.13, y + 0.42], [0.01, y + 0.54]], kind, { sides: 8, squash: 1.12 }).color(0.12, 0.1, 0.16).box(-0.145, 0.145, y + 0.225, y + 0.262, 0.17, 0.232, 'black steel').box(-0.016, 0.016, y + 0.06, y + 0.25, 0.18, 0.242, 'black steel').color(1.1, 0.9, 0.6).box(-0.02, 0.02, y + 0.26, y + 0.4, 0.13, 0.226, 'gold').color();
}
const PEOPLE = {
  knight(m) {
    for (const s of [-1, 1]) { m.color(1.05).limb([[s * 0.15, 0.05, 0.02, 0.1], [s * 0.14, 0.5, 0.04, 0.095], [s * 0.12, 0.95, 0, 0.13]], 'steel', { sides: 6 }).box(s * 0.15 - 0.09, s * 0.15 + 0.09, 0, 0.12, -0.1, 0.24, 'black steel'); m.lump(s * 0.14, 0.52, 0.08, [0.11, 0.1, 0.1], 'steel', { sides: 6, rings: 3, rough: 0 }); }
    m.color(1.15).round(0, 0, [[0.34, 0.62], [0.25, 0.98], [0.29, 1.35], [0.2, 1.52]], 'blue cloak', { sides: 9, squash: 0.72 }).round(0, 0, [[0.262, 0.96], [0.266, 1.05]], 'leather', { sides: 9, squash: 0.76, cap: false }).color(1.3).round(0, 0, [[0.24, 1.4], [0.13, 1.6]], 'mail', { sides: 8, squash: 0.8 });
    for (const s of [-1, 1]) m.lump(s * 0.32, 1.44, 0, [0.16, 0.13, 0.17], 'steel', { sides: 7, rings: 3, rough: 0 });
    m.color(1.05).limb([[-0.35, 1.4, 0, 0.075], [-0.42, 1.12, 0.1, 0.07], [-0.36, 0.98, 0.34, 0.06]], 'steel', { sides: 6 }).limb([[0.35, 1.4, 0, 0.075], [0.43, 1.1, 0.06, 0.07], [0.34, 1.02, 0.32, 0.06]], 'steel', { sides: 6 });
    m.color(1.6).beam([-0.36, 0.02, 0.38], [-0.36, 2.55, 0.34], 0.045, 'timber').color(1.5).round(-0.36, 0.34, [[0.03, 2.5], [0.085, 2.66], [0.01, 2.98]], 'steel', { sides: 4 });
    m.color(1.2).quad(v(-0.27, 0.12, -0.32), v(0.27, 0.12, -0.32), v(0.2, 1.5, -0.2), v(-0.2, 1.5, -0.2), 'violet robe', v(0, 0, -1)); m.quad(v(-0.27, 0.12, -0.31), v(0.27, 0.12, -0.31), v(0.2, 1.5, -0.19), v(-0.2, 1.5, -0.19), 'dark cloak', v(0, 0, 1)); helm(m, 1.54);
  },
  sitter(m) { // on a log, hands to the fire
    for (const s of [-1, 1]) { m.color(1.1).limb([[s * 0.13, 0.55, 0, 0.13], [s * 0.2, 0.6, 0.42, 0.1], [s * 0.21, 0.1, 0.52, 0.085]], 'steel', { sides: 6 }).lump(s * 0.2, 0.61, 0.44, [0.11, 0.11, 0.11], 'steel', { sides: 6, rings: 3, rough: 0 }).box(s * 0.21 - 0.08, s * 0.21 + 0.08, -0.08, 0.06, 0.42, 0.76, 'black steel'); }
    m.color(1.2).round(0, 0, [[0.27, 0.42], [0.25, 0.72], [0.29, 1.02], [0.2, 1.2]], 'white robe', { sides: 9, squash: 0.76 }).round(0, 0, [[0.262, 0.62], [0.266, 0.7]], 'leather', { sides: 9, squash: 0.8, cap: false }).color(1.3).round(0, 0.02, [[0.24, 1.08], [0.13, 1.28]], 'mail', { sides: 8, squash: 0.85 });
    for (const s of [-1, 1]) m.color(1.05).lump(s * 0.31, 1.12, 0.02, [0.155, 0.13, 0.165], 'steel', { sides: 7, rings: 3, rough: 0 }).limb([[s * 0.33, 1.08, 0.02, 0.07], [s * 0.36, 0.82, 0.18, 0.065], [s * 0.16, 0.84, 0.46, 0.055]], 'steel', { sides: 6 });
    m.color(1.1).quad(v(-0.33, 0.2, -0.36), v(0.33, 0.2, -0.36), v(0.21, 1.2, -0.2), v(-0.21, 1.2, -0.2), 'blue cloak', v(0, 0, -1)); m.at(0, 1.22, 0.03, 0, 1, 0.14); helm(m, 0); m.back();
    m.color(1.6).beam([0.62, 0.02, 0.1], [0.56, 1.05, -0.18], 0.05, 'steel', 0.09).beam([0.46, 0.82, -0.1], [0.7, 0.8, -0.13], 0.05, 'gold').color();
  },
  wizard(m) { // hooded, a long beard, a staff with a light in it
    m.color(1.25).round(0, 0, [[0.52, 0], [0.44, 0.35], [0.31, 1], [0.27, 1.35], [0.15, 1.56]], 'violet robe', { sides: 9, squash: 0.85 }).color(1.1).round(0, 0, [[0.29, 0.93], [0.295, 1.01]], 'gold', { sides: 9, squash: 0.87, cap: false });
    for (const s of [-1, 1]) m.color(1.2).limb([[s * 0.24, 1.36, 0, 0.1], [s * 0.4, 1.12, 0.16, 0.12], [s * 0.36, 1.12, 0.42, 0.16]], 'violet robe', { sides: 6 }).color(1.5, 1.2, 1).lump(s * 0.36, 1.14, 0.47, [0.06, 0.06, 0.06], 'leather', { sides: 5, rings: 3 });
    m.color(1.15).round(0, -0.02, [[0.3, 1.42], [0.27, 1.6], [0.2, 1.84], [0.09, 2.02], [0.01, 2.1]], 'violet robe', { sides: 8, squash: 1.05 }).color(0.1, 0.08, 0.18).lump(0, 1.66, 0.14, [0.17, 0.18, 0.16], 'dark cloak', { sides: 7, rings: 4, rough: 0 }); m.color(1.7).round(0, 0.2, [[0.01, 0.92], [0.08, 1.15], [0.13, 1.42], [0.11, 1.58]], 'white robe', { sides: 6, squash: 0.6 });
    for (const s of [-1, 1]) m.hue('#a8dcff', 1.4).box(s * 0.06 - 0.018, s * 0.06 + 0.018, 1.69, 1.715, 0.29, 0.315, 'glow').color();
    m.color(1.8).limb([[0.38, 0, 0.5, 0.035], [0.35, 1.2, 0.48, 0.032], [0.4, 1.9, 0.46, 0.04], [0.28, 2.16, 0.46, 0.035], [0.4, 2.32, 0.46, 0.015]], 'timber', { sides: 5 }).hue('#9a6bff', 1.5).lump(0.41, 2.12, 0.46, [0.08, 0.12, 0.08], 'glow', { sides: 5, rings: 3, rough: 0 }).color();
  },
  goblin(m) { // on its haunches, grinning
    m.color(1.2).lump(0, 0.36, 0, [0.24, 0.26, 0.22], 'leather', { sides: 7, rough: 0.1 }); for (const s of [-1, 1]) m.color(1.15).limb([[s * 0.15, 0.25, 0, 0.09], [s * 0.3, 0.42, 0.2, 0.07], [s * 0.24, 0.02, 0.22, 0.05]], 'green skin', { sides: 5 }).box(s * 0.24 - 0.06, s * 0.24 + 0.06, -0.02, 0.05, 0.18, 0.42, 'green skin').limb([[s * 0.22, 0.52, 0.02, 0.06], [s * 0.36, 0.36, 0.22, 0.05], [s * 0.22, 0.22, 0.38, 0.045]], 'green skin', { sides: 5 }).tri(v(s * 0.16, 0.76, 0.02), v(s * 0.15, 0.88, 0), v(s * 0.52, 0.98, -0.1), 'green skin', [[0, 0], [0.4, 0], [1, 1]], v(0, 0, 1)).tri(v(s * 0.16, 0.76, 0.02), v(s * 0.15, 0.88, 0), v(s * 0.52, 0.98, -0.1), 'green skin', [[0, 0], [0.4, 0], [1, 1]], v(0, 0, -1));
    m.color(1.25).lump(0, 0.8, 0.07, [0.2, 0.18, 0.19], 'green skin', { sides: 8, rough: 0.06 }).limb([[0, 0.8, 0.22, 0.045], [0, 0.74, 0.42, 0.02]], 'green skin', { sides: 5 }).color(1).round(0, 0.02, [[0.215, 0.86], [0.15, 1.0], [0.05, 1.08], [0.01, 1.2]], 'leather', { sides: 7 }).color(2).box(-0.09, 0.09, 0.685, 0.715, 0.2, 0.235, 'white robe'); for (const s of [-1, 1]) m.hue('#ffd23c', 1.5).lump(s * 0.09, 0.84, 0.22, [0.035, 0.035, 0.025], 'glow', { sides: 5, rings: 3, rough: 0 }).color();
  },
};
const made = new Map();
function person(kind) {
  if (made.has(kind)) return made.get(kind);
  const m = new Mason(3); PEOPLE[kind](m); const trim = m.geometry('trim'), glow = m.piles.has('glow') ? m.geometry('glow') : null;
  if (kind === 'sitter') { const { position: p, color: c, normal: n } = trim.attributes; for (let q = 0; q < p.array.length; q += 3) shine(FRONT, p.array, c.array, q, n.array[q], n.array[q + 1], n.array[q + 2]); }
  made.set(kind, { trim, glow }); return made.get(kind);
}

export function liven(M) {
  const { track, main, e, lights, random } = M, group = track.group, dummy = new THREE.Object3D(), tone = new THREE.Color();
  const many = (geometry, material, n, extra = false) => { const mesh = new THREE.InstancedMesh(geometry.clone(), material, Math.max(1, n)); mesh.count = n; mesh.frustumCulled = false; mesh.userData.moves = true; if (extra) { mesh.userData.all = n; track.extras.push(mesh); } group.add(mesh); return mesh; };
  const put = (mesh, i, x, y, z, turn = 0, sx = 1, sy = sx, sz = sx, tilt = 0, roll = 0) => { dummy.position.set(x, y, z); dummy.rotation.set(tilt, turn, roll, 'YXZ'); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); };
  const animate = (f) => track.animations.push(f);
  animate((t) => { wind.value = t; });

  // ---------------------------------------------------------------- cloth
  { const p = [], uv = [], c = [], n = 5; const warm = (q) => { let r = 0; for (const l of lights) { if (l.color) continue; const d = Math.hypot(l.x - q.x, l.y - q.y, l.z - q.z); if (d < l.reach) r += (1 - d / l.reach) ** 2 * l.power * 0.5; } return r; };
    for (const { a, b, long, kind } of M.banners) { const [i, j] = tileAt[kind], w = 1.5 + warm(a), at = (k, s) => (s ? b : a).clone().add(v(0, -long * k / n, 0)), U = (s) => (i + (s ? 0.98 : 0.02)) / 4, V = (k) => (j + 0.98 - 0.96 * k / n) / 4; for (let k = 0; k < n; k++) for (const [q, s] of [[k, 0], [k + 1, 0], [k + 1, 1], [k, 0], [k + 1, 1], [k, 1]]) { const o = at(q, s); p.push(o.x, o.y, o.z); uv.push(U(s), V(q)); c.push(w, w * 0.92, w * 0.9); } }
    for (const q of M.pennants) { const [i, j] = tileAt['violet robe'], a = q.x * 0.7; for (const [o, y, u] of [[0, 0, 0], [0, -0.75, 0], [2.3, -0.35, 1], [0, 0, 0], [2.3, -0.35, 1], [0, 0, 0]]) { p.push(q.x + o * Math.cos(0.5 + a * 0.05), q.y + y, q.z + o * Math.sin(0.5 + a * 0.05)); uv.push((i + 0.1 + u * 0.8) / 4, (j + 0.96 - u * 0.7) / 4); c.push(1.8, 1.7, 1.9); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); const mesh = new THREE.Mesh(g, cloth()); mesh.receiveShadow = true; group.add(mesh); }

  // ---------------------------------------------------------------- fire
  { const m = new Mason(5); const tongue = (r, h, hex, power, twist) => m.hue(hex, power).round(0, 0, [[r * 0.55, 0], [r, h * 0.26], [r * 0.62, h * 0.6], [0.001, h]], 'glow', { sides: 5, turn: twist }); tongue(0.24, 1.05, '#ff7a1c', 1.25, 0); tongue(0.16, 0.72, '#ffc04a', 1.6, 0.6); tongue(0.09, 0.42, '#fff3c4', 1.8, 1.1);
    const list = [...M.flames, ...M.fires.flatMap((f) => [[0, 0, 1.7], [0.28, 0.15, 1.15], [-0.26, 0.1, 1.05], [0.05, -0.3, 0.95]].map(([x, z, k]) => ({ x: f.x + x * f.size, y: f.y + 0.12, z: f.z + z * f.size, size: k * f.size })))], mesh = many(m.geometry('glow'), retro('glow'), list.length);
    animate((t) => { for (let i = 0; i < list.length; i++) { const f = list[i], q = i * 1.7, s = f.size * (0.92 + 0.12 * Math.sin(t * 11 + q)); put(mesh, i, f.x, f.y, f.z, t * 2.3 + q, s, f.size * (0.95 + 0.2 * Math.sin(t * 14.3 + q * 2) + 0.12 * Math.sin(t * 23 + q)), s, 0.09 * Math.sin(t * 7 + q), 0.09 * Math.cos(t * 6 + q)); } mesh.instanceMatrix.needsUpdate = true; }); }
  { // a halo round every light: one cloud of soft dots
    const list = M.glows, p = [], c = []; for (const g of list) { p.push(g.x, g.y, g.z); tone.set(g.color ?? '#ff9a3c').multiplyScalar(g.size ?? 1); c.push(tone.r, tone.g, tone.b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const halo = new THREE.Points(g, new THREE.PointsMaterial({ map: dot(), vertexColors: true, size: 4.2, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); group.add(halo); animate((t) => { halo.material.opacity = 0.52 + 0.05 * Math.sin(t * 9) + 0.04 * Math.sin(t * 5.3); }); }
  { // one real light: it always sits in the fire or lantern nearest to the camera, so karts and knights are lit by it too
    const spots = [...M.fires.map((f) => ({ at: v(f.x, f.y + 1.6, f.z), power: 95, far: 24 })), ...M.flames.map((f) => ({ at: v(f.x, f.y + 0.5, f.z), power: 40, far: 15 })), ...track.lamps.map((p) => ({ at: p, power: 46, far: 16 }))], light = new THREE.PointLight('#ff9a42', 0, 20, 1.7), eye = v(0, -999, 0), scout = many(new THREE.PlaneGeometry(0.001, 0.001), retro('glow'), 1); let now = null, level = 0;
    scout.onBeforeRender = (_, __, camera) => { eye.setFromMatrixPosition(camera.matrixWorld).addScaledVector(camera.getWorldDirection(dummy.position), 5); }; group.add(light); track.firelight = light;
    animate((t, dt) => { if (track.lean) { light.visible = false; return; } let best = null, least = 1e9; for (const s of spots) { const d = s.at.distanceToSquared(eye) / s.power; if (d < least) { least = d; best = s; } } if (best !== now) { level -= dt * 7; if (level <= 0 || !now) { now = best; level = 0; light.position.copy(best.at); light.distance = best.far; } } else level = Math.min(1, level + dt * 5); light.intensity = Math.max(0, level) * (now?.power ?? 0) * (0.93 + 0.05 * Math.sin(t * 11) + 0.04 * Math.sin(t * 17.3)); }); }
  { const n = M.fires.length * LIFE.embers, p = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const embers = new THREE.Points(g, new THREE.PointsMaterial({ map: dot(), color: '#ffa640', size: 0.26, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); embers.frustumCulled = false; embers.userData.least = 0.3; track.extras.push(embers); group.add(embers);
    animate((t) => { if (!embers.visible) return; for (let i = 0; i < n; i++) { const f = M.fires[Math.floor(i / LIFE.embers)], a = i * 2.39, u = (t * (0.22 + (i % 5) * 0.04) + i * 0.137) % 1; p[i * 3] = f.x + Math.sin(a + t * 0.9) * (0.2 + u * 1.1); p[i * 3 + 1] = f.y + 0.6 + u * 5.5; p[i * 3 + 2] = f.z + Math.cos(a + t * 0.7) * (0.2 + u * 1.1); } g.attributes.position.needsUpdate = true; }); }
  { // smoke: soft dots that grow and thin out as they rise
    const list = [...M.smokes.map((s) => ({ at: s, size: 1 })), ...M.fires.map((f) => ({ at: v(f.x, f.y + 2.4, f.z), size: 0.6 }))], n = list.length * LIFE.smoke, p = new Float32Array(n * 3), c = new Float32Array(n * 4), size = new Float32Array(n), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 4)); g.setAttribute('grow', new THREE.BufferAttribute(size, 1));
    const material = new THREE.PointsMaterial({ name: 'smoke', map: dot(), vertexColors: true, size: 1, transparent: true, depthWrite: false }); material.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float grow;').replace('gl_PointSize = size;', 'gl_PointSize = size * grow;'); }; material.customProgramCacheKey = () => 'smoke';
    const puffs = new THREE.Points(g, material); puffs.frustumCulled = false; puffs.userData.least = 0.2; track.extras.push(puffs); group.add(puffs);
    animate((t) => { if (!puffs.visible) return; for (let i = 0; i < n; i++) { const s = list[Math.floor(i / LIFE.smoke)], u = (t * 0.06 + (i % LIFE.smoke) / LIFE.smoke + i * 0.013) % 1; p[i * 3] = s.at.x + (u * 4.4 + Math.sin(t * 0.6 + i) * 0.35 * u) * s.size; p[i * 3 + 1] = s.at.y + u * 11 * s.size; p[i * 3 + 2] = s.at.z + (u * u * 3 + Math.cos(t * 0.5 + i * 2) * 0.3 * u) * s.size; size[i] = s.size * (2.6 + u * 9); const w = 1 - u; c[i * 4] = 0.34 + w * 0.2; c[i * 4 + 1] = 0.32 + w * 0.08; c[i * 4 + 2] = 0.55; c[i * 4 + 3] = 0.42 * Math.min(1, u * 8) * w ** 1.2; } for (const k of ['position', 'color', 'grow']) g.attributes[k].needsUpdate = true; }); }

  // ---------------------------------------------------------------- who lives here
  const crowd = { sitter: [], knight: [], wizard: [], goblin: [] }; for (const p of M.people) crowd[p.kind].push(p);
  for (const t of M.towers ?? []) crowd.knight.push({ x: t.x + Math.sin(t.top) * t.r * 0.96, y: t.top + 0.05, z: t.z + Math.cos(t.top) * t.r * 0.96, turn: t.top, size: 1.15 });
  { const g = M.gate; for (const a of [0.5, 2.3, 4.2, 5.4]) { const x = g.x + Math.sin(a) * 5, z = g.z + Math.cos(a) * 5; crowd.wizard.push({ x, y: g.y - 0.33, z, turn: a + Math.PI, size: 1.25, chant: true }); } }
  for (const [r, u, turn] of [[79, -25, 1.5], [78.5, -36, 1.7]]) { const p = onMap([r, u]); if (!track.nearAnyRoad(p.x, p.z, 1)) crowd.knight.push({ x: p.x, y: track.groundHeight(p.x, p.z), z: p.z, turn: main.sample(main.nearest(p)).heading - 1.57 }); }
  { const cut = track.cuts[0]; if (cut) for (const q of [0.24, 0.5, 0.78]) { const p = cut.point(cut.length * q, -cut.half - 4.2); crowd.knight.push({ x: p.x, y: track.groundHeight(p.x, p.z), z: p.z, turn: cut.sample(cut.length * q).heading + 1.57 }); } }
  { let n = 0; const m = new Mason(8); for (let s = 60; s < main.length && n < 11; s += 37) { const side = n % 2 ? 1 : -1, here = main.sample(s); if (here.deck || here.tunnel) continue; const p = main.point(s, side * (e + 4.2)); if (track.nearAnyRoad(p.x, p.z, 2.6) || !M.free(p.x, p.z, 2.6, 1)) continue; const y = track.groundHeight(p.x, p.z); if (y < track.water + 0.4) continue; m.lump(p.x, y + 0.35, p.z, [0.95, 0.75, 0.85], 'rock', { sides: 7 }); track.addPost(p.x, p.z, 0.8, y + 1.5); const on = main.point(s); crowd.goblin.push({ x: p.x, y: y + 0.98, z: p.z, turn: Math.atan2(on.x - p.x, on.z - p.z), size: 1.25 }); M.take(p.x, p.z, 1.4); n++; } group.add(...m.meshes({ lights })); }
  for (const list of Object.values(crowd)) for (const p of list) if (!p.walk) M.pillar(p.x, p.z, 0.38 * (p.size ?? 1), p.y + 1.7, p.y - 1);
  const walkers = (M.walks ?? []).flatMap((w, i) => [0, 1].map((k) => ({ ...w, phase: i * 0.37 + k * 0.5, size: 1.2 }))); walkers.forEach((w) => crowd.knight.push({ walk: w, size: w.size }));
  for (const [kind, list] of Object.entries(crowd)) {
    if (!list.length) continue; const { trim, glow } = person(kind), body = many(trim, retro('trim'), list.length), light = glow && many(glow, retro('glow'), list.length); body.castShadow = true;
    const place = (i, ...a) => { put(body, i, ...a); if (light) { light.setMatrixAt(i, dummy.matrix); } };
    list.forEach((p, i) => { let k = 1; for (const l of lights) { if (l.color || p.walk) continue; const d = Math.hypot(l.x - p.x, l.y - p.y - 1, l.z - p.z); if (d < l.reach) k += (1 - d / l.reach) * l.power * 0.3; } if (kind === 'sitter') k = 1; body.setColorAt(i, tone.setRGB(k * 1.15, 1.05 + (k - 1) * 0.55, 1.1 + (k - 1) * 0.2)); });
    animate((t) => { for (let i = 0; i < list.length; i++) { const p = list[i], q = i * 2.1, s = p.size ?? 1, breath = 1 + 0.014 * Math.sin(t * 1.7 + q);
      if (p.walk) { const { a, b, phase } = p.walk, u = (t * 0.028 + phase) % 1, back = u > 0.5, f = back ? 2 - u * 2 : u * 2; place(i, lerp(a.x, b.x, f), a.y + Math.abs(Math.sin(t * 4 + q)) * 0.06, lerp(a.z, b.z, f), Math.atan2(b.x - a.x, b.z - a.z) + (back ? Math.PI : 0), s, s, s, 0, Math.sin(t * 4 + q) * 0.035); continue; }
      const look = kind === 'goblin' ? Math.sin(t * 0.9 + q) * 0.35 : Math.sin(t * 0.31 + q) * 0.16, hop = kind === 'goblin' ? Math.max(0, Math.sin(t * 2.4 + q * 3)) ** 6 * 0.28 : p.chant ? 0.05 + 0.05 * Math.sin(t * 1.1 + q) : 0;
      place(i, p.x, p.y + hop, p.z, p.turn + look, s, s * breath, s, p.chant ? 0.05 * Math.sin(t * 0.8 + q) : 0.02 * Math.sin(t * 0.6 + q)); } body.instanceMatrix.needsUpdate = true; if (light) light.instanceMatrix.needsUpdate = true; });
  }

  // ---------------------------------------------------------------- ravens between the towers
  { const b = new Mason(2), w = new Mason(2); b.at(0, 0, 0, 0, 1, Math.PI / 2).color(0.75, 0.72, 1).round(0, 0, [[0.02, -0.62], [0.13, -0.5], [0.15, 0.1], [0.1, 0.34], [0.02, 0.56]], 'dark cloak', { sides: 5, squash: 0.8 }).back(); w.color(0.75, 0.72, 1.05).tri(v(0, 0, 0.22), v(0, 0, -0.3), v(0.62, 0.05, 0.12), 'dark cloak', [[0, 0], [0, 1], [1, 0.5]], v(0, 1, 0)); w.tri(v(0, 0, -0.3), v(0.62, 0.05, 0.12), v(1.15, 0, -0.32), 'dark cloak', [[0, 1], [0.6, 0], [1, 1]], v(0, 1, 0)); w.tri(v(0, 0, 0.22), v(0, 0, -0.3), v(0.62, 0.05, 0.12), 'dark cloak', [[0, 0], [0, 1], [1, 0.5]], v(0, -1, 0)); w.tri(v(0, 0, -0.3), v(0.62, 0.05, 0.12), v(1.15, 0, -0.32), 'dark cloak', [[0, 1], [0.6, 0], [1, 1]], v(0, -1, 0));
    const n = LIFE.ravens, keep = onMap([40, 24]), wood = onMap([-10, 40]), bodies = many(b.geometry('trim'), retro('trim'), n), wings = many(w.geometry('trim'), retro('trim'), n * 2);
    animate((t) => { for (let i = 0; i < n; i++) { const far = i % 3 === 0, c = far ? wood : keep, way = i % 2 ? 1 : -1, a = way * t * (0.24 + (i % 4) * 0.03) + i * 2.4, r = (far ? 24 : 21) + (i * 5 % 13), y = (far ? 21 : 33) + (i * 3 % 9) + Math.sin(t * 0.5 + i) * 2.2, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r * 0.85, turn = a + way * Math.PI / 2, s = 1.35, glide = smoothstep(Math.sin(t * 0.45 + i * 1.9), 0.1, 0.5), flap = lerp(Math.sin(t * 9 + i * 1.3) * 0.75 + 0.15, 0.16, glide);
      put(bodies, i, x, y, z, turn, s, s, s, 0, -way * 0.25); for (const side of [0, 1]) { put(wings, i * 2 + side, x, y + 0.06, z, turn, side ? -s : s, s, s, 0, side ? -flap : flap); } } bodies.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true; }); wings.material = Object.assign(retro('trim').clone(), { side: THREE.DoubleSide, name: 'raven wings' }); }

  // ---------------------------------------------------------------- the ruins: stones that won't come down, and the door
  { const m = new Mason(4); m.color(1.35).lump(0, 0, 0, [0.8, 0.62, 0.7], 'wall', { sides: 6, rings: 4, rough: 0.35, metres: 3 }); const n = LIFE.stones, g = M.gate, list = Array.from({ length: n }, (_, i) => { const a = i * 2.4, r = i < 14 ? 3.4 + (i * 7 % 9) * 0.75 : 14 + (i * 5 % 8), x = g.x + Math.sin(a) * r, z = g.z + Math.cos(a) * r; return { x, z, y: g.y + (i < 14 ? 5.2 + (i * 3 % 7) * 0.7 : 7.8 + (i * 3 % 5)), size: 0.32 + (i * 11 % 10) * 0.075 }; }), mesh = many(m.geometry('wall'), retro('wall'), n); mesh.castShadow = true;
    animate((t) => { list.forEach((s, i) => put(mesh, i, s.x, s.y + Math.sin(t * 0.7 + i * 1.7) * 0.45, s.z, t * 0.12 * (i % 2 ? 1 : -1) + i, s.size, s.size * (0.7 + (i % 3) * 0.35), s.size, t * 0.09 + i, i)); mesh.instanceMatrix.needsUpdate = true; });
    SWIRL ??= data(96, (x, y) => { const dx = x - 0.5, dy = y - 0.5, r = Math.hypot(dx, dy) * 2, a = Math.atan2(dy, dx), arm = 0.5 + 0.5 * Math.sin(a * 4 + Math.log(r + 0.04) * 6), k = (1 - smoothstep(r, 0.8, 1)) * (0.25 + 0.75 * arm); return [60 + 160 * arm * (1 - r) + 40 * arm, 40 + 90 * arm * (1 - r), 170 + 85 * arm, 255 * k * smoothstep(r, 0.02, 0.2) + 90 * (1 - smoothstep(r, 0, 0.3))]; });
    const discs = [1, -1].map((way, i) => { const d = new THREE.Mesh(new THREE.CircleGeometry(2.3, 20), new THREE.MeshBasicMaterial({ name: 'portal', map: SWIRL, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: i ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: i ? 0.8 : 1 })); d.position.set(g.x, g.y + 2.6, g.z).add(v(Math.sin(g.turn), 0, Math.cos(g.turn)).multiplyScalar(i * 0.12)); d.rotation.order = 'YXZ'; d.rotation.y = g.turn; group.add(d); return { d, way }; }); animate((t) => { for (const { d, way } of discs) { d.rotation.z = way * t * 0.9; d.scale.setScalar(1 + 0.03 * Math.sin(t * 2)); } }); }

  // ---------------------------------------------------------------- water that falls, and the mist it makes
  { FALL ??= data(64, (x, y) => { const s = Math.sin(x * TURN * 5) * 0.5 + Math.sin(x * TURN * 11 + Math.sin(y * TURN) * 1.4) * 0.3 + Math.sin(x * TURN * 23 + Math.sin(y * TURN * 2) * 2) * 0.25, k = clamp(0.55 + s * 0.45, 0, 1), side = Math.min(x, 1 - x) * 8; return [120 + 130 * k, 150 + 105 * k, 235 + 20 * k, 255 * clamp(0.42 + k * 0.5, 0, 0.92) * clamp(side + 0.4, 0, 1)]; }, true);
    const p = [], uv = [], falls = []; for (let s = 0; s < main.length && falls.length < 5; s += 4) for (const side of [1, -1]) { const here = main.sample(s), low = main.point(s, side * (e + 11)), lip = main.point(s, side * (e + 5.2)); if (here.deck || here.tunnel || here.y < 6 || track.groundHeight(low.x, low.z) > track.water - 0.5 || track.nearAnyRoad(low.x, low.z, 5) || falls.some((f) => f.distanceTo(low) < 24)) continue; const out = low.clone().sub(lip).setY(0).normalize(), across = v(out.z, 0, -out.x).multiplyScalar(2.3), top = track.groundHeight(lip.x, lip.z) + 0.35, n = 7, P = (k, q) => { const u = k / n; return lip.clone().addScaledVector(out, -1.4 + u * 1.5 + 6 * Math.sqrt(u) * 0.8).addScaledVector(across, q * (1 + u * 0.25)).setY(lerp(top, track.water - 0.2, u ** 1.55)); }; for (let k = 0; k < n; k++) for (const [a, b] of [[k, -1], [k + 1, -1], [k + 1, 1], [k, -1], [k + 1, 1], [k, 1]]) { const o = P(a, b); p.push(o.x, o.y, o.z); uv.push((b + 1) / 2, -a / n * 2.4); } falls.push(P(n, 0)); }
    M.falls = falls; const tex = FALL.clone(); tex.needsUpdate = true; track.own?.push(tex); if (p.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: 'waterfall', map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: '#a9b4f2' })); group.add(mesh); animate((t) => { tex.offset.y = (t * 0.75) % 1; }); track.falls = falls; }
    const spots = [...falls.flatMap((f) => [f, f.clone().add(v(3, 0.4, 2)), f.clone().add(v(-3, 0.3, 1))])]; for (const [r, u, a, b] of [[8, -58, 17, 34], [-44, -42, 24, 6], [-2, 80, 56, 24]]) for (let k = 0; k < 9; k++) { const o = onMap([r + Math.sin(k * 2.4) * a * Math.sqrt((k + 0.5) / 9), u + Math.cos(k * 2.4) * b * Math.sqrt((k + 0.5) / 9)]); if (track.groundHeight(o.x, o.z) < 0.5) spots.push(o.setY(track.water + 0.8 + (k % 3) * 0.7)); }
    const mist = many(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ name: 'mist', map: dot(), color: '#7f86e0', transparent: true, opacity: 0.2, depthWrite: false }), spots.length, true); mist.userData.least = 0.4; animate((t) => { if (!mist.visible) return; for (let i = 0; i < mist.count; i++) { const o = spots[i], s = 17 + (i * 7 % 9); put(mist, i, o.x + Math.sin(t * 0.09 + i) * 5, o.y, o.z + Math.cos(t * 0.07 + i * 2) * 4, i, s * 1.5, 1, s); } mist.instanceMatrix.needsUpdate = true; }); }

  // ---------------------------------------------------------------- the sign, and the name over the road
  { const board = (w, h, kind) => { const m = new Mason(6); for (const z of [-1, 1]) m.color(2).quad(v(-w / 2, -h, z * 0.06), v(w / 2, -h, z * 0.06), v(w / 2, 0, z * 0.06), v(-w / 2, 0, z * 0.06), kind, v(0, 0, z)); m.color(1.6).box(-w / 2 - 0.06, w / 2 + 0.06, -0.07, 0.03, -0.09, 0.09, 'gold').box(-w / 2 - 0.06, w / 2 + 0.06, -h - 0.05, -h + 0.03, -0.09, 0.09, 'gold'); for (const s of [-1, 1]) m.beam([s * w * 0.36, 0, 0], [s * w * 0.36, 0.36, 0], 0.05, 'black steel'); return new THREE.Mesh(m.geometry('trim'), retro('trim')); };
    const sign = board(1.9, 1.9, 'sign'); sign.position.copy(M.sign.at).add(v(0, -0.36, 0)); sign.rotation.order = 'YXZ'; sign.rotation.y = M.sign.turn; sign.castShadow = true; group.add(sign); animate((t) => { sign.rotation.x = Math.sin(t * 1.5) * 0.13 + Math.sin(t * 0.63) * 0.08; });
    NAME ??= lettering('Moonlight Tavern');
    const name = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.25), NAME); name.position.copy(M.title.at); name.rotation.y = M.title.turn; group.add(name);
    for (const { at, turn, text } of M.boards ?? []) { const plate = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.66), BOARDS[text] ??= lettering(text)); plate.position.copy(at); plate.rotation.y = turn; group.add(plate); } } // the fingerposts where a route leaves
}
