import * as THREE from 'three';
import { allTriangles, paint, simplify } from './simple-shapes.js?v=20261228-clubhouse';
import { shared } from './cleanup.js?v=20261228-clubhouse';

// Light graphics for phones, consoles, Chromebooks and old laptops. While a track loads, everything on it that never moves
// (land, road, buildings, trees, rocks) is melted together into a few big pieces with the light already painted on, so the graphics
// chip only has to put coloured triangles on the screen. Small details are only drawn close by. What you can bump into stays the same.
export const LEAN = {
  square: 52,        // metres: size of the pieces, the ones behind you aren't drawn
  small: 0.6,        // metres: details smaller than this...
  smallTo: { medium: 62, low: 40, lowest: 24, simple: 30 },     // ...are drawn up to this far away
  cells: { medium: 11, low: 7, lowest: 5, simple: 5 },         // how fine trees and other props are (blocks along the longest side)
  you: { medium: 34, low: 26, lowest: 18, simple: 20 },         // your own kart and driver...
  others: { medium: 22, low: 15, lowest: 10, simple: 9 },      // ...and everybody else's
  fog: { medium: 1, low: 0.75, lowest: 0.55, simple: 0.6 },      // the haze comes closer, and nothing behind it is drawn
  lamp: { reach: 8.5, light: 0.75 },                // light painted under lamps at night
};
const FLAT = shared(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
const BAKED = shared(new THREE.MeshBasicMaterial({ vertexColors: true }));

class Pile { // coloured triangles, growing
  constructor() { this.n = 0; this.p = new Float32Array(9 * 256); this.c = new Uint8Array(9 * 256); }
  add(v, r, g, b) {
    if (this.n * 9 + 9 > this.p.length) {
      const p = new Float32Array(this.p.length * 2), c = new Uint8Array(this.c.length * 2);
      p.set(this.p); c.set(this.c); this.p = p; this.c = c;
    }
    const at = this.n++ * 9;
    this.p.set(v, at);
    for (let k = 0; k < 9; k += 3) { this.c[at + k] = r; this.c[at + k + 1] = g; this.c[at + k + 2] = b; }
  }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, this.n * 9), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, this.n * 9), 3, true));
    const mesh = new THREE.Mesh(g, BAKED);
    g.computeBoundingSphere();
    mesh.matrixAutoUpdate = false;
    mesh.userData.still = true;
    return mesh;
  }
}
const level = (c) => (c <= 0 ? 0 : c >= 1 ? 255 : Math.round(c * 255)); // the material turns it into screen colours itself

// what moves by itself? Let the track's animations run a moment and see
function movers(track) {
  const objects = [];
  track.group.traverse((o) => { if (o !== track.group) objects.push(o); });
  const look = () => objects.map((o) => { o.updateMatrix(); return o.matrix.elements.join() + (o.isInstancedMesh ? `/${o.instanceMatrix.version}` : '') + (o.geometry?.attributes.position?.version ?? ''); });
  const before = look();
  for (const t of [3.3, 7.9]) { for (const move of track.animations) move(t, 1 / 60, []); track.advanceHazards(t, 1 / 60); }
  const after = look(), moving = new Set(objects.filter((o, i) => before[i] !== after[i] || o.userData.moves));
  for (const move of track.animations) move(0, 1 / 60, []);
  track.advanceHazards(0, 1 / 60);
  for (const o of [...moving]) o.traverse((child) => moving.add(child)); // and everything hanging on it
  return moving;
}

