import * as THREE from 'three';
import { Builder, COLORED } from '../builder.js?v=20261229-worldwide';
import * as S from '../shapes.js?v=20261229-worldwide';
import { ANIMALS, herdOn, Crabs, crabSize, bumpInto, hitBox } from './animals.js?v=20261229-worldwide';

// Moving things and toys that any track can ask for, whatever its theme:
//   crossers:  [{ kind, at: [right, up] | point, count, speed, gap }]  animals going back and forth across the road
//   buses:     { count, speed, from }                                 school buses doing their round in the left lane, the right one stays free
//   windmills: [{ at: [right, up], height, blades: true }]            big turning windmills beside (or over) the road
//   mushrooms: [{ at | point, offset, side }]                         squashy mushrooms on the road that shoot you forward
export const GIMMICKS = {
  crossKnock: 0.25,    // share of speed lost when you hit something crossing
  rollWait: 1.7,       // how long rolling things take over a round: 1 is hardly any wait at the side, more leaves the road free for longer
  mushroomBoost: 13,   // extra forward speed from a mushroom: more than a boost pad gives
  mushroomTime: 1.2,   // seconds it lasts
  mushroomRadius: 2.8, // metres from the middle: the cap (2 m) plus half a kart
  busSpeed: 8,         // metres a second, a good quarter of what you do
  busKnock: 0.25,      // share of speed lost against a bus
  busLane: 2.6,        // metres from its middle to the edge of the road
  windmillSpin: 0.9,   // radians per second
};

// what can cross the road: how big it is to bump into, how fast it walks (metres a second) and how to draw it
const KINDS = {
  cow: { radius: 1, speed: 1.9, walks: 'cow', size: ANIMALS.cow, spins: true, rest: 18 },
  sheep: { radius: 0.7, speed: 1.7, walks: 'sheep', size: ANIMALS.sheep, rest: 13 },
  tumbleweed: { radius: 0.9, speed: 6, draw: tumbleweed, rolls: true },
  boulder: { radius: 1.6, speed: 4, draw: boulder, rolls: true },
  crab: { radius: 0.7, speed: 2.6, walks: 'crab', size: crabSize, rest: 8, sideways: true },
};

