import * as THREE from 'three';

const COUNT = 900;
export const TIER_COLORS = ['#e9dfc8', '#5fb4ff', '#ff9a3d', '#b56bff']; // no charge yet, blue, orange, purple
const colors = (...list) => list.map((c) => new THREE.Color(c));
const SPARKS = colors(...TIER_COLORS);
const FLAMES = colors('#fff1b0', '#ffb347', '#ff6b4a');
const SMOKE = colors('#f4eee2', '#ddd6cc');
const WATER = colors('#dff2f5', '#9fd2dc');
const CONFETTI = colors('#d66a60', '#e8bd66', '#58aea6', '#7fb2cc', '#e5959e', '#8573a8');
const r = () => Math.random() - 0.5;
const any = (list) => list[Math.floor(Math.random() * list.length)];

// One pool of tiny chunky particles, drawn in a single call.
export class Particles {
  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshBasicMaterial(), COUNT);
    this.mesh.frustumCulled = false;
    this.items = Array.from({ length: COUNT }, (_, i) => {
      this.mesh.setColorAt(i, FLAMES[0]);
      return { position: new THREE.Vector3(), velocity: new THREE.Vector3(), life: 0, span: 1, size: 0, weight: 0, grow: 0 };
    });
    this.next = 0;
    this.dummy = new THREE.Object3D();
    this.point = new THREE.Vector3();
    this.owed = 0;
  }

  // grow: 0 = shrinks away (sparks), 1 = swells first (smoke)
  spawn(position, vx, vy, vz, color, size, span, weight, grow = 0) {
    const p = this.items[this.next];
    p.position.copy(position);
    p.velocity.set(vx, vy, vz);
    Object.assign(p, { life: span, span, size, weight, grow });
    this.mesh.setColorAt(this.next, color);
    this.mesh.instanceColor.needsUpdate = true;
    this.next = (this.next + 1) % COUNT;
  }

  // sparks and smoke under the back wheels while drifting, dust on the grass, flames out of the back while boosting
  emitFrom(racers, dust, dt) {
    this.owed = Math.min(this.owed + dt * 60, 4);
    for (; this.owed >= 1; this.owed--) {
      for (const { car, view } of racers) {
        const { x: vx, z: vz } = car.velocity;
        const dusty = car.rough > 0.4 && car.speed > 5;
        if (car.grounded && (car.drifting || dusty)) {
          const tier = car.tier;
          for (const { part, front } of view.wheels) {
            if (front) continue;
            this.point.set(part.position.x, 0.08, part.position.z - 0.15);
            view.root.localToWorld(this.point);
            if (car.drifting) {
              this.spawn(this.point, vx * 0.35 + r() * 5, 1.5 + Math.random() * (2 + tier), vz * 0.35 + r() * 5,
                SPARKS[tier], tier ? 0.07 + tier * 0.018 : 0.05, 0.28 + tier * 0.05, 14);
            }
            if (Math.random() < 0.3) {
              this.spawn(this.point, vx * 0.15 + r() * 2, 0.7 + Math.random(), vz * 0.15 + r() * 2, any(dusty ? dust : SMOKE), 0.22, 0.45, -1, 1);
            }
          }
        }
        if (car.boostLeft > 0) {
          this.point.set(r() * 0.5, 0.4, -1.1);
          view.root.localToWorld(this.point);
          this.spawn(this.point, vx * 0.45 + r() * 2, 0.5 + Math.random(), vz * 0.45 + r() * 2, any(FLAMES), 0.2, 0.3, 0);
        }
      }
    }
  }

  ring(position, palette, amount, speed, size) {
    for (let i = 0; i < amount; i++) {
      const a = i / amount * Math.PI * 2;
      this.spawn(position, Math.sin(a) * speed, 1 + Math.random() * 1.5, Math.cos(a) * speed, any(palette), size, 0.4, 5, 1);
    }
  }

  land(position) { this.ring(position, SMOKE, 10, 4, 0.14); }

  hit(position) {
    this.point.copy(position).setY(position.y + 0.5);
    for (let i = 0; i < 8; i++) this.spawn(this.point, r() * 8, 1 + Math.random() * 4, r() * 8, any(FLAMES), 0.09, 0.3, 14);
  }

  splash(position) {
    this.ring(position, WATER, 16, 5, 0.22);
    for (let i = 0; i < 24; i++) this.spawn(position, r() * 5, 5 + Math.random() * 6, r() * 5, any(WATER), 0.2, 0.8, 18);
  }

  confetti(position) {
    this.point.copy(position).setY(position.y + 2);
    for (let i = 0; i < 120; i++) this.spawn(this.point, r() * 14, 4 + Math.random() * 9, r() * 14, any(CONFETTI), 0.14, 1.6 + Math.random(), 8);
  }

  update(dt) {
    this.items.forEach((p, i) => {
      if (p.life > 0) {
        p.life -= dt;
        p.velocity.y -= p.weight * dt;
        p.position.addScaledVector(p.velocity, dt);
      }
      const left = Math.max(0, p.life / p.span);
      this.dummy.position.copy(p.position);
      this.dummy.rotation.set(p.life * 9, i, 0);
      this.dummy.scale.setScalar(p.size * (p.grow ? Math.sin(Math.PI * Math.sqrt(left)) : left));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
