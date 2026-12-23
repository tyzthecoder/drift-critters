import * as THREE from 'three';
import { Builder, seeded } from '../builder.js?v=20261223-cleanse';

// The painted night of Moonlight Tavern: a sky full of torn violet cloud, a moon with an old stone face, stars, falling stars,
// castles on the horizon and, now and then, a dragon in front of the moon. The two pictures come from tools/paint-moonlight-sky.py.
// It all hangs in Sky's `far` group, which follows the camera, so nothing here ever gets closer.
export const NIGHT = {
  moon: 71, reach: 306,   // radius of the moon and how far away it hangs, in metres
  blink: 23, shut: 0.16,  // seconds between blinks, and how long one takes
  dragon: 74, flight: 15, // seconds between two flights, and how long one takes
  meteor: 11,             // seconds between falling stars
};
const { lerp, clamp, smoothstep } = THREE.MathUtils, TURN = Math.PI * 2;
const v = (x, y, z) => new THREE.Vector3(x, y, z), far = { fog: false, depthWrite: false };
const pictures = new Map();
const picture = (url, done) => { // kept for the next race; without it there's still the plain sky behind
  if (typeof Image === 'undefined') return;
  if (!pictures.has(url)) pictures.set(url, new THREE.TextureLoader().loadAsync(new URL(`../../${url}`, import.meta.url).href).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }).catch(() => null));
  pictures.get(url).then((t) => t && done(t));
};
const soft = (n, draw) => { const p = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) p.set([255, 255, 255, clamp(Math.round(draw((i + 0.5) / n, (j + 0.5) / n) * 255), 0, 255)], (j * n + i) * 4); const t = new THREE.DataTexture(p, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };

