import * as THREE from 'three';

// Draws the game without WebGL: every pixel is worked out by the processor and put on an ordinary 2D canvas.
// Used by itself when a browser has no WebGL, only a pretend one, or keeps losing it, and from Settings > No WebGL mode.
// It looks simpler (flat colours, no shadows or glow, fewer pixels) but it runs everywhere. It does the few things
// main.js asks of THREE.WebGLRenderer, nothing more.
export const SOFT = {
  near: 0.2,
  chunk: 24,          // big meshes are cut into map squares this many metres wide, squares out of view are skipped
  smallest: 1.1,      // triangles smaller than this many pixels are left out
  full: 38,           // things with a radius of more pixels than this get every triangle...
  middle: 20,         // ...and between these two a simpler shape, smaller ones a very simple one
  cells: [20, 6],     // how fine those simpler shapes are: blocks along the longest side
};
const { lerp, clamp, smoothstep } = THREE.MathUtils;

const toLinear = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const STEPS = 2047, toScreen = new Uint8Array(STEPS + 1).map((_, i) => { const c = i / STEPS; return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)); });
const byte = (c) => toScreen[c <= 0 ? 0 : c >= 1 ? STEPS : (c * STEPS) | 0];

// ---------------------------------------------------------------- getting shapes ready, once each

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
function paint(geometry, material, tris) {
  const { color, uv } = geometry.attributes, n = tris.length / 3, out = new Float32Array(n * 3).fill(1);
  const map = material.map?.image && !material.map.isDataTexture && uv ? pixels(material.map.image) : null, turned = material.map?.flipY;
  for (let t = 0; t < n; t++) {
    const a = tris[t * 3], b = tris[t * 3 + 1], c = tris[t * 3 + 2];
    if (color && material.vertexColors) {
      out[t * 3] = (color.getX(a) + color.getX(b) + color.getX(c)) / 3; out[t * 3 + 1] = (color.getY(a) + color.getY(b) + color.getY(c)) / 3; out[t * 3 + 2] = (color.getZ(a) + color.getZ(b) + color.getZ(c)) / 3;
    }
    if (map) {
      const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, v = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3;
      const x = clamp(Math.floor((u - Math.floor(u)) * map.w), 0, map.w - 1), y = clamp(Math.floor((turned ? 1 - v : v) * map.h), 0, map.h - 1), i = (y * map.w + x) * 4;
      for (let k = 0; k < 3; k++) out[t * 3 + k] *= toLinear[map.data[i + k]];
    }
  }
  return out;
}

function allTriangles(geometry) {
  const { index } = geometry, n = index ? index.count : geometry.attributes.position.count;
  const out = new Uint32Array(n - n % 3);
  for (let i = 0; i < out.length; i++) out[i] = index ? index.getX(i) : i;
  return out;
}