// a simpler copy of a model with its colours in the corners; keeps the bones
const copies = new WeakMap();
export function simpler(geometry, material, cells) {
  let mine = copies.get(geometry);
  if (!mine) copies.set(geometry, mine = new Map());
  const key = `${material.uuid} ${cells}`;
  if (!mine.has(key)) {
    const tris = allTriangles(geometry), colors = paint(geometry, material, tris), tint = material.color ?? { r: 1, g: 1, b: 1 };
    const kept = tris.length > 3 * 70 ? simplify(geometry, tris, cells) : Array.from({ length: tris.length / 3 }, (_, t) => [tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2], t * 3]);
    const out = new THREE.BufferGeometry(), n = kept.length * 3, shade = new Uint8Array(n * 3);
    for (const name of ['position', 'skinIndex', 'skinWeight']) {
      const from = geometry.attributes[name];
      if (!from) continue;
      const size = from.itemSize, to = name === 'skinIndex' ? new Uint16Array(n * size) : new Float32Array(n * size);
      kept.forEach((tri, i) => { for (let k = 0; k < 3; k++) for (let j = 0; j < size; j++) to[(i * 3 + k) * size + j] = from.getComponent(tri[k], j); });
      out.setAttribute(name, name === 'skinIndex' ? new THREE.Uint16BufferAttribute(to, size) : new THREE.BufferAttribute(to, size));
    }
    kept.forEach(([, , , t], i) => { for (let k = 0; k < 3; k++) { const at = (i * 3 + k) * 3; shade[at] = level(colors[t] * tint.r); shade[at + 1] = level(colors[t + 1] * tint.g); shade[at + 2] = level(colors[t + 2] * tint.b); } });
    out.setAttribute('color', new THREE.BufferAttribute(shade, 3, true));
    out.boundingSphere = geometry.boundingSphere?.clone() ?? null;
    if (!out.boundingSphere) out.computeBoundingSphere();
    out.userData.shared = true;
    mine.set(key, out);
  }
  return mine.get(key);
}

// your kart and everybody else's: body, wheels, steering wheel and driver sewn into one skin, so a kart is one thing to draw instead of
// seven. The old parts stay where they are, unseen, and work as its bones.
const skins = new Map();
export const forgetSkins = () => { for (const g of skins.values()) g.dispose(); skins.clear(); }; // the last race's karts
export function leanView(view, how, you) {
  const cells = LEAN[you ? 'you' : 'others'][how], parts = [];
  view.root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && !o.material.transparent && !(view.balloon && isIn(o, view.balloon))) parts.push(o); });
  if (!parts.length) return;
  const bones = [], inverses = [], pieces = [], still = new THREE.Matrix4();
  for (const o of parts) {
    const from = bones.length;
    if (o.isSkinnedMesh) { bones.push(...o.skeleton.bones); inverses.push(...o.skeleton.boneInverses.map((m) => m.clone().multiply(o.bindMatrix))); }
    else { bones.push(o); inverses.push(still); }
    pieces.push({ from, geometry: simpler(o.geometry, o.material, o.name.startsWith('wheel') ? Math.max(5, Math.round(cells * 0.45)) : cells) });
  }
  const key = pieces.map((p) => p.geometry.uuid).join();
  if (!skins.has(key)) {
    const n = pieces.reduce((sum, p) => sum + p.geometry.attributes.position.count, 0), g = new THREE.BufferGeometry();
    const position = new Float32Array(n * 3), color = new Uint8Array(n * 3), index = new Uint8Array(n * 4), weight = new Float32Array(n * 4);
    let at = 0;
    for (const { from, geometry: { attributes: a } } of pieces) {
      position.set(a.position.array, at * 3); color.set(a.color.array, at * 3);
      for (let i = 0; i < a.position.count; i++) for (let j = 0; j < 4; j++) {
        index[(at + i) * 4 + j] = from + (a.skinIndex ? a.skinIndex.getComponent(i, j) : 0);
        weight[(at + i) * 4 + j] = a.skinWeight ? a.skinWeight.getComponent(i, j) : j ? 0 : 1;
      }
      at += a.position.count;
    }
    g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('color', new THREE.BufferAttribute(color, 3, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 3);
    skins.set(key, g);
  }
  const skin = new THREE.SkinnedMesh(skins.get(key), FLAT);
  skin.boundingSphere = skin.geometry.boundingSphere;
  skin.bind(new THREE.Skeleton(bones, inverses), still);
  view.root.add(skin);
  view.skin = skin;
  for (const o of parts) o.layers.disableAll(); // still moved, no longer drawn
}
const isIn = (o, group) => { for (let p = o; p; p = p.parent) if (p === group) return true; return false; };

