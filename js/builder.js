import * as THREE from 'three';
import { groundDetail } from './shading.js?v=20261228-clubhouse';
import { shared } from './cleanup.js?v=20261228-clubhouse';

const UP = new THREE.Vector3(0, 1, 0);

// Collects coloured triangles so that everything generated here is one draw call per material.
export class Builder {
  constructor() { this.positions = []; this.colors = []; this.paint = new THREE.Color(); }

  tri(a, b, c, color) {
    this.paint.set(color);
    for (const p of [a, b, c]) {
      this.positions.push(p.x, p.y, p.z);
      this.colors.push(this.paint.r, this.paint.g, this.paint.b);
    }
  }

  // wound so that it faces `towards`
  quad(a, b, c, d, color, towards = UP) {
    const n = b.clone().sub(a).cross(d.clone().sub(a));
    if (n.dot(towards) < 0) [b, d] = [d, b];
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  // eight corners: four around the bottom, four above them
  box(bottom, top, color) {
    const middle = [...bottom, ...top].reduce((m, p) => m.add(p), new THREE.Vector3()).divideScalar(8);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const face = bottom[i].clone().add(top[j]).multiplyScalar(0.5);
      this.quad(bottom[i], bottom[j], top[j], top[i], color, face.sub(middle));
    }
    this.quad(...top, color);
  }

  mesh(material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }
}

const colored = () => shared(groundDetail(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
export const COLORED = colored();

// The same paint for things drawn many at once. It looks exactly alike, but the graphics chip needs another program for it, and
// three.js works out all over again which one whenever one material goes back and forth between the two, many times a picture.
// The same goes for the plain material that shadows are drawn with.
const MANY = colored(), TINTED = colored(), SHADOW = { many: new THREE.MeshDepthMaterial(), bones: new THREE.MeshDepthMaterial() };
export function sortMaterials(scene) {
  scene.traverse((o) => {
    if (o.isInstancedMesh && o.material === COLORED) o.material = o.instanceColor ? TINTED : MANY;
    if (o.isInstancedMesh) o.customDepthMaterial ??= SHADOW.many;
    else if (o.isSkinnedMesh) o.customDepthMaterial ??= SHADOW.bones;
  });
}

// map coordinates in tracks.js are [right, up] as you see them on the minimap
export const onMap = ([right, up, height = 0]) => new THREE.Vector3(-right, height, up);

export function seeded(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