// a simpler shape: corners that share a block become one corner, triangles that fall flat disappear
function simplify(geometry, tris, cells) {
  const { position: p } = geometry.attributes;
  geometry.boundingBox ?? geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox, size = Math.max(max.x - min.x, max.y - min.y, max.z - min.z) / cells || 1;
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

const shapes = new WeakMap(); // geometry -> { material id: [full, middle, simple] }
function levels(geometry, material) {
  let mine = shapes.get(geometry);
  if (!mine) shapes.set(geometry, mine = new Map());
  let list = mine.get(material.uuid);
  if (!list) {
    const tris = allTriangles(geometry), colors = paint(geometry, material, tris);
    geometry.boundingSphere ?? geometry.computeBoundingSphere();
    list = [shape(tris, colors)];
    for (const cells of SOFT.cells) {
      if (tris.length < 3 * 90) { list.push(list[0]); continue; }
      const kept = simplify(geometry, tris, cells), t2 = new Uint32Array(kept.length * 3), c2 = new Float32Array(kept.length * 3);
      kept.forEach(([a, b, c, t], i) => { t2[i * 3] = a; t2[i * 3 + 1] = b; t2[i * 3 + 2] = c; for (let k = 0; k < 3; k++) c2[i * 3 + k] = colors[t + k]; });
      list.push(shape(t2, c2));
    }
    mine.set(material.uuid, list);
  }
  return list;
}
// its own short list of corners, so only those are moved every frame
function shape(tris, colors) {
  const where = new Map(), corners = [], local = new Uint32Array(tris.length);
  tris.forEach((v, i) => { if (!where.has(v)) { where.set(v, corners.length); corners.push(v); } local[i] = where.get(v); });
  return { tris: local, corners: new Uint32Array(corners), colors };
}

// a big mesh that never moves: cut into squares, biggest triangles first, so far away the small ones can be skipped
const lands = new WeakMap();
function land(mesh) {
  const { geometry, material } = mesh;
  if (!lands.has(geometry)) {
    const p = geometry.attributes.position, tris = allTriangles(geometry), colors = paint(geometry, material, tris), m = mesh.matrixWorld.elements;
    const squares = new Map(), v = new Float64Array(9);
    for (let t = 0; t < tris.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const x = p.getX(tris[t + k]), y = p.getY(tris[t + k]), z = p.getZ(tris[t + k]);
        for (let c = 0; c < 3; c++) v[k * 3 + c] = m[c] * x + m[4 + c] * y + m[8 + c] * z + m[12 + c];
      }
      const key = `${Math.floor((v[0] + v[3] + v[6]) / 3 / SOFT.chunk)},${Math.floor((v[2] + v[5] + v[8]) / 3 / SOFT.chunk)}`;
      let s = squares.get(key);
      if (!s) squares.set(key, s = []);
      const ux = v[3] - v[0], uy = v[4] - v[1], uz = v[5] - v[2], wx = v[6] - v[0], wy = v[7] - v[1], wz = v[8] - v[2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, area = Math.hypot(nx, ny, nz);
      if (area < 1e-7) continue;
      s.push({ p: Array.from(v), n: [nx / area, ny / area, nz / area], size: Math.sqrt(area), c: [colors[t], colors[t + 1], colors[t + 2]] });
    }
    lands.set(geometry, [...squares.values()].filter((s) => s.length).map((list) => {
      list.sort((a, b) => b.size - a.size);
      const box = new THREE.Box3(), q = new THREE.Vector3();
      for (const f of list) for (let k = 0; k < 9; k += 3) box.expandByPoint(q.set(f.p[k], f.p[k + 1], f.p[k + 2]));
      const ball = box.getBoundingSphere(new THREE.Sphere());
      return { x: ball.center.x, y: ball.center.y, z: ball.center.z, r: ball.radius, p: new Float32Array(list.flatMap((f) => f.p)), n: new Float32Array(list.flatMap((f) => f.n)),
        c: new Float32Array(list.flatMap((f) => f.c)), size: new Float32Array(list.map((f) => f.size)), lit: null };
    }));
  }
  return lands.get(geometry);
}

// ---------------------------------------------------------------- the renderer

export class SoftRenderer {
  constructor(canvas) {
    this.domElement = canvas;
    this.pen = canvas.getContext('2d', { alpha: false });
    if (!this.pen) throw Error('No 2D canvas either');
    this.soft = true;
    this.shadowMap = { enabled: false };
    this.info = { render: { calls: 0, triangles: 0 }, reset() {} };
    this.moved = new Float32Array(3 * 4096); // corners as the camera sees them
    this.matrix = new THREE.Matrix4();
    this.skin = new THREE.Vector3();
    this.background = new THREE.Color('#87aba6');
    this.setSize(canvas.width || 300, canvas.height || 150);
  }

  getContext() { return null; }
  setRenderTarget() {}
  setScissor() {}
  setScissorTest(on) { if (!on) this.view = { x: 0, y: 0, w: this.w, h: this.h }; }
  getSize(out) { return out.set(this.w, this.h); }
  getDrawingBufferSize(out) { return out.set(this.w, this.h); }
  setViewport(x, y, w, h) { this.view = { x: Math.round(x), y: Math.round(this.h - y - h), w: Math.round(w), h: Math.round(h) }; }
  setClearColor(color) { if (color) this.background.set(color); }
  setAnimationLoop(f) {
    cancelAnimationFrame(this.loop);
    if (!f) return;
    const next = (now) => { this.loop = requestAnimationFrame(next); f(now); };
    this.loop = requestAnimationFrame(next);
  }
  setSize(w, h) {
    this.w = this.domElement.width = Math.max(1, w); this.h = this.domElement.height = Math.max(1, h);
    this.image = this.pen.createImageData(this.w, this.h);
    this.screen = new Uint32Array(this.image.data.buffer);
    this.depth = new Float32Array(this.w * this.h); // 1 / distance
    this.view = { x: 0, y: 0, w: this.w, h: this.h };
  }
  clear() { this.screen.fill(this.pack(this.background.r, this.background.g, this.background.b)); }
  pack(r, g, b) { return 0xff000000 | byte(b) << 16 | byte(g) << 8 | byte(r); }

  render(scene, camera) {
    const { view } = this;
    if (camera.parent === null) camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    (this.eyeMatrix ??= new THREE.Matrix4()).copy(camera.matrixWorldInverse);
    const m = this.toEye = camera.matrixWorldInverse.elements, e = camera.matrixWorld.elements;
    this.eye = { x: e[12], y: e[13], z: e[14] };
    this.sx = camera.projectionMatrix.elements[0] * view.w / 2;
    this.sy = camera.projectionMatrix.elements[5] * view.h / 2;
    this.cx = view.x + view.w / 2; this.cy = view.y + view.h / 2;
    this.x0 = Math.max(0, view.x); this.x1 = Math.min(this.w, view.x + view.w); this.y0 = Math.max(0, view.y); this.y1 = Math.min(this.h, view.y + view.h);
    this.sideX = Math.hypot(1, view.w / 2 / this.sx); this.sideY = Math.hypot(1, view.h / 2 / this.sy); // for telling what's out of view
    this.wideX = view.w / 2 / this.sx; this.wideY = view.h / 2 / this.sy;
    this.fog = scene.fog;
    this.info.render.calls++; this.info.render.triangles = 0;

    // lights: one sun, plus light from the sky and the ground
    const sun = { x: 0, y: 1, z: 0, r: 0, g: 0, b: 0 }, around = [0, 0, 0], sky = [0, 0, 0], ground = [0, 0, 0];
    const solid = [], clear = [], dots = [], tags = [], a = new THREE.Vector3(), b = new THREE.Vector3();
    const gather = (o) => {
      if (!o.visible) return;
      if (o.isDirectionalLight) {
        a.setFromMatrixPosition(o.matrixWorld).sub(b.setFromMatrixPosition(o.target.matrixWorld)).normalize();
        const k = o.intensity / Math.PI;
        Object.assign(sun, { x: a.x, y: a.y, z: a.z, r: o.color.r * k, g: o.color.g * k, b: o.color.b * k });
      } else if (o.isHemisphereLight) { const k = o.intensity / Math.PI; ['r', 'g', 'b'].forEach((c, i) => { sky[i] += o.color[c] * k; ground[i] += o.groundColor[c] * k; }); }
      else if (o.isAmbientLight) ['r', 'g', 'b'].forEach((c, i) => { around[i] += o.color[c] * o.intensity / Math.PI; });
      else if (o.isSprite) tags.push(o);
      else if (o.isPoints) dots.push(o);
      else if (o.isMesh) {
        if (o.material.side === THREE.BackSide) this.dome = o; // the sky: painted as stripes instead
        else if (o.material.blending === THREE.AdditiveBlending && !o.material.vertexColors) return; // pools of light: too costly to blend, the lamps still glow
        else (o.material.transparent && o.material.opacity < 0.85 ? clear : solid).push(o);
      }
      for (const child of o.children) gather(child);
    };
    this.dome = null;
    gather(scene);
    Object.assign(this, { sun, around, skyLight: sky, groundLight: ground });
    const light = [sun.x, sun.r, sun.g, around[0], sky[0], ground[0]].map((v) => v.toFixed(3)).join();
    this.lightKey = light;

    this.paintSky(scene, m);
    this.depth.fill(0);
    for (const mesh of solid) this.drawMesh(mesh, 0);
    for (const mesh of clear) this.drawMesh(mesh, 1);
    for (const points of dots) this.drawDots(points);
    this.pen.putImageData(this.image, 0, 0);
    for (const tag of tags) this.drawTag(tag);
  }

  // the sky runs from the horizon's colour to a darker one overhead
  paintSky(scene, m) {
    const { x0, x1, y0, y1, screen, w } = this;
    const low = this.fog?.color ?? scene.background ?? this.background;
    let top = low;
    if (this.dome) { const c = this.dome.geometry.attributes.color; (top = this.topColor ??= new THREE.Color()).setRGB(c.getX(0), c.getY(0), c.getZ(0)); }
    else if (scene.background?.isColor) top = scene.background;
    const from = this.dome ? low : top;
    for (let y = y0; y < y1; y++) {
      const t = (this.cy - y - 0.5) / this.sy, up = (m[5] * t - m[6]) / Math.hypot(1, t), k = smoothstep(up, 0, 0.65); // world height of this row's direction
      const color = this.pack(lerp(from.r, top.r, k), lerp(from.g, top.g, k), lerp(from.b, top.b, k));
      screen.fill(color, y * w + x0, y * w + x1);
    }
  }

  // how far away a ball is, or -1 when it's out of view or lost in the fog
  sees(x, y, z, r, foggy = true) {
    const m = this.toEye, d = -(m[2] * x + m[6] * y + m[10] * z + m[14]);
    if (d < -r || (foggy && this.fog && d - r > this.fog.far)) return -1;
    const px = Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]), py = Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]);
    if (px - d * this.wideX > r * this.sideX || py - d * this.wideY > r * this.sideY) return -1;
    return Math.max(SOFT.near, d);
  }

  drawMesh(mesh, clear) {
    const { geometry, material } = mesh;
    if (!geometry?.attributes.position || Array.isArray(material)) return;
    const lit = !material.isMeshBasicMaterial, tint = material.color, e = material.emissive, shine = material.emissiveIntensity ?? 0;
    this.style = { clear, lit, foggy: material.fog !== false, both: material.side === THREE.DoubleSide, bias: material.polygonOffset ? 1.004 : 1, r: tint?.r ?? 1, g: tint?.g ?? 1, b: tint?.b ?? 1,
      er: e ? e.r * shine : 0, eg: e ? e.g * shine : 0, eb: e ? e.b * shine : 0, keep: material.depthWrite !== false, faint: material.opacity < 0.45 };
    if (mesh.isInstancedMesh) { this.drawCopies(mesh); return; }
    if (mesh.isSkinnedMesh) { this.drawSkinned(mesh); return; }
    const count = geometry.index ? geometry.index.count : geometry.attributes.position.count;
    // big and standing still in the world: the land, the road, buildings
    if (count > 1500 && !mesh.userData.moves && geometry.attributes.position.usage === THREE.StaticDrawUsage && !geometry.attributes.uv && isStill(mesh)) { this.drawLand(mesh); return; }
    if (material.map?.isDataTexture) { // the soft shadow under a kart: an oval, as there's no fading out here
      this.blob ??= new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2).scale(0.85, 1, 1.35);
      this.drawShape({ geometry: this.blob, material }, mesh.matrixWorld);
      return;
    }
    this.drawShape(mesh, mesh.matrixWorld);
  }

  drawLand(mesh) {
    const { style: s, sun, around, skyLight, groundLight, eye } = this, smallest = SOFT.smallest / this.sy;
    for (const part of land(mesh)) {
      if (this.sees(part.x, part.y, part.z, part.r, s.foggy) < 0) continue;
      const { p, n, c, size } = part, total = size.length;
      if (part.key !== this.lightKey) { // worked out once: neither the land nor the sun moves
        part.lit ??= new Float32Array(c.length);
        part.key = this.lightKey;
        for (let i = 0; i < c.length; i += 3) {
          const day = s.lit ? Math.max(0, n[i] * sun.x + n[i + 1] * sun.y + n[i + 2] * sun.z) : 0, h = n[i + 1] * 0.5 + 0.5;
          part.lit[i] = c[i] * s.r * (s.lit ? around[0] + groundLight[0] + (skyLight[0] - groundLight[0]) * h + sun.r * day : 1) + s.er;
          part.lit[i + 1] = c[i + 1] * s.g * (s.lit ? around[1] + groundLight[1] + (skyLight[1] - groundLight[1]) * h + sun.g * day : 1) + s.eg;
          part.lit[i + 2] = c[i + 2] * s.b * (s.lit ? around[2] + groundLight[2] + (skyLight[2] - groundLight[2]) * h + sun.b * day : 1) + s.eb;
        }
      }
      const closest = Math.max(0, Math.hypot(part.x - eye.x, part.y - eye.y, part.z - eye.z) - part.r) * smallest, { lit } = part, m = this.toEye;
      for (let t = 0; t < total; t++) {
        if (size[t] < closest) break; // the rest is smaller still
        const i = t * 9, j = t * 3;
        const ax = p[i], ay = p[i + 1], az = p[i + 2];
        if (!s.both && n[j] * (eye.x - ax) + n[j + 1] * (eye.y - ay) + n[j + 2] * (eye.z - az) <= 0) continue; // its back
        const bx = p[i + 3], by = p[i + 4], bz = p[i + 5], cx = p[i + 6], cy = p[i + 7], cz = p[i + 8];
        this.triangle(
          m[0] * ax + m[4] * ay + m[8] * az + m[12], m[1] * ax + m[5] * ay + m[9] * az + m[13], -(m[2] * ax + m[6] * ay + m[10] * az + m[14]),
          m[0] * bx + m[4] * by + m[8] * bz + m[12], m[1] * bx + m[5] * by + m[9] * bz + m[13], -(m[2] * bx + m[6] * by + m[10] * bz + m[14]),
          m[0] * cx + m[4] * cy + m[8] * cz + m[12], m[1] * cx + m[5] * cy + m[9] * cz + m[13], -(m[2] * cx + m[6] * cy + m[10] * cz + m[14]),
          lit[j], lit[j + 1], lit[j + 2]);
      }
    }
  }

  pick(mesh, pixels) { return levels(mesh.geometry, mesh.material)[pixels > SOFT.full ? 0 : pixels > SOFT.middle ? 1 : 2]; }

  drawShape(mesh, world, tint = null) {
    const g = mesh.geometry, w = world.elements;
    g.boundingSphere ?? g.computeBoundingSphere();
    const { center: c, radius } = g.boundingSphere, x = w[0] * c.x + w[4] * c.y + w[8] * c.z + w[12], y = w[1] * c.x + w[5] * c.y + w[9] * c.z + w[13], z = w[2] * c.x + w[6] * c.y + w[10] * c.z + w[14];
    const r = radius * Math.sqrt(Math.max(w[0] ** 2 + w[1] ** 2 + w[2] ** 2, w[4] ** 2 + w[5] ** 2 + w[6] ** 2, w[8] ** 2 + w[9] ** 2 + w[10] ** 2));
    const d = this.sees(x, y, z, r, this.style.foggy);
    if (d < 0) return;
    const across = r * this.sy / d;
    if (across < 0.7) return;
    const s = this.pick(mesh, across), { corners } = s, p = g.attributes.position;
    const m = this.matrix.multiplyMatrices(this.eyeMatrix, world).elements; // corners straight to what the camera sees
    const n = corners.length;
    if (this.moved.length < n * 3) this.moved = new Float32Array(n * 3);
    const to = this.moved, from = p.isInterleavedBufferAttribute ? null : p.array;
    for (let i = 0; i < n; i++) {
      const k = corners[i], px = from ? from[k * 3] : p.getX(k), py = from ? from[k * 3 + 1] : p.getY(k), pz = from ? from[k * 3 + 2] : p.getZ(k);
      to[i * 3] = m[0] * px + m[4] * py + m[8] * pz + m[12]; to[i * 3 + 1] = m[1] * px + m[5] * py + m[9] * pz + m[13]; to[i * 3 + 2] = -(m[2] * px + m[6] * py + m[10] * pz + m[14]);
    }
    this.drawCorners(s, tint);
  }

  // triangles whose corners are already in this.moved
  drawCorners({ tris, colors }, tint) {
    const { moved: v, style: s, around, skyLight, groundLight, sun, toEye: m } = this;
    const lx = m[0] * sun.x + m[4] * sun.y + m[8] * sun.z, ly = m[1] * sun.x + m[5] * sun.y + m[9] * sun.z, lz = -(m[2] * sun.x + m[6] * sun.y + m[10] * sun.z); // the sun and up, as the camera sees them
    const ux = m[4], uy = m[5], uz = -m[6];
    const tr = s.r * (tint ? tint[0] : 1), tg = s.g * (tint ? tint[1] : 1), tb = s.b * (tint ? tint[2] : 1);
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
      const ax = v[a], ay = v[a + 1], az = v[a + 2], bx = v[b], by = v[b + 1], bz = v[b + 2], cx = v[c], cy = v[c + 1], cz = v[c + 2];
      // z grows away from the camera here, which turns the usual rule for front and back round
      let nx = (cy - ay) * (bz - az) - (cz - az) * (by - ay), ny = (cz - az) * (bx - ax) - (cx - ax) * (bz - az), nz = (cx - ax) * (by - ay) - (cy - ay) * (bx - ax);
      if (nx * ax + ny * ay + nz * az >= 0) { if (!s.both) continue; nx = -nx; ny = -ny; nz = -nz; }
      let r = colors[t] * tr, g = colors[t + 1] * tg, bl = colors[t + 2] * tb;
      if (s.lit) {
        const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), day = Math.max(0, (nx * lx + ny * ly + nz * lz) * l), h = (nx * ux + ny * uy + nz * uz) * l * 0.5 + 0.5;
        r = r * (around[0] + groundLight[0] + (skyLight[0] - groundLight[0]) * h + sun.r * day) + s.er;
        g = g * (around[1] + groundLight[1] + (skyLight[1] - groundLight[1]) * h + sun.g * day) + s.eg;
        bl = bl * (around[2] + groundLight[2] + (skyLight[2] - groundLight[2]) * h + sun.b * day) + s.eb;
      }
      this.triangle(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, bl);
    }
  }

  drawCopies(mesh) {
    const at = mesh.instanceMatrix.array, colors = mesh.instanceColor?.array, one = this.one ??= new THREE.Matrix4(), tint = [1, 1, 1];
    for (let i = 0; i < mesh.count; i++) {
      const k = i * 16;
      if (Math.abs(at[k]) + Math.abs(at[k + 1]) + Math.abs(at[k + 2]) < 1e-3) continue; // shrunk to nothing
      one.fromArray(at, k).premultiply(mesh.matrixWorld);
      if (colors) { tint[0] = colors[i * 3]; tint[1] = colors[i * 3 + 1]; tint[2] = colors[i * 3 + 2]; }
      this.drawShape(mesh, one, colors ? tint : null);
    }
  }

  drawSkinned(mesh) {
    const { skeleton, geometry: g } = mesh, w = mesh.matrixWorld.elements;
    g.boundingSphere ?? g.computeBoundingSphere();
    const r = g.boundingSphere.radius * 1.4, c = g.boundingSphere.center, d = this.sees(w[0] * c.x + w[4] * c.y + w[8] * c.z + w[12], w[1] * c.x + w[5] * c.y + w[9] * c.z + w[13], w[2] * c.x + w[6] * c.y + w[10] * c.z + w[14], r, this.style.foggy);
    if (d < 0) return;
    const s = this.pick(mesh, r * this.sy / d), { corners } = s, { position, skinIndex, skinWeight } = g.attributes, n = corners.length;
    skeleton.update();
    if (this.moved.length < n * 3) this.moved = new Float32Array(n * 3);
    const bones = skeleton.boneMatrices, to = this.moved, m = this.toEye, q = this.skin;
    if (!s.bound) { // where every corner is before the bones move it
      s.bound = new Float32Array(n * 3); s.bones = new Uint16Array(n * 4); s.weights = new Float32Array(n * 4);
      corners.forEach((k, i) => {
        q.fromBufferAttribute(position, k).applyMatrix4(mesh.bindMatrix).toArray(s.bound, i * 3);
        for (let j = 0; j < 4; j++) { s.bones[i * 4 + j] = skinIndex.getComponent(k, j); s.weights[i * 4 + j] = skinWeight.getComponent(k, j); }
      });
    }
    for (let i = 0; i < n; i++) {
      const px = s.bound[i * 3], py = s.bound[i * 3 + 1], pz = s.bound[i * 3 + 2];
      let x = 0, y = 0, z = 0;
      for (let j = i * 4; j < i * 4 + 4; j++) {
        const k = s.weights[j], o = s.bones[j] * 16;
        if (k === 0) continue;
        x += k * (bones[o] * px + bones[o + 4] * py + bones[o + 8] * pz + bones[o + 12]);
        y += k * (bones[o + 1] * px + bones[o + 5] * py + bones[o + 9] * pz + bones[o + 13]);
        z += k * (bones[o + 2] * px + bones[o + 6] * py + bones[o + 10] * pz + bones[o + 14]);
      }
      to[i * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]; to[i * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; to[i * 3 + 2] = -(m[2] * x + m[6] * y + m[10] * z + m[14]);
    }
    this.drawCorners(s, null);
  }

  // one triangle as the camera sees it (z = metres away), in light colours. Cut off where it comes too close
  triangle(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b) {
    const near = SOFT.near, { fog, style } = this;
    if (fog && style.foggy) {
      const k = clamp(((az + bz + cz) / 3 - fog.near) / (fog.far - fog.near), 0, 1);
      if (k > 0) { r += (fog.color.r - r) * k; g += (fog.color.g - g) * k; b += (fog.color.b - b) * k; }
    }
    const color = 0xff000000 | byte(b) << 16 | byte(g) << 8 | byte(r);
    const ia = az > near, ib = bz > near, ic = cz > near;
    if (ia && ib && ic) { this.fill(ax, ay, az, bx, by, bz, cx, cy, cz, color); return; }
    if (!ia && !ib && !ic) return;
    const p = [[ax, ay, az], [bx, by, bz], [cx, cy, cz]], out = [];
    for (let i = 0; i < 3; i++) {
      const u = p[i], v = p[(i + 1) % 3];
      if (u[2] > near) out.push(u);
      if ((u[2] > near) !== (v[2] > near)) { const t = (near - u[2]) / (v[2] - u[2]); out.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, near]); }
    }
    for (let i = 1; i + 1 < out.length; i++) this.fill(...out[0], ...out[i], ...out[i + 1], color);
  }

  fill(ax, ay, az, bx, by, bz, cx, cy, cz, color) {
    const { sx, sy, screen, depth, w, style } = this;
    let wa = 1 / az, wb = 1 / bz, wc = 1 / cz;
    let xa = this.cx + ax * sx * wa, ya = this.cy - ay * sy * wa, xb = this.cx + bx * sx * wb, yb = this.cy - by * sy * wb, xc = this.cx + cx * sx * wc, yc = this.cy - cy * sy * wc, t;
    const area = (xb - xa) * (yc - ya) - (xc - xa) * (yb - ya);
    if (area > -0.02 && area < 0.02) return;
    // 1 / distance changes evenly across the screen
    const gx = ((wb - wa) * (yc - ya) - (wc - wa) * (yb - ya)) / area, gy = ((wc - wa) * (xb - xa) - (wb - wa) * (xc - xa)) / area, bias = style.bias;
    const base = (wa - gx * xa - gy * ya) * bias, dx = gx * bias, dy = gy * bias;
    if (ya > yb) { t = ya; ya = yb; yb = t; t = xa; xa = xb; xb = t; }
    if (yb > yc) { t = yb; yb = yc; yc = t; t = xb; xb = xc; xc = t; }
    if (ya > yb) { t = ya; ya = yb; yb = t; t = xa; xa = xb; xb = t; }
    const first = Math.max(this.y0, Math.ceil(ya - 0.5)), last = Math.min(this.y1 - 1, Math.ceil(yc - 0.5) - 1);
    if (first > last) return;
    this.info.render.triangles++;
    const long = (xc - xa) / (yc - ya), up = yb > ya ? (xb - xa) / (yb - ya) : 0, down = yc > yb ? (xc - xb) / (yc - yb) : 0, { clear, keep, faint } = style;
    for (let y = first; y <= last; y++) {
      const m = y + 0.5, p = xa + (m - ya) * long, q = m < yb ? xa + (m - ya) * up : xb + (m - yb) * down;
      let from = Math.ceil((p < q ? p : q) - 0.5), to = Math.ceil((p < q ? q : p) - 0.5);
      if (from < this.x0) from = this.x0;
      if (to > this.x1) to = this.x1;
      let i = y * w + from, z = base + dx * (from + 0.5) + dy * m;
      if (clear) { // see-through: halfway between the two colours, or a quarter of the way for faint things
        for (let x = from; x < to; x++, i++, z += dx) {
          if (z <= depth[i]) continue;
          const old = screen[i] >>> 1 & 0x7f7f7f;
          let mix = (color >>> 1 & 0x7f7f7f) + old;
          if (faint) mix = (mix >>> 1 & 0x7f7f7f) + old;
          screen[i] = 0xff000000 | mix;
        }
      } else {
        const end = y * w + to;
        if (keep) for (; i < end; i++, z += dx) { if (z > depth[i]) { depth[i] = z; screen[i] = color; } }
        else for (; i < end; i++, z += dx) if (z > depth[i]) screen[i] = color;
      }
    }
  }

  // lamps, stars and torches: a soft round glow added to what's behind it
  drawDots(points) {
    const { material, geometry } = points, p = geometry.attributes.position, w = points.matrixWorld.elements, m = this.toEye, { screen, depth } = this, c = material.color;
    const glow = material.map ? 1 : 0;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i), x = w[0] * lx + w[4] * ly + w[8] * lz + w[12], y = w[1] * lx + w[5] * ly + w[9] * lz + w[13], z = w[2] * lx + w[6] * ly + w[10] * lz + w[14];
      const d = -(m[2] * x + m[6] * y + m[10] * z + m[14]);
      if (d < 1 || (material.fog !== false && this.fog && d > this.fog.far)) continue;
      const px = this.cx + (m[0] * x + m[4] * y + m[8] * z + m[12]) * this.sx / d, py = this.cy - (m[1] * x + m[5] * y + m[9] * z + m[13]) * this.sy / d;
      const r = material.sizeAttenuation ? Math.min(30, material.size * 0.5 * this.sy / d) : 0.6, near = 1 / d;
      for (let yy = Math.max(this.y0, Math.floor(py - r)); yy <= Math.min(this.y1 - 1, py + r); yy++) for (let xx = Math.max(this.x0, Math.floor(px - r)); xx <= Math.min(this.x1 - 1, px + r); xx++) {
        const j = yy * this.w + xx;
        if (depth[j] > near) continue;
        const k = glow ? Math.max(0, 1 - Math.hypot(xx + 0.5 - px, yy + 0.5 - py) / Math.max(0.8, r)) ** 2 * (material.opacity ?? 1) : 0.8, old = screen[j];
        if (k > 0.01) screen[j] = 0xff000000 | Math.min(255, (old >> 16 & 255) + c.b * 200 * k) << 16 | Math.min(255, (old >> 8 & 255) + c.g * 200 * k) << 8 | Math.min(255, (old & 255) + c.r * 200 * k);
      }
    }
  }

  // name tags
  drawTag({ material, matrixWorld, scale }) {
    const image = material.map?.image, e = matrixWorld.elements, m = this.toEye;
    if (!image) return;
    const d = -(m[2] * e[12] + m[6] * e[13] + m[10] * e[14] + m[14]);
    if (d < 1 || d > 90) return;
    const x = this.cx + (m[0] * e[12] + m[4] * e[13] + m[8] * e[14] + m[12]) * this.sx / d, y = this.cy - (m[1] * e[12] + m[5] * e[13] + m[9] * e[14] + m[13]) * this.sy / d, w = scale.x * this.sx / d, h = scale.y * this.sy / d;
    this.pen.drawImage(image, x - w / 2, y - h / 2, w, h);
  }
}

const lastPlace = new WeakMap(); // a mesh counts as standing still until it's seen somewhere else
function isStill(mesh) {
  const e = mesh.matrixWorld.elements, key = e[12] + e[13] * 7 + e[14] * 31 + e[0] * 101 + e[8] * 211, before = lastPlace.get(mesh);
  if (before === undefined) { lastPlace.set(mesh, key); return false; }
  if (before !== key) { mesh.userData.moves = true; return false; }
  return true;
}
