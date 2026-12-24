import * as THREE from 'three';
import { Builder, COLORED } from '../builder.js?v=20261229-worldwide';
import { boxAt, palm, prism } from './desert.js?v=20261229-worldwide';
import { rockStack } from './landscape.js?v=20261229-worldwide';
import * as S from '../shapes.js?v=20261229-worldwide';
import { ANIMALS, herdOn, bumpInto } from './animals.js?v=20261229-worldwide';

// Extra scenery any track can ask for in its plan, so it looks finished:
//   cliffs: { gap, out, height }      rock walls both sides of the road (a canyon)
//   mesas: count                      big flat-topped rocks far off, on the horizon
//   beach: { palms, umbrellas }       palms, sunshades and towels along the shore of its lakes
//   toadstools: count                 giant mushrooms in the woods
//   herd: count                       cows and sheep grazing in the fields
//   islands: count                    rocky islands floating below a sky track, with trees on top
//   kites: count                      little hot air balloons drifting around a sky track
//   balloons: count                   bigger ones, high above the hills
// (landscape.js has more)
export const SCENERY = {
  cliffClear: 7,      // metres of room a cliff leaves to any road
  mesaFrom: 70,       // mesas stand this far from the road at least...
  mesaTo: 150,        // ...and at most
  shoreFrom: 1.5,     // beach things stand on dry ground this close to the water...
  shoreTo: 16,        // ...and no further
  balloonDrift: 0.25, // how fast the little balloons bob up and down
};

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const PALM_LOOK = { trunk: ['#a7804f', '#8f6b40'], frond: ['#6aa84f', '#558f3e'] };

// a plump stalk with a frill, gills underneath and a round spotted cap
export function toadstool(build, x, y, z, big, cap, dots, turn = 0) {
  const at = v(x, y, z), size = (list) => list.map(([r, h]) => [r * big, h * big]), dark = new THREE.Color(cap).multiplyScalar(0.8);
  S.lathe(build, size([[0.5, -0.3], [0.56, 0.2], [0.42, 0.8], [0.36, 1.5], [0.42, 2.15]]), (i, j) => (j % 2 ? '#f6ebd4' : '#ecdfc4'), { sides: 10, at });
  S.lathe(build, size([[0.38, 1.52], [0.68, 1.3], [0.66, 1.22], [0.38, 1.34]]), '#fff7e6', { sides: 10, at });
  S.lathe(build, size([[0.38, 2.2], [1.0, 1.98], [1.52, 1.92]]), (i, j) => (j % 2 ? '#f0d9b5' : '#dfc39a'), { sides: 16, at });
  S.lathe(build, size([[1.52, 1.9], [1.68, 2.02], [1.62, 2.24], [1.34, 2.62], [0.86, 2.92], [0.36, 3.06], [0.05, 3.1]]), (i, j) => (i < 1 ? dark : cap), { sides: 16, at, turn });
  const top = [[1.62, 2.24], [1.34, 2.62], [0.86, 2.92], [0.36, 3.06]];
  for (const [a, k, r] of [[0.2, 0.4, 0.2], [1.5, 0.7, 0.24], [2.7, 0.3, 0.17], [3.7, 0.8, 0.22], [5.1, 0.5, 0.25], [0.9, 1.6, 0.2], [3.0, 1.7, 0.23], [4.7, 1.8, 0.18], [2.0, 2.7, 0.2]]) {
    const n = Math.floor(k), u = k - n, out = top[n][0] + (top[n + 1][0] - top[n][0]) * u, h = top[n][1] + (top[n + 1][1] - top[n][1]) * u;
    S.ball(build, v(x + Math.sin(a + turn) * out * big, y + h * big, z + Math.cos(a + turn) * out * big), [r * big, r * 0.55 * big, r * big], dots, { sides: 7, rings: 3 });
  }
}

