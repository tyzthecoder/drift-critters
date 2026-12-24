import * as THREE from 'three';
import { seeded } from '../builder.js?v=20261225-moonlight';
import { shared } from '../cleanup.js?v=20261225-moonlight';

// Small painted textures and textured building blocks for Moonlight Tavern: the look of a dark fantasy game from around 2000.
// Everything is painted here in code when the map is first opened (about 0.2 s) and kept for the next race. Nothing is downloaded.
//   retro(name)     a material, see PAINTINGS below for the names
//   Mason           collects textured faces, bakes the light of lanterns and fires into them and cuts them into map squares
export const RETRO = {
  size: 128,        // pixels along a texture
  square: 84,       // metres: how big the pieces are that get drawn or skipped
  warm: [1.0, 0.5, 0.17], // what firelight does to a colour
};

const { clamp, lerp, smoothstep } = THREE.MathUtils, TURN = Math.PI * 2;
const v = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- painting

const hash = (x, y, s = 0) => { let h = Math.imul(x + 374761 * s, 668265263) ^ Math.imul(y + 971 * s, 2246822519); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
// soft noise that repeats every `period` cells
const noise = (x, y, period, s = 0) => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy), m = (k) => ((k % period) + period) % period;
  return lerp(lerp(hash(m(i), m(j), s), hash(m(i + 1), m(j), s), u), lerp(hash(m(i), m(j + 1), s), hash(m(i + 1), m(j + 1), s), u), w);
};
const cloud = (x, y, cells, s = 0, layers = 4) => { let sum = 0, part = 0.5, all = 0; for (let k = 0; k < layers; k++) { sum += noise(x * cells, y * cells, cells, s + k) * part; all += part; part *= 0.5; cells *= 2; } return sum / all; };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const blend = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
const ramp = (colors, t) => { const k = clamp(t, 0, 0.9999) * (colors.length - 1), i = Math.floor(k); return blend(colors[i], colors[i + 1], k - i); };

// rows of stones: which one is this pixel on, and how far from its edge? `stagger` shifts every other row
function course(x, y, rows, across, s, rough = 0.25) {
  const ry = y * rows, row = Math.floor(ry), n = across + (hash(row, 3, s) < 0.4 ? 1 : 0);
  let u = x * n + hash(row, 7, s), i = Math.floor(u);
  const cut = (k) => k + (hash(((k % n) + n) % n, row, s + 1) - 0.5) * rough * 1.6; // where stone k starts
  if (u < cut(i)) i--; else if (u >= cut(i + 1)) i++;
  const a = cut(i), b = cut(i + 1), id = ((i % n) + n) % n, wx = (b - a) / n, fx = (u - a) / (b - a), fy = ry - row;
  return { id: id * 31 + row * 97, x: Math.min(fx, 1 - fx) * wx, y: Math.min(fy, 1 - fy) / rows, fx, fy, w: wx, h: 1 / rows };
}

const PALETTE = {
  cobble: ['#5f5970', '#877e94', '#aca0b2', '#d2c4d0'].map(rgb), moss: ['#101a1b', '#1c3129', '#2f4d38'].map(rgb),
  flag: ['#4d4c66', '#6a6884', '#8987a2', '#a5a4bb'].map(rgb), wall: ['#3b3954', '#53516d', '#6b6986', '#8583a0'].map(rgb), mortar: rgb('#1c1a2c'),
  timber: ['#1d130f', '#35221a', '#4d3325', '#6a4833'].map(rgb), roof: ['#1b1b33', '#2b2b4c', '#3d3c62', '#54527c'].map(rgb), thatch: ['#2a1820', '#45292b', '#5e3a35', '#7a5143'].map(rgb),
  plaster: ['#6d6170', '#8d7f86', '#a89a99', '#bdb0a9'].map(rgb), grass: ['#0d2a2a', '#17443b', '#24614c', '#3a8058', '#6d9468'].map(rgb), dirt: ['#2c2030', '#453443', '#5e4a55'].map(rgb),
  rock: ['#22223a', '#3a3a56', '#565672', '#7a7a96'].map(rgb), bark: ['#0f0d16', '#231d28', '#3a3039', '#56484c'].map(rgb), leaf: ['#061c20', '#0d3b3a', '#17605a', '#279080', '#5cc4a4'].map(rgb),
};

