import * as THREE from 'three';

const COUNT = 900, PUFFS = 500;
export const TIER_COLORS = ['#e9dfc8', '#5fb4ff', '#ff9a3d', '#b56bff']; // no charge yet, blue, orange, purple
const colors = (...list) => list.map((c) => new THREE.Color(c));
const hot = (list, power) => list.map((c) => c.multiplyScalar(power)); // brighter than white: these glow, see post.js
const SPARKS = hot(colors(...TIER_COLORS), 1.7);
const FLAMES = hot(colors('#fff1b0', '#ffb347', '#ff6b4a'), 1.8);
const SMOKE = colors('#f4eee2', '#ddd6cc');
const WATER = colors('#dff2f5', '#9fd2dc');
const DEBRIS = colors('#c9975f', '#9c6a3c', '#f3e6cc', '#e8bd66', '#d66a60', '#86ad78');
const ARCANE = hot(colors('#6f8dff', '#a06bff', '#7fe0ff', '#5a49e8'), 1.7);
const CONFETTI = colors('#d66a60', '#e8bd66', '#58aea6', '#7fb2cc', '#e5959e', '#8573a8');
const r = () => Math.random() - 0.5;
const any = (list) => list[Math.floor(Math.random() * list.length)];

// Two pools of tiny particles, one draw call each: sharp bits (sparks, flames, debris) and soft round puffs (smoke, dust).
class Pool {
  constructor(shape, material, count) {
    this.mesh = new THREE.InstancedMesh(shape, material, count);
    this.mesh.frustumCulled = false;
    this.items = Array.from({ length: count }, (_, i) => {
      this.mesh.setColorAt(i, FLAMES[0]);
      this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
      return { position: new THREE.Vector3(), velocity: new THREE.Vector3(), life: 0, span: 1, size: 0, weight: 0, grow: 0 };
    });
    this.next = 0;
  }
}
export class Particles {
  // simple: rounder things get fewer sides
  constructor(simple = false) {
    this.bits = new Pool(new THREE.TetrahedronGeometry(1), new THREE.MeshBasicMaterial(), COUNT);
    this.puffs = new Pool(new THREE.IcosahedronGeometry(1, simple ? 0 : 1), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.42, depthWrite: false }), PUFFS);
    this.puffs.mesh.renderOrder = 3;
    this.mesh = new THREE.Group();
    this.mesh.add(this.bits.mesh, this.puffs.mesh);
    this.dummy = new THREE.Object3D();
    this.point = new THREE.Vector3();
    this.owed = 0;
    this.rate = 1; // share of the usual smoke and sparks, less on slow computers
  }

  // grow: 0 = shrinks away (sparks), 1 = swells first (smoke)
  spawn(position, vx, vy, vz, color, size, span, weight, grow = 0) {
    const pool = grow ? this.puffs : this.bits, p = pool.items[pool.next];
    p.position.copy(position);
    p.velocity.set(vx, vy, vz);
    Object.assign(p, { life: span, span, size, weight, grow });
    pool.mesh.setColorAt(pool.next, color);
    pool.mesh.instanceColor.needsUpdate = true;
    pool.next = (pool.next + 1) % pool.items.length;
  }

  // sparks and smoke under the back wheels while drifting, dust on the grass, flames out of the back while boosting
  emitFrom(racers, dust, dt) {
    this.owed = Math.min(this.owed + dt * 60 * this.rate, 4);
    for (; this.owed >= 1; this.owed--) {
      for (const { car, view, ghost } of racers) {
        if (!view.root.visible) continue;
        const { x: vx, z: vz } = car.velocity;
        const dusty = !ghost && car.rough > 0.4 && car.speed > 5;
        const ground = dust[car.surface] ?? SMOKE;
        // a light trail of dust off unpaved ground even when driving straight
        const trail = !ghost && car.grounded && car.speed > 8 && car.surface !== 'road' && Math.random() < 0.25;
        if (car.grounded && (car.drifting || dusty || trail)) {
          const tier = THREE.MathUtils.clamp(Math.floor(car.tier || 0),0,3);
          for (const { part, front } of view.wheels) {
            if (front) continue;
            this.point.set(part.position.x, 0.08, part.position.z - 0.15);
            view.root.localToWorld(this.point);
            if (car.drifting) {
              this.spawn(this.point, vx * 0.35 + r() * 5, 1.5 + Math.random() * (2 + tier), vz * 0.35 + r() * 5,
                SPARKS[tier], tier ? 0.07 + tier * 0.018 : 0.05, 0.28 + tier * 0.05, 14);
            }
            if (!ghost && Math.random() < (car.drifting ? 0.45 : 0.3)) {
              const big = car.drifting ? 0.26 + car.tier * 0.03 : 0.22;
              this.spawn(this.point, vx * 0.15 + r() * 2, 0.7 + Math.random(), vz * 0.15 + r() * 2, any(car.surface === 'road' ? SMOKE : ground), big, 0.5, -1, 1);
            }
          }
        }
        if (view.magic > 0.15) { // Arcane Ascension: a trail of violet and blue behind the wheels and off the crystal
          for (const [x, y, z] of [[-0.55, 0.3, -0.8], [0.55, 0.3, -0.8], [r() * 1.6, 0.2 + Math.random() * 1.4, r() * 1.6]]) {
            this.point.set(x, y, z);
            view.rig.localToWorld(this.point);
            this.spawn(this.point, vx * 0.12 + r() * 1.5, 0.3 + r(), vz * 0.12 + r() * 1.5, any(ARCANE), 0.1 + Math.random() * 0.06, 0.55, -1.5);
          }
        }
        if (car.boostLeft > 0) { // twin flames, bigger for bigger boosts
          const power = Math.min(1.6, (car.boostExtra ?? 8) / 9);
          for (const side of [-0.22, 0.22]) {
            this.point.set(side + r() * 0.15, 0.42 + r() * 0.1, -1.05);
            view.rig.localToWorld(this.point);
            this.spawn(this.point, vx * 0.55 + r() * 2, 0.4 + Math.random(), vz * 0.55 + r() * 2, car.boostTier && Math.random() < .8 ? SPARKS[car.boostTier] : any(FLAMES), 0.12 + power * 0.07, 0.2 + power * 0.07, 0);
          }
        }
      }
    }
  }

  boostBurst(car, view, power, tier = car.boostTier) {
    const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
    const color = tier ? SPARKS[tier] : power >= 13 ? SPARKS[3] : power >= 10 ? SPARKS[2] : SPARKS[1];
    for (let i = 0; i < 14; i++) {
      this.point.set(r() * 0.75, 0.35 + r() * 0.3, -1.05);
      view.rig.localToWorld(this.point);
      this.spawn(this.point, car.velocity.x * 0.2 - sin * (5 + Math.random() * 7) + r() * 3,
        0.4 + Math.random() * 1.8, car.velocity.z * 0.2 - cos * (5 + Math.random() * 7) + r() * 3,
        i % 3 ? color : FLAMES[0], 0.09 + Math.random() * 0.09, 0.36, 2);
    }
  }

  ring(position, palette, amount, speed, size) {
    for (let i = 0; i < amount; i++) {
      const a = i / amount * Math.PI * 2;
      this.spawn(position, Math.sin(a) * speed, 1 + Math.random() * 1.5, Math.cos(a) * speed, any(palette), size, 0.4, 5, 1);
    }
  }

  // gold and coloured bits flying out, more of them for bigger combos
  stars(position, amount) {
    this.point.copy(position).setY(position.y + 0.6);
    const n = Math.min(26, 6 + amount * 4);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      this.spawn(this.point, Math.sin(a) * 5 + r() * 2, 2.5 + Math.random() * 3, Math.cos(a) * 5 + r() * 2, i % 3 ? SPARKS[Math.min(3, amount)] : FLAMES[0], 0.1, 0.45, 9);
    }
  }

  land(position) { this.ring(position, SMOKE, 10, 4, 0.14); }

  hit(position) {
    this.point.copy(position).setY(position.y + 0.5);
    for (let i = 0; i < 8; i++) this.spawn(this.point, r() * 8, 1 + Math.random() * 4, r() * 8, any(FLAMES), 0.09, 0.3, 14);
  }

  // chunky bits when something gets smashed
  smash(position) {
    this.point.set(position.x, position.y, position.z);
    for (let i = 0; i < 14; i++) this.spawn(this.point, r() * 9, 2 + Math.random() * 6, r() * 9, any(DEBRIS), 0.12 + Math.random() * 0.08, 0.7, 18);
    for (let i = 0; i < 5; i++) this.spawn(this.point, r() * 3, 1 + Math.random(), r() * 3, any(SMOKE), 0.3, 0.6, -1, 1);
  }

  splash(position) {
    this.ring(position, WATER, 16, 5, 0.22);
    for (let i = 0; i < 24; i++) this.spawn(position, r() * 5, 5 + Math.random() * 6, r() * 5, any(WATER), 0.2, 0.8, 18);
  }

  confetti(position) {
    this.point.copy(position).setY(position.y + 2);
    for (let i = 0; i < 120; i++) this.spawn(this.point, r() * 14, 4 + Math.random() * 9, r() * 14, any(CONFETTI), 0.14, 1.6 + Math.random(), 8);
  }

  clear() {
    this.owed = 0;
    for (const { items, mesh } of [this.bits, this.puffs]) {
      items.forEach((p, i) => { p.life = 0; mesh.setMatrixAt(i, this.dummy.matrix.makeScale(0, 0, 0)); });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() { for (const { mesh } of [this.bits, this.puffs]) { mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); } }

  update(dt) { this.move(this.bits, dt); this.move(this.puffs, dt); }

  move(pool, dt) {
    let changed = false, last = -1;
    pool.items.forEach((p, i) => {
      if (p.life <= 0) return;
      last = i;
      changed = true;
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
      pool.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    if (changed) pool.mesh.instanceMatrix.needsUpdate = true;
    pool.mesh.count = last + 1; // nothing after the last live one
    if (last < 0) pool.next = 0;
    pool.mesh.visible = last >= 0;
  }
}

// Dark tyre marks left on the ground while drifting. They shrink away after a few seconds.
const MARKS = 1300;
const MARK_LIFE = 7;
export class SkidMarks {
  constructor() {
    const shape = new THREE.PlaneGeometry(0.26, 0.7).rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ color: '#3a3440', transparent: true, opacity: 0.38, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), MARKS);
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.count = 0; // drawn so far: none, and never more than were ever put down (see update)
    this.mesh.renderOrder = 1;
    this.items = Array.from({ length: MARKS }, () => ({ position: new THREE.Vector3(), turn: 0, life: 0 }));
    this.next = 0;
    this.dummy = new THREE.Object3D();
    this.point = new THREE.Vector3();
    this.last = new Map(); // wheel -> where its last mark was
  }

  emitFrom(racers) {
    for (const { car, view } of racers) {
      const sliding = car.grounded && car.speed > 6 && (car.drifting || Math.abs(car.slip) > 0.26 || car.tyreSlip > 0.48) && car.rough < 0.5;
      for (const wheel of view.wheels) {
        if (wheel.front) continue;
        if (!sliding) { this.last.delete(wheel); continue; }
        this.point.set(wheel.part.position.x, 0.02, wheel.part.position.z);
        view.root.localToWorld(this.point);
        this.point.y = car.position.y + 0.03;
        const before = this.last.get(wheel);
        if (before && before.distanceToSquared(this.point) < 0.3) continue;
        const item = this.items[this.next];
        const contiguous = before && before.distanceToSquared(this.point) < 4;
        item.position.copy(this.point);
        if (contiguous) item.position.lerp(before, 0.5);
        item.turn = contiguous ? Math.atan2(this.point.x - before.x, this.point.z - before.z) : car.heading - car.slip;
        item.length = contiguous ? Math.max(0.7, Math.min(1.8, before.distanceTo(this.point))) : 0.7;
        item.life = MARK_LIFE;
        item.drawn = null; // put it down on the next update
        this.mesh.count = Math.max(this.mesh.count, this.next + 1);
        this.next = (this.next + 1) % MARKS;
        this.last.set(wheel, this.point.clone());
      }
    }
  }

  update(dt) {
    if (!this.mesh.count) return;
    let changed = false, left = false;
    for (let i = 0; i < this.mesh.count; i++) {
      const m = this.items[i];
      if (m.life <= 0 && !m.drawn) continue;
      left = true;
      m.life -= dt;
      if (m.drawn && m.life > 1.2) continue; // lying still, not shrinking yet
      m.drawn = m.life > 0;
      changed = true;
      this.dummy.position.copy(m.position);
      this.dummy.rotation.set(0, m.turn, 0);
      const fade = Math.min(1, Math.max(0, m.life) / 1.2);
      this.dummy.scale.set(fade, fade, fade * (m.length ?? 0.7) / 0.7);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (changed) this.mesh.instanceMatrix.needsUpdate = true;
    if (!left) this.mesh.count = this.next = 0; // all gone: start again at the front
    this.mesh.visible = left;
  }
}

// Streaks rushing past the edges of the screen at speed, drawn small and stretched so they look pixelly.
export class SpeedLines {
  constructor(canvas) {
    this.canvas = canvas;
    this.pen = canvas.getContext('2d');
    this.lines = Array.from({ length: 60 }, () => this.fresh({}, true));
    this.power = 0;
    this.pixel = 4; // screen pixels per drawn pixel, 1 when the pixel look is off
  }

  fresh(line, anywhere) {
    line.angle = Math.random() * Math.PI * 2;
    line.r = anywhere ? 0.35 + Math.random() * 0.7 : 0.35 + Math.random() * 0.15;
    line.speed = 1.2 + Math.random() * 1.6;
    line.length = 0.06 + Math.random() * 0.12;
    return line;
  }

  // power 0..1, color for boost tint
  draw(power, color, dt) {
    const { canvas, pen } = this;
    this.power += (power - this.power) * Math.min(1, dt * 8);
    if (this.power < 0.02) { // nothing to draw: an empty layer costs nothing
      if (!this.empty) { pen.clearRect(0, 0, canvas.width, canvas.height); canvas.style.display = 'none'; this.empty = true; }
      return;
    }
    if (this.empty !== false) { canvas.style.display = ''; this.empty = false; }
    const w = Math.round(innerWidth / this.pixel), h = Math.round(innerHeight / this.pixel);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } else pen.clearRect(0, 0, w, h);
    pen.strokeStyle = color;
    pen.lineWidth = this.pixel > 1 ? 1 : 2.5;
    pen.lineCap = 'round';
    const cx = w / 2, cy = h * 0.45, reach = Math.hypot(w, h) / 2;
    for (const line of this.lines) {
      line.r += line.speed * dt * (0.6 + this.power);
      if (line.r > 1.3) this.fresh(line, false);
      const a = Math.max(0, Math.min(1, (line.r - 0.45) * 3)) * this.power;
      if (a <= 0) continue;
      pen.globalAlpha = a * 0.8;
      const c = Math.cos(line.angle), s = Math.sin(line.angle) * 0.75;
      pen.beginPath();
      pen.moveTo(cx + c * line.r * reach, cy + s * line.r * reach);
      pen.lineTo(cx + c * (line.r + line.length * (1 + this.power)) * reach, cy + s * (line.r + line.length * (1 + this.power)) * reach);
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }
}

