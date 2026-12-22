import * as THREE from 'three';
import { Builder, COLORED, onMap } from '../builder.js?v=20261222-maps';
import { LIT } from './landscape.js?v=20261222-maps';

// City Scramble and the other city tracks: blocks of shops and flats, a multi-storey car park,
// a roundabout, billboards and pigeons. All of it is plain coloured boxes in one or two draw calls.
// Numbers you might want to change:
export const CITY = {
  lot: 15,            // metres between building lots on the grid
  setBack: 5,         // metres between a road's edge and the front of a building
  floor: 3.2,         // height of one storey
  tallFar: 40,        // buildings this far from the road can be skyscrapers
  pigeons: 46,
  pigeonFright: 7,    // metres: closer than this and they fly off
};

const { clamp, lerp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const v = (x, y, z) => new THREE.Vector3(x, y, z);

// a box from its middle on the ground, turned by `turn`, as four bottom and four top corners
function corners(x, y0, z, w, d, h, turn) {
  const sin = Math.sin(turn), cos = Math.cos(turn);
  const at = (a, b, y) => v(x + a * cos + b * sin, y, z - a * sin + b * cos);
  const ring = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  return [ring.map(([a, b]) => at(a, b, y0)), ring.map(([a, b]) => at(a, b, y0 + h)), at];
}

// one building: walls, rows of windows, a roof trim and a shop front with an awning on the side facing the road
function building(track, build, look, random, { x, z, y = 0, w, d, h, turn, shop = true, near = true, roof = true }) {
  const [bottom, top, at] = corners(x, y, z, w, d, h, turn);
  const wall = look.buildings[Math.floor(random() * look.buildings.length)];
  build.box(bottom, top, wall);
  const [rb, rt] = corners(x, y + h, z, w + 0.5, d + 0.5, 0.6, turn); // roof edge
  build.box(rb, rt, look.trim[Math.floor(random() * look.trim.length)]);
  const slab = (a, b, y0, ww, dd, hh, color) => { const p = at(a, b, 0); build.box(...corners(p.x, y0, p.z, ww, dd, hh, turn).slice(0, 2), color); }; // a box in the building's own directions
  const pale = new THREE.Color(wall).lerp(new THREE.Color('#ffffff'), look.night ? 0.12 : 0.45), deep = new THREE.Color(wall).multiplyScalar(0.82);
  if (near) { // a band above the ground floor, one near the top and corner stones
    slab(0, 0, y + CITY.floor - 0.12, w + 0.24, d + 0.24, 0.26, pale);
    if (h > CITY.floor * 3) slab(0, 0, y + h - 0.75, w + 0.3, d + 0.3, 0.3, pale);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) slab(a * w / 2, b * d / 2, y, 0.55, 0.55, h, deep);
  }
  if (roof) { // what's on the roof: a flat top, tanks, a stair hut, a mast
    slab(0, 0, y + h + 0.5, w - 0.4, d - 0.4, 0.14, look.night ? '#4a4664' : '#b9b2a8');
    const kind = random();
    if (kind < 0.35) { // a water tank on legs
      const a = (random() - 0.5) * w * 0.4, b = (random() - 0.5) * d * 0.4;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) slab(a + i * 0.8, b + j * 0.8, y + h + 0.6, 0.16, 0.16, 1.5, '#5e5148');
      const c = at(a, b, 0);
      for (let k = 0; k < 9; k++) {
        const p = (r, i, yy) => v(c.x + Math.sin(i / 9 * Math.PI * 2) * r, yy, c.z + Math.cos(i / 9 * Math.PI * 2) * r), top0 = y + h + 2;
        build.quad(p(1.25, k, top0), p(1.25, k + 1, top0), p(1.25, k + 1, top0 + 2), p(1.25, k, top0 + 2), k % 2 ? '#9c7050' : '#8a6146', p(1, k + 0.5, 0).sub(v(c.x, 0, c.z)));
        build.quad(p(1.4, k, top0 + 2), p(1.4, k + 1, top0 + 2), p(0.02, k + 1, top0 + 2.9), p(0.02, k, top0 + 2.9), '#6b5a54');
      }
    } else if (kind < 0.7) {
      slab(-w * 0.2, d * 0.1, y + h + 0.6, 2.8, 3, 2.2, deep);
      slab(w * 0.22, -d * 0.2, y + h + 0.6, 1.5, 1.2, 0.9, '#a9adb3'); slab(w * 0.22, d * 0.12, y + h + 0.6, 1.5, 1.2, 0.9, '#9a9ea6');
    } else { slab(0, 0, y + h + 0.6, 0.14, 0.14, 4 + random() * 3, '#6e6a72'); slab(0, 0, y + h + 3, 1.4, 0.08, 0.08, '#6e6a72'); }
  }
  const lit = look.night ? 0.55 : 0.12, balconies = near && random() < 0.4;
  // windows on all four sides: the face at b = +d/2 looks at the road
  const faces = [[0, d / 2, w, 1], [0, -d / 2, w, -1], [w / 2, 0, d, 2], [-w / 2, 0, d, -2]];
  for (const [fa, fb, span, side] of faces) {
    const columns = Math.max(1, Math.floor(span / 3.2)), floors = Math.floor((h - 0.5) / CITY.floor);
    const along = Math.abs(side) === 1 ? [1, 0] : [0, 1], out = Math.sign(side) * 0.06;
    for (let f = shop && side === 1 ? 1 : 0; f < floors; f++) {
      for (let c = 0; c < columns; c++) {
        const off = (c + 0.5) / columns * span - span / 2, y0 = y + f * CITY.floor + 1.0, y1 = y0 + 1.4;
        const p = (k, yy) => {
          const a = fa + along[0] * (off + k * 0.65) + (Math.abs(side) === 2 ? out : 0);
          const b = fb + along[1] * (off + k * 0.65) + (Math.abs(side) === 1 ? out : 0);
          return at(a, b, yy);
        };
        const color = random() < lit ? look.windowLit : look.window;
        const facing = at(fa * 2, fb * 2, y0).sub(at(0, 0, y0));
        if (near) { // a frame round it, a bar across it and a sill
          const q = (k, yy, more) => p(k, yy).addScaledVector(facing.clone().normalize(), more);
          build.quad(q(-1.25, y0 - 0.16, -0.03), q(1.25, y0 - 0.16, -0.03), q(1.25, y1 + 0.16, -0.03), q(-1.25, y1 + 0.16, -0.03), pale, facing);
          build.quad(q(-1, y0 + 0.86, 0.02), q(1, y0 + 0.86, 0.02), q(1, y0 + 0.95, 0.02), q(-1, y0 + 0.95, 0.02), pale, facing);
          if (Math.abs(side) === 1) {
            const s = Math.sign(side);
            if (balconies && side === 1 && f > 0 && (c + f) % 2) { slab(off, fb + s * 0.55, y0 - 0.9, 2, 1.1, 0.14, pale); slab(off, fb + s * 1.05, y0 - 0.8, 2, 0.08, 0.85, look.trim[1]); }
            else slab(off, fb + s * 0.12, y0 - 0.3, 1.7, 0.3, 0.14, pale);
          }
        }
        build.quad(p(-1, y0), p(1, y0), p(1, y1), p(-1, y1), color, at(fa * 2, fb * 2, y0).sub(at(0, 0, y0)));
      }
    }
  }
  if (!shop) return;
  if (look.night && random() < 0.7) { // an upright neon sign sticking out over the pavement
    const colors = look.ads[Math.floor(random() * look.ads.length)], tall = Math.min(h - 4.4, 4 + random() * 4), a = (random() < 0.5 ? -1 : 1) * (w / 2 - 0.8);
    const glow = (c) => new THREE.Color(c).multiplyScalar(1.35), into = track.neonSigns, box = (y0, hh, dd, out, thick, c) => { const p = at(a, d / 2 + out, 0); into.box(...corners(p.x, y0, p.z, thick, dd, hh, turn).slice(0, 2), glow(c)); };
    slab(a, d / 2 + 0.95, y + 3.8, 0.3, 1.5, tall, '#2f2836');
    for (let k = 0; k < Math.floor(tall / 1.1); k++) box(y + 4.05 + k * 1.1, k % 2 ? 0.75 : 0.5, k % 3 ? 1.0 : 0.6, 0.95, 0.36, colors[1 + k % 2]);
  }
  // shop front: a big window, a door and a striped awning
  const front = (a, b, yy) => at(a, d / 2 + b, yy), facing = at(0, d, y).sub(at(0, 0, y));
  build.quad(front(-w / 2 + 0.8, 0.07, y + 0.3), front(w / 2 - 0.8, 0.07, y + 0.3), front(w / 2 - 0.8, 0.07, y + 2.5), front(-w / 2 + 0.8, 0.07, y + 2.5), look.shopWindow, facing);
  const stripes = Math.max(3, Math.floor(w / 1.2)), colors = look.awnings[Math.floor(random() * look.awnings.length)];
  for (let k = 0; k < stripes; k++) {
    const a0 = -w / 2 + k * w / stripes, a1 = a0 + w / stripes;
    build.quad(front(a0, 0.1, y + 3.0), front(a1, 0.1, y + 3.0), front(a1, 1.6, y + 2.5), front(a0, 1.6, y + 2.5), colors[k % 2], UP.clone().add(facing.clone().normalize()));
  }
}

