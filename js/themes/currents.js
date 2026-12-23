import * as THREE from 'three';
import { Builder, COLORED } from '../builder.js?v=20261225-moonlight';
import * as S from '../shapes.js?v=20261225-moonlight';

// Moving water, for any track that asks for it:
//   currents: [{ route, from, to, lane: [right, left], power, side, top, pulse: [seconds on, seconds off, first] }]
//     a stream along the main road (or along route number `route`). from and to are shares of that road's length, lane is
//     which part of its width, in metres left of the middle. power pushes you along, side pushes you to the left (minus: right).
//   vents: [{ route, share, side, radius, power, pulse }]     a column of bubbles in the road that throws you up
// Everything only depends on the race clock, so everybody online has the same water.
export const CURRENTS = {
  power: 26,    // metres a second squared along the stream
  top: 8,       // metres a second it can add on top of your own top speed
  lift: 9.5,    // metres a second up from a vent
  streaks: 1.6, // streaks for every 10 metres of stream
};

const { clamp, smoothstep } = THREE.MathUtils;
const v = (x, y, z) => new THREE.Vector3(x, y, z), p = v(0, 0, 0), q = v(0, 0, 0), dummy = new THREE.Object3D();

// 1 while it flows, 0 while it rests, easing in and out
export function flowing(pulse, time) {
  if (!pulse) return 1;
  const [on, off, first = 0] = pulse, t = (((time + first) % (on + off)) + on + off) % (on + off);
  return t < on ? Math.min(1, t / 0.5, (on - t) / 0.5) : 0;
}

