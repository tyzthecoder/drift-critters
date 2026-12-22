import * as THREE from 'three';
import { Builder, COLORED } from '../builder.js?v=20261222-maps';
import * as S from '../shapes.js?v=20261222-maps';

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
  cow: { radius: 1.3, speed: 1.6, draw: cow, spins: true },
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
  const white = '#f7efdf', black = '#2f2836', pink = '#e5959e', horn = '#e8d8b8';
  S.ball(b, v(0, 1.12, -0.1), [0.6, 0.48, 1.0], white, { sides: 10, rings: 6 });                // body
  for (const [x, y, z, r] of [[0.42, 1.25, -0.35, 0.36], [-0.35, 1.32, 0.3, 0.3], [0.1, 1.55, -0.7, 0.28]]) // black patches
    S.ball(b, v(x, y, z), [r * (Math.abs(x) > 0.2 ? 0.55 : 1), r * 0.8, r], black, { sides: 7, rings: 3 });
  S.ball(b, v(0, 0.72, -0.55), [0.22, 0.12, 0.2], pink, { sides: 7, rings: 3 });              // udder
  S.tube(b, [[0, 1.3, 0.55, 0.28], [0, 1.42, 0.85, 0.24]], white, 8);                           // neck
  S.block(b, -0.32, 0.32, 1.15, 1.82, 0.75, 1.42, white, 0.12);                                 // head
  S.block(b, -0.3, 0.3, 1.08, 1.4, 1.3, 1.66, pink, 0.1);                                       // muzzle
  for (const x of [-0.12, 0.12]) S.block(b, x - 0.04, x + 0.04, 1.26, 1.32, 1.65, 1.67, '#b86f78', 0.01); // nostrils
  for (const x of [-0.16, 0.16]) {                                                              // eyes
    S.block(b, x - 0.07, x + 0.07, 1.55, 1.69, 1.41, 1.43, white, 0.01);
    S.block(b, x - 0.04, x + 0.04, 1.56, 1.66, 1.42, 1.44, black, 0.01);
  }
  for (const s of [-1, 1]) {
    S.tube(b, [[s * 0.28, 1.76, 1.05, 0.06], [s * 0.45, 1.84, 1.02, 0.05], [s * 0.52, 1.98, 1.0, 0.02]], horn, 5); // horns
    S.ball(b, v(s * 0.42, 1.66, 0.92), [0.16, 0.07, 0.1], white, { sides: 6, rings: 3 });         // ears
  }
  for (const [x, z] of [[-0.34, -0.75], [0.34, -0.75], [-0.34, 0.55], [0.34, 0.55]]) {           // legs and hooves
    S.tube(b, [[x, 0.9, z, 0.15], [x * 1.05, 0.45, z, 0.12], [x * 1.05, 0.12, z, 0.11]], white, 6);
    S.block(b, x - 0.13, x + 0.13, 0, 0.14, z - 0.13, z + 0.13, black, 0.03);
  }
  S.tube(b, [[0, 1.4, -1.08, 0.05], [0, 1.15, -1.2, 0.04], [0, 0.75, -1.22, 0.03]], white, 5);   // tail with a tuft
  S.ball(b, v(0, 0.66, -1.22), [0.08, 0.13, 0.08], black, { sides: 5, rings: 3 });
  S.lathe(b, [[0.05, 1.18], [0.12, 1.12], [0.12, 1.02], [0.05, 0.98]], '#e8bd66', { sides: 6, at: v(0, 0, 1.0) }); // a little bell
}
export function sheep(b) {
  const wool = ['#fbf6ec', '#efe7d8'], face = '#2f2836';
  for (const [x, y, z, r] of [[0, 0.82, -0.1, 0.5], [0.28, 0.9, 0.25, 0.32], [-0.28, 0.9, 0.25, 0.32], [0.3, 0.88, -0.45, 0.32], [-0.3, 0.88, -0.45, 0.32],
    [0, 1.1, 0.1, 0.34], [0, 1.08, -0.4, 0.32], [0, 0.82, 0.42, 0.3], [0, 0.85, -0.68, 0.26]]) // a cloud of wool
    S.ball(b, v(x, y, z), [r, r * 0.9, r], wool[(x + z > 0) ? 0 : 1], { sides: 8, rings: 4 });
  S.ball(b, v(0, 0.98, 0.72), [0.2, 0.24, 0.22], face, { sides: 8, rings: 4 });                 // face
  S.ball(b, v(0, 1.2, 0.66), [0.2, 0.12, 0.18], wool[0], { sides: 7, rings: 3 });               // a fluffy fringe
  for (const s of [-1, 1]) {
    S.ball(b, v(s * 0.24, 1.06, 0.66), [0.13, 0.05, 0.07], face, { sides: 6, rings: 3 });       // ears
    S.block(b, s * 0.08 - 0.04, s * 0.08 + 0.04, 1.0, 1.08, 0.91, 0.93, '#fbf6ec', 0.01);       // eyes
  }
  for (const [x, z] of [[-0.24, -0.4], [0.24, -0.4], [-0.24, 0.32], [0.24, 0.32]]) S.tube(b, [[x, 0.55, z, 0.07], [x, 0.25, z, 0.065], [x, 0.02, z, 0.07]], face, 5);
}
export function bus(b) {
  const yellow = '#e8bd66', glass = '#7fb2cc', dark = '#2f2836', red = '#d66a60', cream = '#f7efdf';
  S.block(b, -1.25, 1.25, 0.45, 3.05, -3.6, 3.6, yellow, 0.18);                                  // a long yellow bus
  S.block(b, -1.15, 1.15, 3.0, 3.25, -3.3, 3.2, cream, 0.1);                                     // roof
  S.block(b, -1.27, 1.27, 0.5, 0.95, -3.62, 3.62, red, 0.06);                                    // red stripe
  for (let k = 0; k < 6; k++) { const z = -3.0 + k * 1.05; for (const s of [-1, 1]) S.block(b, s * 1.255 - 0.02, s * 1.255 + 0.02, 1.7, 2.6, z, z + 0.85, glass, 0.03); } // windows
  S.block(b, -1.08, 1.08, 1.55, 2.75, 3.59, 3.63, glass, 0.04);                                  // windscreen and back window
  S.block(b, -1.0, 1.0, 1.85, 2.7, -3.63, -3.59, glass, 0.04);
  S.block(b, -0.9, 0.9, 2.8, 3.0, 3.6, 3.64, dark, 0.02);                                         // destination board...
  S.block(b, -0.7, 0.7, 2.84, 2.96, 3.63, 3.65, '#ffe29a', 0.01);
  S.block(b, 1.24, 1.29, 0.9, 2.65, 2.0, 2.9, glass, 0.02);                                        // the door, on the kerb side
  S.block(b, 1.27, 1.3, 0.9, 2.65, 2.43, 2.47, dark, 0.005);
  for (const s of [-1, 1]) {
    S.block(b, s * 0.85 - 0.22, s * 0.85 + 0.22, 0.9, 1.15, 3.6, 3.66, '#fff3d6', 0.04);          // headlights
    S.block(b, s * 0.95 - 0.15, s * 0.95 + 0.15, 0.9, 1.2, -3.66, -3.6, red, 0.04);                 // tail lights
    S.tube(b, [[s * 1.25, 2.4, 3.3, 0.04], [s * 1.5, 2.4, 3.45, 0.04], [s * 1.55, 2.1, 3.45, 0.04]], dark, 4); // mirrors
    S.block(b, s * 1.48, s * 1.62, 1.85, 2.15, 3.4, 3.5, dark, 0.02);
  }
  S.block(b, -1.2, 1.2, 0.35, 0.6, 3.55, 3.75, '#6e7486', 0.06);                                 // bumpers
  S.block(b, -1.2, 1.2, 0.35, 0.6, -3.75, -3.55, '#6e7486', 0.06);
  for (const [x, z] of [[-1.05, -2.3], [1.05, -2.3], [-1.05, 2.3], [1.05, 2.3]]) S.wheel(b, x, 0.55, z, 0.55, 0.45);
}
export function tumbleweed(b) {
  const colors = ['#b08f63', '#c9a878', '#8f7250'], random = S.seededRandom(11);
  for (let k = 0; k < 26; k++) { // curly twigs wound round a ball, like a ball of string
    const n = v(random() - 0.5, random() - 0.5, random() - 0.5).normalize();     // the axis this twig winds about
    const e1 = v(n.y, -n.x, 0.3).cross(n).normalize(), e2 = n.clone().cross(e1);
    const r = 0.62 + random() * 0.2, from = random() * Math.PI * 2, wobble = (random() - 0.5) * 0.3;
    const points = [];
    for (let i = 0; i <= 5; i++) {
      const a = from + i * 0.5, rr = r * (1 + Math.sin(i * 1.7 + k) * 0.08);
      const p = v(0, 0.85, 0).addScaledVector(e1, Math.cos(a) * rr).addScaledVector(e2, Math.sin(a) * rr).addScaledVector(n, wobble * rr);
      points.push([p.x, p.y, p.z, i === 0 || i === 5 ? 0.025 : 0.04]);
    }
    S.tube(b, points, colors[k % 3], 4);
  }
  S.ball(b, v(0, 0.85, 0), 0.35, '#8f7250', { sides: 6, rings: 3 }); // a dense middle
}
export function boulder(b) {
  const random = S.seededRandom(5);
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, seen = new Map();
  const lump = (x, y, z) => { // the same lump for the same corner, so it stays one closed rock
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, 1 + (random() - 0.5) * 0.28);
    const k = seen.get(key);
    return v(x * 1.6 * k, Math.max(y * 1.35 * k, -1.2) + 1.42, z * 1.5 * k); // flattened underneath so it sits on the road
  };
  const colors = ['#b8935c', '#a6834f', '#c9a36b', '#9a7646'];
  for (let i = 0; i < p.count; i += 3) {
    const [a, c, d] = [0, 1, 2].map((k) => lump(p.getX(i + k), p.getY(i + k), p.getZ(i + k)));
    S.tri(b, a, c, d, colors[(i / 3) % 4], a.clone().add(c).add(d).divideScalar(3).sub(v(0, 1.42, 0)));
  }
  S.ball(b, v(0.9, 2.35, 0.4), [0.35, 0.12, 0.3], '#8fae6a', { sides: 6, rings: 3 }); // a bit of moss
}
export function crab(b) {
  const red = '#e2654f', dark = '#c24f3c', light = '#f2a08a';
  S.ball(b, v(0, 0.45, 0), [0.62, 0.26, 0.42], (i) => (i < 2 ? red : i === 2 ? red : light), { sides: 12, rings: 5 }); // shell, pale belly
  for (const s of [-1, 1]) {
    S.tube(b, [[s * 0.18, 0.6, 0.25, 0.05], [s * 0.22, 0.9, 0.3, 0.04]], dark, 5);                  // eye stalks...
    S.ball(b, v(s * 0.22, 0.95, 0.3), 0.1, '#f7efdf', { sides: 6, rings: 3 });                       // ...and eyes
    S.ball(b, v(s * 0.22, 0.97, 0.38), 0.05, '#2f2836', { sides: 5, rings: 3 });
    S.tube(b, [[s * 0.5, 0.45, 0.2, 0.09], [s * 0.82, 0.52, 0.4, 0.08], [s * 0.9, 0.55, 0.62, 0.08]], red, 6); // arms
    S.ball(b, v(s * 0.92, 0.6, 0.78), [0.2, 0.17, 0.22], red, { sides: 8, rings: 4 });               // big claws
    S.tube(b, [[s * 0.86, 0.68, 0.9, 0.06], [s * 0.82, 0.72, 1.08, 0.03]], dark, 5);                // pincers, open
    S.tube(b, [[s * 0.98, 0.55, 0.9, 0.06], [s * 1.0, 0.5, 1.06, 0.03]], dark, 5);
    for (const [z, k] of [[0.12, 0], [-0.08, 1], [-0.26, 2]]) {                                      // three legs a side
      S.tube(b, [[s * 0.5, 0.4, z, 0.05], [s * (0.85 + k * 0.03), 0.48, z - k * 0.05, 0.045], [s * (1.0 + k * 0.04), 0.02, z - k * 0.1, 0.03]], dark, 5);
    }
  }
}