// every painting: (x, y) from 0 to 1 -> [r, g, b, alpha 0..255, height 0..1 for the ones that shine]
const PAINTINGS = {
  cobble(x, y) { // round-shouldered stones with moss between them
    const c = course(x + (cloud(x, y, 6, 5, 2) - 0.5) * 0.03, y + (cloud(x, y, 6, 9, 2) - 0.5) * 0.03, 8, 6, 11, 0.4), edge = Math.min(c.x, c.y) * 8, grain = cloud(x, y, 16, 21);
    const round = smoothstep(edge, 0.03, 0.3), tone = 0.18 + hash(c.id, 1, 4) * 0.5 + (grain - 0.5) * 0.75 + (0.5 - c.fy) * 0.16;
    const stone = ramp(PALETTE.cobble, tone).map((q, k) => q * (0.62 + 0.38 * round) * (k === 1 ? 0.97 : 1)), gap = ramp(PALETTE.moss, cloud(x, y, 12, 40) * 1.2);
    return [...blend(gap, stone, smoothstep(edge, 0.02, 0.1)), 255, round * (0.65 + grain * 0.35)];
  },
  flag(x, y) { // big worn slabs
    const c = course(x, y, 4, 3, 17, 0.35), edge = Math.min(c.x, c.y) * 4, grain = cloud(x, y, 12, 3), crack = Math.abs(cloud(x, y, 5, 60, 3) - 0.5);
    let tone = 0.2 + hash(c.id, 2, 7) * 0.4 + (grain - 0.5) * 0.9;
    if (crack < 0.012 && hash(c.id, 5, 7) < 0.5) tone -= 0.35;
    const stone = ramp(PALETTE.flag, tone).map((q) => q * (0.7 + 0.3 * smoothstep(edge, 0.02, 0.12)));
    return [...blend(ramp(PALETTE.moss, grain), stone, smoothstep(edge, 0.012, 0.04)), 255, smoothstep(edge, 0.01, 0.1) * (0.7 + grain * 0.3)];
  },
  wall(x, y) { // blocks in courses, chipped, darker where the damp runs down
    const c = course(x, y, 6, 3, 23, 0.4), edge = Math.min(c.x, c.y) * 6, grain = cloud(x, y, 10, 31), damp = smoothstep(cloud(x * 1, y * 0.25, 8, 77, 3), 0.55, 0.8);
    const lit = c.fy > 0.82 ? 0.14 : c.fy < 0.14 ? -0.16 : 0, tone = 0.2 + hash(c.id, 3, 9) * 0.38 + (grain - 0.5) * 0.85 + lit - damp * 0.18;
    return [...blend(PALETTE.mortar, blend(ramp(PALETTE.wall, tone), ramp(PALETTE.moss, 0.8), damp * 0.35), smoothstep(edge, 0.02, 0.075)), 255];
  },
  timber(x, y) { // planks along x
    const row = Math.floor(y * 5), fy = y * 5 - row, edge = Math.min(fy, 1 - fy), ring = noise(x * 6 + hash(row, 1, 3) * 6, y * 60, 60, row), long = cloud(x, y, 4, row + 50, 3);
    const end = Math.abs(((x + hash(row, 9, 2)) % 1) - 0.5) < 0.012, nail = !end && Math.abs(((x + hash(row, 9, 2)) % 1) - 0.54) < 0.012 && Math.abs(fy - 0.5) < 0.09;
    const c = ramp(PALETTE.timber, 0.25 + hash(row, 4, 8) * 0.3 + (ring - 0.5) * 0.4 + (long - 0.5) * 0.5);
    return [...c.map((q) => q * (edge < 0.07 || end ? 0.35 : nail ? 0.3 : 1)), 255];
  },
  roof(x, y) { return tiles(x, y, PALETTE.roof, 41); },
  thatch(x, y) { return tiles(x, y, PALETTE.thatch, 43); },
  plaster(x, y) { // limewash gone patchy, with the wattle showing through here and there
    const big = cloud(x, y, 4, 160), fine = cloud(x, y, 20, 161), bare = smoothstep(cloud(x, y, 5, 162), 0.6, 0.68), row = noise(x * 6, y * 32, 32, 7);
    return [...blend(ramp(PALETTE.plaster, 0.15 + big * 0.6 + (fine - 0.5) * 0.6), ramp(PALETTE.timber, 0.4 + row * 0.6), bare * 0.75), 255];
  },
  water(x, y) { // black water with long torn glints
    const a = cloud(x, y, 4, 170), wave = noise(x * 6 + a * 2, y * 26 + a * 5, 78, 11), glint = smoothstep(wave, 0.74, 0.92) * smoothstep(a, 0.4, 0.62);
    return [...ramp([rgb('#141c5c'), rgb('#22348a'), rgb('#3a52b4'), rgb('#b9c6ff')], 0.08 + a * 0.4 + (wave - 0.5) * 0.18 + glint * 0.55), 255];
  },
  ground(x, y) { // short grass, moss and fallen leaves
    const big = cloud(x, y, 4, 80), fine = cloud(x, y, 32, 81, 2), blade = noise(x * 64, y * 21, 64, 6);
    let c = ramp(PALETTE.grass, 0.1 + big * 0.55 + (fine - 0.5) * 0.7 + (blade - 0.5) * 0.35);
    const bare = smoothstep(cloud(x + 0.3, y, 5, 90), 0.6, 0.75);
    c = blend(c, ramp(PALETTE.dirt, fine), bare * 0.6);
    if (hash(Math.floor(x * 64), Math.floor(y * 64), 8) > 0.988) c = blend(c, rgb('#7d9a74'), 0.7);
    return [...c, 255];
  },
  rock(x, y) { // layers and cracks
    const wave = cloud(x, y, 5, 101), layer = cloud(x, y + wave * 0.12, 7, 102), crack = Math.abs(cloud(x, y, 6, 103, 3) - 0.5), moss = smoothstep(cloud(x, y, 4, 104), 0.56, 0.72);
    const c = ramp(PALETTE.rock, 0.05 + layer * 0.7 + (wave - 0.5) * 0.6).map((q) => q * (0.72 + 0.28 * smoothstep(crack, 0.004, 0.03)));
    return [...blend(c, ramp(PALETTE.grass, 0.3 + layer * 0.5), moss * 0.6), 255];
  },
  // two halves: fir branches with see-through gaps on the left, bark on the right
  flora(x, y) {
    if (x >= 0.5) { // bark: tall plates with deep cracks
      const u = (x - 0.5) * 2, crack = Math.abs(noise(u * 9 + noise(u * 4, y * 5, 5, 3) * 1.8, y * 4, 36, 2) - 0.5), grain = noise(u * 24, y * 10, 240, 9);
      return [...ramp(PALETTE.bark, 0.12 + smoothstep(crack, 0.02, 0.22) * 0.55 + (grain - 0.5) * 0.4), 255];
    }
    // a hanging fir bough: the stem runs up the middle (y = 0 at the trunk), twigs go out and down to both sides
    const u = x * 4 - 1, side = Math.abs(u), wide = (0.95 - y * 0.55) * (0.72 + 0.28 * Math.abs(Math.sin(y * 34 + (u > 0 ? 1.1 : 0)))), along = y * 13 - side * 3.2, twig = Math.abs(along - Math.floor(along) - 0.5) * 2;
    const inside = side < 0.05 || (side < wide && (twig > 0.32 - 0.25 * (1 - side) || y < 0.12)), ragged = hash(Math.floor(x * 128), Math.floor(y * 128), 6);
    if (!inside || (side > wide * 0.82 && ragged < 0.45) || (y > 0.94 && side > 0.1)) return [...PALETTE.leaf[1], 0];
    return [...ramp(PALETTE.leaf, 0.12 + twig * 0.38 + (side / Math.max(0.1, wide)) * 0.24 + (ragged - 0.5) * 0.3 + y * 0.1), 255];
  },
  // sixteen little pictures, four by four: see TILES
  trim(x, y) { const i = Math.floor(x * 4), j = Math.floor(y * 4), draw = TILES[j * 4 + i]; return [...draw[1](x * 4 - i, y * 4 - j), 255]; },
};
function tiles(x, y, colors, s) { // roof tiles overlapping like scales
  const row = Math.floor(y * 9), fy = y * 9 - row, u = x * 9 + (row % 2) * 0.5, i = Math.floor(u), fx = u - i, low = 0.16 + 0.3 * (2 * fx - 1) ** 2;
  const tone = 0.2 + hash(((i % 9) + 9) % 9, row, s) * 0.4 + (cloud(x, y, 16, s, 2) - 0.5) * 0.7;
  return [...ramp(colors, tone).map((q) => q * (fy < low * 0.6 ? 0.42 : fx < 0.06 || fx > 0.94 ? 0.6 : 0.8 + 0.3 * smoothstep(fy, low, low + 0.25))), 255];
}