const v = (x, y, z) => new THREE.Vector3(x, y, z);
function block(b, x0, x1, y0, y1, z0, z1, color) {
  b.box([v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1)], [v(x0, y1, z0), v(x1, y1, z0), v(x1, y1, z1), v(x0, y1, z1)], color);
}
// all of these face +Z and stand on y = 0
// letters of 3 by 5 little squares, for the signs on the bus
const LETTERS = { S: '111100111001111', C: '111100100100111', H: '101101111101101', O: '111101101101111', L: '100100100100111', B: '110101110101110', U: '101101101101111' };
// text on the front (face 1) or back (-1) of something, or along its side ('left', 'right')
function sign(b, text, face, at, size, color) {
  const long = text.length * 4 - 1;
  [...text].forEach((letter, n) => [...(LETTERS[letter] ?? '')].forEach((on, i) => {
    if (on === '0') return;
    const x0 = (n * 4 + i % 3 - long / 2) * size, x1 = x0 + size, y1 = at[1] + (2.5 - Math.floor(i / 3)) * size * 1.2, y0 = y1 - size * 1.2;
    const p = (x, y) => (face === 'left' ? v(at[0], y, at[2] - x) : face === 'right' ? v(at[0], y, at[2] + x) : v(at[0] + x * face, y, at[2]));
    const out = face === 'left' ? v(1, 0, 0) : face === 'right' ? v(-1, 0, 0) : v(0, 0, face);
    S.tri(b, p(x0, y0), p(x1, y0), p(x1, y1), color, out);
    S.tri(b, p(x0, y0), p(x1, y1), p(x0, y1), color, out);
  }));
}
// An old-fashioned school bus with a long nose. Everybody on board is an animal too.
const BUS = { half: 1.25, long: 3.75, lights: [[-0.92, 2.86, -3.42], [0.92, 2.86, -3.42]] };
export function bus(b) {
  const yellow = '#f2b530', deep = '#d9982a', black = '#2b2733', glass = '#5f7f96', chrome = '#b9c0c8', cream = '#fbf3e2', red = '#d8483e', H = BUS.half;
  // ---- body: straight sides, then a roof that curves over
  const profile = [[-H, 0.62], [-H, 2.55], [-H * 0.93, 2.86], [-H * 0.72, 3.06], [-H * 0.36, 3.16], [H * 0.36, 3.16], [H * 0.72, 3.06], [H * 0.93, 2.86], [H, 2.55], [H, 0.62]];
  const ring = (z, k = 1) => profile.map(([x, y]) => v(x * k, 0.62 + (y - 0.62) * (k * 0.5 + 0.5), z));
  S.loft(b, [ring(-3.45, 0.95), ring(-3.32), ring(2.0), ring(2.16, 0.95)], (i, j) => (j >= 2 && j <= 6 ? cream : j === 9 ? black : yellow));
  // ---- nose: bonnet with a rounded top, wings over the wheels, grille and lamps
  const nose = (z, w, top) => [[-w, 0.62], [-w, top - 0.28], [-w * 0.72, top], [w * 0.72, top], [w, top - 0.28], [w, 0.62]].map(([x, y]) => v(x, y, z));
  S.loft(b, [nose(2.1, 0.98, 1.78), nose(3.2, 0.9, 1.66), nose(3.5, 0.84, 1.52)], yellow);
  S.block(b, -0.05, 0.05, 1.6, 1.8, 2.2, 3.3, deep, 0.02);
  S.block(b, -0.56, 0.56, 0.78, 1.38, 3.44, 3.55, chrome, 0.04);
  for (let k = 0; k < 5; k++) S.block(b, -0.48, 0.48, 0.83 + k * 0.105, 0.885 + k * 0.105, 3.54, 3.57, black, 0);
  for (const s of [-1, 1]) {
    S.tube(b, [[s * 1.06, 0.68, 1.98, 0.2], [s * 1.06, 1.12, 2.22, 0.22], [s * 1.06, 1.24, 2.62, 0.22], [s * 1.06, 1.1, 3.05, 0.22], [s * 1.06, 0.72, 3.3, 0.19]], yellow, 8); // wings
    S.ball(b, v(s * 0.7, 1.2, 3.5), [0.17, 0.17, 0.12], cream, { sides: 10, rings: 4 });          // headlamps...
    S.block(b, s * 0.7 - 0.1, s * 0.7 + 0.1, 0.84, 0.95, 3.46, 3.54, '#f08a3c', 0.02);              // ...and indicators
  }
  S.block(b, -1.2, 1.2, 0.42, 0.7, 3.5, 3.7, black, 0.06);                                       // bumpers
  S.block(b, -1.24, 1.24, 0.42, 0.72, -3.66, -3.44, black, 0.06);
  // ---- windscreen in two halves, sign and roof lamps
  for (const s of [-1, 1]) {
    S.block(b, s * 0.54 - 0.47, s * 0.54 + 0.47, 1.84, 2.5, 2.12, 2.19, glass, 0.05);
    S.tube(b, [[s * 0.2, 1.86, 2.2, 0.018], [s * 0.62, 2.18, 2.2, 0.018]], black, 4);              // wipers
  }
  for (const [z, face] of [[2.17, 1], [-3.47, -1]]) {
    S.block(b, -0.68, 0.68, 2.66, 2.98, Math.min(z, z + face * 0.04), Math.max(z, z + face * 0.04), black, 0.02);
    sign(b, 'SCHOOL', face, [0, 2.82, z + face * 0.05], 0.05, yellow);
    for (const s of [-1, 1]) S.ball(b, v(s * 0.92, 2.8, z), [0.13, 0.13, 0.07], '#8c2f2c', { sides: 8, rings: 3 });
  }
  // ---- both sides: rub rails, windows with somebody looking out, lettering
  const fur = ['#c98d5a', '#8b8f9a', '#f0e2cc', '#b5653f', '#6d5a52'];
  for (const s of [-1, 1]) {
    const x = s * H, out = (d0, d1) => [Math.min(x + s * d0, x + s * d1), Math.max(x + s * d0, x + s * d1)];
    for (const y of [0.78, 1.1, 1.62]) S.block(b, ...out(-0.02, 0.035), y, y + 0.075, -3.3, 1.95, black, 0.01);
    S.block(b, ...out(-0.02, 0.012), 1.76, 2.5, -3.2, 1.9, black, 0.01);
    for (let k = 0; k < 6; k++) {
      const z = -3.12 + k * 0.84;
      if (s < 0 && k === 5) continue; // the door is here
      S.block(b, ...out(0, 0.024), 1.82, 2.44, z, z + 0.74, glass, 0.02);
      S.block(b, ...out(0.01, 0.034), 2.12, 2.16, z, z + 0.74, black, 0);
      if ((k + (s > 0 ? 0 : 2)) % 4 !== 3) { // a passenger: head, ears and eyes against the glass
        const c = fur[(k * 2 + (s > 0 ? 0 : 1)) % 5], m = z + 0.37;
        S.ball(b, v(x + s * 0.02, 1.97, m), [0.06, 0.17, 0.19], c, { sides: 8, rings: 4 });
        for (const e of [-1, 1]) {
          S.ball(b, v(x + s * 0.02, 2.13, m + e * 0.13), [0.045, 0.08, 0.06], c, { sides: 5, rings: 3 });
          S.block(b, ...out(0.07, 0.085), 1.98, 2.04, m + e * 0.075 - 0.022, m + e * 0.075 + 0.022, black, 0);
        }
      }
    }
    sign(b, 'SCHOOL', s > 0 ? 'left' : 'right', [x + s * 0.04, 1.4, -1.9], 0.062, black);
    sign(b, 'BUS', s > 0 ? 'left' : 'right', [x + s * 0.04, 1.4, 0.1], 0.062, black);
    S.tube(b, [[s * 1.2, 2.5, 2.05, 0.03], [s * 1.5, 2.45, 2.4, 0.03], [s * 1.52, 2.1, 2.42, 0.03]], black, 5); // mirrors
    S.block(b, s * 1.52 - 0.11, s * 1.52 + 0.11, 1.84, 2.2, 2.38, 2.45, black, 0.03);
    S.block(b, s * 1.02 - 0.12, s * 1.02 + 0.12, 1.02, 1.42, -3.5, -3.42, red, 0.03);              // tail lamps
    S.block(b, s * 1.02 - 0.1, s * 1.02 + 0.1, 0.8, 0.96, -3.5, -3.42, '#f08a3c', 0.02);
    S.tube(b, [[s * 1.27, 0.62, -2.55, 0.1], [s * 1.27, 1.02, -2.36, 0.1], [s * 1.27, 1.16, -1.98, 0.1], [s * 1.27, 1.02, -1.6, 0.1], [s * 1.27, 0.62, -1.42, 0.1]], black, 6); // back arches
    S.wheel(b, s * 1.05, 0.52, -1.98, 0.52, 0.44, { rim: yellow, hub: chrome });
    S.wheel(b, s * 1.05, 0.52, 2.62, 0.52, 0.4, { rim: yellow, hub: chrome });
  }
  S.block(b, -H - 0.05, -H + 0.01, 0.74, 2.48, 1.1, 1.86, black, 0.02);                          // folding door
  for (const z of [1.15, 1.5]) S.block(b, -H - 0.07, -H - 0.04, 0.86, 2.4, z, z + 0.31, glass, 0.02);
  for (let k = 0; k < 8; k++) { // the stop sign that folds out
    const at = (i) => v(H + 0.12, 1.36 + Math.sin((i + 0.5) / 8 * Math.PI * 2) * 0.27, 1.55 + Math.cos((i + 0.5) / 8 * Math.PI * 2) * 0.27);
    S.tri(b, v(H + 0.12, 1.36, 1.55), at(k), at(k + 1), red, v(1, 0, 0));
  }
  S.block(b, H + 0.122, H + 0.13, 1.32, 1.4, 1.38, 1.72, cream, 0);
  // ---- back: emergency door with a window, and hatches on the roof
  S.block(b, -0.45, 0.45, 0.8, 2.56, -3.5, -3.44, deep, 0.03);
  S.block(b, -0.36, 0.36, 1.8, 2.44, -3.53, -3.49, glass, 0.03);
  S.block(b, 0.2, 0.38, 1.4, 1.46, -3.55, -3.49, black, 0.01);
  for (const s of [-1, 1]) S.block(b, s * 0.8 - 0.24, s * 0.8 + 0.24, 1.84, 2.4, -3.48, -3.42, glass, 0.04);
  for (let k = 0; k < 3; k++) S.block(b, -0.42, 0.42, 1.06 + k * 0.2, 1.16 + k * 0.2, -3.525, -3.49, k % 2 ? black : yellow, 0.01);
  for (const z of [-1.9, 0.5]) S.block(b, -0.34, 0.34, 3.13, 3.24, z, z + 0.7, '#e4d9c2', 0.05);
}
// the two lamps on its back that take turns, so you see it coming from far away
function busLamps(b) { for (const [x, y, z] of BUS.lights.slice(0, 1)) S.ball(b, v(x, y - 0.06, z - 0.1), [0.2, 0.2, 0.08], '#ff5a48', { sides: 10, rings: 4 }); }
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
// animals that walk across, stop on the grass to eat, turn round and come back. Where each one is only depends on the clock, so
// everybody in an online race sees the same, and they keep one steady speed on the road so you can tell where they will be
const smooth = (x) => { const t = THREE.MathUtils.clamp(x, 0, 1); return t * t * (3 - 2 * t); };
function walkAcross(track, kind, list) {
  const { herd, first } = kind.walks === 'crab' ? { herd: new Crabs(track, list.length), first: 0 } : herdOn(track, kind.walks, list.length), rest = kind.rest, start = 0.7; // seconds to get going and to stop
  const place = (time) => {
    list.forEach((c, i) => {
      const main = c.on, here = main.sample(c.at0), reach = main.half + 4.5, wide = reach * 2, walk = wide / c.speed + start, half = walk + rest;
      const clock = time + (c.phase % 4) / 4 * half * 2, round = Math.floor(clock / half), t = clock - round * half, there = ((round % 2) + 2) % 2 === 0;
      // metres since it set off: speeds up, walks steadily, slows down
      const far = t >= walk ? wide : t < start ? c.speed * t * t / start / 2 : t > walk - start ? wide - c.speed * (walk - t) ** 2 / start / 2 : c.speed * (t - start / 2);
      const d = there ? far - reach : reach - far, idle = Math.max(0, t - walk), going = Math.min(smooth(t / start), smooth((walk - t) / start));
      main.point(c.at0, d, 0, c.at);
      if (Math.abs(d) > main.edge) c.at.y = Math.max(track.groundHeight(c.at.x, c.at.z), Math.min(c.at.y, track.groundHeight(c.at.x, c.at.z) + 0.3)); // feet on the grass
      const side = there ? 1 : -1, home = here.heading + side * Math.PI / 2, about = kind.sideways ? 0 : smooth((idle - (rest - 2.6)) / 2.4); // turns round on the spot just before it goes back
      c.turn = kind.sideways ? here.heading + Math.PI : home + about * Math.PI;
      const eat = idle > 0 ? smooth((idle - 0.6) / 1.2) * (1 - smooth((idle - (rest - 4)) / 1.2)) : 0;
      herd.pose(first + i, c.at, c.turn, { walked: kind.sideways ? d : (round * wide + far), going, graze: eat, time, look: Math.sin(time * 0.5 + c.phase) * 0.3, shuffle: about > 0 && about < 1 ? about * 2 : 0 });
    });
    herd.done();
  };
  track.physicsAnimations.push(place);
  place(0);
}