export function leanTrack(track, sky, fog, how) {
  const { group } = track, moving = movers(track), smallTo = LEAN.smallTo[how], cells = LEAN.cells[how];
  const { sun, ambient, fill } = sky, day = sky.sunOffset.clone().normalize(), night = !!track.look.night;
  const k = 1 / Math.PI, one = (c, i) => [c.r * i * k, c.g * i * k, c.b * i * k];
  const S = one(sun.color, sun.intensity), A = one(ambient.color, ambient.intensity), up = one(fill.color, fill.intensity), down = one(fill.groundColor, fill.intensity);
  const lamps = night ? track.lamps ?? [] : [], lampSquares = new Map(), L = LEAN.lamp;
  for (const p of lamps) for (let x = Math.floor((p.x - L.reach) / 10); x <= Math.floor((p.x + L.reach) / 10); x++) for (let z = Math.floor((p.z - L.reach) / 10); z <= Math.floor((p.z + L.reach) / 10); z++) {
    const key = `${x},${z}`; if (!lampSquares.has(key)) lampSquares.set(key, []); lampSquares.get(key).push(p);
  }
  const piles = new Map(), v = new Float64Array(9), done = [];
  const pileAt = (x, z, small) => { const key = `${Math.floor(x / LEAN.square)},${Math.floor(z / LEAN.square)},${small}`; if (!piles.has(key)) piles.set(key, new Pile()); return piles.get(key); };
  // one shape at one place
  const melt = (corners, colors, m, lit, r, g, b, both) => {
    for (let t = 0; t < colors.length; t += 3) {
      for (let c = 0; c < 9; c += 3) {
        const x = corners[t * 3 + c], y = corners[t * 3 + c + 1], z = corners[t * 3 + c + 2];
        v[c] = m[0] * x + m[4] * y + m[8] * z + m[12]; v[c + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; v[c + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      }
      const ax = v[3] - v[0], ay = v[4] - v[1], az = v[5] - v[2], bx = v[6] - v[0], by = v[7] - v[1], bz = v[8] - v[2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const area = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (area < 1e-6) continue;
      nx /= area; ny /= area; nz /= area;
      const mx = (v[0] + v[3] + v[6]) / 3, my = (v[1] + v[4] + v[7]) / 3, mz = (v[2] + v[5] + v[8]) / 3;
      let R = colors[t] * r, G = colors[t + 1] * g, B = colors[t + 2] * b;
      if (lit) {
        const d = Math.max(0, nx * day.x + ny * day.y + nz * day.z), h = ny * 0.5 + 0.5;
        let lamp = 0;
        if (night) for (const p of lampSquares.get(`${Math.floor(mx / 10)},${Math.floor(mz / 10)}`) ?? []) {
          const off = Math.hypot(p.x - mx, (p.y - 3.5 - my) * 0.8, p.z - mz);
          if (off < L.reach) lamp = Math.max(lamp, (1 - off / L.reach) ** 1.5 * L.light);
        }
        R *= A[0] + down[0] + (up[0] - down[0]) * h + S[0] * d + lamp;
        G *= A[1] + down[1] + (up[1] - down[1]) * h + S[1] * d + lamp * 0.72;
        B *= A[2] + down[2] + (up[2] - down[2]) * h + S[2] * d + lamp * 0.38;
      }
      const pile = pileAt(mx, mz, area < LEAN.small ** 2 ? 1 : 0);
      pile.add(v, level(R), level(G), level(B));
      if (both) { [v[3], v[6]] = [v[6], v[3]]; [v[4], v[7]] = [v[7], v[4]]; [v[5], v[8]] = [v[8], v[5]]; pile.add(v, level(R), level(G), level(B)); }
    }
  };
  const flat = (geometry, tris) => { const p = geometry.attributes.position, out = new Float32Array(tris.length * 3); tris.forEach((i, at) => { out[at * 3] = p.getX(i); out[at * 3 + 1] = p.getY(i); out[at * 3 + 2] = p.getZ(i); }); return out; };
  const keepers = new Set(track.extras), smashable = new Set(track.breakables.map((s) => s.mesh)), world = new THREE.Matrix4();
  const loose = new Map(); // smashable props: one mesh for each kind instead of one for each square
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!o.isMesh || keepers.has(o) || Array.isArray(o.material)) return;
    const { geometry, material } = o;
    if (smashable.has(o)) {
      const key = geometry.uuid + material.uuid;
      if (!loose.has(key)) loose.set(key, { geometry, material, spots: [] });
      done.push(o);
      return;
    }
    if (moving.has(o) || material.transparent || o.isSkinnedMesh) {
      if (!material.transparent && !geometry.attributes.position.version && geometry.attributes.position.count > 400 && geometry !== track.waves?.geometry && material.isMeshLambertMaterial) { o.geometry = simpler(geometry, material, cells * 2); o.material = FLAT; o.castShadow = false; }
      return;
    }
    const lit = !material.isMeshBasicMaterial, both = material.side === THREE.DoubleSide, { r = 1, g = 1, b = 1 } = material.color ?? {};
    if (o.isInstancedMesh) {
      const shape = simpler(geometry, material, cells), corners = shape.attributes.position.array, bytes = shape.attributes.color.array, colors = new Float32Array(bytes.length / 3);
      for (let t = 0; t < colors.length; t += 3) for (let c = 0; c < 3; c++) colors[t + c] = bytes[t * 3 + c] / 255;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, world); melt(corners, colors, world.premultiply(o.matrixWorld).elements, lit, 1, 1, 1, both); }
    } else {
      const tris = allTriangles(geometry);
      melt(flat(geometry, tris), paint(geometry, material, tris), o.matrixWorld.elements, lit, r, g, b, both);
    }
    done.push(o);
  });
  for (const spot of track.breakables) if (spot.mesh) loose.get(spot.mesh.geometry.uuid + spot.mesh.material.uuid)?.spots.push(spot);
  for (const { geometry, material, spots } of loose.values()) {
    const mesh = new THREE.InstancedMesh(simpler(geometry, material, cells), FLAT, spots.length);
    mesh.frustumCulled = false;
    spots.forEach((spot, i) => { spot.mesh.getMatrixAt(spot.index, world); mesh.setMatrixAt(i, world); });
    spots.forEach((spot, i) => { spot.mesh = mesh; spot.index = i; });
    group.add(mesh);
  }
  for (const o of done) { o.removeFromParent(); if (o.isInstancedMesh) o.dispose(); else if (!o.geometry.userData.shared) o.geometry.dispose(); }
  // the haze a bit closer, so less has to be drawn
  fog.near *= LEAN.fog[how]; fog.far *= LEAN.fog[how];
  const pieces = [];
  for (const [key, pile] of piles) { const mesh = pile.mesh(); pieces.push({ mesh, small: key.endsWith('1'), at: mesh.geometry.boundingSphere }); group.add(mesh); }
  for (const extra of track.extras) if (extra.boundingSphere) pieces.push({ mesh: extra, small: true, at: extra.boundingSphere, extra: true });
  piles.clear();
  // called every frame: only the pieces you can see from here
  track.lean = {
    how, triangles: pieces.reduce((n, { mesh, extra }) => n + (extra ? 0 : mesh.geometry.attributes.position.count / 3), 0),
    update(camera) {
      const { x, z } = camera.position;
      for (const { mesh, small, at, extra } of pieces) {
        const off = Math.hypot(at.center.x - x, at.center.z - z) - at.radius;
        mesh.visible = off < (small ? smallTo : fog.far) && !(extra && mesh.count === 0);
      }
    },
  };
  // the lamps' light is painted on now, and one spotlight on everything costs too much
  for (const o of sky.group.children) if (o.isInstancedMesh && o.material.blending === THREE.AdditiveBlending) o.visible = false;
  if (sky.beam) sky.beam.visible = false;
}
