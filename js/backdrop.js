import * as THREE from 'three';
import { Builder, seeded } from './builder.js?v=20261223-grandprix';

// Far-off scenery behind every track: mountains, dunes, mesas or a city skyline. It belongs to the sky, so it never gets closer.
// A look asks for it with backdrop: [layer, layer...], furthest first:
//   { kind: 'peaks' | 'hills' | 'dunes' | 'mesas' | 'skyline' | 'volcano', color, height: [low, high], snow, haze: 0..1, at }
export const BACKDROP = {
  radius: 296,  // metres from the camera to the furthest layer...
  step: 22,     // ...and how much closer each next one is
  below: 26,    // how far it goes down behind the ground
};

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const TURN = Math.PI * 2;

// smooth random bumps that join up all the way round
function wobble(random, waves) {
  const parts = waves.map((n) => [n, random() * TURN, 0.6 + random() * 0.8]);
  return (a) => parts.reduce((sum, [n, phase, size], i) => sum + Math.sin(a * n + phase) * size / (i + 1), 0) / parts.length;
}

export function buildBackdrop(look) {
  const group = new THREE.Group(), horizon = new THREE.Color(look.horizon), white = new THREE.Color(look.night ? '#aab0dc' : '#fffaf2');
  const sun = v(...(look.night ? [-19, 27, 24] : [-23, 29, -17])).normalize();
  (look.backdrop ?? []).forEach((layer, index) => {
    const random = seeded(index * 97 + layer.kind.length * 13 + 5), build = new Builder();
    const R = BACKDROP.radius - index * BACKDROP.step, [low, high] = layer.height, base = new THREE.Color(layer.color), haze = layer.haze ?? 0.4;
    const paint = new THREE.Color();
    // colour of a face: lit from the sun's side, melting into the horizon lower down
    const shade = (p, q, r, tone = base, foot = 0) => {
      const n = q.clone().sub(p).cross(r.clone().sub(p)).normalize();
      if (n.dot(p) > 0) n.negate(); // faces the camera in the middle
      const up = (p.y + q.y + r.y) / 3;
      return paint.copy(tone).multiplyScalar(0.8 + 0.42 * Math.max(0, n.dot(sun))).lerp(horizon, clamp(haze + (1 - smoothstep(up, foot, high * 0.8)) * 0.3, 0, 1)).clone();
    };
    const tri = (p, q, r, tone) => build.tri(p, q, r, shade(p, q, r, tone));
    const at = (a, r, y) => v(Math.sin(a) * r, y, Math.cos(a) * r);

    if (layer.kind === 'skyline') {
      for (let a = 0; a < TURN;) {
        const wide = 0.025 + random() * 0.04, h = lerp(low, high, random() ** 2), a1 = a + wide * 0.9;
        const tone = paint.copy(base).multiplyScalar(0.88 + random() * 0.24).lerp(horizon, haze).clone();
        const wall = (x0, x1, y0, y1, color, out = 0) => {
          const p = at(x0, R - out, y0), q = at(x1, R - out, y0), r = at(x1, R - out, y1), s = at(x0, R - out, y1);
          build.tri(p, q, r, color); build.tri(p, r, s, color);
        };
        wall(a, a1, -BACKDROP.below, h, tone);
        if (random() < 0.4) wall(a + wide * 0.25, a1 - wide * 0.25, h, h + 5 + random() * 7, tone);
        if (random() < 0.2) wall(a + wide * 0.42, a1 - wide * 0.42, h, h + 16, tone);
        const lit = new THREE.Color(look.windowLit ?? '#ffe3a1').lerp(horizon, look.night ? 0.05 : haze * 0.8);
        const dull = tone.clone().multiplyScalar(0.86);
        for (let y = 6; y < h - 3; y += 4.2) for (let k = 0; k < 4; k++) {
          if (random() < 0.3) continue;
          const x = a + wide * (0.12 + k * 0.2);
          wall(x, x + wide * 0.1, y, y + 2, random() < (look.night ? 0.5 : 0.12) ? lit : dull, 1);
        }
        a += wide;
      }
    } else if (layer.kind === 'volcano') { // one big snowy cone
      const middle = layer.at ?? 0.6, half = layer.wide ?? 0.62, columns = 26, rows = 7;
      const point = (i, j) => {
        const t = i / columns * 2 - 1, k = j / rows, slope = (1 - k) ** 1.5; // steep at the top, spreading out at the foot
        return at(middle + t * half * (0.1 + slope * 0.9), R - (1 - Math.abs(t)) * 24 * (1 - k * 0.6) + ((i * 7 + j * 3) % 5), lerp(-6, high, k) + (j === rows ? ((i * 5) % 3) : 0));
      };
      for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
        const snowy = (i * 3 % 4) * 0.5 + j > rows - 2.2 ? white : base;
        tri(point(i, j), point(i + 1, j), point(i + 1, j + 1), snowy);
        tri(point(i, j), point(i + 1, j + 1), point(i, j + 1), snowy);
      }
    } else {
      const columns = layer.kind === 'dunes' ? 110 : 150, big = wobble(random, [3, 5, 9, 14]), small = wobble(random, [23, 37, 51]);
      const ridge = [], mid = [], foot = [];
      let shelf = 0;
      for (let i = 0; i < columns; i++) {
        const a = i / columns * TURN;
        let t = 0.5 + big(a) * 0.9;
        if (layer.kind === 'peaks') t += small(a) * 0.55 + (i % 2 ? 0.12 : -0.08) + (random() - 0.5) * 0.2;
        if (layer.kind === 'hills') t += small(a) * 0.12;
        if (layer.kind === 'mesas') { if (i % 7 === 0) shelf = random() < 0.5 ? 0.12 + random() * 0.12 : 0.55 + random() * 0.45; t = shelf; }
        const h = lerp(low, high, clamp(t, 0, 1));
        const steep = layer.kind === 'mesas';
        ridge.push(at(a, R, h));
        mid.push(at(a + (random() - 0.5) * 0.02, R - (steep ? 3 : 10 + random() * 9), h * (steep ? 0.35 : 0.35 + random() * 0.22)));
        foot.push(at(a, R - 26, -BACKDROP.below));
      }
      for (let i = 0; i < columns; i++) {
        const j = (i + 1) % columns, flip = i % 2;
        for (const [upper, lower, top] of [[ridge, mid, true], [mid, foot, false]]) {
          const [p, q, r, s] = [upper[i], upper[j], lower[j], lower[i]];
          const tone = (a, b, c) => (layer.snow && top && Math.max(a.y, b.y, c.y) > layer.snow ? white : base);
          for (const face of flip ? [[p, q, r], [p, r, s]] : [[p, q, s], [q, r, s]]) tri(...face, tone(...face));
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(build.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(build.colors, 3));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
    mesh.frustumCulled = false;
    group.add(mesh);
  });
  return group;
}
