import * as THREE from 'three';
import { Builder, COLORED } from '../builder.js';

// Moving things and toys that any track can ask for, whatever its theme:
//   crossers:  [{ kind, at: [right, up] | point, count, speed, gap }]  animals or traffic going back and forth across the road
//   windmills: [{ at: [right, up], height, blades: true }]            big turning windmills beside (or over) the road
//   mushrooms: [{ at | point, offset, side }]                         bouncy mushrooms on the road that throw you up
export const GIMMICKS = {
  crossKnock: 0.4,     // share of speed lost when you hit something crossing
  mushroomLift: 13,    // m/s straight up from a bouncy mushroom
  mushroomBoost: 6,    // extra forward speed from it too
  mushroomRadius: 2.8, // metres from the middle: the cap (2 m) plus half a kart
  windmillSpin: 0.9,   // radians per second
};

// what can cross the road: how big it is to bump into, how fast it walks (metres a second) and how to draw it
const KINDS = {
  cow: { radius: 1.3, speed: 1.6, draw: cow },
  sheep: { radius: 0.9, speed: 2.2, draw: sheep },
  bus: { radius: 2.4, speed: 5, draw: bus, long: true },
  tumbleweed: { radius: 0.9, speed: 6, draw: tumbleweed, rolls: true },
  boulder: { radius: 1.6, speed: 4, draw: boulder, rolls: true },
  crab: { radius: 0.8, speed: 2.4, draw: crab },
};

