import * as THREE from 'three';

// The camera asks every frame whether a wall is in its way. three.js tries every triangle of a mesh, and a whole city is
// one mesh, so that alone froze the game on consoles. Here the triangles are sorted into map squares and only the
// few squares along the way are looked at.
const CELL = 10; // metres
const key = (x, z) => (x + 2000) * 8192 + z + 2000;
const grids = new WeakMap(); // list of meshes -> its sorted triangles

function sort(meshes) {
  const cells = new Map(), corners = [], p = new THREE.Vector3();
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const { position } = mesh.geometry.attributes, { index } = mesh.geometry, count = index ? index.count : position.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const at = corners.length;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let k = 0; k < 3; k++) {
        p.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld);
        corners.push(p.x, p.y, p.z);
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
      }
      for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
        const k = key(x, z), list = cells.get(k);
        if (list) list.push(at); else cells.set(k, [at]);
      }
    }
  }
  return { cells, corners: new Float32Array(corners), size: meshes.length };
}

// sorts the triangles now (while a track is loading) instead of at the first question
export function prepare(meshes) {
  let grid = grids.get(meshes);
  if (!grid || grid.size !== meshes.length) grids.set(meshes, grid = sort(meshes));
  return grid;
}

// metres along the ray to the first face looking towards it, or null. Same answer as THREE.Raycaster, near walls only.
export function rayDistance({ origin: o, direction: d }, far, meshes) {
  if (!meshes.length) return null;
  const { cells, corners: c } = prepare(meshes);
  const ex = o.x + d.x * far, ez = o.z + d.z * far;
  let best = far, found = false;
  for (let x = Math.floor(Math.min(o.x, ex) / CELL); x <= Math.floor(Math.max(o.x, ex) / CELL); x++) {
    for (let z = Math.floor(Math.min(o.z, ez) / CELL); z <= Math.floor(Math.max(o.z, ez) / CELL); z++) {
      const list = cells.get(key(x, z));
      if (!list) continue;
      for (const i of list) { // Möller-Trumbore
        const ax = c[i], ay = c[i + 1], az = c[i + 2];
        const ux = c[i + 3] - ax, uy = c[i + 4] - ay, uz = c[i + 5] - az, vx = c[i + 6] - ax, vy = c[i + 7] - ay, vz = c[i + 8] - az;
        const px = d.y * vz - d.z * vy, py = d.z * vx - d.x * vz, pz = d.x * vy - d.y * vx, det = ux * px + uy * py + uz * pz;
        if (det < 1e-9) continue; // seen from behind, or edge on
        const sx = o.x - ax, sy = o.y - ay, sz = o.z - az, u = (sx * px + sy * py + sz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, w = (d.x * qx + d.y * qy + d.z * qz) / det;
        if (w < 0 || u + w > 1) continue;
        const t = (vx * qx + vy * qy + vz * qz) / det;
        if (t >= 0 && t <= best) { best = t; found = true; }
      }
    }
  }
  return found ? best : null;
}