export function buildScenery(track) {
  const { plan, random, look } = track;
  const want = plan.scenery ?? {};
  if (!Object.keys(want).length) return;
  const build = new Builder(), solid = new Builder();
  const { x0, z0, size, nx, nz } = track.ground;
  const anywhere = () => [x0 + random() * nx * size, z0 + random() * nz * size];
  const offRoad = (x, z) => track.roadEdge(x, z).off;
  const ground = (x, z) => track.groundHeight(x, z);
  const free = (x, z, room) => !track.nearAnyRoad(x, z, room) && !Object.values(track.spots).some((list) => list.some((p) => Math.hypot(p.x - x, p.z - z) < 2.5));
  const stone = look.stone ?? ['#c9a36b', '#b8935c', '#a6834f'];

  // ---- canyon walls: stacks of layered rock both sides of the road
  if (want.cliffs) {
    const { gap = 7, out = 12, height = [9, 18] } = want.cliffs;
    const main = track.main;
    for (let s = 0; s < main.length; s += gap) {
      const here = main.sample(s);
      if (here.deck || here.bridge || here.gap) continue;
      for (const side of [-1, 1]) {
        const d = side * (main.edge + out + random() * 5), p = main.point(s, d);
        if (!free(p.x, p.z, SCENERY.cliffClear) || (track.hazard?.(p))) continue;
        const y = ground(p.x, p.z) - 1, tall = THREE.MathUtils.lerp(height[0], height[1], random()), w = 5 + random() * 4;
        rockStack(solid, p.x, y, p.z, w * 1.15, w * (0.95 + random() * 0.5), tall + 1, here.heading + (random() - 0.5) * 0.4, stone, random);
        const h = y + tall + 1;
        track.addPost(p.x, p.z, w * 0.45, h);
      }
    }
  }

  // ---- mesas on the horizon
  for (let placed = 0, tries = 0; placed < (want.mesas ?? 0) && tries < 3000; tries++) {
    const [x, z] = anywhere(), off = offRoad(x, z);
    if (off < SCENERY.mesaFrom || off > SCENERY.mesaTo) continue;
    const y = ground(x, z) - 2, w = 14 + random() * 22, d = w * (0.6 + random() * 0.6), tall = 14 + random() * 22, turn = random() * 3;
    rockStack(build, x, y, z, w * 1.25, d * 1.25, tall, turn, stone, random, 11, 0.022);
    placed++;
  }

  // ---- the beach: palms, sunshades and towels round the lakes
  if (want.beach) {
    const { palms = 20, umbrellas = 12 } = want.beach;
    const shore = (x, z) => {
      const y = ground(x, z);
      if (y < track.water + 0.4) return false;
      for (let r = SCENERY.shoreFrom; r <= SCENERY.shoreTo; r += 2.5) {
        for (let a = 0; a < 6; a++) if (ground(x + Math.sin(a) * r, z + Math.cos(a) * r) < track.water) return true;
      }
      return false;
    };
    const stripes = [['#d66a60', '#f7efdf'], ['#58aea6', '#f7efdf'], ['#e8bd66', '#f7efdf'], ['#8573a8', '#f7efdf']];
    for (let placed = 0, tries = 0; placed < palms + umbrellas && tries < 8000; tries++) {
      const [x, z] = anywhere();
      if (!shore(x, z) || !free(x, z, 3) || offRoad(x, z) > 60) continue;
      const y = ground(x, z);
      if (placed < palms) {
        palm(build, x, y - 0.2, z, 5 + random() * 3, 1 + random() * 2.5, random, PALM_LOOK);
        track.addPost(x, z, 0.35, y + 6);
      } else { // a sunshade with a towel under it
        const colors = stripes[Math.floor(random() * stripes.length)], tilt = (random() - 0.5) * 0.3;
        prism(build, x, y - 0.2, z, 0.05, y + 2.4, 0.05, 4, '#f7efdf');
        for (let k = 0; k < 8; k++) {
          const a0 = k / 8 * Math.PI * 2, a1 = (k + 1) / 8 * Math.PI * 2;
          build.tri(v(x, y + 2.7, z), v(x + Math.sin(a0) * 1.6, y + 2.1 + Math.sin(a0) * tilt, z + Math.cos(a0) * 1.6),
            v(x + Math.sin(a1) * 1.6, y + 2.1 + Math.sin(a1) * tilt, z + Math.cos(a1) * 1.6), colors[k % 2]);
        }
        boxAt(build, x + 1.1, y - 0.05, z + 0.4, 0.9, 0.1, 1.8, colors[0], random() * 3);
        track.addPost(x, z, 0.1, y + 2.6);
      }
      placed++;
    }
  }

  // ---- giant toadstools in the woods
  const caps = [['#e2435a', '#f7efdf'], ['#8a6fb5', '#e8dcf7'], ['#58aea6', '#f7efdf'], ['#e8bd66', '#fff3d6']];
  for (let placed = 0, tries = 0; placed < (want.toadstools ?? 0) && tries < 4000; tries++) {
    const [x, z] = anywhere(), off = offRoad(x, z), big = 1.5 + random() * 3;
    if (off < 6 + big * 2.5 || off > 55 || !free(x, z, 6 + big * 2.5)) continue; // the bigger, the further back: caps never hang over the road
    const y = ground(x, z), [cap, dots] = caps[Math.floor(random() * caps.length)];
    toadstool(build, x, y, z, big, cap, dots, random() * 6.3);
    if (off < 30) track.addPost(x, z, 0.45 * big, y + 2 * big);
    placed++;
  }

  // ---- cows and sheep grazing in the fields, nodding their heads now and then
  if (want.herd) {
    const animals = [];
    for (let tries = 0; animals.length < want.herd && tries < 3000; tries++) {
      const [x, z] = anywhere(), off = offRoad(x, z);
      if (off < 8 || off > 45 || !free(x, z, 8) || ground(x, z) < track.water + 0.5) continue;
      animals.push({ x, z, y: ground(x, z), turn: random() * 6.3, kind: random() < 0.55 ? 'cow' : 'sheep', phase: random() * 9 });
    }
    for (const kind of ['cow', 'sheep']) {
      const list = animals.filter((a) => a.kind === kind);
      if (!list.length) continue;
      const { herd, first } = herdOn(track, kind, list.length), size = ANIMALS[kind];
      for (const a of list) { // the slope it stands on
        const sin = Math.sin(a.turn), cos = Math.cos(a.turn), front = ground(a.x + sin * 0.6, a.z + cos * 0.6), back = ground(a.x - sin * 0.6, a.z - cos * 0.6);
        a.pitch = THREE.MathUtils.clamp(-Math.atan2(front - back, 1.2), -0.3, 0.3); a.at = v(a.x, (front + back) / 2, a.z);
      }
      const place = (time) => {
        list.forEach((a, i) => { // eats for a while, then looks up and about
          const mood = Math.sin(time * 0.21 + a.phase) + 0.35 * Math.sin(time * 0.53 + a.phase * 2), eat = THREE.MathUtils.smoothstep(mood, -0.35, 0.15);
          herd.pose(first + i, a.at, a.turn, { going: 0, graze: eat, look: Math.sin(time * 0.37 + a.phase) * 0.6, pitch: a.pitch, time: time + a.phase });
        });
        herd.done();
      };
      place(0);
      let turn = 0;
      track.animations.push((time) => { if (!track.lean || turn++ % 3 === 0) place(time); }); // light graphics: grazing is slow enough for every third picture
      track.forces.push((car) => { for (const a of list) if (bumpInto(car, a.x, a.at.y, a.z, a.turn, size, 0.3, false)) return; }); // as big as it looks, whichever way it stands
    }
  }

  // ---- sky tracks: rocky islands floating far below the road, and little balloons drifting about
  if (want.islands) {
    const roads = track.ribbons.flatMap((r) => r.samples);
    const low = Math.min(...roads.map((p) => p.y));
    for (let placed = 0, tries = 0; placed < want.islands && tries < 2000; tries++) {
      const x = x0 + nx * size / 2 + (random() - 0.5) * (nx * size + 160), z = z0 + nz * size / 2 + (random() - 0.5) * (nz * size + 160);
      const y = low - 12 - random() * 30, r = 6 + random() * 10;
      if (roads.some((p) => Math.hypot(p.x - x, p.z - z) < r + 14)) continue;
      prism(build, x, y - r * 1.4, z, 0.2, y, r, 7, stone[1], look.grass?.[0] ?? '#9cc088'); // an upside-down cone of rock, grass on top
      prism(build, x, y - r * 0.6, z, r * 0.55, y - 0.01, r, 7, stone[0], look.grass?.[0] ?? '#9cc088');
      for (let k = 0; k < 3; k++) { // a few round trees
        const a = random() * 6.3, d = random() * r * 0.6, tx = x + Math.sin(a) * d, tz = z + Math.cos(a) * d;
        prism(build, tx, y, tz, 0.3, y + 2.2, 0.25, 5, '#8f6748');
        prism(build, tx, y + 1.8, tz, 1.6, y + 4.6, 0.3, 6, '#7aa26b');
      }
      placed++;
    }
  }
  const flying = want.kites ?? want.balloons;
  if (flying) {
    const group = new THREE.Group(), kites = [];
    const colors = look.balloon ?? ['#e5959e', '#f7efdf', '#7fb2cc', '#e8bd66'];
    for (let k = 0; k < flying; k++) {
      const b = new Builder();
      for (let g = 0; g < 8; g++) {
        for (let r = 0; r < 4; r++) {
          const a0 = g / 8 * Math.PI * 2, a1 = (g + 1) / 8 * Math.PI * 2, t0 = r / 4, t1 = (r + 1) / 4;
          const radius = (t) => Math.sin(Math.PI * (0.15 + t * 0.85)) * 3;
          const p = (a, t) => v(Math.sin(a) * radius(t), t * 6, Math.cos(a) * radius(t));
          b.quad(p(a0, t0), p(a1, t0), p(a1, t1), p(a0, t1), colors[(g + k) % colors.length], v(Math.sin(a0), 0, Math.cos(a0)));
        }
      }
      const basket = [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]];
      b.box(basket.map(([x, z]) => v(x, -2.4, z)), basket.map(([x, z]) => v(x, -1.5, z)), '#a8764f');
      const mesh = b.mesh(COLORED);
      const x = x0 + random() * nx * size, z = z0 + random() * nz * size;
      const roads = track.ribbons.flatMap((r) => r.samples), near = roads.reduce((m, p) => Math.min(m, Math.hypot(p.x - x, p.z - z)), Infinity);
      if (near < 25) continue;
      mesh.position.set(x, want.kites ? 8 + random() * 40 : ground(x, z) + 26 + random() * 26, z);
      if (!want.kites) mesh.scale.setScalar(2);
      kites.push({ mesh, y: mesh.position.y, phase: random() * 9 });
      group.add(mesh);
    }
    track.group.add(group);
    track.animations.push((time) => { for (const k of kites) { k.mesh.position.y = k.y + Math.sin(time * SCENERY.balloonDrift + k.phase) * 3; k.mesh.rotation.y = time * 0.1 + k.phase; } });
  }

  for (const [b, isSolid] of [[build, false], [solid, true]]) {
    if (!b.positions.length) continue;
    const mesh = b.mesh(COLORED);
    mesh.castShadow = true;
    track.group.add(mesh);
    if (isSolid) track.solids.push(mesh); // the camera doesn't go through canyon walls
  }
}
