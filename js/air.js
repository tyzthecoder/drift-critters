import * as THREE from 'three';

// Little things floating in the air round the camera: falling leaves, petals, fireflies, pollen, dust.
// A look asks for it with air: { kind, colors, count }.
export const AIR = {
  leaf: { count: 90, size: 0.17, fall: 1.1, wind: [1.5, 0.5], flutter: 1.3 },
  petal: { count: 170, size: 0.12, fall: 0.8, wind: [1.7, 0.7], flutter: 1.1 },
  firefly: { count: 70, dot: 0.26, fall: 0, wind: [0.15, 0.1], flutter: 1.2, blink: true, low: true },
  pollen: { count: 70, dot: 0.11, fall: -0.08, wind: [0.6, 0.25], flutter: 0.6, opacity: 0.6 },
  bubble: { count: 110, dot: 0.2, fall: -1.5, wind: [0.25, 0.1], flutter: 1.7, opacity: 0.75 },
  plankton: { count: 150, dot: 0.17, fall: 0.12, wind: [0.2, 0.15], flutter: 0.7, blink: true },
  dust: { count: 80, dot: 0.13, fall: 0.05, wind: [4.5, 1.2], flutter: 0.5, low: true, opacity: 0.45 },
};
const ROOM = [46, 13, 46]; // metres: the box round the camera they live in
const wrap = (x, size) => ((x % size) + size) % size - size / 2;

export class Air {
  constructor({ kind, colors, count }, texture) {
    this.rule = AIR[kind];
    const n = this.count = count ?? this.rule.count;
    this.seeds = Array.from({ length: n }, (_, i) => [0.7548777, 0.5698403, 0.3819661, 0.6180340].map((k) => ((i + 1) * k) % 1));
    this.at = new THREE.Vector3();
    const tint = new THREE.Color();
    if (this.rule.dot) {
      const geometry = new THREE.BufferGeometry(), shades = [];
      for (let i = 0; i < n; i++) { tint.set(colors[i % colors.length]); shades.push(tint.r, tint.g, tint.b); }
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
      this.shades = shades;
      this.mesh = new THREE.Points(geometry, new THREE.PointsMaterial({ map: texture, vertexColors: true, size: this.rule.dot, transparent: true, opacity: this.rule.opacity ?? 1,
        blending: this.rule.blink ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false }));
    } else {
      const s = this.rule.size, shape = new THREE.BufferGeometry(); // a leaf folded down the middle
      shape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -s, s * 0.6, s * 0.25, 0, 0, 0, s, 0, 0, -s, 0, 0, s, -s * 0.6, s * 0.25, 0], 3));
      shape.computeVertexNormals();
      this.mesh = new THREE.InstancedMesh(shape, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true }), n);
      for (let i = 0; i < n; i++) this.mesh.setColorAt(i, tint.set(colors[i % colors.length]));
      this.dummy = new THREE.Object3D();
    }
    this.mesh.frustumCulled = false;
  }

  update(camera, time) {
    if (!this.mesh.visible) return;
    const { rule, at, mesh } = this, c = camera.position;
    for (let i = 0; i < this.count; i++) {
      const seed = this.seeds[i], a = seed[0], b = seed[1], d = seed[2], e = seed[3], sway = time * rule.flutter * (0.7 + e * 0.6) + e * 40;
      // fixed in the world while you drive through them, and back in at the other side of the box when they fall out of it
      at.set(a * ROOM[0] * 9 + time * rule.wind[0] + Math.sin(sway) * 0.7, b * ROOM[1] * 9 - time * rule.fall * (0.7 + d * 0.6) + Math.sin(sway * 1.3) * 0.25, d * ROOM[2] * 9 + time * rule.wind[1] + Math.cos(sway * 0.8) * 0.7);
      at.set(c.x + wrap(at.x - c.x, ROOM[0]), c.y + wrap(at.y - c.y, ROOM[1]) + (rule.low ? -1.5 : 2.5), c.z + wrap(at.z - c.z, ROOM[2]));
      if (rule.dot) {
        mesh.geometry.attributes.position.setXYZ(i, at.x, at.y, at.z);
        if (rule.blink) {
          const on = Math.max(0, Math.sin(time * (0.8 + e) + e * 50)) ** 2 * 1.6;
          mesh.geometry.attributes.color.setXYZ(i, this.shades[i * 3] * on, this.shades[i * 3 + 1] * on, this.shades[i * 3 + 2] * on);
        }
      } else {
        this.dummy.position.copy(at);
        this.dummy.rotation.set(sway * 1.1, e * 6 + sway * 0.4, Math.sin(sway) * 0.9);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      }
    }
    if (rule.dot) { mesh.geometry.attributes.position.needsUpdate = true; if (rule.blink) mesh.geometry.attributes.color.needsUpdate = true; }
    else mesh.instanceMatrix.needsUpdate = true;
  }
}