const v = (x, y, z) => new THREE.Vector3(x, y, z);
function block(b, x0, x1, y0, y1, z0, z1, color) {
  b.box([v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1)], [v(x0, y1, z0), v(x1, y1, z0), v(x1, y1, z1), v(x0, y1, z1)], color);
}
// all of these face +Z and stand on y = 0
export function cow(b) {
  block(b, -0.55, 0.55, 0.7, 1.5, -1.1, 0.9, '#f7efdf');      // body
  block(b, -0.56, 0.1, 0.9, 1.51, -0.6, 0.2, '#2f2836');      // a black patch
  block(b, 0.2, 0.57, 0.8, 1.3, 0.3, 0.8, '#2f2836');
  block(b, -0.4, 0.4, 1.1, 1.75, 0.9, 1.6, '#f7efdf');        // head
  block(b, -0.38, 0.38, 1.1, 1.35, 1.6, 1.75, '#e5959e');     // pink nose
  block(b, -0.6, -0.4, 1.6, 1.75, 1.1, 1.25, '#e8d8b8');      // horns
  block(b, 0.4, 0.6, 1.6, 1.75, 1.1, 1.25, '#e8d8b8');
  block(b, -0.25, -0.1, 1.45, 1.6, 1.6, 1.62, '#2f2836');     // eyes
  block(b, 0.1, 0.25, 1.45, 1.6, 1.6, 1.62, '#2f2836');
  for (const [x, z] of [[-0.4, -0.9], [0.4, -0.9], [-0.4, 0.7], [0.4, 0.7]]) block(b, x - 0.13, x + 0.13, 0, 0.75, z - 0.13, z + 0.13, '#e8dcc6');
}
export function sheep(b) {
  block(b, -0.5, 0.5, 0.45, 1.2, -0.7, 0.6, '#fbf6ec');
  block(b, -0.25, 0.25, 0.75, 1.2, 0.6, 1.0, '#2f2836');
  block(b, -0.18, -0.06, 0.98, 1.06, 1.0, 1.02, '#fbf6ec');
  block(b, 0.06, 0.18, 0.98, 1.06, 1.0, 1.02, '#fbf6ec');
  for (const [x, z] of [[-0.3, -0.5], [0.3, -0.5], [-0.3, 0.4], [0.3, 0.4]]) block(b, x - 0.08, x + 0.08, 0, 0.5, z - 0.08, z + 0.08, '#2f2836');
}
function bus(b) {
  block(b, -1.25, 1.25, 0.5, 3.1, -3.6, 3.6, '#e8bd66');      // a long yellow bus
  block(b, -1.27, 1.27, 1.7, 2.5, -3.3, 3.0, '#7fb2cc');      // windows all along
  block(b, -1.1, 1.1, 1.6, 2.6, 3.6, 3.62, '#7fb2cc');        // windscreen
  block(b, -1.27, 1.27, 0.5, 0.9, -3.62, 3.62, '#d66a60');    // red stripe
  block(b, -1.0, 1.0, 3.1, 3.3, -3.0, 3.0, '#f7efdf');        // roof
  for (const [x, z] of [[-1.1, -2.4], [1.1, -2.4], [-1.1, 2.4], [1.1, 2.4]]) block(b, x - 0.25, x + 0.25, 0, 0.9, z - 0.45, z + 0.45, '#2f2836');
}
function tumbleweed(b) {
  const colors = ['#b08f63', '#c9a878', '#8f7250'];
  for (let k = 0; k < 9; k++) { // a tangle of twigs
    const a = k * 2.4, t = k * 1.3, r = 0.75;
    const dir = v(Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)).multiplyScalar(r);
    const side = v(0, 1, 0).cross(dir).normalize().multiplyScalar(0.09);
    if (side.lengthSq() < 1e-4) side.set(0.09, 0, 0);
    const up = dir.clone().cross(side).normalize().multiplyScalar(0.09);
    const c = v(0, 0.85, 0);
    const ends = [c.clone().sub(dir), c.clone().add(dir)];
    b.box([0, 1, 2, 3].map((i) => ends[0].clone().addScaledVector(side, i < 2 ? -1 : 1).addScaledVector(up, i % 3 ? 1 : -1)),
      [0, 1, 2, 3].map((i) => ends[1].clone().addScaledVector(side, i < 2 ? -1 : 1).addScaledVector(up, i % 3 ? 1 : -1)), colors[k % 3]);
  }
}
function boulder(b) {
  const g = new THREE.IcosahedronGeometry(1.5, 0).toNonIndexed(), p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const color = ['#b8935c', '#a6834f', '#c9a36b'][(i / 3) % 3];
    b.tri(v(p.getX(i), p.getY(i) + 1.5, p.getZ(i)), v(p.getX(i + 1), p.getY(i + 1) + 1.5, p.getZ(i + 1)), v(p.getX(i + 2), p.getY(i + 2) + 1.5, p.getZ(i + 2)), color);
  }
}
function crab(b) {
  block(b, -0.6, 0.6, 0.25, 0.65, -0.4, 0.4, '#e2654f');
  block(b, -0.3, -0.15, 0.65, 0.95, 0.2, 0.3, '#f7efdf');
  block(b, 0.15, 0.3, 0.65, 0.95, 0.2, 0.3, '#f7efdf');
  block(b, -1.0, -0.6, 0.4, 0.7, 0.1, 0.6, '#e2654f');        // claws
  block(b, 0.6, 1.0, 0.4, 0.7, 0.1, 0.6, '#e2654f');
  for (const x of [-0.7, -0.5, 0.5, 0.7]) block(b, x - 0.05, x + 0.05, 0, 0.3, -0.3, 0.2, '#c24f3c');
}