// a pigeon: grey body, darker wings, a little head with a beak, all pointing down +Z
function pigeonGeometry() {
  const b = new Builder();
  const box = (x0, x1, y0, y1, z0, z1, color) => b.box(
    [v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1)], [v(x0, y1, z0), v(x1, y1, z0), v(x1, y1, z1), v(x0, y1, z1)], color);
  box(-0.12, 0.12, 0.1, 0.3, -0.18, 0.16, '#9aa0ad');  // body
  box(-0.14, 0.14, 0.17, 0.29, -0.12, 0.1, '#7d8392'); // wings
  box(-0.07, 0.07, 0.28, 0.42, 0.1, 0.24, '#6f8b86');  // green-grey neck and head
  box(-0.025, 0.025, 0.33, 0.37, 0.24, 0.31, '#e8bd66'); // beak
  box(-0.06, 0.06, 0.14, 0.22, -0.32, -0.16, '#6b7080'); // tail
  box(-0.06, -0.03, 0, 0.1, 0, 0.03, '#d9826f');
  box(0.03, 0.06, 0, 0.1, 0, 0.03, '#d9826f');
  return b.mesh(COLORED).geometry;
}

export function buildCity(track) {
  const { main, look, random, plan } = track;
  const build = new Builder();
  const ground = track.groundY;
  track.neonSigns = new Builder();
  const raised = track.ribbons.flatMap((r) => r.samples.map((p) => ({ p, r }))).filter(({ p }) => p.deck);
  const solid = (x, z, top, w, d, turn) => { // four walls round a box, cars higher than its top can drive over it
    const [bottom] = corners(x, 0, z, w, d, 1, turn);
    bottom.forEach((a, i) => { const b = bottom[(i + 1) % 4]; track.addWall(a.x, a.z, b.x, b.z, top, top); });
  };

  // ---- buildings under the rooftop stretches: you drive across their roofs
  const roofs = [];
  for (let i = 0; i < main.segments;) {
    if (!main.samples[i].roof || main.samples[i].gap) { i++; continue; }
    let j = i;
    while (j < main.segments && main.samples[j].roof && !main.samples[j].gap && j - i < 12) j++;
    const s0 = i * main.step + 0.6, s1 = j * main.step - 0.6, mid = main.point((s0 + s1) / 2), here = main.sample((s0 + s1) / 2);
    const lowest = Math.min(...main.samples.slice(i, j).map((p) => p.y)) - 0.85;
    const w = main.edge * 2 + 6, d = s1 - s0, h = lowest - ground;
    // turned so its depth runs along the road
    building(track, build, look, random, { x: mid.x, z: mid.z, y: ground, w, d, h, turn: here.heading, shop: false, roof: false });
    roofs.push({ x: mid.x, z: mid.z, r: Math.hypot(w, d) / 2 });
    solid(mid.x, mid.z, ground + h, w, d, here.heading);
    i = j + (main.samples[j]?.gap ? 0 : 1);
  }

  // ---- the multi-storey car park around the spiral, and the roundabout island
  const parks = (plan.carparks ?? []).map(({ at, radius, top }) => {
    const c = onMap(at);
    const ring = radius + main.edge + 2.2, core = radius - main.edge - 2.2, sides = 14;
    for (let k = 0; k < sides; k++) { // columns round the outside, the core in the middle
      const a = k / sides * Math.PI * 2, x = c.x + Math.sin(a) * ring, z = c.z + Math.cos(a) * ring;
      if (track.nearAnyRoad(x, z, 1.2)) continue; // never a column on the roads in and out
      const [b0, t0] = corners(x, ground, z, 1.4, 1.4, top + 1.5, a);
      build.box(b0, t0, look.pillar[k % 2]);
      track.addPost(x, z, 0.9);
    }
    const ringAt = (r, a, y) => v(c.x + Math.sin(a) * r, y, c.z + Math.cos(a) * r);
    for (let k = 0; k < 20; k++) {
      const a0 = k / 20 * Math.PI * 2, a1 = (k + 1) / 20 * Math.PI * 2;
      build.quad(ringAt(core, a0, ground - 1), ringAt(core, a1, ground - 1), ringAt(core, a1, ground + top + 2), ringAt(core, a0, ground + top + 2),
        look.pillar[k % 2], ringAt(1, (a0 + a1) / 2, 0).sub(c));
      for (let f = 1; f * 3.5 < top; f++) { // painted floor lines on the core
        build.quad(ringAt(core + 0.05, a0, ground + f * 3.5), ringAt(core + 0.05, a1, ground + f * 3.5), ringAt(core + 0.05, a1, ground + f * 3.5 + 0.5),
          ringAt(core + 0.05, a0, ground + f * 3.5 + 0.5), look.rail.colors[f % 2], ringAt(1, (a0 + a1) / 2, 0).sub(c));
      }
      build.tri(v(c.x, ground + top + 2, c.z), ringAt(core, a0, ground + top + 2), ringAt(core, a1, ground + top + 2), look.pillar[1]);
      track.addWall(ringAt(core, a0, 0).x, ringAt(core, a0, 0).z, ringAt(core, a1, 0).x, ringAt(core, a1, 0).z);
    }
    // a big blue P on a pole above the core
    const [pb, pt] = corners(c.x, ground + top + 2, c.z, 0.6, 0.6, 5, 0);
    build.box(pb, pt, look.pillar[1]);
    const sign = (x0, x1, y0, y1, color, out = 0) => {
      for (const f of [1, -1]) {
        const p = (a, yy) => v(c.x + f * (0.32 + out), ground + top + 5 + yy, c.z + a);
        build.quad(p(x0, y0), p(x1, y0), p(x1, y1), p(x0, y1), color, v(f, 0, 0));
      }
    };
    sign(-1.8, 1.8, 0, 3.6, '#3f6fb5');
    sign(-0.9, -0.3, 0.6, 3.0, '#ffffff', 0.02);
    sign(-0.3, 0.9, 2.4, 3.0, '#ffffff', 0.02);
    sign(0.3, 0.9, 1.6, 3.0, '#ffffff', 0.02);
    sign(-0.3, 0.9, 1.6, 2.1, '#ffffff', 0.02);
    return { x: c.x, z: c.z, r: ring + 3 };
  });
  const islands = (plan.roundabouts ?? []).map(({ at, radius }) => {
    const c = onMap(at), sides = 18;
    const ringAt = (r, k, y) => v(c.x + Math.sin(k / sides * Math.PI * 2) * r, y, c.z + Math.cos(k / sides * Math.PI * 2) * r);
    for (let k = 0; k < sides; k++) {
      build.quad(ringAt(radius, k, ground - 0.5), ringAt(radius, k + 1, ground - 0.5), ringAt(radius, k + 1, ground + 0.35), ringAt(radius, k, ground + 0.35),
        look.curbs[k % 2], ringAt(1, k + 0.5, 0));
      build.tri(v(c.x, ground + 0.4, c.z), ringAt(radius, k, ground + 0.35), ringAt(radius, k + 1, ground + 0.35), look.lawn[k % 2]);
      const a = ringAt(radius, k, 0), b = ringAt(radius, k + 1, 0);
      track.addWall(a.x, a.z, b.x, b.z, ground + 0.6, ground + 0.6);
      // the fountain: a round pool with a stacked spout
      build.quad(ringAt(3.2, k, ground + 0.4), ringAt(3.2, k + 1, ground + 0.4), ringAt(3.2, k + 1, ground + 1.1), ringAt(3.2, k, ground + 1.1), look.pillar[0], ringAt(1, k + 0.5, 0));
      build.tri(v(c.x, ground + 0.95, c.z), ringAt(3.1, k, ground + 0.95), ringAt(3.1, k + 1, ground + 0.95), look.water);
      build.quad(ringAt(0.5, k, ground + 0.9), ringAt(0.5, k + 1, ground + 0.9), ringAt(0.35, k + 1, ground + 3.2), ringAt(0.35, k, ground + 3.2), look.pillar[1], ringAt(1, k + 0.5, 0));
      build.tri(v(c.x, ground + 3.5, c.z), ringAt(1.1, k, ground + 3.1), ringAt(1.1, k + 1, ground + 3.1), '#cfe9ef');
    }
    for (let k = 0; k < 26; k++) { // flower beds
      const a = random() * Math.PI * 2, r = lerp(4.5, radius - 1.5, random());
      track.put(random() < 0.4 ? 'round_tree' : 'bush', c.x + Math.sin(a) * r, ground + 0.3, c.z + Math.cos(a) * r, random() * 6, 0.6 + random() * 0.5);
    }
    return { x: c.x, z: c.z, r: radius + 4 };
  });
  const cranes = (plan.scenery?.cranes ?? []).map((spot) => ({ ...onMap(spot.slice(0, 2)), r: 5 }));
  const kept = [...roofs, ...parks, ...islands, ...cranes];

  // ---- blocks of shops and flats on a grid, facing the closest road
  const { x0, z0, nx, nz, size } = track.ground;
  for (let gx = x0 + CITY.lot / 2; gx < x0 + nx * size; gx += CITY.lot) {
    for (let gz = z0 + CITY.lot / 2; gz < z0 + nz * size; gz += CITY.lot) {
      const x = gx + (random() - 0.5) * 3, z = gz + (random() - 0.5) * 3;
      const w = 9 + random() * 4, d = 9 + random() * 4, radius = Math.hypot(w, d) / 2;
      const { off } = track.roadEdge(x, z);
      if (off < CITY.setBack + radius * 0.8 || kept.some((k) => Math.hypot(k.x - x, k.z - z) < k.r + radius)) continue;
      // raised road nearby: only lower than it, with room to drive underneath
      let ceiling = Infinity;
      for (const { p, r } of raised) if (Math.hypot(p.x - x, p.z - z) < r.edge + radius + 2) ceiling = Math.min(ceiling, p.y - 6);
      if ((plan.parks ?? []).some(([r, u, size]) => { const c = onMap([r, u]); return Math.hypot(c.x - x, c.z - z) < size; })) continue;
      const far = clamp((off - CITY.tallFar) / 40, 0, 1);
      let h = CITY.floor * Math.round(2 + random() * 4 + far * (4 + random() * 7)) + 1;
      if (h > ceiling - ground) { if (ceiling - ground < CITY.floor * 2 + 1) continue; h = Math.floor((ceiling - ground - 1) / CITY.floor) * CITY.floor + 1; }
      const near = main.sample(main.nearest({ x, z })), face = Math.atan2(near.x - x, near.z - z);
      const turn = Math.round((face - near.heading) / (Math.PI / 2)) * (Math.PI / 2) + near.heading; // square to the road
      building(track, build, look, random, { x, z, y: ground, w, d, h, turn, shop: off < 22, near: off < 34 });
      if (off < 40) solid(x, z, ground + h, w, d, turn);
      kept.push({ x, z, r: radius });
    }
  }

  // ---- billboards on legs: [right, up, side of the road] or { point, side }
  for (const spec of plan.billboards ?? []) {
    const s = track.along(spec), here = main.sample(s), p = main.point(s, spec.side * (main.edge + 3.5));
    const y = track.raycastDown(p.x, p.y + 4, p.z, 30)?.y ?? ground;
    const turn = here.heading + (spec.side > 0 ? Math.PI : 0) + Math.PI;
    for (const leg of [-2.2, 2.2]) {
      const [b, t] = corners(p.x + Math.cos(turn) * leg, y, p.z - Math.sin(turn) * leg, 0.3, 0.3, 4.2, turn);
      build.box(b, t, look.pillar[1]);
      track.addPost(p.x + Math.cos(turn) * leg, p.z - Math.sin(turn) * leg, 0.3, y + 7);
    }
    const [, , at] = corners(p.x, y, p.z, 1, 1, 1, turn);
    const facing = at(0, 1, y).sub(at(0, 0, y)), colors = look.ads[Math.floor(random() * look.ads.length)];
    build.box(...corners(p.x, y + 3.6, p.z, 6.4, 0.3, 3.4, turn).slice(0, 2), colors[0]);
    build.quad(at(-2.9, 0.17, y + 3.9), at(2.9, 0.17, y + 3.9), at(2.9, 0.17, y + 6.7), at(-2.9, 0.17, y + 6.7), colors[1], facing);
    build.quad(at(-2.6, 0.19, y + 4.2), at(-0.2, 0.19, y + 4.2), at(-0.2, 0.19, y + 6.4), at(-2.6, 0.19, y + 6.4), colors[2], facing);
    build.quad(at(0.3, 0.19, y + 5.5), at(2.6, 0.19, y + 5.5), at(2.6, 0.19, y + 6.0), at(0.3, 0.19, y + 6.0), colors[0], facing);
    build.quad(at(0.3, 0.19, y + 4.6), at(2.0, 0.19, y + 4.6), at(2.0, 0.19, y + 5.0), at(0.3, 0.19, y + 5.0), colors[0], facing);
  }

  if (track.neonSigns.positions.length) track.group.add(track.neonSigns.mesh(LIT));
  const mesh = build.mesh(COLORED);
  mesh.castShadow = true;
  track.group.add(mesh);
  track.solids.push(mesh);

  // ---- pigeons pecking on the pavements, flapping off when a kart comes close
  const birds = [];
  for (let tries = 0; birds.length < CITY.pigeons && tries < 4000; tries++) {
    const s = random() * main.length, side = random() < 0.5 ? -1 : 1;
    if (main.sample(s).deck || main.sample(s).tunnel) continue;
    const home = main.point(s, side * (main.edge + 1.5 + random() * 3));
    home.y = track.groundHeight(home.x, home.z);
    if (track.roadEdge(home.x, home.z).off < 0.8) continue;
    birds.push({ home, at: home.clone(), turn: random() * 6.3, fly: 0, vel: new THREE.Vector3(), phase: random() * 10 });
  }
  const flock = new THREE.InstancedMesh(pigeonGeometry(), COLORED, birds.length);
  flock.castShadow = true;
  flock.frustumCulled = false;
  track.group.add(flock);
  const dummy = new THREE.Object3D();
  track.animations.push((time, dt, cars) => {
    birds.forEach((bird, i) => {
      if (bird.fly <= 0) {
        for (const car of cars) {
          if (car.position.distanceToSquared(bird.at) < CITY.pigeonFright ** 2 && car.speed > 4) {
            const away = Math.atan2(bird.at.x - car.position.x, bird.at.z - car.position.z) + (random() - 0.5);
            bird.vel.set(Math.sin(away) * 6, 5 + random() * 2, Math.cos(away) * 6);
            bird.turn = away;
            bird.fly = 4 + random() * 3;
            break;
          }
        }
      }
      let bob = 0, flap = 1;
      if (bird.fly > 0) {
        bird.fly -= dt;
        if (bird.fly > 1.6) { bird.at.addScaledVector(bird.vel, dt); bird.vel.y = Math.max(0.5, bird.vel.y - dt * 2); }
        else bird.at.lerp(bird.home, 1 - Math.exp(-dt * 3)); // glide home again
        flap = 1 + Math.sin(time * 40 + i) * 0.35;
      } else {
        bob = Math.max(0, Math.sin(time * 5 + bird.phase)) * 0.04; // little hops while pecking about
      }
      dummy.position.copy(bird.at).setY(bird.at.y + bob);
      dummy.rotation.set(bird.fly > 0 ? -0.3 : Math.max(0, Math.sin(time * 3 + bird.phase)) * 0.5, bird.turn + Math.sin(time * 0.7 + bird.phase) * 0.3, 0);
      dummy.scale.set(flap * 1.6, 1.6, 1.6);
      dummy.updateMatrix();
      flock.setMatrixAt(i, dummy.matrix);
    });
    flock.instanceMatrix.needsUpdate = true;
  });
}