export function buildGimmicks(track) {
  const { plan, main } = track;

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
        const t = ((time * c.speed / reach / 2 + c.phase) % 2 + 2) % 2, across = THREE.MathUtils.clamp(t < 1 ? t * 1.6 - 0.3 : (2 - t) * 1.6 - 0.3, 0, 1);
        const d = (across * 2 - 1) * reach;
        main.point(c.s, d, 0, c.at);
        const walking = across > 0 && across < 1;
        c.turn = kind.long ? here.heading + Math.PI / 2 : here.heading + (t < 1 ? Math.PI / 2 : -Math.PI / 2);
        if (kind.rolls) c.roll = d / Math.max(0.3, kind.radius);
        dummy.position.copy(c.at);
        dummy.rotation.set(kind.rolls ? c.roll : 0, c.turn, walking && !kind.rolls ? Math.sin(time * 8 + c.phase) * 0.06 : 0, 'YXZ');
        if (kind.rolls) dummy.position.y += Math.abs(Math.sin(c.roll * 2)) * 0.25;
        dummy.updateMatrix();
        crowd.setMatrixAt(i, dummy.matrix);
      });
      crowd.instanceMatrix.needsUpdate = true;
    };
    track.physicsAnimations.push(place);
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
        car.hitHazard(dx, dz, r, GIMMICKS.crossKnock, !!c.kind.spins);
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
    mesh.userData.moves = true; // only when somebody bounces on it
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

