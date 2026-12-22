import * as THREE from 'three';
import { groundDetail } from './shading.js?v=20261222-driftcoins';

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

export const COLORED = groundDetail(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
export const TUFTS = new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide });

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