const plate = (base, dark, bright) => (x, y) => { // hammered steel with a seam and rivets
  const g = cloud(x, y, 6, 120), shine = smoothstep(Math.abs(x - 0.36), 0.22, 0), seam = Math.min(x, 1 - x, y, 1 - y);
  const c = blend(blend(rgb(dark), rgb(base), clamp(g * 1.5, 0, 1)), rgb(bright), shine * (0.4 + g * 0.5));
  return c.map((q) => q * (seam < 0.06 ? 0.45 : 1));
};
const cloth = (a, b, hem) => (x, y) => { // folds running down, a sewn edge at the bottom
  const fold = 0.5 + 0.5 * Math.sin(x * 25 + cloud(x, y, 4, 130) * 5), c = blend(rgb(a), rgb(b), fold * 0.75 + cloud(x, y, 9, 131) * 0.3);
  if (hem && y < 0.12) return y > 0.035 && y < 0.09 ? blend(rgb(hem), c, (Math.floor(x * 24) % 3 === 0) ? 0.7 : 0.1) : c.map((q) => q * 0.7);
  return c;
};
const banner = (field, device) => (x, y) => { // a moon and a tower stitched on a field
  const f = cloth(field, '#0d0b1e')(x, y), dx = x - 0.5, dy = y - 0.62, gold = rgb(device), moon = Math.hypot(dx, dy) < 0.24 && Math.hypot(dx - 0.1, dy - 0.05) > 0.2;
  const tower = Math.abs(dx) < 0.09 && y > 0.13 && y < 0.34 && !(Math.abs(dx) < 0.03 && y < 0.22), top = y >= 0.34 && y < 0.39 && Math.abs(dx) < 0.12 && Math.abs(Math.abs(dx) - 0.06) > 0.022, rim = Math.min(x, 1 - x) < 0.07;
  return moon || tower || top || rim ? gold.map((q) => q * (0.7 + 0.35 * noise(x * 40, y * 40, 40))) : f;
};
const pane = (glow) => (x, y) => { // a leaded window: a pointed arch with diamonds of glass
  const dx = Math.abs(x - 0.5), top = y > 0.6 ? Math.sqrt(Math.max(0, 0.42 ** 2 - (y - 0.6) ** 2 * 1.25)) : 0.42;
  if (dx > top || y < 0.05 || y > 0.97) return PALETTE.wall[1].map((q) => q * (dx < top + 0.05 ? 1.2 : 0.75));
  const a = ((x + y) * 5) % 1, b = ((x - y + 5) * 5) % 1;
  if (dx < 0.03 || a < 0.1 || b < 0.1 || dx > top - 0.045) return rgb('#120e1c');
  const heat = 0.55 + 0.45 * noise(x * 5, y * 5, 5, 4) - Math.hypot(dx, y - 0.4) * 0.4;
  return blend(rgb(glow[0]), rgb(glow[1]), clamp(heat, 0, 1));
};
const TILES = [
  ['steel', plate('#8d93b0', '#3a3e5c', '#f1f4ff')], ['black steel', plate('#44476a', '#1a1b30', '#a9b0dc')],
  ['mail', (x, y) => { const i = Math.floor(y * 16), a = (x * 16 + (i % 2) * 0.5) % 1, b = y * 16 - i, r = Math.hypot(a - 0.5, b - 0.5); return blend(rgb('#14142a'), rgb('#7f84a6'), r > 0.2 && r < 0.46 ? 0.6 + b * 0.4 : 0); }],
  ['leather', (x, y) => blend(rgb('#2e1d18'), rgb('#6a4530'), cloud(x, y, 8, 140)).map((q) => q * (Math.min(x, 1 - x, y, 1 - y) < 0.06 ? 0.6 : 1))],
  ['violet robe', cloth('#6a58d8', '#2b2076', '#c9b8ff')], ['white robe', cloth('#d3d2f2', '#7d79b8', '#ffffff')], ['blue cloak', cloth('#2f3fae', '#121547', '#aab6ff')], ['dark cloak', cloth('#2a2446', '#0e0b1f')],
  ['violet banner', banner('#4a2a9a', '#e0c46a')], ['red banner', banner('#7a1f3c', '#dfd6e8')], ['green skin', (x, y) => blend(rgb('#2f5a34'), rgb('#86b05a'), cloud(x, y, 7, 150))], ['gold', plate('#b98a3c', '#5a3a1e', '#ffe9a8')],
  ['warm window', pane(['#c25a14', '#ffdc7c'])], ['cold window', pane(['#3a3fae', '#b9d4ff'])],
  ['door', (x, y) => { const p = Math.floor(x * 5), fx = x * 5 - p, band = Math.abs(y - 0.25) < 0.05 || Math.abs(y - 0.75) < 0.05; return band ? blend(rgb('#23222f'), rgb('#6d6f88'), noise(x * 20, y * 20, 20)) : ramp(PALETTE.timber, 0.3 + hash(p, 1, 5) * 0.4 + (noise(x * 8, y * 40, 40, 2) - 0.5) * 0.4).map((q) => q * (fx < 0.1 ? 0.4 : 1)); }],
  ['sign', (x, y) => signBoard(x, y)],
];
// the tavern's own sign: a moon with a face over a foaming tankard, burnt into an old board
function signBoard(x, y) {
  const wood = ramp(PALETTE.timber, 0.55 + (noise(x * 5, y * 40, 40, 5) - 0.5) * 0.5), edge = Math.min(x, 1 - x, y, 1 - y), pale = rgb('#e9e2c8'), gold = rgb('#e8b64c');
  if (edge < 0.05) return rgb('#1a120f'); if (edge < 0.09) return gold;
  const mx = x - 0.5, my = y - 0.66, r = Math.hypot(mx, my);
  if (r < 0.23) { const eye = Math.hypot(Math.abs(mx) - 0.085, my - 0.03) < 0.035, mouth = Math.abs(my + 0.1 + mx * mx * 3) < 0.014 && Math.abs(mx) < 0.1, nose = Math.abs(mx) < 0.018 && my < 0.02 && my > -0.055; return eye || mouth || nose ? rgb('#3a3350') : pale.map((q) => q * (0.82 + 0.18 * noise(x * 30, y * 30, 30))); }
  if (Math.abs(mx) < 0.13 && y > 0.13 && y < 0.36) return Math.abs(mx) % 0.07 < 0.012 || Math.abs(y - 0.19) < 0.012 ? rgb('#6a4020') : gold;
  if (Math.abs(mx) < 0.15 && y >= 0.36 && y < 0.42) return pale;
  if (Math.abs(Math.hypot(mx - 0.15, y - 0.25) - 0.07) < 0.018 && mx > 0.13) return gold;
  return wood;
}