export function buildGimmicks(track) {
  const { plan, main } = track, open = (spot) => spot.route === undefined || track.routesOpen; // nothing on a route behind a wall: opponents and the assist would still mind it

  // ---- things crossing the road
  const crossers = [];
  for (const spot of (plan.crossers ?? []).filter(open)) {
    const kind = KINDS[spot.kind];
    // on a route: { route: which one, share: how far along it }
    const on = spot.route === undefined ? main : track.cuts[spot.route], s = on === main ? track.along(spot) : on.length * spot.share, count = spot.count ?? 1, gap = spot.gap ?? kind.radius * 3;
    for (let k = 0; k < count; k++) {
      const at0 = s + (k - (count - 1) / 2) * gap;
      crossers.push({ kind, on, at0, s: on === main ? at0 : track.cutLap(at0, on), speed: (spot.speed ?? 1) * kind.speed, phase: k * 2.1 + crossers.length * 0.7, at: new THREE.Vector3(), turn: 0, roll: 0 });
    }
  }
  const byKind = new Map();
  for (const c of crossers) { if (!byKind.has(c.kind)) byKind.set(c.kind, []); byKind.get(c.kind).push(c); }
  for (const [kind, list] of byKind) {
    if (kind.walks) { walkAcross(track, kind, list); continue; }
    const b = new Builder();
    kind.draw(b);
    const crowd = new THREE.InstancedMesh(b.mesh(COLORED).geometry, COLORED, list.length);
    crowd.castShadow = true;
    crowd.frustumCulled = false;
    track.group.add(crowd);
    const dummy = new THREE.Object3D();
    const place = (time) => {
      list.forEach((c, i) => {
        const main = c.on, here = main.sample(c.at0), reach = main.half + 5; // out past the edge, so they leave the road for a bit
        // walk across, wait a moment at the side, walk back
        const half = GIMMICKS.rollWait, t = ((time * c.speed / reach / 2 + c.phase) % (2 * half) + 2 * half) % (2 * half);
        const across = THREE.MathUtils.clamp((t < half ? t : 2 * half - t) * 1.6 - (half * 1.6 - 1) / 2, 0, 1);
        const d = (across * 2 - 1) * reach;
        main.point(c.at0, d, 0, c.at);
        const walking = across > 0 && across < 1;
        c.turn = here.heading + (t < half ? Math.PI / 2 : -Math.PI / 2);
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
    (track.walkers ??= []).push(...crossers.map((c) => ({ s: c.s, at: c.at, radius: c.kind.radius, on: c.on, at0: c.at0 }))); // bots steer round these
    track.forces.push((car) => {
      for (const c of crossers) {
        const r = c.kind.radius + 0.7;
        const dx = car.position.x - c.at.x, dz = car.position.z - c.at.z;
        if (Math.abs(car.position.y - c.at.y) > 3) continue;
        if (c.kind.size) { bumpInto(car, c.at.x, c.at.y, c.at.z, c.turn, c.kind.size, GIMMICKS.crossKnock, !!c.kind.spins); continue; } // as big as it looks
        const d = Math.hypot(dx, dz);
        if (d > r) continue;
        car.hitHazard(dx, dz, r, GIMMICKS.crossKnock, !!c.kind.spins);
      }
    });
  }

  // ---- school buses: round and round with the traffic, always on the left
  if (plan.buses) {
    const { count = 3, speed = GIMMICKS.busSpeed, from = 0.2 } = plan.buses, lane = main.half - GIMMICKS.busLane;
    const buses = Array.from({ length: count }, (_, k) => ({ start: (from + k / (count + 0.4)) * main.length, s: 0, at: new THREE.Vector3(), turn: 0, radius: BUS.half + 0.3, past: -6 }));
    const crowds = [bus, busLamps].map((draw) => {
      const b = new Builder();
      draw(b);
      const crowd = new THREE.InstancedMesh(b.mesh(COLORED).geometry, COLORED, count);
      crowd.castShadow = draw === bus;
      crowd.frustumCulled = false;
      track.group.add(crowd);
      return crowd;
    });
    // a soft dark patch, because the sun's own shadows only reach so far (and light graphics have none)
    const patch = new Builder();
    for (const [w, l] of [[1.15, 3.5], [1.45, 3.8]]) patch.quad(v(-w, 0.045, -l), v(-w, 0.045, l), v(w, 0.045, l), v(w, 0.045, -l), '#15131c');
    const under = new THREE.InstancedMesh(patch.mesh(COLORED).geometry, new THREE.MeshBasicMaterial({ color: '#15131c', transparent: true, opacity: 0.32, depthWrite: false }), count);
    under.frustumCulled = false;
    track.group.add(under);
    crowds.push(under);
    const dummy = new THREE.Object3D(), front = new THREE.Vector3(), back = new THREE.Vector3();
    const hop = (s) => { // over the jumps as well, landing softly behind them
      for (const r of track.ramps) {
        const past = track.gap(r.from, s), long = r.to - r.from;
        if (past > 0 && past < long + 6) return past < long ? track.rampLift(r, past / long) : r.height * (1 - ((past - long) / 6) ** 2);
      }
      return 0;
    };
    const place = (time) => {
      buses.forEach((c, i) => {
        c.s = (((c.start + speed * time) % main.length) + main.length) % main.length;
        main.point(c.s + 2.4, lane, hop(c.s + 2.4), front); // both axles stay on the lane, so it bends round corners like a real one
        main.point(c.s - 2.2, lane, hop(c.s - 2.2), back);
        c.at.lerpVectors(back, front, 0.48);
        c.turn = Math.atan2(front.x - back.x, front.z - back.z);
        dummy.position.copy(c.at);
        dummy.rotation.set(-Math.atan2(front.y - back.y, 4.6), c.turn, Math.sin(time * 5 + i * 2) * 0.008, 'YXZ');
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        crowds[0].setMatrixAt(i, dummy.matrix);
        under.setMatrixAt(i, dummy.matrix);
        if (Math.floor(time * 2.6 + i * 0.4) % 2) dummy.scale.x = -1; // left, right, left, right
        dummy.updateMatrix();
        crowds[1].setMatrixAt(i, dummy.matrix);
      });
      for (const crowd of crowds) crowd.instanceMatrix.needsUpdate = true;
    };
    track.physicsAnimations.push(place);
    place(0);
    track.buses = buses;
    (track.walkers ??= []).push(...buses); // bots go round these
    const round = 0.55, reach = round + 0.6, wide = BUS.half - round, long = BUS.long - round; // a box with round corners, just as big as it looks
    track.forces.push((car) => {
      for (const c of buses) {
        const dx = car.position.x - c.at.x, dz = car.position.z - c.at.z;
        if (dx * dx + dz * dz > 30 || Math.abs(car.position.y - c.at.y) > 2.6) continue;
        hitBox(car, dx, dz, c.turn, wide, long, reach, GIMMICKS.busKnock, false, Math.sin(c.turn) * speed, Math.cos(c.turn) * speed);
      }
    });
  }

  // ---- windmills: a stone tower with four sails that turn; the sails knock you if they reach the road
  for (const { at, height = 14, turn = 0 } of plan.windmills ?? []) {
    const s = main.nearest(new THREE.Vector3(-at[0], 0, at[1]));
    const here = main.sample(s);
    const x = -at[0], z = at[1], y = track.groundHeight(x, z);
    const b = new Builder();
    const r0 = 3.2, r1 = 2.2, at0 = v(x, y, z), wide = (h) => r0 + (r1 - r0) * h / height, wood = '#7d5a43', trim = '#fdf5e4';
    S.lathe(b, [[r0 + 0.35, -1.5], [r0 + 0.3, 0.5], [wide(1.1) + 0.12, 1.1]], (i, j) => (j % 3 ? '#a9a39c' : '#948d88'), { sides: 14, at: at0 }); // stone foot
    S.lathe(b, [[wide(1), 1], [wide(4), 4], [wide(7.4), 7.4], [wide(7.6), 7.6], [wide(height), height]], (i, j) => (j % 2 ? '#f6ead2' : '#ece0ca'), { sides: 14, at: at0 });
    S.lathe(b, [[r1 + 0.55, height - 0.15], [r1 + 0.5, height + 0.2], [r1 * 0.82, height + 1.5], [r1 * 0.42, height + 2.6], [0.08, height + 3.2]], (i, j) => (j % 2 ? '#d66a60' : '#c75d54'), { sides: 14, at: at0 }); // the cap
    S.ball(b, v(x, y + height + 3.3, z), 0.2, '#e8bd66', { sides: 8, rings: 4 });
    const deck = height * 0.42; // a balcony all the way round on wooden struts
    S.lathe(b, [[wide(deck), deck - 0.12], [wide(deck) + 1.15, deck - 0.05], [wide(deck) + 1.15, deck + 0.12], [wide(deck), deck + 0.2]], wood, { sides: 14, at: at0 });
    const round = (a, r, h) => [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r];
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2, next = (k + 1) / 14 * Math.PI * 2, r = wide(deck) + 1.05;
      S.tube(b, [[...round(a, r, deck + 0.1), 0.06], [...round(a, r, deck + 0.95), 0.06]], wood, 5);
      S.tube(b, [[...round(a, r, deck + 0.9), 0.06], [...round(next, r, deck + 0.9), 0.06]], '#94705a', 5);
      if (k % 2) S.tube(b, [[...round(a, wide(deck - 1.3), deck - 1.3), 0.08], [...round(a, r - 0.15, deck - 0.05), 0.08]], wood, 5);
    }
    const front = Math.atan2(here.x - x, here.z - z); // the door and the windows look at the road
    const pane = (a, h, w, tall, color, out) => { // a flat box against the round wall
      const r = wide(h + tall / 2) + out, side = v(Math.cos(a), 0, -Math.sin(a)), o = v(Math.sin(a), 0, Math.cos(a)), c = v(x, y + h, z).addScaledVector(o, r), q = (i, d, up) => c.clone().addScaledVector(side, i * w / 2).addScaledVector(o, d).setY(y + h + up);
      b.box([q(-1, -0.6, 0), q(1, -0.6, 0), q(1, 0.06, 0), q(-1, 0.06, 0)], [q(-1, -0.6, tall), q(1, -0.6, tall), q(1, 0.06, tall), q(-1, 0.06, tall)], color);
    };
    pane(front + 0.5, 0.2, 1.9, 2.75, trim, 0.05); pane(front + 0.5, 0.2, 1.45, 2.5, wood, 0.12); pane(front + 0.5, 1.5, 0.5, 0.5, '#ffd98a', 0.17);
    for (const [a, h] of [[front - 0.55, 2.6], [front + 0.35, deck + 2], [front - 0.8, deck + 3.4], [front + Math.PI, 3], [front + 2.2, deck + 2.4]]) { pane(a, h, 1.05, 1.3, trim, 0.05); pane(a, h + 0.14, 0.76, 1.02, '#5d7f96', 0.1); pane(a, h + 0.6, 0.8, 0.09, trim, 0.14); pane(a, h + 0.14, 0.09, 1.02, trim, 0.14); }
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
      const long = height * 0.62, bar = (a0, a1, c0, c1, color, z0 = -0.06, z1 = 0.06) => { const q = (i, j, zz) => p(i, j).setZ(zz); sb.box([q(a0, c0, z0), q(a1, c0, z0), q(a1, c1, z0), q(a0, c1, z0)], [q(a0, c0, z1), q(a1, c0, z1), q(a1, c1, z1), q(a0, c1, z1)], color); };
      bar(0.4, long, -0.14, 0.14, '#8f6748', -0.1, 0.1);                                   // the beam
      for (const c of [0.95, 1.72]) bar(1.9, long, c, c + 0.09, '#a67b58');                 // a frame of laths with cloth stretched behind it
      for (let r = 0; r <= 7; r++) { const o = 1.9 + (long - 1.99) * r / 7; bar(o, o + 0.09, 0.1, 1.8, '#a67b58'); }
      bar(2, long - 0.05, 0.16, 1.7, k % 2 ? '#fff8ee' : '#f1e2c4', -0.035, -0.01);
    }
    block(sb, -0.6, 0.6, -0.6, 0.6, -0.4, 0.6, '#7d6455');
    const sailMesh = sb.mesh(COLORED);
    sailMesh.castShadow = true;
    sails.add(sailMesh);
    hub.add(sails);
    track.group.add(hub);
    track.animations.push((time) => { sails.rotation.z = time * GIMMICKS.windmillSpin; });
  }

  // ---- squashy mushrooms on the road
  const mushrooms = (plan.mushrooms ?? []).filter(open).map((m) => {
    const on = m.route === undefined ? main : track.cuts[m.route], s = on === main ? track.along(m) : on.length * m.share, p = on.point(s, m.side ?? 0, 0);
    const b = new Builder();
    S.lathe(b, [[0.6, 0], [0.52, 0.2], [0.55, 0.42]], '#f7efdf', { sides: 10, at: p });
    S.lathe(b, [[0.5, 0.42], [1.2, 0.3], [1.92, 0.26]], (i, j) => (j % 2 ? '#f0d9b5' : '#dfc39a'), { sides: 16, at: p });
    S.lathe(b, [[1.92, 0.24], [2.02, 0.34], [1.86, 0.52], [1.35, 0.76], [0.7, 0.88], [0.05, 0.92]], (i) => (i < 1 ? '#bd3349' : '#e2435a'), { sides: 16, at: p });
    for (const [a, out, h, r] of [[0.3, 1.6, 0.64, 0.24], [1.6, 1.5, 0.69, 0.3], [2.9, 1.65, 0.62, 0.22], [4.1, 1.5, 0.69, 0.28], [5.3, 1.6, 0.64, 0.25], [0.9, 0.75, 0.87, 0.26], [3.4, 0.7, 0.88, 0.24]]) S.ball(b, v(p.x + Math.sin(a) * out, p.y + h, p.z + Math.cos(a) * out), [r, r * 0.4, r], '#fdf6ea', { sides: 7, rings: 3 });
    const mesh = b.mesh(COLORED);
    mesh.castShadow = true;
    mesh.userData.moves = true; // only when somebody drives over it
    track.group.add(mesh);
    return { p, mesh, squash: 0, on: new WeakSet() };
  });
  if (mushrooms.length) {
    track.mushrooms = mushrooms;
    track.forces.push((car) => {
      if (!car.grounded) return;
      for (const m of mushrooms) {
        const dx = car.position.x - m.p.x, dz = car.position.z - m.p.z;
        if (dx * dx + dz * dz > GIMMICKS.mushroomRadius ** 2 || Math.abs(car.position.y - m.p.y) > 1.5) { m.on.delete(car); continue; }
        m.squash = 1; // flat under your wheels
        if (m.on.has(car)) return; // one boost for driving over it, not one every step
        m.on.add(car);
        car.boost(GIMMICKS.mushroomBoost, GIMMICKS.mushroomTime);
        return;
      }
    });
    track.animations.push((time, dt) => {
      for (const m of mushrooms) {
        m.squash = Math.max(0, m.squash - dt * 3);
        const k = 1 - 0.85 * m.squash + Math.sin(m.squash * Math.PI * 3) * m.squash * 0.2; // springs back with a wobble
        m.mesh.scale.y = k;
        m.mesh.position.y = m.p.y * (1 - k);
      }
    });
  }
}