export class NightSky {
  constructor(look, dome) {
    this.group = new THREE.Group(); this.own = []; const { painted } = look, at = v(...painted.at).normalize(), random = seeded(12), add = (o, order) => { o.renderOrder = order; o.frustumCulled = false; this.group.add(o); return o; };
    const keep = (t) => { this.own.push(t); return t; };
    dome.renderOrder = -20; picture(painted.sky, (t) => { dome.material.map = t; dome.material.vertexColors = false; dome.material.needsUpdate = true; });
    // stars you can count, in three sizes; the small ones are in the painting
    this.stars = [[950, 1.3, 0.75], [260, 2.1, 0.95], [60, 3.1, 1]].map(([n, size, opacity], k) => {
      const p = [], c = [], tone = new THREE.Color(); for (let i = 0; i < n; i++) { const a = random() * TURN, y = 0.05 + 0.95 * random() ** 0.8, r = Math.sqrt(1 - y * y), d = v(Math.sin(a) * r, y, Math.cos(a) * r); if (d.dot(at) > 0.93) continue; p.push(d.x * 332, d.y * 332, d.z * 332); tone.set(['#ffffff', '#cfdcff', '#ffe3c4', '#d8c4ff'][Math.floor(random() ** 1.6 * 4)]).multiplyScalar(0.45 + random() * 0.55); c.push(tone.r, tone.g, tone.b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); const o = add(new THREE.Points(g, new THREE.PointsMaterial({ vertexColors: true, size, sizeAttenuation: false, transparent: true, opacity, ...far })), -19); o.userData.k = k; o.userData.opacity = opacity; return o; });
    // the moon, its halo in front of the painted sky, and the breath of cloud across it
    const face = (w, h, material, d, order) => { const o = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), material), order); o.position.copy(at).multiplyScalar(d); o.lookAt(0, 0, 0); return o; }, R = NIGHT.moon;
    const ring = keep(soft(128, (x, y) => { const r = Math.hypot(x - 0.5, y - 0.5) * 2, k = r * 2.25; return k < 1 ? 0.5 : (0.55 * Math.exp(-(k - 1) * 5.5) + 0.22 * Math.exp(-(k - 1) * 1.6)) * (1 - smoothstep(r, 0.7, 1)); }));
    this.halo = face(R * 4.5, R * 4.5, new THREE.MeshBasicMaterial({ map: ring, color: '#a6a2ff', transparent: true, blending: THREE.AdditiveBlending, opacity: 0.8, ...far }), NIGHT.reach + 4, -18);
    this.moon = face(R * 2, R * 2, new THREE.MeshBasicMaterial({ color: '#e8e6ff', transparent: true, ...far }), NIGHT.reach, -17); this.moon.visible = false;
    picture(painted.moon, (t) => { const m = keep(t.clone()); m.repeat.set(0.5, 1); m.needsUpdate = true; this.moon.material.map = m; this.moon.material.needsUpdate = true; this.moon.visible = true; });
    const wisp = keep(soft(128, (x, y) => { let s = 0; for (const [a, b, c, k] of [[1, 3, 0.4, 0.4], [2, 5, 1.7, 0.3], [3, 9, 4.1, 0.2], [5, 14, 2.2, 0.12]]) s += k * Math.sin(TURN * (a * x + Math.sin(TURN * (b * 0.34 * y + c)) * 0.12) + c * 3) * Math.cos(TURN * b * 0.5 * y + c + Math.sin(TURN * a * x) * 0.9); return smoothstep(s, 0.05, 0.75) * smoothstep(Math.min(y, 1 - y), 0.02, 0.3); }));
    this.wisps = [[1.5, 0.42, '#5b4cb8', 0.62, 0.0042], [1.1, 0.3, '#3a3796', 0.7, -0.0067]].map(([w, h, color, opacity, drift], i) => { const t = keep(wisp.clone()); t.repeat.set(1, 1); t.offset.set(i * 0.4, i * 0.3); t.needsUpdate = true; const o = face(R * 4.2 * w, R * 2.2 * h, new THREE.MeshBasicMaterial({ map: t, color, transparent: true, opacity, ...far }), NIGHT.reach - 6 - i * 4, -15); o.position.y += (i ? 0.42 : -0.52) * R; o.userData.drift = drift; return o; });
    // a slow layer of torn cloud all the way round
    const high = keep(wisp.clone()); high.repeat.set(5, 1.4); high.needsUpdate = true; this.veil = add(new THREE.Mesh(new THREE.SphereGeometry(322, 40, 10, 0, TURN, Math.PI * 0.16, Math.PI * 0.32), new THREE.MeshBasicMaterial({ map: high, color: '#4a36a6', transparent: true, opacity: 0.34, side: THREE.BackSide, ...far })), -16);
    // castles so far off they are only shapes with a few lights in them
    const b = new Builder(), lit = new Builder(), stone = new THREE.Color('#15153f'), rim = new THREE.Color('#2c2c74');
    for (const [a, size, seed] of [[0.95, 1.25, 1], [-0.62, 1, 2], [2.7, 1.1, 3], [-2.1, 0.8, 4]]) { const d = 262, r = seeded(seed), side = v(Math.cos(a), 0, -Math.sin(a)), base = v(Math.sin(a) * d, -14, Math.cos(a) * d), to = base.clone().negate().setY(0); const P = (x, y) => base.clone().addScaledVector(side, x * size).add(v(0, y * size, 0));
      b.tri(P(-46, 0), P(46, 0), P(2, 26), stone); b.quad(P(-34, 8), P(34, 8), P(22, 21), P(-22, 21), stone, to); for (let k = 0; k < 11; k++) { const x = -24 + k * 4.8 + r() * 2, w = 1.5 + r() * 1.7, h = 25 + r() * 11 + (k === 5 ? 15 : k === 4 || k === 6 ? 7 : 0); b.quad(P(x - w, 12), P(x, 12), P(x, h), P(x - w, h), rim, to); b.quad(P(x, 12), P(x + w, 12), P(x + w, h), P(x, h), stone, to); b.tri(P(x - w * 1.25, h), P(x, h), P(x, h + w * 4.6), rim); b.tri(P(x, h), P(x + w * 1.25, h), P(x, h + w * 4.6), stone); for (let q = 0; q < 3; q++) if (r() < 0.6) { const y = 17 + r() * (h - 19), u = x + (r() - 0.5) * w; lit.quad(P(u - 0.22, y).multiplyScalar(0.995), P(u + 0.22, y).multiplyScalar(0.995), P(u + 0.22, y + 0.85).multiplyScalar(0.995), P(u - 0.22, y + 0.85).multiplyScalar(0.995), new THREE.Color('#ffb04a').multiplyScalar(1.2), to); } } b.quad(P(-26, 10), P(28, 10), P(28, 23), P(-26, 23), stone, to); }
    for (const [build, order] of [[b, -8], [lit, -7]]) add(build.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, depthWrite: false })), order).receiveShadow = false;
    // the dragon: a body like a whip and two sails
    const ink = new THREE.MeshBasicMaterial({ color: '#0c0b2b', side: THREE.DoubleSide, ...far }), shape = (points) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3)); return g; }, body = []; const spine = [[-9, 0.6, 0.05], [-6, -0.3, 0.3], [-3, 0.1, 0.65], [0, 0.3, 1], [3, 0.5, 0.75], [5.4, 1.3, 0.45], [7, 1.5, 0.62], [8.8, 1, 0.1]];
    for (let i = 0; i + 1 < spine.length; i++) { const [x, y, r] = spine[i], [X, Y, Q] = spine[i + 1]; body.push([x, y - r, 0], [X, Y - Q, 0], [X, Y + Q, 0], [x, y - r, 0], [X, Y + Q, 0], [x, y + r, 0]); } body.push([-9, 0.6, 0], [-10.8, 1.7, 0], [-10.2, -0.2, 0], [6.6, 2, 0], [5.4, 3.1, 0], [6.2, 1.8, 0]);
    this.dragon = new THREE.Group(); this.wings = [1, -1].map((s) => { const w = new THREE.Mesh(shape([[2.4, 0.6, 0], [1.4, 0, 6.2 * s], [-2.4, 0.2, 0], [1.4, 0, 6.2 * s], [-1.8, 0, 11.5 * s], [-3.4, 0, 7.4 * s], [1.4, 0, 6.2 * s], [-3.4, 0, 7.4 * s], [-2.4, 0.2, 0], [-2.4, 0.2, 0], [-3.4, 0, 7.4 * s], [-4.4, 0, 3.4 * s]]), ink); w.frustumCulled = false; w.renderOrder = -13; this.dragon.add(w); return w; }); const trunk = new THREE.Mesh(shape(body), ink); trunk.frustumCulled = false; trunk.renderOrder = -13; this.dragon.add(trunk); this.dragon.visible = false; this.group.add(this.dragon);
    this.path = { at, side: v(at.z, 0, -at.x).normalize() };
    this.meteor = add(new THREE.Mesh(shape([[0, 0, 0], [-26, 0.28, 0], [-26, -0.28, 0]]), new THREE.MeshBasicMaterial({ color: '#dfe6ff', transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...far })), -14); this.meteor.visible = false;
  }

  update(time) {
    for (const s of this.stars) s.material.opacity = s.userData.opacity * (0.86 + 0.14 * Math.sin(time * (1.3 + s.userData.k) + s.userData.k * 2));
    for (const w of this.wisps) w.material.map.offset.x = time * w.userData.drift; this.veil.rotation.y = time * 0.0035;
    const breath = 1 + 0.035 * Math.sin(time * 0.4) + 0.02 * Math.sin(time * 0.93); this.moon.material.color.setRGB(0.93 * breath, 0.92 * breath, 1.02 * breath); this.halo.material.opacity = 0.74 + 0.08 * Math.sin(time * 0.4);
    const map = this.moon.material.map; if (map) map.offset.x = time % NIGHT.blink > NIGHT.blink - NIGHT.shut ? 0.5 : 0; // did it...?
    const u = ((time + 40) % NIGHT.dragon) / NIGHT.flight, { at, side } = this.path; this.dragon.visible = u < 1;
    if (u < 1) { const x = lerp(-1.9, 1.9, u) * NIGHT.moon, y = (0.18 + 0.2 * Math.sin(u * 5)) * NIGHT.moon; this.dragon.position.copy(at).multiplyScalar(NIGHT.reach - 24).addScaledVector(side, -x).add(v(0, y, 0)); this.dragon.lookAt(this.group.getWorldPosition(v(0, 0, 0))); this.dragon.rotateX(0.5); this.dragon.scale.set(1.45, 1.45, 1.45); const flap = Math.sin(time * 3.1) * 0.55 + 0.25; this.wings[0].rotation.x = -flap; this.wings[1].rotation.x = flap; }
    const n = Math.floor(time / NIGHT.meteor), f = (time % NIGHT.meteor) / 0.7, m = this.meteor; m.visible = f < 1; if (f < 1) { const r = seeded(n * 31 + 7), a = r() * TURN, h = 0.45 + r() * 0.4, d = v(Math.sin(a), h, Math.cos(a)).normalize(), way = r() < 0.5 ? 1 : -1; m.position.copy(d).multiplyScalar(318).addScaledVector(v(d.z, -0.35 * way, -d.x), way * lerp(0, 120, f)); m.lookAt(this.group.getWorldPosition(v(0, 0, 0))); m.rotateZ(way > 0 ? 0.33 + Math.PI : 0.33); m.material.opacity = Math.sin(f * Math.PI) * 0.9; }
  }

  dispose() { for (const t of this.own) t.dispose(); }
}