export function buildCurrents(track) {
  const { plan } = track, roads = (n) => (n === undefined ? track.main : (track.cuts[n] ?? track.closedCuts?.[n]));
  const streams = (plan.currents ?? []).map((c) => {
    const on = roads(c.route), half = on.half, lane = c.lane ?? [-half, half];
    return { ...c, on, s0: c.from * on.length, s1: c.to * on.length, lane, power: c.power ?? CURRENTS.power, side: c.side ?? 0, top: c.top ?? CURRENTS.top };
  });
  const vents = (plan.vents ?? []).map((c) => {
    const on = roads(c.route), s = on.length * c.share, at = on.point(s, c.side ?? 0);
    return { ...c, on, s, at, radius: c.radius ?? 2.4, power: c.power ?? CURRENTS.lift, ready: new WeakMap() };
  });
  track.streams = streams;
  track.vents = vents;
  if (!streams.length && !vents.length) return;

  // ---- what they do to a kart
  for (const c of streams) {
    c.pieces = [];
    for (let i = Math.floor(c.s0 / c.on.step); i <= Math.min(c.on.segments - 1, Math.ceil(c.s1 / c.on.step)); i++) c.pieces.push(i);
    c.box = new THREE.Box3();
    for (const i of c.pieces) { const { x, y, z } = c.on.samples[i]; c.box.expandByPoint(v(x, y, z)); }
    c.box.expandByScalar(c.on.half + 4);
  }
  track.forces.push((car, dt) => {
    const time = track.hazardTime ?? 0, { x, y, z } = car.position;
    if (car.carryLeft > 0) return;
    for (const c of streams) {
      if (!c.box.containsPoint(car.position)) continue;
      const flow = flowing(c.pulse, time);
      if (!flow) continue;
      for (const i of c.pieces) {
        if (!c.on.inside(i, x, z)) continue;
        const { d } = c.on.hit, here = c.on.samples[i];
        if (d < c.lane[0] - 0.5 || d > c.lane[1] + 0.5 || y < here.y - 1.5 || y > here.y + 5) continue;
        const along = car.velocity.x * here.tx + car.velocity.z * here.tz, most = car.topSpeed + c.top;
        if (c.power > 0 ? along < most : along > 12) { const push = c.power * flow * dt; car.velocity.x += here.tx * push; car.velocity.z += here.tz * push; }
        if (c.side) { car.velocity.x += here.lx * c.side * flow * dt; car.velocity.z += here.lz * c.side * flow * dt; }
        break;
      }
    }
    for (const c of vents) {
      const dx = x - c.at.x, dz = z - c.at.z;
      if (dx * dx + dz * dz > c.radius * c.radius || Math.abs(y - c.at.y) > 1.6 || !car.grounded) continue;
      if (flowing(c.pulse, time) < 0.5 || time - (c.ready.get(car) ?? -9) < 1.5 && time >= (c.ready.get(car) ?? -9)) continue;
      c.ready.set(car, time);
      car.velocity.y = Math.max(car.velocity.y, c.power);
      car.position.y += 0.45; // clear of the springs, or they'd hold it down
      car.grounded = false;
      car.events.push({ type: 'hop' }, { type: 'vent', x: c.at.x, y: c.at.y, z: c.at.z });
    }
  });

  // ---- what you see: pale arrows on the road and streaks of light racing along with the water
  const tone = new THREE.Color(track.look.stream ?? '#9ff0ff'), paint = new Builder();
  for (const c of streams) {
    const [d0, d1] = c.lane, wide = d1 - d0, mid = (d0 + d1) / 2, way = c.power < 0 ? -1 : 1;
    for (let s = c.s0 + 4; s < c.s1 - 4; s += 9) for (const k of wide > 9 ? [-0.27, 0.27] : [0]) {
      const m = mid + k * wide, w = Math.min(1.5, wide * 0.3), lean = Math.sign(c.side) * (Math.abs(c.side) > Math.abs(c.power) ? 1 : 0);
      const at = (a, b) => (lean ? c.on.point(s + b * 1.1, m + a * 1.7 * lean, 0.04) : c.on.point(s + a * 1.7 * way, m + b * w, 0.04));
      for (const [from, to] of [[-1, 0], [1, 0]]) paint.quad(at(-0.6, from), at(0, from), at(1, to), at(0.4, to), tone);
    }
  }
  const list = [];
  for (const [n, c] of streams.entries()) {
    const long = c.s1 - c.s0, many = Math.round(long / 10 * CURRENTS.streaks * (c.lane[1] - c.lane[0]) / 9);
    for (let k = 0; k < many; k++) list.push({ c, d: c.lane[0] + ((k * 0.618 + n * 0.3) % 1) * (c.lane[1] - c.lane[0]), h: 0.35 + ((k * 0.754) % 1) * 2.6, phase: (k * 0.382) % 1, fast: 0.8 + ((k * 0.57) % 1) * 0.5 });
  }
  if (paint.positions.length) {
    const arrows = paint.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    track.group.add(arrows);
    const line = new THREE.BufferGeometry(); // a thin diamond, two of them crossed so it shows from every side
    line.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 0.05, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 1, -0.05, 0, 0, 0, 0, -1, 0, 0.05, 0, 0, 0, 1, 0, 0, -1, 0, 0, 1, 0, -0.05, 0], 3));
    line.computeVertexNormals();
    const streaks = new THREE.InstancedMesh(line, new THREE.MeshBasicMaterial({ color: tone, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), list.length);
    streaks.frustumCulled = false;
    track.group.add(streaks);
    track.streaks = streaks;
    track.animations.push((time) => {
      arrows.material.opacity = 0.34 + 0.14 * Math.sin(time * 3);
      list.forEach((o, i) => {
        const { c } = o, long = c.s1 - c.s0, flow = flowing(c.pulse, time), speed = c.power < 0 ? -11 : 24;
        const at = (((o.phase * long + time * speed * o.fast) % long) + long) % long, near = Math.min(at, long - at), drift = c.side ? Math.sin(at / long * Math.PI) * Math.sign(c.side) * 1.5 : 0;
        const s = c.s0 + at;
        c.on.point(s, o.d + drift, o.h + Math.sin(time * 1.4 + i) * 0.2, p); c.on.point(s + 1, o.d + drift, o.h, q);
        dummy.position.copy(p); dummy.lookAt(q.x, q.y, q.z);
        dummy.scale.set(1.2, 1.2, 1.7 * smoothstep(near, 0, 8) * flow + 1e-4); dummy.updateMatrix();
        streaks.setMatrixAt(i, dummy.matrix);
      });
      streaks.instanceMatrix.needsUpdate = true;
    });
  }

  // ---- vents: a ring of stones round a bright hole and a pillar of bubbles
  if (!vents.length) return;
  const stone = new Builder(), glow = new Builder();
  for (const c of vents) {
    const { at, radius } = c;
    for (let k = 0; k < 11; k++) { // flat enough to roll over
      const a = k / 11 * Math.PI * 2;
      S.ball(stone, v(at.x + Math.sin(a) * radius, at.y + 0.02, at.z + Math.cos(a) * radius), [0.5, 0.16, 0.5], k % 2 ? '#5f6f86' : '#4c5b72', { sides: 6, rings: 3 });
    }
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2, b = (k + 1) / 14 * Math.PI * 2, r = radius * 0.86;
      glow.tri(v(at.x, at.y + 0.05, at.z), v(at.x + Math.sin(a) * r, at.y + 0.05, at.z + Math.cos(a) * r), v(at.x + Math.sin(b) * r, at.y + 0.05, at.z + Math.cos(b) * r), k % 2 ? '#8ff5ff' : '#5fd8f0');
    }
  }
  track.group.add(stone.mesh(COLORED));
  const holes = glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }));
  track.group.add(holes);
  const each = 26, bubbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshLambertMaterial({ color: '#d6fbff', emissive: '#5fc8e0', emissiveIntensity: 0.5, transparent: true, opacity: 0.55, depthWrite: false }), each * vents.length);
  bubbles.frustumCulled = false;
  track.group.add(bubbles);
  track.animations.push((time) => {
    vents.forEach((c, n) => {
      const flow = flowing(c.pulse, time);
      for (let k = 0; k < each; k++) {
        const a = k * 2.4, up = (time * (1.1 + (k % 5) * 0.13) + k * 0.37) % 1.6 / 1.6, r = c.radius * (0.15 + 0.7 * ((k * 0.618) % 1)) * (0.7 + up * 0.5);
        dummy.position.set(c.at.x + Math.sin(a + time) * r, c.at.y + up * (flow > 0.3 ? 9 : 2.5), c.at.z + Math.cos(a + time) * r);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(clamp(flow, 0.25, 1) * (0.6 + (k % 4) * 0.35) * (1 - up * 0.6)); dummy.updateMatrix();
        bubbles.setMatrixAt(n * each + k, dummy.matrix);
      }
    });
    bubbles.instanceMatrix.needsUpdate = true;
  });
}