const pictures = new Map(), materials = new Map();
function picture(name) {
  if (pictures.has(name)) return pictures.get(name);
  const n = name === 'trim' || name === 'flora' ? RETRO.size * 2 : RETRO.size, data = new Uint8Array(n * n * 4), bumps = new Uint8Array(n * n * 4), draw = PAINTINGS[name], sum = [0, 0, 0, 0];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [r, g, b, a, high = 0] = draw((i + 0.5) / n, (j + 0.5) / n), at = (j * n + i) * 4;
    data[at] = clamp(r, 0, 255); data[at + 1] = clamp(g, 0, 255); data[at + 2] = clamp(b, 0, 255); data[at + 3] = a;
    bumps[at] = bumps[at + 1] = bumps[at + 2] = clamp(high * 255, 0, 255); bumps[at + 3] = 255;
    if (a > 100) { sum[0] += (data[at] / 255) ** 2.2; sum[1] += (data[at + 1] / 255) ** 2.2; sum[2] += (data[at + 2] / 255) ** 2.2; sum[3]++; }
  }
  const make = (pixels, color) => { // the bumps are smooth: hard edges in them would shine like contour lines
    const map = new THREE.DataTexture(pixels, n, n);
    Object.assign(map, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.NearestFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
    if (color) map.colorSpace = THREE.SRGBColorSpace; else map.magFilter = THREE.LinearFilter;
    return map;
  };
  const map = make(data, true);
  map.userData.pixels = { w: n, h: n, data }; // for the light graphics, see simple-shapes.js
  map.userData.mean = ['trim', 'flora'].includes(name) ? null : sum.slice(0, 3).map((c) => c / sum[3]);
  const made = { map, bumps: name === 'cobble' || name === 'flag' ? make(bumps) : null };
  pictures.set(name, made);
  return made;
}

