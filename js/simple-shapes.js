import * as THREE from 'three';

// Makes simpler versions of the models while the game loads: fewer triangles, one flat colour each, no pictures.
// Used for light graphics (lean.js) and for drawing without WebGL (soft-renderer.js).
const { clamp } = THREE.MathUtils;
const toLinear = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

const pictures = new WeakMap(); // image -> its pixels
function pixels(image) {
  if (!pictures.has(image)) {
    const canvas = document.createElement('canvas'), w = canvas.width = Math.min(256, image.width), h = canvas.height = Math.min(256, image.height);
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    pen.drawImage(image, 0, 0, w, h);
    pictures.set(image, { w, h, data: pen.getImageData(0, 0, w, h).data });
  }
  return pictures.get(image);
}

// a colour for every triangle: painted corners times the picture in its middle
export function paint(geometry, material, tris) {
  const { color, uv } = geometry.attributes, n = tris.length / 3, out = new Float32Array(n * 3).fill(1);
  const own = material.map?.userData, mean = own?.mean; // painted in code: its pixels are at hand, and a repeating pattern is one average colour
  const map = own?.pixels ? (mean ? null : own.pixels) : material.map?.image && !material.map.isDataTexture && uv ? pixels(material.map.image) : null, turned = material.map?.flipY;
  for (let t = 0; t < n; t++) {
    const a = tris[t * 3], b = tris[t * 3 + 1], c = tris[t * 3 + 2];
    if (color && material.vertexColors) {
      out[t * 3] = (color.getX(a) + color.getX(b) + color.getX(c)) / 3; out[t * 3 + 1] = (color.getY(a) + color.getY(b) + color.getY(c)) / 3; out[t * 3 + 2] = (color.getZ(a) + color.getZ(b) + color.getZ(c)) / 3;
    }
    if (mean) for (let k = 0; k < 3; k++) out[t * 3 + k] *= mean[k];
    if (map) {
      const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, v = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3;
      const x = clamp(Math.floor((u - Math.floor(u)) * map.w), 0, map.w - 1), y = clamp(Math.floor((turned ? 1 - v : v) * map.h), 0, map.h - 1), i = (y * map.w + x) * 4;
      for (let k = 0; k < 3; k++) out[t * 3 + k] *= toLinear[map.data[i + k]];
    }
  }
  return out;
}

export function allTriangles(geometry) {
  const { index } = geometry, n = index ? index.count : geometry.attributes.position.count;
  const out = new Uint32Array(n - n % 3);
  for (let i = 0; i < out.length; i++) out[i] = index ? index.getX(i) : i;
  return out;
}

// a simpler shape: corners that share a block become one corner, triangles that fall flat disappear
export function simplify(geometry, tris, cells) {
  const { position: p } = geometry.attributes;
  geometry.boundingBox ?? geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox, sides = [max.x - min.x, max.y - min.y, max.z - min.z].sort((a, b) => b - a);
  cells *= clamp(sides[0] / (sides[1] || 1), 1, 4); // tall thin things like lamps need more, or they fall apart
  const size = Math.max(max.x - min.x, max.y - min.y, max.z - min.z) / cells || 1;
  const blocks = new Map(), block = new Uint32Array(p.count), used = new Uint8Array(p.count);
  for (const i of tris) {
    if (used[i]) continue;
    used[i] = 1;
    const key = Math.floor((p.getX(i) - min.x) / size) + Math.floor((p.getY(i) - min.y) / size) * 512 + Math.floor((p.getZ(i) - min.z) / size) * 262144;
    let b = blocks.get(key);
    if (!b) blocks.set(key, b = { x: 0, y: 0, z: 0, list: [] });
    b.x += p.getX(i); b.y += p.getY(i); b.z += p.getZ(i); b.list.push(i);
  }
  for (const { x, y, z, list } of blocks.values()) { // the corner closest to the middle of them stands in for all
    const n = list.length;
    let best = list[0], least = Infinity;
    for (const i of list) { const d = (p.getX(i) - x / n) ** 2 + (p.getY(i) - y / n) ** 2 + (p.getZ(i) - z / n) ** 2; if (d < least) { least = d; best = i; } }
    for (const i of list) block[i] = best;
  }
  const out = [], seen = new Set();
  for (let t = 0; t < tris.length; t += 3) {
    const a = block[tris[t]], b = block[tris[t + 1]], c = block[tris[t + 2]];
    if (a === b || b === c || c === a) continue;
    const [i, j, k] = a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b], key = i * 1e10 + j * 1e5 + k;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push([a, b, c, t]);
  }
  return out;
}