export function buildGimmicks(track) {
  const { plan, main } = track;
  let clock = 0;
  track.animations.push((time) => { clock = time; });

  // ---- things crossing the road
  const crossers = [];
  for (const spot of plan.crossers ?? []) {
    const kind = KINDS[spot.kind];
    const s = track.along(spot), count = spot.count ?? 1, gap = spot.gap ?? kind.radius * 3;
    for (let k = 0; k < count; k++) {
      crossers.push({ kind, s: s + (k - (count - 1) / 2) * gap, speed: (spot.speed ?? 1) * kind.speed, phase: k * 2.1 + crossers.length * 0.7, at: new THREE.Vector3(), turn: 0, roll: 0 });
    }
  }
  const byKind = new Map();
  for (const c of crossers) { if (!byKind.has(c.kind)) byKind.set(c.kind, []); byKind.get(c.kind).push(c); }
  for (const [kind, list] of byKind) {
    const b = new Builder();
    kind.draw(b);
    const crowd = new THREE.InstancedMesh(b.mesh(COLORED).geometry, COLORED, list.length);
    crowd.castShadow = true;
    crowd.frustumCulled = false;
    track.group.add(crowd);
    const dummy = new THREE.Object3D();
    const place = (time) => {
      list.forEach((c, i) => {
        const here = main.sample(c.s), reach = main.half + 5; // out past the edge, so they leave the road for a bit
        // walk across, wait a moment at the side, walk back
        const t = (time * c.speed / reach / 2 + c.phase) % 2, across = THREE.MathUtils.clamp(t < 1 ? t * 1.6 - 0.3 : (2 - t) * 1.6 - 0.3, 0, 1);
        const d = (across * 2 - 1) * reach;
        main.point(c.s, d, 0, c.at);
        c.at.y = track.groundY === undefined ? c.at.y : c.at.y;
        const walking = across > 0 && across < 1;
        c.turn = kind.long ? here.heading + Math.PI / 2 : here.heading + (t < 1 ? Math.PI / 2 : -Math.PI / 2);
        if (kind.rolls && walking) c.roll += 0.12 * (t < 1 ? 1 : -1);
        dummy.position.copy(c.at);
        dummy.rotation.set(kind.rolls ? c.roll : 0, c.turn, walking && !kind.rolls ? Math.sin(time * 8 + c.phase) * 0.06 : 0, 'YXZ');
        if (kind.rolls) dummy.position.y += Math.abs(Math.sin(c.roll * 2)) * 0.25;
        dummy.updateMatrix();
        crowd.setMatrixAt(i, dummy.matrix);
      });
      crowd.instanceMatrix.needsUpdate = true;
    };
    track.animations.push((time) => place(time));
    place(0);
  }
  if (crossers.length) {
    track.crossers = crossers;
    (track.walkers ??= []).push(...crossers.map((c) => ({ s: c.s, at: c.at, radius: c.kind.radius + (c.kind.long ? 3 : 0) }))); // bots steer round these
    track.forces.push((car) => {
      for (const c of crossers) {
        const r = c.kind.radius + 0.7;
        let dx = car.position.x - c.at.x, dz = car.position.z - c.at.z;
        if (Math.abs(car.position.y - c.at.y) > 3) continue;
        if (c.kind.long) { // a bus is a long box along its own direction
          const sin = Math.sin(c.turn), cos = Math.cos(c.turn);
          const along = dx * sin + dz * cos, aside = dx * cos - dz * sin;
          const clampAlong = THREE.MathUtils.clamp(along, -3.2, 3.2);
          dx -= clampAlong * sin;
          dz -= clampAlong * cos;
          if (Math.abs(aside) > r + 0.2 || Math.abs(along) > 3.2 + r) continue;
        }
        const d = Math.hypot(dx, dz);
        if (d > r) continue;
        const push = (r - d) / Math.max(d, 0.01);
        car.position.x += dx * push;
        car.position.z += dz * push;
        if (car.bonked > clock) continue;
        car.bonked = clock + 0.6;
        car.velocity.multiplyScalar(1 - GIMMICKS.crossKnock);
        car.events.push({ type: 'hit', power: 6 });
      }
    });
  }

  // ---- windmills: a stone tower with four sails that turn; the sails knock you if they reach the road
  for (const { at, height = 14, turn = 0 } of plan.windmills ?? []) {
    const s = main.nearest(new THREE.Vector3(-at[0], 0, at[1]));
    const here = main.sample(s);
    const x = -at[0], z = at[1], y = track.groundHeight(x, z);
    const b = new Builder();
    const r0 = 3.2, r1 = 2.2, sides = 8;
    for (let k = 0; k < sides; k++) {
      const a0 = k / sides * Math.PI * 2, a1 = (k + 1) / sides * Math.PI * 2;
      const p = (r, a, yy) => v(x + Math.sin(a) * r, yy, z + Math.cos(a) * r);
      b.quad(p(r0, a0, y - 0.5), p(r0, a1, y - 0.5), p(r1, a1, y + height), p(r1, a0, y + height), k % 2 ? '#f3e6cc' : '#e8dcc6', v(Math.sin(a0 + 0.4), 0, Math.cos(a0 + 0.4)));
      b.tri(v(x, y + height + 3, z), p(r1 + 0.4, a0, y + height), p(r1 + 0.4, a1, y + height), '#d66a60');
    }
    block(b, x - 0.7, x + 0.7, y, y + 2.2, z + r0 - 0.3, z + r0 + 0.05, '#7d6455'); // a door, facing +Z on the map
    track.group.add(b.mesh(COLORED));
    track.addPost(x, z, r0, y + height);
    // the sails face the road
    const toRoad = Math.atan2(here.x - x, here.z - z);
    const hub = new THREE.Group();
    hub.position.set(x + Math.sin(toRoad) * (r1 + 0.6), y + height - 1, z + Math.cos(toRoad) * (r1 + 0.6));
    hub.rotation.y = toRoad + turn;
    const sails = new THREE.Group();
    const sb = new Builder();
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, dir = v(Math.cos(a), Math.sin(a), 0), side = v(-Math.sin(a), Math.cos(a), 0);
      const p = (along, across) => dir.clone().multiplyScalar(along).addScaledVector(side, across);
      sb.quad(p(1, -0.15), p(height * 0.62, -0.15), p(height * 0.62, 0.15), p(1, 0.15), '#8f6748', v(0, 0, 1));
      sb.quad(p(2, 0.2), p(height * 0.6, 0.2), p(height * 0.6, 1.8), p(2, 1.8), k % 2 ? '#fff8ee' : '#f3e6cc', v(0, 0, 1));
      sb.quad(p(2, 0.2), p(height * 0.6, 0.2), p(height * 0.6, 1.8), p(2, 1.8), '#e8dcc6', v(0, 0, -1));
    }
    block(sb, -0.6, 0.6, -0.6, 0.6, -0.4, 0.6, '#7d6455');
    const sailMesh = sb.mesh(COLORED);
    sailMesh.castShadow = true;
    sails.add(sailMesh);
    hub.add(sails);
    track.group.add(hub);
    track.animations.push((time) => { sails.rotation.z = time * GIMMICKS.windmillSpin; });
  }

  // ---- bouncy mushrooms on the road
  const mushrooms = (plan.mushrooms ?? []).map((m) => {
    const s = track.along(m), p = main.point(s, m.side ?? 0, 0);
    const b = new Builder();
    const cap = ['#e2435a', '#f7efdf'];
    for (let k = 0; k < 10; k++) {
      const a0 = k / 10 * Math.PI * 2, a1 = (k + 1) / 10 * Math.PI * 2;
      const q = (r, a, yy) => v(p.x + Math.sin(a) * r, p.y + yy, p.z + Math.cos(a) * r);
      b.quad(q(0.55, a0, 0), q(0.55, a1, 0), q(0.5, a1, 0.35), q(0.5, a0, 0.35), '#f7efdf', v(Math.sin(a0), 0, Math.cos(a0)));
      b.quad(q(2, a0, 0.3), q(2, a1, 0.3), q(1.3, a1, 0.75), q(1.3, a0, 0.75), cap[0], v(Math.sin(a0), 1, Math.cos(a0)));
      b.tri(v(p.x, p.y + 0.85, p.z), q(1.3, a0, 0.75), q(1.3, a1, 0.75), k % 3 ? cap[0] : cap[1]);
    }
    const mesh = b.mesh(COLORED);
    mesh.castShadow = true;
    track.group.add(mesh);
    return { p, mesh, squash: 0 };
  });
  if (mushrooms.length) {
    track.mushrooms = mushrooms;
    track.forces.push((car) => {
      if (!car.grounded) return;
      for (const m of mushrooms) {
        const dx = car.position.x - m.p.x, dz = car.position.z - m.p.z;
        if (dx * dx + dz * dz > GIMMICKS.mushroomRadius ** 2 || Math.abs(car.position.y - m.p.y) > 1.5) continue;
        car.position.y += 0.5;
        car.velocity.y = GIMMICKS.mushroomLift;
        car.grounded = false;
        car.boost(GIMMICKS.mushroomBoost, 0.5);
        car.events.push({ type: 'boost', power: GIMMICKS.mushroomBoost });
        m.squash = 1;
      }
    });
    track.animations.push((time, dt) => {
      for (const m of mushrooms) {
        m.squash = Math.max(0, m.squash - dt * 3);
        const k = 1 - Math.sin(m.squash * Math.PI) * 0.35;
        m.mesh.scale.y = k;
        m.mesh.position.y = m.p.y * (1 - k);
      }
    });
  }
}