// The materials. `glow` is not lit at all: windows, flames, crystals. Ending in ' wet' = the same picture, shining in the moonlight.
export function retro(name) {
  if (materials.has(name)) return materials.get(name);
  const wet = name.endsWith(' wet'), glow = name === 'glow', { map, bumps } = glow ? {} : picture(wet ? name.slice(0, -4) : name), base = { name: `retro ${name}`, vertexColors: true, flatShading: true };
  const material = glow ? new THREE.MeshBasicMaterial({ name: 'retro glow', vertexColors: true })
    : wet ? new THREE.MeshPhongMaterial({ ...base, map, bumpMap: bumps, bumpScale: 1.4, specularMap: bumps, specular: '#8f9ad8', shininess: 26 })
        : new THREE.MeshLambertMaterial({ ...base, map, ...(name === 'flora' ? { alphaTest: 0.5, side: THREE.DoubleSide } : {}) });
  materials.set(name, shared(material));
  return material;
}
export const WINDOWS = () => { // the trim pictures again, lit from inside
  if (!materials.has('windows')) materials.set('windows', shared(new THREE.MeshBasicMaterial({ name: 'retro windows', vertexColors: true, map: picture('trim').map })));
  return materials.get('windows');
};
const tileAt = Object.fromEntries(TILES.map(([name], i) => [name, [i % 4, Math.floor(i / 4)]]));

// ---------------------------------------------------------------- building

// Collects faces per material. Coordinates are local to the frame set with at(); textures are laid on by the metre,
// or, with a tile name ('steel', 'warm window'...), one whole picture to a face.
// paving, land and small ironwork: nobody misses their shadows, and every one of them would be drawn a second time
const FLAT_ONES = new Set(['cobble', 'cobble wet', 'ground', 'flag', 'trim']);
// The line of a pointed arch `door` wide with `tall` metres under its point: [x, y] from one side to the other. However wide it is, the
// sides stay upright up to where a kart with a jumping driver ends, and only then lean in: a wide gate gets a flatter point.
export const springOf = (door, tall) => Math.max(tall - door * 0.675, Math.min(4.4, tall - 1.4));
export function archLine(door, tall, sides = 5) {
  const h = door / 2, spring = springOf(door, tall), line = [];
  for (let k = 0; k <= sides * 2; k++) { const t = k / sides - 1, a = 1 - Math.abs(t); line.push([t * h, spring + (tall - spring) * Math.sqrt(1 - (1 - a) ** 1.75)]); }
  return line;
}
export class Mason {
  // solid: remember where every block, beam, pillar and boulder is, for the walls karts feel and what the camera stays out of (solid.js)
  constructor(seed = 1, { solid = false } = {}) { this.parts = solid ? [] : null; this.piles = new Map(); this.random = seeded(seed); this.frame = new THREE.Matrix4(); this.stack = []; this.tint = [1, 1, 1]; }

  at(x, y, z, turn = 0, size = 1, tilt = 0, roll = 0) { // where the next things go; back() returns to the frame before
    this.stack.push(this.frame);
    this.frame = this.frame.clone().multiply(new THREE.Matrix4().compose(v(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, roll, 'YXZ')), typeof size === 'number' ? v(size, size, size) : v(...size)));
    return this;
  }
  back() { this.frame = this.stack.pop(); return this; }
  color(r = 1, g = r, b = r) { this.tint = [r, g, b]; return this; }
  hue(hex, power = 1) { const c = new THREE.Color(hex).multiplyScalar(power); this.tint = [c.r, c.g, c.b]; return this; }

  pile(kind) {
    const tile = tileAt[kind], glowing = kind.endsWith('window'), name = tile ? (glowing ? 'windows' : 'trim') : kind;
    if (!this.piles.has(name)) this.piles.set(name, { p: [], uv: [], c: [] });
    return { pile: this.piles.get(name), tile };
  }

  // whatever draw() makes is one solid piece of stone or wood
  part(kind, draw) {
    if (!this.parts || this.inPart) { draw(); return this; }
    const { p } = this.pile(kind).pile, from = p.length; this.inPart = true; draw(); this.inPart = false;
    if (p.length > from) this.parts.push({ kind, p, from, to: p.length });
    return this;
  }

  // a triangle; uvs in pictures (1 = one whole picture)
  tri(a, b, c, kind, uvs, towards) {
    const { pile, tile } = this.pile(kind), m = this.frame, pts = [a, b, c].map((q) => q.clone().applyMatrix4(m));
    if (towards) { const n = pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])), t = towards.clone().transformDirection(m); if (n.dot(t) < 0) { [pts[1], pts[2]] = [pts[2], pts[1]]; uvs = [uvs[0], uvs[2], uvs[1]]; } }
    pts.forEach((q, i) => {
      pile.p.push(q.x, q.y, q.z);
      let [s, t] = uvs[i];
      if (tile) { s = (tile[0] + 0.02 + clamp(s, 0, 1) * 0.96) / 4; t = (tile[1] + 0.02 + clamp(t, 0, 1) * 0.96) / 4; }
      pile.uv.push(s, t);
      pile.c.push(...this.tint);
    });
    return this;
  }

  // four corners going round; a-b is along the picture, a-d up it. metres: size of one picture
  quad(a, b, c, d, kind, towards, { metres = 4, u = 0, w = 0 } = {}) {
    const tile = tileAt[kind], wide = tile ? 1 : a.distanceTo(b) / metres, high = tile ? 1 : a.distanceTo(d) / metres, top = tile ? 1 : d.distanceTo(c) / metres, mid = (wide - top) / 2;
    const A = [u, w], B = [u + wide, w], C = [u + mid + top, w + high], D = [u + mid, w + high];
    return this.tri(a, b, c, kind, [A, B, C], towards).tri(a, c, d, kind, [A, C, D], towards);
  }

  box(x0, x1, y0, y1, z0, z1, kind, options) { return this.part(kind, () => this.drawBox(x0, x1, y0, y1, z0, z1, kind, options)); }
  drawBox(x0, x1, y0, y1, z0, z1, kind, options = {}) { // options.skip: letters of the sides to leave out (l r b t n f)
    const q = (x, y, z) => v(x, y, z), skip = options.skip ?? '', o = { metres: options.metres, u: options.u ?? x0 / 4, w: options.w ?? 0 };
    if (!skip.includes('f')) this.quad(q(x0, y0, z1), q(x1, y0, z1), q(x1, y1, z1), q(x0, y1, z1), kind, v(0, 0, 1), o);
    if (!skip.includes('n')) this.quad(q(x1, y0, z0), q(x0, y0, z0), q(x0, y1, z0), q(x1, y1, z0), kind, v(0, 0, -1), o);
    if (!skip.includes('r')) this.quad(q(x1, y0, z1), q(x1, y0, z0), q(x1, y1, z0), q(x1, y1, z1), kind, v(1, 0, 0), o);
    if (!skip.includes('l')) this.quad(q(x0, y0, z0), q(x0, y0, z1), q(x0, y1, z1), q(x0, y1, z0), kind, v(-1, 0, 0), o);
    if (!skip.includes('t')) this.quad(q(x0, y1, z1), q(x1, y1, z1), q(x1, y1, z0), q(x0, y1, z0), kind, v(0, 1, 0), o);
    if (!skip.includes('b')) this.quad(q(x0, y0, z0), q(x1, y0, z0), q(x1, y0, z1), q(x0, y0, z1), kind, v(0, -1, 0), o);
    return this;
  }
  beam(a, b, thick, kind = 'timber', wide = thick) { // a squared timber from a to b
    const along = v(...b).sub(v(...a)), long = along.length(), q = new THREE.Quaternion().setFromUnitVectors(v(1, 0, 0), along.normalize());
    this.stack.push(this.frame);
    this.frame = this.frame.clone().multiply(new THREE.Matrix4().compose(v(...a), q, v(1, 1, 1)));
    this.box(0, long, -thick / 2, thick / 2, -wide / 2, wide / 2, kind, { metres: 2.5, u: a[0] * 0.37 + a[1] * 0.61 });
    return this.back();
  }

  // round things: profile = [[radius, height]...]
  round(x, z, profile, kind, options) { return this.part(kind, () => this.drawRound(x, z, profile, kind, options)); }
  drawRound(x, z, profile, kind, { sides = 8, metres = 4, turn = 0, squash = 1, cap = true, from = 0, to = TURN } = {}) {
    const open = to - from < TURN - 0.01, at = (r, y, k) => { const a = from + (to - from) * k / sides + turn; return v(x + Math.sin(a) * r, y, z + Math.cos(a) * r * squash); }, tile = tileAt[kind];
    let w = 0;
    for (let i = 0; i + 1 < profile.length; i++) {
      const [r0, y0] = profile[i], [r1, y1] = profile[i + 1], high = Math.hypot(r1 - r0, y1 - y0), wide = TURN * Math.max(r0, r1) / sides;
      for (let k = 0; k < sides; k++) {
        const a = at(r0, y0, k), b = at(r0, y0, k + 1), c = at(r1, y1, k + 1), d = at(r1, y1, k), mid = (from + (to - from) * (k + 0.5) / sides) + turn, out = v(Math.sin(mid) * Math.abs(y1 - y0), (r0 - r1) * Math.sign(y1 - y0 || 1) + (y1 === y0 ? 1 : 0), Math.cos(mid) * Math.abs(y1 - y0));
        const U0 = tile ? k / sides : k * wide / metres, U1 = tile ? (k + 1) / sides : (k + 1) * wide / metres, W0 = tile ? i / (profile.length - 1) : w / metres, W1 = tile ? (i + 1) / (profile.length - 1) : (w + high) / metres, s = (U1 - U0) * (1 - r1 / Math.max(r0, r1, 0.001)) / 2, s0 = (U1 - U0) * (1 - r0 / Math.max(r0, r1, 0.001)) / 2;
        if (r0 > 0.001) this.tri(a, b, c, kind, [[U0 + s0, W0], [U1 - s0, W0], [U1 - s, W1]], out);
        if (r1 > 0.001) this.tri(a, c, d, kind, [[U0 + s0, W0], [U1 - s, W1], [U0 + s, W1]], out);
      }
      w += high;
    }
    const [r, y] = profile.at(-1);
    if (cap && !open && r > 0.01) for (let k = 0; k < sides; k++) this.tri(v(x, y, z), at(r, y, k), at(r, y, k + 1), kind, [[0.5, 0.5], [0.5 + Math.sin(k) * r / metres, 0.5 + Math.cos(k) * r / metres], [0.5 + Math.sin(k + 1) * r / metres, 0.5 + Math.cos(k + 1) * r / metres]], v(0, 1, 0));
    return this;
  }
  // a limb, root or branch through points [x, y, z, radius]; u: which strip of the picture (bark lives at 0.5 to 1 of 'flora')
  limb(points, kind, { sides = 6, metres = 3, strip = null } = {}) {
    const path = points.map((p) => v(p[0], p[1], p[2])), rings = path.map((p, i) => {
      const ahead = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(0, i - 1)]).normalize(), side = Math.abs(ahead.y) > 0.92 ? v(1, 0, 0) : v(0, 1, 0).cross(ahead).normalize(), up = ahead.clone().cross(side).normalize();
      return Array.from({ length: sides + 1 }, (_, j) => { const a = j / sides * TURN; return p.clone().addScaledVector(side, Math.cos(a) * points[i][3]).addScaledVector(up, Math.sin(a) * points[i][3]); });
    });
    let w = 0;
    for (let i = 0; i + 1 < rings.length; i++) {
      const high = path[i].distanceTo(path[i + 1]) / metres, middle = path[i].clone().add(path[i + 1]).multiplyScalar(0.5);
      this.part(kind, () => { for (let j = 0; j < sides; j++) {
        const [a, b, c, d] = [rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j]], out = a.clone().add(b).add(c).add(d).multiplyScalar(0.25).sub(middle);
        const U = (k) => (strip ? strip[0] + (strip[1] - strip[0]) * k / sides : k / sides);
        this.tri(a, b, c, kind, [[U(j), w], [U(j + 1), w], [U(j + 1), w + high]], out);
        this.tri(a, c, d, kind, [[U(j), w], [U(j + 1), w + high], [U(j), w + high]], out);
      } });
      w += high;
    }
    return this;
  }
  lump(x, y, z, size, kind, options) { return this.part(kind, () => this.drawLump(x, y, z, size, kind, options)); }
  drawLump(x, y, z, [rx, ry, rz], kind, { sides = 7, rings = 4, rough = 0.3, metres = 4 } = {}) { // boulders, heads
    const s = Math.floor(this.random() * 9999), at = (i, j) => { const t = Math.PI * i / rings, a = (j % sides) / sides * TURN, k = i === 0 || i === rings ? 1 : 1 + (hash(i, j % sides, s) - 0.5) * rough * 2; return v(x + Math.sin(t) * Math.sin(a) * rx * k, y + Math.cos(t) * ry * k, z + Math.sin(t) * Math.cos(a) * rz * k); }, mid = v(x, y, z), tile = tileAt[kind], round = TURN * Math.max(rx, rz) / metres, tall = Math.PI * ry / metres;
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
      const [a, b, c, d] = [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), at(i, j)], out = a.clone().add(c).multiplyScalar(0.5).sub(mid), U = (k) => k / sides * (tile ? 1 : round), W = (k) => (1 - k / rings) * (tile ? 1 : tall);
      if (i < rings - 1) this.tri(a, b, c, kind, [[U(j), W(i + 1)], [U(j + 1), W(i + 1)], [U(j + 1), W(i)]], out);
      if (i > 0) this.tri(a, c, d, kind, [[U(j), W(i + 1)], [U(j + 1), W(i)], [U(j), W(i)]], out); else this.tri(a, b, d, kind, [[U(j), W(1)], [U(j + 1), W(1)], [U(j), W(0)]], out);
    }
    return this;
  }

  // a wall along x with a pointed gothic doorway through it: from -wide/2 to wide/2, 0 to high, opening `door` wide and `tall` high.
  // wide and base can be two numbers: how far out, and how far down, on the left and on the right
  archway(wide, high, door, tall, z0, z1, kind = 'wall', { sides = 5, metres = 4, base = 0 } = {}) {
    const h = door / 2, spring = springOf(door, tall), line = archLine(door, tall, sides), W = Array.isArray(wide) ? wide : [wide / 2, wide / 2], B = Array.isArray(base) ? base : [base, base];
    const uv = (x, y) => [x / metres, y / metres];
    const face = (...p) => { for (const [z, n] of [[z1, 1], [z0, -1]]) for (let i = 1; i + 1 < p.length; i++) this.tri(v(p[0][0], p[0][1], z), v(p[i][0], p[i][1], z), v(p[i + 1][0], p[i + 1][1], z), kind, [uv(...p[0]), uv(...p[i]), uv(...p[i + 1])], v(0, 0, n)); };
    const lining = (a, b) => this.quad(v(a[0], a[1], z0), v(a[0], a[1], z1), v(b[0], b[1], z1), v(b[0], b[1], z0), kind, v(0, spring * 0.7, 0).sub(v((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0)), { metres });
    for (const s of [-1, 1]) this.part(kind, () => { // the two legs
      const [out, low] = s < 0 ? [W[0], B[0]] : [W[1], B[1]];
      face([s * h, low], [s * out, low], [s * out, high], [s * h, high]); lining([s * h, low], [s * h, spring]);
      this.quad(v(s * out, low, z0), v(s * out, low, z1), v(s * out, high, z1), v(s * out, high, z0), kind, v(s, 0, 0), { metres });
      this.quad(v(s * h, low, z0), v(s * h, low, z1), v(s * out, low, z1), v(s * out, low, z0), kind, v(0, -1, 0), { metres });
    });
    this.part(kind, () => { // and what they carry
      for (let k = 0; k + 1 < line.length; k++) { face(line[k], line[k + 1], [line[k + 1][0], high], [line[k][0], high]); lining(line[k], line[k + 1]); }
      this.quad(v(-W[0], high, z1), v(W[1], high, z1), v(W[1], high, z0), v(-W[0], high, z0), kind, v(0, 1, 0), { metres });
    });
    return line;
  }

  // everything collected so far as meshes. lights: [{ x, y, z, reach, power, color }] painted into the corners
  meshes({ lights = [], square = RETRO.square, shadows = true } = {}) {
    const near = new Map(), cell = 16, out = [], key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    for (const l of lights) for (let x = l.x - l.reach; x < l.x + l.reach + cell; x += cell) for (let z = l.z - l.reach; z < l.z + l.reach + cell; z += cell) { const k = key(x, z); if (!near.has(k)) near.set(k, []); if (!near.get(k).includes(l)) near.get(k).push(l); }
    for (const [name, { p, uv, c }] of this.piles) {
      const cells = new Map(), glow = name === 'glow' || name === 'windows', body = glow ? null : answer(name.replace(' wet', '')), material = name === 'windows' ? WINDOWS() : retro(name);
      for (let i = 0; i < p.length; i += 9) {
        const k = square ? `${Math.floor((p[i] + p[i + 3] + p[i + 6]) / 3 / square)},${Math.floor((p[i + 2] + p[i + 5] + p[i + 8]) / 3 / square)}` : '';
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(i / 9);
      }
      for (const list of cells.values()) {
        const P = new Float32Array(list.length * 9), U = new Float32Array(list.length * 6), C = new Float32Array(list.length * 9);
        list.forEach((t, n) => {
          for (let k = 0; k < 9; k++) { P[n * 9 + k] = p[t * 9 + k]; C[n * 9 + k] = c[t * 9 + k]; }
          for (let k = 0; k < 6; k++) U[n * 6 + k] = uv[t * 6 + k];
          if (glow || !lights.length) return;
          const ax = P[n * 9 + 3] - P[n * 9], ay = P[n * 9 + 4] - P[n * 9 + 1], az = P[n * 9 + 5] - P[n * 9 + 2], bx = P[n * 9 + 6] - P[n * 9], by = P[n * 9 + 7] - P[n * 9 + 1], bz = P[n * 9 + 8] - P[n * 9 + 2];
          let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const size = Math.hypot(nx, ny, nz) || 1; nx /= size; ny /= size; nz /= size;
          for (let q = n * 9; q < n * 9 + 9; q += 3) shine(near.get(key(P[q], P[q + 2])), P, C, q, nx, ny, nz, name === 'flora', body);
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
        g.computeVertexNormals();
        const mesh = new THREE.Mesh(g, material);
        mesh.receiveShadow = !glow; mesh.castShadow = shadows && !glow && !FLAT_ONES.has(name);
        out.push(mesh);
      }
    }
    return out;
  }
  geometry(name) { // one pile as a shape, for things drawn many times or that move
    const { p, uv, c } = this.piles.get(name), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.computeVertexNormals();
    return g;
  }
}
// Green grass has next to no red in it, so multiplied by firelight it would stay green. This is how much more of each colour it takes
// for a painted surface to look lit by a fire
function answer(name) {
  const mean = name === 'flora' ? [0.05, 0.13, 0.12] : picture(name).map.userData.mean; if (!mean) return null;
  const all = (mean[0] + mean[1] + mean[2]) / 3; return mean.map((c) => clamp(all / c, 0.7, 3.2));
}
// firelight on one corner: brighter and warmer the closer it is, and only on faces that look at the fire
function shine(lights, P, C, q, nx, ny, nz, soft, body) {
  if (!lights) return;
  let r = 0, g = 0, b = 0;
  for (const l of lights) {
    const dx = l.x - P[q], dy = l.y - P[q + 1], dz = l.z - P[q + 2], far = Math.hypot(dx, dy, dz);
    if (far >= l.reach) continue;
    const facing = soft ? 0.7 : Math.max(0.12, (dx * nx + dy * ny + dz * nz) / (far + 0.01) * 0.75 + 0.25), k = (1 - far / l.reach) ** 2 * facing * l.power, tone = l.color ?? RETRO.warm;
    r += k * tone[0]; g += k * tone[1]; b += k * tone[2];
  }
  if (body) { r *= body[0]; g *= body[1]; b *= body[2]; }
  C[q] *= 1 + r; C[q + 1] *= 1 + g; C[q + 2] *= 1 + b;
}
export { hash, noise, cloud, shine, tileAt };
