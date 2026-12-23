import * as THREE from 'three';
import { onMap, seeded } from '../builder.js?v=20261225-moonlight';
import { rampLift } from '../track.js?v=20261225-moonlight';
import { Mason, archLine, cloud, retro } from './retro.js?v=20261225-moonlight';
import { harden } from './solid.js?v=20261225-moonlight';
import { liven } from './moonlight-life.js?v=20261225-moonlight';

// Moonlight Tavern: an old inn, a haunted forest, a royal citadel, a bridge under the moon and the ruins of something older.
// The track (js/track.js) makes the driving: roads and the walls beside them. Because of plan.ownLook this file draws all of it, and stands
// its own piers. Everything of stone and wood drawn here is solid by itself, see solid.js: no walls to add by hand.
// Order: collect everything in one Mason with a list of lights, then bake the lights in and hand over a few big meshes.
export const MOONLIT = {
  lampGap: 27,        // metres between lanterns along the road
  firs: 420, gnarled: 46, ferns: 1100, rocks: 150,
  lantern: { reach: 15, power: 4.6 }, torch: { reach: 13, power: 4.8 }, fire: { reach: 19, power: 6.5 },
  arch: 4.6,          // metres: how deep the arches under the bridges hang at the piers
  span: 12,           // metres between piers where nothing is in the way; they move or stay away where a road passes below
  clear: 5.2,         // metres kept free above every road
};
const { lerp, clamp, smoothstep } = THREE.MathUtils, TURN = Math.PI * 2;
const v = (x, y, z) => new THREE.Vector3(x, y, z), UP = v(0, 1, 0);
const KEEP = onMap([40, 24]);
const BARK = { strip: [0.52, 0.98], metres: 5 };
export const ICE = [0.35, 0.75, 1.5], VIOLET = [0.85, 0.4, 1.5], TEAL = [0.25, 1.15, 1.0];

export function buildMoonlight(track) {
  const { main, plan } = track, random = seeded(plan.seed + 5), m = new Mason(9, { solid: true }), lights = [], flames = [], fires = [], smokes = [], glows = [], taken = [];
  const w = main.half, e = main.edge, L = main.length, near = (r, u, h = 0) => main.nearest(onMap([r, u, h]));
  const M = { m, track, main, lights, flames, fires, smokes, glows, random, taken, w, e, near };
  // the wooden trestle down from the ramparts, and the parts of the road that belong to the castle
  const wood = [track.along({ at: plan.road[plan.road.length - 6] }) + 4, track.along({ at: plan.road[plan.road.length - 4] }) + 6];
  const inside = (s, [a, b]) => s >= a && s <= b;
  const castle = (p) => p.deck && Math.hypot(p.x - KEEP.x, p.z - KEEP.z) < 47;
  track.flooring = (s, ribbon) => (ribbon !== main ? 'cobble' : inside(((s % L) + L) % L, wood) ? 'wood' : main.sample(s).deck || main.sample(s).tunnel ? 'stone' : 'cobble'); // for the sound of the wheels
  const free = (x, z, room, r = 1) => !track.nearAnyRoad(x, z, room) && !taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r);
  const take = (x, z, r) => taken.push({ x, z, r });
  const ground = (x, z) => track.groundHeight(x, z);
  Object.assign(M, { wood, castle, free, take, ground });
  // is there a road right under this place? its height, or null
  const under = (x, z, y, room = 0.3) => { let best = null; for (const r of track.ribbons) for (const q of r.samples) if (q.y < y - 3 && (q.x - x) ** 2 + (q.z - z) ** 2 < (r.edge + room) ** 2) best = Math.max(best ?? -99, q.y); return best; };
  M.under = under;
  // does a block standing here (a place on a road, turned to `heading`; x and z from there, y from y0 to y1) stand in anybody's way? room: metres kept free beside a road
  M.blocks = (p, heading, [x0, x1], [z0, z1], y0, y1, room = 0.7) => {
    const s = Math.sin(heading), c = Math.cos(heading), nx = Math.ceil((x1 - x0) / 1.2), nz = Math.ceil((z1 - z0) / 1.2);
    for (const r of track.ribbons) for (const q of r.samples) {
      if (y1 < q.y - 0.4 || y0 > q.y + 4.4 || Math.abs(q.x - p.x) > 40 || Math.abs(q.z - p.z) > 40) continue;
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = lerp(x0, x1, i / nx), z = lerp(z0, z1, j / nz); if ((p.x + x * c + z * s - q.x) ** 2 + (p.z - x * s + z * c - q.z) ** 2 < (r.edge + room) ** 2) return true; }
    }
    return false;
  };
  M.pillar = (x, z, r, top) => track.addPillar(x, z, r, top); // for the few things that are not in the Mason: trees, people, crystals

  // ---------------------------------------------------------------- lights you can hold: lanterns and torches
  const flame = (x, y, z, size = 1, color = null) => { flames.push({ x, y, z, size, color }); };
  M.world = (x, y, z) => v(x, y, z).applyMatrix4(m.frame);
  M.lantern = (x, y, z, { big = 1, halo = false } = {}) => { // hanging from (x, y, z) of the frame we're in
    m.at(x, y, z, 0, big).beam([0, 0, 0], [0, -0.35, 0], 0.05, 'black steel').round(0, 0, [[0.05, -0.32], [0.3, -0.5]], 'black steel', { sides: 4 }).hue('#ffb347', 1.7).box(-0.17, 0.17, -0.98, -0.52, -0.17, 0.17, 'glow').color();
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.beam([a * 0.2, -1.02, b * 0.2], [a * 0.2, -0.48, b * 0.2], 0.06, 'black steel');
    m.box(-0.25, 0.25, -1.08, -0.98, -0.25, 0.25, 'black steel').back();
    const p = M.world(x, y - 0.75 * big, z);
    lights.push({ x: p.x, y: p.y, z: p.z, ...MOONLIT.lantern });
    if (halo) track.lamps.push(p); else glows.push(p);
  };
  M.torch = (x, y, z, out = 0.35) => { // an iron bracket on a wall; the wall is behind it (-z)
    m.beam([x, y - 0.5, z], [x, y, z + out], 0.09, 'black steel').round(x, z + out, [[0.07, y - 0.25], [0.17, y + 0.12]], 'black steel', { sides: 5, cap: false });
    const p = M.world(x, y + 0.4, z + out);
    flame(p.x, p.y - 0.25, p.z, 0.75); glows.push(p);
    lights.push({ x: p.x, y: p.y, z: p.z, ...MOONLIT.torch });
  };
  M.fire = (x, y, z, size = 1) => { // a campfire in a ring of stones
    for (let k = 0; k < 9; k++) { const a = k / 9 * TURN; m.lump(x + Math.sin(a) * 0.95 * size, y + 0.1, z + Math.cos(a) * 0.95 * size, [0.24, 0.2, 0.24], 'rock', { sides: 5, rings: 3 }); }
    for (let k = 0; k < 5; k++) { const a = k / 5 * TURN + 0.3; m.limb([[x + Math.sin(a) * 0.75 * size, y + 0.02, z + Math.cos(a) * 0.75 * size, 0.1], [x - Math.sin(a) * 0.1, y + 0.65 * size, z - Math.cos(a) * 0.1, 0.07]], 'flora', { sides: 5, ...BARK }); }
    const p = M.world(x, y, z); fires.push({ x: p.x, y: p.y, z: p.z, size }); glows.push(v(p.x, p.y + 0.8, p.z));
    lights.push({ x: p.x, y: p.y + 1.5, z: p.z, ...MOONLIT.fire });
  };
  M.crystal = (x, y, z, size, color = ICE, lean = 0.25) => {
    const hue = color === VIOLET ? '#a060ff' : '#58b4ff';
    for (let k = 0; k < 4; k++) { const a = k * 2.1 + x, far = k ? 0.32 * size : 0, high = size * (k ? 0.55 + 0.25 * Math.sin(k * 5) : 1.35);
      m.at(x + Math.sin(a) * far, y - 0.15, z + Math.cos(a) * far, a, 1, k ? lean + 0.2 : 0.06);
      for (let f = 0; f < 6; f++) m.hue(hue, [1.25, 0.7, 0.95, 0.5, 0.8, 1.45][f]).round(0, 0, [[0.13 * size, 0], [0.2 * size, high * 0.62], [0, high]], 'glow', { sides: 1, from: f / 6 * TURN, to: (f + 1) / 6 * TURN }); m.hue('#e2f4ff', 1.25).tri(v(-0.03 * size, 0.1, 0.17 * size), v(0.05 * size, 0.1, 0.165 * size), v(0.02, high * 0.62, 0.21 * size), 'glow', [[0, 0], [1, 0], [0, 1]], v(0, 0, 1)); m.color().back(); }
    const p = M.world(x, y + size * 0.6, z); lights.push({ x: p.x, y: p.y, z: p.z, reach: 7 + size * 2, power: 1.7, color }); glows.push(Object.assign(p, { color: hue }));
  };

  road(M);
  land(M);
  drops(M);
  stonework(M);
  fingerposts(M);
  tavern(M);
  citadel(M);
  ruins(M);
  bridge(M);
  camps(M);
  woods(M);

  if (track.waves) { const { map } = retro('water'), own = map.clone(); own.repeat.set(26, 24); own.needsUpdate = true; track.waves.material.dispose(); track.waves.geometry.deleteAttribute('color'); track.waves.material = new THREE.MeshPhongMaterial({ name: 'lake', map: own, specular: '#5560b0', shininess: 22, transparent: true, opacity: 0.94, emissive: '#0c1240' }); track.animations.push((t) => { own.offset.set(t * 0.004, Math.sin(t * 0.13) * 0.02); }); track.own = [own]; }
  M.solid = harden(track, m.parts);
  const meshes = m.meshes({ lights });
  for (const mesh of meshes) { if (/ground|cobble|flag wet|timber$/.test(mesh.material.name)) mesh.userData.floor = true; track.group.add(mesh); }
  liven(M);
  // what it sounds like, see ambience.js
  const spots = (...list) => list.map(([r, u]) => { const p = onMap([r, u]); return v(p.x, ground(p.x, p.z), p.z); });
  track.place = {
    sounds: { fire: M.fires, water: [...(M.falls ?? []), ...plan.lakes.map((l) => { const [r, u] = l.at ?? l; const p = onMap([r, u]); return v(p.x, track.water, p.z); })], leaves: spots([-83, -48], [-60, -92], [-10, 40], [-70, 0]), magic: [M.gate].filter(Boolean), ravens: spots([-10, 40]).concat(v(KEEP.x, 14, KEEP.z)), castle: [v(KEEP.x, 14, KEEP.z)] },
    under(p) { // which road is it? the nearest one at this height
      let best = Infinity, ribbon = main, s = 0;
      for (const r of track.ribbons) for (let i = 0; i < r.samples.length; i++) { const q = r.samples[i], d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2 + 6 * (q.y - p.y) ** 2; if (d < best) { best = d; ribbon = r; s = i * r.step; } }
      return track.flooring(s, ribbon);
    },
  };
}

// ---------------------------------------------------------------- the road

function road(M) {
  const { m, track, main, w, e, wood, under } = M, L = main.length;
  const strip = (ribbon, s, t, d0, d1, kind, lift = 0, scale = kind === 'cobble wet' ? 2.7 : 3.4) => {
    const spot = (q, k) => { // a route that leaves the main road slips in just under its paving
      const p = ribbon.point(q, k, lift); if (ribbon === main) return p;
      for (let i = 0; i < main.segments; i++) if (Math.abs(main.samples[i].y - p.y) < 2 && main.inside(i, p.x, p.z) && Math.abs(main.hit.d) <= e + 0.3) p.y = Math.min(p.y, main.point((i + main.hit.u) * main.step, main.hit.d).y - 0.03);
      return p;
    };
    const [a, b, c, d] = [spot(s, d0), spot(s, d1), spot(t, d1), spot(t, d0)];
    const A = [d0 / scale, s / scale], B = [d1 / scale, s / scale], C = [d1 / scale, t / scale], D = [d0 / scale, t / scale];
    m.tri(a, b, c, kind, [A, B, C], UP); m.tri(a, c, d, kind, [A, C, D], UP);
  };
  M.strip = strip;
  for (const ribbon of track.ribbons) {
    const mine = ribbon === main, half = ribbon.half, edge = mine ? e : half + 0.9, lanes = mine ? [-w, -w * 0.72, -w * 0.36, 0, w * 0.36, w * 0.72, w] : [-half, -half * 0.5, 0, half * 0.5, half];
    for (let i = 0; i < ribbon.segments; i++) {
      const s = i * ribbon.step, t = s + ribbon.step, here = ribbon.samples[i], timber = mine && s >= wood[0] && s <= wood[1], hard = here.deck || here.tunnel;
      if (!mine && [s, t].every((q) => [-edge, 0, edge].every((d) => { const p = ribbon.point(q, d); return main.samples.some((o) => Math.abs(o.y - p.y) < 2 && (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < (e - 0.2) ** 2); }))) continue; // it lies on the main road here
      const kind = timber ? 'timber' : hard ? 'flag wet' : 'cobble wet', shade = here.tunnel ? 0.8 : 1;
      for (let k = 0; k + 1 < lanes.length; k++) {
        const worn = mine && (k === 1 || k === lanes.length - 3) ? 1.13 : 1; // paler where all the wheels go
        const far = 1 + (cloud((i % 64) / 64, k / 7, 8, 3, 2) - 0.5) * 0.35;
        m.color(shade * worn * far * (timber ? 2.1 : 1.12)); strip(ribbon, s, t, lanes[k], lanes[k + 1], kind, mine ? 0 : 0.012);
      }
      // kerbstones, light and dark in turn, so the edge reads at full speed
      const pale = i % 4 < 2 ? 1.75 : 0.95;
      for (const side of [-1, 1]) {
        const mouth = [s, t].some((q) => { const p = ribbon.point(q, side * edge); return track.ribbons.some((r) => r !== ribbon && r.samples.some((o) => Math.abs(o.y - p.y) < 1.6 && (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < (r.half + 0.5) ** 2)); });
        if (mouth) { if (mine) { m.color(1.1); strip(ribbon, s, t, side * half, side * edge, kind); } } // open where a route leaves
        else { m.color(timber ? pale * 1.35 : pale * shade); strip(ribbon, s, t, side * half, side * edge, timber ? 'timber' : 'flag', 0.02, 2.2); }
        if (hard) continue;
        const clear = [1, 2.6, 5].every((o) => [s, t].every((q) => { const p = ribbon.point(q, side * (edge + o)); return !track.ribbons.some((r) => r.samples.some((c) => (r !== ribbon || Math.abs(c.y - p.y) < 3) && Math.abs(c.y - p.y) < 3 && (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < (r.edge - 0.2) ** 2)); }));
        if (!clear) continue;
        m.color(0.95); strip(ribbon, s, t, side * edge, side * (edge + 1.3), 'ground', 0, 5); m.color(0.85); strip(ribbon, s, t, side * (edge + 1.3), side * (edge + 5), 'ground', 0, 5);
      }
    }
  }
  m.color();
  // the start: two rows of pale and dark slabs, and a stone for every kart on the grid
  const tile = w * 2 / 14;
  for (let row = 0; row < 2; row++) for (let k = 0; k < 14; k++) { m.color((row + k) % 2 ? 0.28 : 2.6, (row + k) % 2 ? 0.26 : 2.5, (row + k) % 2 ? 0.4 : 2.3); strip(main, row * tile - tile, row * tile, -w + k * tile, -w + (k + 1) * tile, 'flag', 0.03, 5); }
  for (let k = 0; k < 8; k++) { const s = L - 5 - k * 4.8 + 1.8, d = k % 2 ? -3.3 : 3.3; m.color(2.3, 2.1, 1.7); strip(main, s, s + 0.2, d - 1.3, d + 1.3, 'flag', 0.028); for (const q of [-1.3, 1.12]) strip(main, s - 1.2, s, d + q, d + q + 0.18, 'flag', 0.028); }
  // ramps: ships' timbers on a stone sill, pale runes pointing the way up
  for (const ribbon of track.ribbons) for (const ramp of ribbon.ramps) {
    const { from, to, height } = ramp, n = 14, half = ramp.wide ?? ribbon.half, lift = (s) => rampLift(ramp, (s - from) / (to - from)), P = (s, d, up = 0) => ribbon.point(s, d, lift(s) + up);
    for (let i = 0; i < n; i++) {
      const s = from + (to - from) * i / n, t = from + (to - from) * (i + 1) / n;
      for (let k = 0; k < 4; k++) { const d0 = -half + k * half / 2, d1 = d0 + half / 2; m.color(2.5 + (i % 2) * 0.35); m.tri(P(s, d0, 0.02), P(s, d1, 0.02), P(t, d1, 0.02), 'timber', [[d0 / 4, i / 5], [d1 / 4, i / 5], [d1 / 4, (i + 1) / 5]], UP); m.tri(P(s, d0, 0.02), P(t, d1, 0.02), P(t, d0, 0.02), 'timber', [[d0 / 4, i / 5], [d1 / 4, (i + 1) / 5], [d0 / 4, (i + 1) / 5]], UP); }
      m.color(1.2);
      for (const side of [-1, 1]) { const d = side * half, o = P(s, d).sub(P(s, 0)); m.quad(ribbon.point(s, d, -0.1), ribbon.point(t, d, -0.1), P(t, d), P(s, d), 'wall', o); m.color(i % 2 ? 2.7 : 1.1, i % 2 ? 2.2 : 0.8, i % 2 ? 1.2 : 0.6); m.quad(P(s, d, 0.05), P(t, d, 0.05), P(t, d - side * 0.5, 0.05), P(s, d - side * 0.5, 0.05), 'timber', UP); m.color(1.2); }
    }
    for (const at of [0.3, 0.55, 0.8]) for (const side of [-1, 1]) for (let k = 0; k < 4; k++) { // glowing chevrons
      const d0 = k * 0.95, d1 = d0 + 0.95, s0 = from + at * (to - from) + 1.6 - d0 * 0.55, s1 = s0 - 0.52;
      m.hue('#9fd0ff', 1.0).quad(P(s0 - 0.75, side * d0, 0.06), P(s1 - 0.75, side * d1, 0.06), P(s1, side * d1, 0.06), P(s0, side * d0, 0.06), 'glow', UP);
    }
    m.color(1.4); const out = P(to + 1, 0).sub(P(to, 0));
    m.quad(ribbon.point(to, -half, -0.2), ribbon.point(to, half, -0.2), ribbon.point(to, half, height), ribbon.point(to, -half, height), 'timber', out); m.color();
    const p = ribbon.point(to, 0, 0); M.lights.push({ x: p.x, y: p.y + 3.5, z: p.z, reach: 10, power: 0.7, color: ICE });
    for (const side of [-1, 1]) { const q = ribbon.point(to, side * (half + 0.45)); m.at(q.x, q.y, q.z, ribbon.sample(to).heading); m.beam([0, -1.2, 0], [0, height + 1.9, 0], 0.26, 'timber'); m.beam([0, height + 1.7, 0], [-side * 0.9, height + 1.85, 0], 0.14, 'timber'); M.lantern(-side * 0.8, height + 1.8, 0, { halo: true }); m.back(); }
  }
  // under the raised roads: slabs, arches from pier to pier, or a timber trestle. Where the piers go is decided with everything they need on the
  // ground: a pier whose foot would be in the way of a road below moves a few metres, or isn't there, and the arch over that road gets wider
  const PIER = { x: w - 1.2, half: 1.45, deep: 1.5 }, timberAt = (s) => s >= wood[0] && s <= wood[1], supports = { [-1]: [], [1]: [] }, reach = new Map();
  const fits = (s, side) => { // how far out from the middle it can stand, or 0
    const p = main.point(s), h = main.sample(s).heading, z = timberAt(s) ? 2 : PIER.deep;
    for (const at of timberAt(s) ? [PIER.x] : [PIER.x, PIER.x + 1.3, PIER.x - 1.8]) {
      const foot = main.point(s, side * at), low = track.groundHeight(foot.x, foot.z), x = timberAt(s) ? [at - 0.9, at + 1.7] : [at - PIER.half, at + PIER.half];
      if (p.y - low < 3) continue; // hardly off the ground: nothing to hold up
      if (!M.blocks(p, h, side < 0 ? [-x[1], -x[0]] : x, [-z, z], low - 1, p.y - 2.6, 1)) return at; // (its own road slopes: only what is well below it counts)
    }
    return 0;
  };
  M.decks = []; // [from, to] of every stretch that is up on piers
  for (let i = 0; i < main.segments; i++) {
    if (!main.samples[i].deck || main.samples[i - 1]?.deck) continue; let j = i; while (j < main.segments && main.samples[j].deck) j++;
    const from = i * main.step, to = j * main.step, step = main.step, last = { [-1]: from - MOONLIT.span, [1]: from - MOONLIT.span }; M.decks.push([from, to]);
    const put = (s, side) => { supports[side].push(s); reach.set(s * side, fits(s, side)); last[side] = s; };
    for (let s = from; s < to - 1; s += step) {
      const due = (side) => s - last[side] >= MOONLIT.span - 4.1; if (!due(-1) && !due(1)) continue;
      if (due(-1) && due(1)) { // both together, as near as can be to where they should be
        const best = (s === from ? [8, 10, 12, 14] : [4, 6, 2, 8, 0]).map((k) => s + k).find((q) => q < to - 1 && fits(q, -1) && fits(q, 1)); if (best !== undefined) { put(best, -1); put(best, 1); continue; }
      }
      for (const side of [-1, 1]) if (s - last[side] >= MOONLIT.span && fits(s, side)) put(s, side);
    }
  }
  // how far the masonry hangs down below the edge of the road at s, on one side
  const hang = (ribbon, s, side) => {
    let flat = 0.95; if (ribbon !== main || timberAt(s)) return flat;
    let room = 99; for (const d of [e + 0.4, w * 0.75, w * 0.4, 0]) { const q = main.point(s, side * d), low = under(q.x, q.z, q.y, 1.8); if (low !== null) room = Math.min(room, q.y - low - MOONLIT.clear); } flat = clamp(room, 0.5, 0.95); // a road close below: a thinner slab
    const list = supports[side], n = list.findIndex((q) => q > s + 0.01), a = list[n - 1], b = list[n], p = main.point(s, side * (w - 1)); if (n < 1 || b - a > 46 || !M.decks.some(([f, g]) => a >= f && b <= g)) return flat;
    const u = clamp((s - a) / (b - a) * 2 - 1, -1, 1), deep = Math.min(MOONLIT.arch, Math.max(0, p.y - track.groundHeight(p.x, p.z)) * 0.42) * (1 - Math.sqrt(1 - Math.min(0.995, Math.abs(u) ** 2.4)));
    return clamp(room, flat, flat + deep);
  };
  for (const ribbon of track.ribbons) for (let i = 0; i < ribbon.segments; i++) {
    const here = ribbon.samples[i]; if (!here.deck) continue;
    const s = i * ribbon.step, t = s + ribbon.step, edge = ribbon === main ? e : ribbon.half + 0.9, timber = ribbon === main && timberAt(s), kind = timber ? 'timber' : 'wall';
    const H = { [-1]: [hang(ribbon, s, -1), hang(ribbon, t, -1)], [1]: [hang(ribbon, s, 1), hang(ribbon, t, 1)] };
    m.part(kind, () => {
      m.color(timber ? 1.6 : 1.25);
      for (const side of [-1, 1]) { const [h0, h1] = H[side], o = ribbon.point(s, side * 9).sub(ribbon.point(s, side * 8)), a = ribbon.point(s, side * (edge + 0.45), -h0), b = ribbon.point(t, side * (edge + 0.45), -h1), c = ribbon.point(t, side * (edge + 0.45), 0.05), d = ribbon.point(s, side * (edge + 0.45), 0.05), U = s / 4, V = t / 4;
        m.tri(a, b, c, kind, [[U, -h0 / 4], [V, -h1 / 4], [V, 0]], o); m.tri(a, c, d, kind, [[U, -h0 / 4], [V, 0], [U, 0]], o); }
      // the vault between the two sides, highest in the middle
      m.color(0.62); const top = (k, q) => ribbon.point(k ? t : s, q * (edge + 0.45), -lerp(0.95, q < 0 ? H[-1][k] : H[1][k], q * q)), down = v(0, -1, 0);
      const rows = Math.max(...H[-1], ...H[1]) > 0.96 ? [-1, -0.6, 0, 0.6, 1] : [-1, 1]; for (let k = 0; k + 1 < rows.length; k++) m.quad(top(0, rows[k]), top(0, rows[k + 1]), top(1, rows[k + 1]), top(1, rows[k]), kind, down);
      m.color();
    });
    if (m.parts) Object.assign(m.parts.at(-1), { big: true, road: true });
  }
  M.supports = supports;
  for (const side of [-1, 1]) for (const s of supports[side]) {
    const here = main.sample(s), p = main.point(s), out = reach.get(s * side), foot = main.point(s, side * out), x = side * out, spot = [-1, 1].flatMap((a) => [-1, 1].map((b) => main.point(s + a * PIER.deep, side * (out + b * PIER.half)))), low = Math.min(...spot.map((q) => track.groundHeight(q.x, q.z))) - p.y - 0.8, high = Math.max(...spot.map((q) => track.groundHeight(q.x, q.z))) - p.y;
    m.at(p.x, p.y, p.z, here.heading); M.take(foot.x, foot.z, 2.4);
    if (timberAt(s)) { // two raking legs, crossed over to the other side where nobody drives through
      const other = supports[-side].includes(s), n = Math.floor(-low / 4); m.color(1.5); for (const q of [-1.6, 1.6]) m.beam([x - side * 0.6, -0.8, q * 0.3], [x + side * 1.3, low, q], 0.55, 'timber'); for (let j = 1; j <= n; j++) m.beam([x - side * 0.3, -j * 3.6, 0.7], [x + side * 0.9, -j * 3.6 - 0.2, 0.7], 0.3, 'timber');
      m.color(1.4); if (side > 0 || !other) m.beam([-w + 1, -1.1, 0.2], [w - 1, -1.1, 0.2], 0.6, 'timber');
      if (side > 0 && other && low < -5 && !M.blocks(p, here.heading, [-w, w], [-0.6, 0.6], p.y + low, p.y - 1, 0.5)) { m.beam([-w + 1.2, -1.4, 0.3], [w - 1, high + 0.8, 0.3], 0.34, 'timber'); m.beam([w - 1.2, -1.4, -0.3], [-w + 1, high + 0.8, -0.3], 0.34, 'timber'); }
    } else { // a square pier on a wide foot, and a ledge where the arches spring from it
      const lean = foot.y - p.y, top = lean - 0.75, ledge = lean - hang(main, s, side) + 0.05; // (the road leans in the bends, a pier doesn't)
      m.color(1.2).box(x - 1.15, x + 1.15, low, top, -1.2, 1.2, 'wall', { skip: 'tb' }).box(x - PIER.half, x + PIER.half, low, Math.min(high + 0.9, top - 0.5), -PIER.deep, PIER.deep, 'wall', { skip: 'b' }).color(1.5).box(x - 1.4, x + 1.4, ledge - 0.4, ledge, -1.4, 1.4, 'flag');
    }
    m.color().back();
  }
}

// ---------------------------------------------------------------- hills, shores and cliffs

function land({ m, track }) {
  const { x0, z0, size, nx, nz, heights } = track.ground, H = (i, j) => heights[j * (nx + 1) + i], P = (i, j) => v(x0 + i * size, H(i, j), z0 + j * size), n = v(0, 0, 0);
  const yard = onMap([68, -34]), bailey = onMap([110, 10]);
  const shade = (p) => 0.78 + 0.5 * cloud(p.x / 160 + 9, p.z / 160 + 9, 9, 70, 3), tint = (p, steep) => { const s = shade(p) * (p.y < track.water + 1.6 ? 0.72 : 1); return steep ? [s * 1.05, s * 1.05, s * 1.12] : [s, s * 1.02, s]; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), d = P(i + 1, j + 1);
    for (const t of [[a, d, b], [a, c, d]]) {
      n.copy(t[1]).sub(t[0]).cross(t[2].clone().sub(t[0])).normalize();
      const steep = Math.abs(n.y) < 0.74, mid = t[0].clone().add(t[1]).add(t[2]).divideScalar(3), paved = Math.hypot(mid.x - yard.x, mid.z - yard.z) < 15 || (Math.abs(mid.x - bailey.x) < 6.5 && Math.abs(mid.z - bailey.z) < 34);
      if (mid.y < track.water - 2.4) continue; // under the lake
      const kind = steep ? 'rock' : paved ? 'cobble' : 'ground', uv = steep ? (p) => [(Math.abs(n.x) > Math.abs(n.z) ? p.z : p.x) / 7, p.y / 7] : (p) => [p.x / 5.5, p.z / 5.5];
      m.color(...(paved ? [0.8, 0.8, 0.85] : tint(mid, steep)));
      m.tri(...t, kind, t.map(uv), UP);
    }
  }
  m.color();
}

// ---------------------------------------------------------------- walls beside the road, lanterns
// a field wall wherever the track itself left a road open to a steep drop or to the water
function drops(M) {
  const { track } = M, probe = v(), REACH = 8, fenced = [];
  for (const road of track.ribbons) {
    const others = (p, room) => track.ribbons.some((r) => { const n = r.nearest(p), q = r.point(n); return Math.hypot(q.x - p.x, q.z - p.z) < r.edge + room && Math.abs(q.y - p.y) < 2.5 && (r !== road || Math.abs(n - road.nearest(p)) > 15); });
    const open = (s, side) => {
      const e = road.point(s, side * road.edge); let drop = 0;
      for (let k = -2; k < REACH; k += 0.4) {
        const p = road.point(s, side * (road.edge + k)), low = track.groundHeight(p.x, p.z);
        if (track.pushOut(probe.set(p.x, e.y, p.z), 0.5) || low > e.y + 1.5) return false; // something stands there already
        if (k >= 0) drop = Math.max(drop, low < track.water + 0.2 ? 9 : e.y - low);
        if (drop > 3) return true;
      }
      return false;
    };
    for (const side of [-1, 1]) {
      const n = Math.floor(road.length / road.step) - 1, bare = Array.from({ length: n }, (_, i) => open((i + 0.5) * road.step, side)), want = bare.map((_, i) => [-2, -1, 0, 1, 2].some((k) => bare[i + k]));
      for (let i = 1; i < n; i++) {
        if (!want[i]) continue;
        const here = road.samples[i], d = side * (road.edge + 0.15), ends = [0, 1, 2, 3, 4].map((k) => { const p = road.point((i + k / 4) * road.step, d); return { p, free: !here.gap && !others(p, 0) }; });
        for (const [j, k] of ends.every((q) => q.free) ? [[0, 4]] : [[0, 1], [1, 2], [2, 3], [3, 4]]) { // in short pieces up to where another road cuts in
          const a = ends[j].p, b = ends[k].p; if (!ends[j].free || !ends[k].free || track.pushOut(probe.copy(a).lerp(b, 0.5), 0.1)) continue;
          track.stonework.push({ a, b, thick: v(here.lx, 0, here.lz).multiplyScalar(side * 0.45), height: 0.95, deck: false, cut: road === track.main ? undefined : road, s: (i + j / 4) * road.step, side });
          fenced.push([a, b]);
        }
      }
    }
  }
  // a ramp from wall to wall: they come in at a slant before it and stand along it, up to where the rails of the bridge begin
  for (const ramp of track.ramps) if (ramp.wide) for (const side of [-1, 1]) {
    const from = ramp.from - 7, to = ramp.to + 2.5, n = Math.ceil((to - from) / 2), at = (k) => { const s = from + (to - from) * k / n, lift = s > ramp.from && s < ramp.to ? rampLift(ramp, (s - ramp.from) / (ramp.to - ramp.from)) : 0; return { s, lift, p: track.main.point(s, side * (ramp.wide + Math.max(0, ramp.from - 1 - s) * 0.25)) }; };
    for (let k = 0; k < n; k++) {
      const A = at(k), B = at(k + 1), here = track.main.sample(A.s), high = Math.max(A.lift, B.lift) + 0.95;
      track.stonework.push({ a: A.p, b: B.p, thick: v(here.lx, 0, here.lz).multiplyScalar(side * 0.6), height: high, deck: false, s: A.s, side });
      track.addWall(A.p.x, A.p.z, B.p.x, B.p.z, A.p.y + high + 1.6, B.p.y + high + 1.6, Math.min(A.p.y, B.p.y) - 1.5);
    }
  }
  for (const [a, b] of fenced) track.addWall(a.x, a.z, b.x, b.z, a.y + 2.55, b.y + 2.55, Math.min(a.y, b.y) - 1.5);
}


function stonework(M) {
  const { m, track, main, e, wood, castle, random } = M;
  let n = 0;
  for (const { a, b, thick, height, deck, s = 0, side = 1, cut, end } of track.stonework) {
    if (end) { m.lump(end.x, end.y + 0.35, end.z, [0.75, 0.7, 0.75], 'rock', { sides: 6 }); continue; }
    const here = (cut ?? main).sample(s), timber = deck && !cut && s >= wood[0] && s <= wood[1], royal = deck && !cut && castle(here), step = Math.round(s / 2), out = thick.clone(), P = (p, k, y) => p.clone().addScaledVector(out, k).setY(p.y + y);
    const slab = (k0, k1, y0, y1, kind, u = s / 4) => { // a block along this piece
      m.quad(P(a, k0, y0), P(b, k0, y0), P(b, k0, y1), P(a, k0, y1), kind, out.clone().negate(), { u }); m.quad(P(a, k1, y0), P(b, k1, y0), P(b, k1, y1), P(a, k1, y1), kind, out, { u }); m.quad(P(a, k0, y1), P(b, k0, y1), P(b, k1, y1), P(a, k1, y1), kind, UP, { u, metres: 3 });
    };
    if (timber) { // rails and posts
      m.color(1.9); for (const y of [0.45, 0.95]) slab(0.2, 0.55, y - 0.12, y + 0.1, 'timber');
      if (step % 2 === 0) { const p = P(a, 0.4, 0); m.beam([p.x, p.y - 0.9, p.z], [p.x, p.y + 1.25, p.z], 0.3, 'timber'); }
      m.color(1.2); slab(-0.1, 1, -0.9, 0.04, 'timber'); m.color();
    } else if (deck) {
      m.part('wall', () => { m.color(1.35); slab(0, 1.05, -0.3, royal ? 0.95 : 0.8, 'wall'); m.color(1.7); slab(-0.12, 1.17, royal ? 0.95 : 0.8, royal ? 1.06 : 0.95, 'flag'); }); m.color(1.4);
      if (royal ? step % 2 === 0 : step % 6 === 0) { // battlements on the castle, squat posts on the bridges
        const x = a.clone().lerp(b, 0.5), d = b.clone().sub(a).setY(0).multiplyScalar(royal ? 0.42 : 0.3); const A = x.clone().sub(d), B = x.clone().add(d), top = royal ? 1.75 : 1.5, q = (p, k, y) => p.clone().addScaledVector(out, k).setY(p.y + y);
        const box = (k0, k1, y0, y1, kind) => { m.quad(q(A, k0, y0), q(B, k0, y0), q(B, k0, y1), q(A, k0, y1), kind, out.clone().negate()); m.quad(q(A, k1, y0), q(B, k1, y0), q(B, k1, y1), q(A, k1, y1), kind, out); m.quad(q(A, k0, y0), q(A, k1, y0), q(A, k1, y1), q(A, k0, y1), kind, d.clone().negate()); m.quad(q(B, k0, y0), q(B, k1, y0), q(B, k1, y1), q(B, k0, y1), kind, d); m.quad(q(A, k0, y1), q(B, k0, y1), q(B, k1, y1), q(A, k1, y1), kind, UP); };
        m.part('wall', () => box(royal ? 0.05 : 0.02, royal ? 1 : 1.3, royal ? 1.06 : -0.4, top, 'wall')); m.color(1.8); box(royal ? -0.05 : -0.06, royal ? 1.1 : 1.45, top, top + 0.13, 'flag');
      }
      m.color();
    } else { // field walls: rough, mossy, never quite level
      const y = (p) => height - 0.12 + 0.22 * Math.sin(p.x * 1.7 + p.z * 1.3), tops = [y(a), y(b)];
      m.part('wall', () => { m.color(1.2); m.quad(P(a, 0, -1.2), P(b, 0, -1.2), P(b, 0.1, tops[1]), P(a, 0.1, tops[0]), 'wall', out.clone().negate(), { u: s / 4, metres: 3 }); m.quad(P(a, 1.3, -1.2), P(b, 1.3, -1.2), P(b, 0.9, tops[1]), P(a, 0.9, tops[0]), 'wall', out, { u: s / 4, metres: 3 }); }); m.color(1.05, 1.15, 1.05); m.quad(P(a, 0.1, tops[0]), P(b, 0.1, tops[1]), P(b, 0.9, tops[1]), P(a, 0.9, tops[0]), 'ground', UP); m.color();
      if (random() < 0.16) { const p = P(a, 0.5, tops[0]); m.lump(p.x, p.y, p.z, [0.35, 0.2, 0.3], 'rock', { sides: 5, rings: 3 }); }
    }
  }
  // lanterns on crooked posts, on whichever side has room
  for (let s = 12; s < main.length - 6; s += MOONLIT.lampGap) {
    const here = main.sample(s), first = n++ % 2 ? 1 : -1;
    if (here.tunnel) continue;
    for (const side of [first, -first]) {
      const d = side * (e + (here.deck ? 0.25 : 2.7)), p = main.point(s, d);
      if (track.ribbons.some((r) => r.samples.some((q) => (r !== main || Math.abs(q.y - p.y) > 0 && Math.hypot(q.x - here.x, q.z - here.z) > 14) && Math.abs(q.y - p.y) < 4 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (r.edge + 1) ** 2))) continue;
      const roof = main.samples.some((q) => q.y > p.y + 3 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (e + 1) ** 2); if (roof) continue;
      const y = here.deck ? p.y + 0.8 : track.groundHeight(p.x, p.z);
      m.at(p.x, y, p.z, here.heading);
      if (here.deck && !(s >= wood[0] && s <= wood[1])) { m.beam([0, 0, 0], [0, 3.1, 0], 0.16, 'black steel'); m.beam([0, 3, 0], [-side * 1.25, 3.25, 0], 0.11, 'black steel'); m.beam([0, 2.2, 0], [-side * 0.7, 3.1, 0], 0.08, 'black steel'); M.lantern(-side * 1.15, 3.2, 0, { big: 1.25, halo: true }); }
      else { m.color(1.7); m.beam([0, -0.8, 0], [side * 0.12, 3.6, 0.06], 0.24, 'timber'); m.beam([side * 0.1, 3.4, 0], [-side * 1.5, 3.75, 0], 0.17, 'timber'); m.beam([side * 0.05, 2.5, 0], [-side * 0.8, 3.5, 0], 0.12, 'timber'); m.color(); M.lantern(-side * 1.35, 3.7, 0, { big: 1.25, halo: true }); }
      m.back(); M.take(p.x, p.z, 1);
      break;
    }
  }
}

// where a route leaves: an oak fingerpost on the corner between the two roads, with a board for each. liven() letters them
function fingerposts(M) {
  const { m, track, main, e } = M; M.boards = [];
  for (const cut of track.cuts) {
    const at = cut.samples.findIndex((p) => { const q = main.sample(main.nearest(p)); return Math.hypot(p.x - q.x, p.z - q.z) > e + cut.half + 0.9 + 3; }); if (at < 0) continue;
    const s = main.nearest(cut.samples[at]), a = main.point(s, cut.side * e), b = cut.point(at * cut.step, -cut.side * (cut.half + 0.9)), p = a.lerp(b, 0.5), y = track.groundHeight(p.x, p.z), turn = main.sample(s - 14).heading + Math.PI, way = -cut.side;
    m.at(p.x, y, p.z, turn); m.color(1.6).beam([0, -0.8, 0], [0.04, 5.5, 0], 0.34).color(1.2); m.round(0, 0, [[0.85, -0.4], [0.62, 0.42]], 'wall', { sides: 7, metres: 2.6 });
    for (const [h, to, text] of [[4.52, way, cut.plan.name], [3.52, -way, cut === track.cuts[0] ? 'Whispering Woods' : 'Moonfall Bridge']]) {
      const x0 = to < 0 ? -3.3 : -0.35, x1 = to < 0 ? 0.35 : 3.3, tip = to < 0 ? x0 : x1; m.color(1.5).box(x0, x1, h, h + 0.78, 0.18, 0.28, 'timber', { metres: 2 });
      for (const z of [0.18, 0.28]) m.tri(v(tip, h, z), v(tip, h + 0.78, z), v(tip + to * 0.55, h + 0.39, z), 'timber', [[0, 0], [0, 0.4], [0.3, 0.2]], v(0, 0, z - 0.23)); for (const q of [0, 0.78]) m.quad(v(tip, h + q, 0.18), v(tip, h + q, 0.28), v(tip + to * 0.55, h + 0.39, 0.28), v(tip + to * 0.55, h + 0.39, 0.18), 'timber', v(0, q - 0.39, 0));
      M.boards.push({ at: M.world((x0 + x1) / 2, h + 0.39, 0.29), turn, text });
    }
    m.color(1.6).beam([0, 5.4, 0], [-way * 0.95, 5.52, 0.3], 0.13).color(); M.lantern(-way * 0.85, 5.5, 0.3, { big: 1.1, halo: true }); m.back(); M.take(p.x, p.z, 1.6);
  }
}

// ---------------------------------------------------------------- pieces of building

// a roof with a ridge along x: sags in the middle, hangs over, with thick edges
export function gable(m, x0, x1, z0, z1, y, rise, { kind = 'thatch', over = 0.7, sag = 0.22, ends = 'plaster', twist = 0 } = {}) {
  const n = 4, mid = (z0 + z1) / 2, X = (k) => lerp(x0 - over, x1 + over, k / n), drop = (k) => -sag * Math.sin(k / n * Math.PI), eave = y - over * rise / ((z1 - z0) / 2) * 0.75;
  const ridge = (k) => v(X(k), y + rise + drop(k), mid + twist * (k / n - 0.5)), low = (k, s) => v(X(k), eave + drop(k) * 0.5, s > 0 ? z1 + over : z0 - over), knee = (k, s) => low(k, s).lerp(ridge(k), 0.42).add(v(0, -0.16, 0)); // bent a little, like a witch's hat
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
    const a = low(k, s), b = low(k + 1, s), c = knee(k + 1, s), d = knee(k, s), g = ridge(k + 1), h = ridge(k);
    m.color(1.5); m.quad(a, b, c, d, kind, v(0, 1, s), { metres: 3.4, u: X(k) / 3.4 }); m.quad(d, c, g, h, kind, v(0, 1, s), { metres: 3.4, u: X(k) / 3.4, w: a.distanceTo(d) / 3.4 });
    m.color(0.5); const down = v(0, -0.22, 0); m.quad(a.clone().add(down), b.clone().add(down), g.clone().add(down), h.clone().add(down), 'timber', v(0, -1, -s)); m.color(0.9); m.quad(a, b, b.clone().add(down), a.clone().add(down), 'timber', v(0, 0, s));
  }
  for (const [k, x, s] of [[0, x0, -1], [n, x1, 1]]) {
    const top = v(x, y + rise * 0.98, mid), l = v(x, y, z0), r = v(x, y, z1);
    m.color(1.1); m.tri(l, r, top, ends, [[0, 0], [(z1 - z0) / 4, 0], [(z1 - z0) / 8, rise / 4]], v(s, 0, 0)); m.color(1.35);
    for (const side of [-1, 1]) { const a = low(k, side), b = knee(k, side), c = ridge(k); m.beam([a.x, a.y - 0.1, a.z], [b.x, b.y - 0.08, b.z], 0.26, 'timber'); m.beam([b.x, b.y - 0.08, b.z], [c.x, c.y, c.z], 0.26, 'timber'); }
    m.beam([x + s * 0.06, y + 0.05, z0], [x + s * 0.06, y + 0.05, z1], 0.24, 'timber'); m.beam([x + s * 0.06, y, mid], [x + s * 0.06, y + rise * 0.9, mid], 0.2, 'timber'); m.beam([x + s * 0.06, y + rise * 0.42, lerp(z0, mid, 0.45)], [x + s * 0.06, y + rise * 0.42, lerp(z1, mid, 0.45)], 0.18, 'timber');
  }
  for (let k = 0; k < n; k++) { const a = ridge(k), b = ridge(k + 1); m.color(1.1); m.beam([a.x, a.y + 0.05, a.z], [b.x, b.y + 0.05, b.z], 0.3, 'timber'); }
  m.color();
}
// timber framing on the front (+z) of a box: posts, rails and crossed braces
export function framing(m, x0, x1, y0, y1, z, bays, face = 1) {
  m.color(1.35);
  for (let k = 0; k <= bays; k++) { const x = lerp(x0, x1, k / bays); m.beam([x, y0, z], [x, y1, z], 0.24, 'timber', 0.2); }
  for (const y of [y0 + 0.1, (y0 + y1) / 2, y1 - 0.1]) m.beam([x0, y, z], [x1, y, z], 0.22, 'timber', 0.18);
  for (let k = 0; k < bays; k++) if ((k + bays) % 2 || bays < 3) { const a = lerp(x0, x1, k / bays), b = lerp(x0, x1, (k + 1) / bays), h = (y0 + y1) / 2, up = k % 4 < 2; m.beam([a, up ? y0 : h, z], [b, up ? h : y0, z], 0.17, 'timber', 0.14); }
  m.color();
}
export function pane(m, x, y, z, wide, high, kind = 'warm window', power = 1.35) { // a lit window in a frame, looking to +z
  m.color(power); m.quad(v(x - wide / 2, y, z + 0.07), v(x + wide / 2, y, z + 0.07), v(x + wide / 2, y + high, z + 0.07), v(x - wide / 2, y + high, z + 0.07), kind, v(0, 0, 1)); m.color(1.3); m.beam([x - wide / 2 - 0.15, y - 0.06, z + 0.12], [x + wide / 2 + 0.15, y - 0.06, z + 0.12], 0.18, 'timber', 0.34); m.color();
}
function chimney(M, x, z, y0, y1, wide = 1.1) {
  const { m } = M; m.color(1.2); m.box(x - wide / 2, x + wide / 2, y0, y1, z - wide / 2, z + wide / 2, 'wall', { metres: 3 }); m.color(1.5); m.box(x - wide * 0.65, x + wide * 0.65, y1 - 0.5, y1 - 0.15, z - wide * 0.65, z + wide * 0.65, 'flag'); m.color();
  for (const k of [-0.25, 0.25]) m.round(x + k * wide, z, [[0.17, y1], [0.13, y1 + 0.5]], 'leather', { sides: 6, cap: false });
  M.smokes.push(M.world(x, y1 + 0.6, z));
}
export function barrel(m, x, y, z, size = 1) { m.color(1.9).round(x, z, [[0.33 * size, y], [0.42 * size, y + 0.45 * size], [0.33 * size, y + 0.95 * size]], 'timber', { sides: 8, metres: 1.6 }).color(); for (const h of [0.2, 0.7]) m.round(x, z, [[0.4 * size, y + h * size], [0.41 * size, y + (h + 0.08) * size]], 'black steel', { sides: 8, cap: false }); }
export function crate(m, x, y, z, size, turn = 0) { m.at(x, y, z, turn).color(2.1).box(-size / 2, size / 2, 0, size, -size / 2, size / 2, 'timber', { metres: 1.7 }).color(1.3); for (const k of [-1, 1]) { m.beam([-size / 2, 0.06, k * size / 2], [size / 2, size - 0.06, k * size / 2], 0.1); for (const q of [-1, 1]) m.beam([q * size / 2, 0, k * size / 2], [q * size / 2, size, k * size / 2], 0.12); } m.color().back(); }
function cart(m, x, y, z, turn) {
  m.at(x, y, z, turn).color(1.9); m.box(-1.1, 1.1, 0.85, 0.98, -1.8, 1.8, 'timber', { metres: 2 }); for (const s of [-1, 1]) { m.at(s * 1.1, 0.95, 0, 0, 1, 0, -s * 0.25).box(-0.05, 0.05, 0, 0.65, -1.8, 1.8, 'timber', { metres: 2 }).back(); m.beam([s * 0.7, 0.85, 1.7], [s * 0.6, 0.25, 4.2], 0.12);
    m.at(s * 1.32, 0.8, -0.2, Math.PI / 2); for (let k = 0; k < 8; k++) { const a = k / 8 * TURN, b = (k + 1) / 8 * TURN; m.beam([Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0], [Math.cos(b) * 0.78, Math.sin(b) * 0.78, 0], 0.13); if (k < 4) m.beam([Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0], [-Math.cos(a) * 0.78, -Math.sin(a) * 0.78, 0], 0.07); } m.back(); }
  m.color(); barrel(m, 0.4, 0.98, -0.9); barrel(m, -0.45, 0.98, -0.7); m.lump(0.1, 1.25, 0.6, [0.6, 0.35, 0.6], 'leather', { sides: 6 }); m.back();
}
function bench(m, x, y, z, turn, long = 1.9) { m.at(x, y, z, turn).color(1.9).box(-long / 2, long / 2, 0.42, 0.52, -0.2, 0.2, 'timber', { metres: 2 }); for (const s of [-1, 1]) m.box(s * long * 0.38 - 0.06, s * long * 0.38 + 0.06, 0, 0.42, -0.17, 0.17, 'timber'); m.color().back(); }
function cottage(M, r, u, turn, wide, deep, high, { roof = 'thatch', rise = deep * 0.75, stack = true, door = 0 } = {}) {
  const { m, track } = M, p = onMap([r, u]); if (!M.free(p.x, p.z, Math.max(wide, deep) * 0.55, 3)) return;
  const y = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => track.groundHeight(p.x + a * wide / 2, p.z + b * deep / 2)));
  m.at(p.x, y, p.z, turn); m.color(1.15); m.box(-wide / 2, wide / 2, -1.5, 1.4, -deep / 2, deep / 2, 'wall', { metres: 3, skip: 'tb' }); m.color(1.15, 1.05, 1); m.box(-wide / 2 - 0.12, wide / 2 + 0.12, 1.4, high, -deep / 2 - 0.12, deep / 2 + 0.12, 'plaster', { skip: 't' }); m.color();
  for (const s of [1, -1]) { m.at(0, 0, 0, s > 0 ? 0 : Math.PI); framing(m, -wide / 2 - 0.12, wide / 2 + 0.12, 1.4, high, deep / 2 + 0.16, Math.round(wide / 1.6)); for (const k of [-0.3, 0.3]) pane(m, k * wide, 1.9, deep / 2 + 0.18, 1, 1.35); m.back(); m.at(0, 0, 0, s * Math.PI / 2); framing(m, -deep / 2 - 0.12, deep / 2 + 0.12, 1.4, high, wide / 2 + 0.16, 2); pane(m, 0, high - 0.3, wide / 2 + 0.1, 0.9, 1.2); m.back(); }
  m.color(1.5); m.quad(v(door - 0.6, 0, deep / 2 + 0.24), v(door + 0.6, 0, deep / 2 + 0.24), v(door + 0.6, 2.2, deep / 2 + 0.24), v(door - 0.6, 2.2, deep / 2 + 0.24), 'door', v(0, 0, 1)); m.color();
  gable(m, -wide / 2, wide / 2, -deep / 2, deep / 2, high, rise, { kind: roof }); if (stack) chimney(M, wide * 0.32, -deep * 0.2, 0, high + rise + 0.6, 0.9);
  M.lantern(door + 1.1, 2.7, deep / 2 + 0.6); m.back();
  M.take(p.x, p.z, Math.hypot(wide, deep) / 2 + 0.5);
}
// a round castle tower with battlements and a slate spire; y0 is where it stands
export function tower(M, x, z, y0, radius, top, { spire = 1.9, sides = 10, lit = 3, banner = null, corbel = true, flare = 1.22 } = {}) {
  const { m, track } = M; m.at(x, y0, z); const h = top - y0;
  m.color(1.12).round(0, 0, [[radius * flare, 0], [radius * Math.min(flare, 1.02), h * 0.14], [radius, h * 0.2], [radius * 0.95, h - 1.6]], 'wall', { sides, cap: false }); m.color(1.4).round(0, 0, [[radius * 1.03, h * 0.55], [radius * 1.03, h * 0.55 + 0.45]], 'flag', { sides, cap: false });
  const R = corbel ? radius * 1.2 : radius; m.color(1.25).round(0, 0, [[radius * 0.95, h - 1.6], [R, h - 0.6], [R, h + 0.6]], 'wall', { sides, cap: false }); m.color(1).round(0, 0, [[R, h], [0.01, h + 0.02]], 'flag', { sides });
  for (let k = 0; k < sides; k++) if (corbel) { const a = (k + 0.5) / sides * TURN; m.at(Math.sin(a) * R * 0.95, h + 0.6, Math.cos(a) * R * 0.95, a).color(1.35).box(-R * 0.19, R * 0.19, 0, 0.75, -0.25, 0.25, 'wall').color().back(); }
  if (spire) { const r = corbel ? radius * 0.86 : radius * 1.2, b = h + (corbel ? 0.02 : 0.4); if (corbel) m.color(1.15).round(0, 0, [[r * 0.86, b], [r * 0.86, b + radius * 0.7]], 'wall', { sides, cap: false }); const q = b + (corbel ? radius * 0.62 : 0), tall = radius * spire * 1.6; m.color(1.7).round(0, 0, [[r * 1.12, q], [r * 0.72, q + tall * 0.24], [r * 0.34, q + tall * 0.62], [0.03, q + tall]], 'roof', { sides, metres: 3.4 }).color(); m.beam([0, q + tall - 0.2, 0], [0, q + tall + 1.5, 0], 0.1, 'gold'); M.pennants?.push?.(M.world(0, q + tall + 1.4, 0)); }
  for (let k = 0; k < lit; k++) for (const a of [k * 2.3 + x, k * 2.3 + x + 2.9]) { const y = h * (0.36 + 0.52 * k / Math.max(1, lit)); m.at(0, 0, 0, Math.round(a / TURN * sides) / sides * TURN + Math.PI / sides); pane(m, 0, y, radius * Math.cos(Math.PI / sides) * 0.985, Math.min(1.1, radius * 0.45), Math.min(1.9, radius * 0.75), k % 3 === 2 ? 'cold window' : 'warm window'); m.back(); }
  if (banner !== null) { m.at(0, 0, 0, banner); M.banners.push(...hang(M, 0, h * 0.86, radius * 1.02, radius * 0.8, h * 0.34)); m.back(); }
  m.back();
}
// where a banner hangs, for the waving cloth in moonlight-life.js
export function hang(M, x, y, z, wide, long, kind = 'violet banner') { const { m } = M; m.beam([x - wide * 0.62, y + 0.05, z + 0.05], [x + wide * 0.62, y + 0.05, z + 0.05], 0.1, 'gold'); return [{ a: M.world(x - wide / 2, y, z + 0.08), b: M.world(x + wide / 2, y, z + 0.08), long, kind }]; }

// how far down the legs of a gate can go: to `foot`, or, where that would stand on a road below, only a corbel's height under the deck
function footing(M, p, heading, xs, zs, foot, high) { return M.blocks(p, heading, xs, zs, p.y + foot, p.y + high, 0.6) ? (M.blocks(p, heading, xs, zs, p.y - 2.2, p.y + high, 0.3) ? null : -2.2) : foot; }
// the first place from s on (step by step, `way` along the road) where both legs of a gate stand clear of every road
function gateSpot(M, ribbon, s, way, leg, deep, most = 26) {
  for (let far = 0; far < most; far += 1) { const p = ribbon.point(s + way * far), half = ribbon.edge + 0.55, h = ribbon.sample(s + way * far).heading; if ([-1, 1].every((side) => !M.blocks(p, h, side < 0 ? [-half - leg, -half] : [half, half + leg], [-deep / 2, deep / 2], p.y - 0.3, p.y + 6, 0.9))) return s + way * far; }
  return null;
}
// a portcullis pulled up into its slot: a row of teeth under the arch, never lower than a jumping kart
function teeth(m, half, tall) {
  const line = archLine(half * 2, tall, 6), high = (x) => { const k = line.findIndex(([q]) => q >= x), [a, b] = [line[k - 1], line[k]]; return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); };
  m.color(0.9); for (let k = -4; k <= 4; k++) { const x = k * half / 4.8, y = high(x), long = Math.min(1.25, y - 4.7); if (long < 0.45) continue; m.beam([x, y + 0.1, 0], [x, y - long + 0.4, 0], 0.14, 'black steel'); m.round(x, 0, [[0.001, y - long], [0.13, y - long + 0.4]], 'black steel', { sides: 4, cap: false }); } m.color();
}
// a frame of pale stone round the arch, on both faces
function archTrim(m, half, tall, deep, base = 0) { const line = [[-half, base], ...archLine(half * 2, tall, 5), [half, base]].map(([x, y]) => [x + Math.sign(x) * 0.27, y + (y > base ? 0.12 : 0)]); m.color(1.6); for (const z of [-1, 1]) for (let k = 0; k + 1 < line.length; k++) m.beam([...line[k], z * deep / 2], [...line[k + 1], z * deep / 2], 0.5, 'flag', 0.3); m.color(); }

// a gate across the road at s: two towers with an arch between them. `tall` metres of room under the point
function gatehouse(M, ribbon, s, { tall = 8.5, high = 12, deep = 3.4, leg = 3, towers = true, kind = 'wall', inner = leg, foot = null, banners = 'violet banner', top = true } = {}) {
  const { m } = M, p = ribbon.point(s), here = ribbon.sample(s), half = ribbon.edge + 0.55, legs = { [-1]: leg, [1]: inner }, base = {};
  for (const side of [-1, 1]) base[side] = footing(M, p, here.heading, side < 0 ? [-half - leg, -half] : [half, half + inner], [-deep / 2, deep / 2], foot ?? -1.5, high) ?? -0.9;
  m.at(p.x, p.y, p.z, here.heading); m.color(1.2); m.archway([half + leg - 0.1, half + inner - 0.1], high, half * 2, tall, -deep / 2, deep / 2, kind, { sides: 6, base: [base[-1], base[1]] }); m.color();
  archTrim(m, half, tall, deep, 0);
  if (top) { m.color(1.2); for (let x = -half - leg * 0.4; x < half + inner * 0.5; x += 1.9) for (const z of [-1, 1]) m.box(x, x + 1.05, high, high + 0.9, z * (deep / 2 - 0.22) - 0.22, z * (deep / 2 - 0.22) + 0.22, 'wall'); m.color(); }
  for (const side of [-1, 1]) {
    const t = legs[side], r = t * 0.66, x = side * (half + r * 1.24 + 0.1); if (!towers || t < 2) continue;
    const down = footing(M, p, here.heading, [x - r * 1.24, x + r * 1.24], [-r * 1.24, r * 1.24], foot ?? -1.5, high); if (down === null) continue; // a road goes past here: just the wall then
    const q = p.clone().add(v(Math.cos(here.heading) * x, 0, -Math.sin(here.heading) * x)); m.back(); tower(M, q.x, q.z, p.y + down, r, p.y + high + 2.6, { spire: 2.2, sides: 8, lit: 2 }); m.at(p.x, p.y, p.z, here.heading);
    if (down === -2.2 && foot !== -2.2) m.color(1.1).round(x, 0, [[r * 0.35, down - 2.6], [r * 1.22, down]], 'wall', { sides: 8, cap: false }).color();
  }
  for (const z of [-1, 1]) { m.at(0, 0, 0, z < 0 ? Math.PI : 0); for (const side of [-1, 1]) M.torch(side * (half + 0.55), 3.4, deep / 2 + 0.1); if (banners) M.banners.push(...[-1, 1].flatMap((side) => hang(M, side * (half * 0.62), high - 0.3, deep / 2 + 0.03, 1.5, Math.max(1.6, high - tall + 0.9), banners))); if (high - tall > 1.6) pane(m, 0, tall + 0.7, deep / 2, 1.2, Math.min(2, high - tall - 0.9), 'warm window'); m.back(); }
  teeth(m, half, tall);
  m.back(); (M.gates ??= []).push({ ribbon, s, half, tall, name: 'gatehouse' });
}

// ---------------------------------------------------------------- A. the tavern and its village

function tavern(M) {
  const { m, track, main, e } = M, face = main.point(track.along({ at: [90, -28] })), at = onMap([66.5, -31]), y = track.groundHeight(at.x, at.z) - 0.1, turn = Math.atan2(face.x - at.x, face.z - at.z);
  M.banners = []; M.pennants = []; M.take(at.x, at.z, 13.5); M.tavern = { x: at.x, y, z: at.z, turn };
  m.at(at.x, y, at.z, turn);
  // the hall: uneven stones below, a jettied floor of beams and plaster above
  m.color(1.25); m.box(-8, 7, -1.5, 3.5, -4.6, 4.4, 'wall', { metres: 3.2, skip: 'tb' }); for (let k = 0; k < 26; k++) { const x = -8 + (k * 0.61 % 15), h = (k * 1.37) % 3; m.lump(x, h, 4.42, [0.34, 0.2, 0.14], 'rock', { sides: 5, rings: 3 }); }
  m.color(1.35, 1.2, 1.1); m.box(-8.6, 7, 3.5, 6.7, -4.9, 5.1, 'plaster', { skip: 't' }); m.color(1.3); for (let k = 0; k <= 12; k++) m.beam([-8.4 + k * 1.27, 3.4, 4.2], [-8.4 + k * 1.27, 3.42, 5.35], 0.26); m.color();
  framing(m, -8.6, 7, 3.5, 6.7, 5.16, 8); for (const x of [-7.5, -3.65, 0.25, 4.1]) pane(m, x + 0.35, 4.3, 5.2, 1.35, 1.75); for (const x of [-6.6, -3.9, 2.2]) pane(m, x, 1.2, 4.42, 1.5, 1.6);
  m.at(0, 0, 0, Math.PI); framing(m, -7, 8.6, 3.5, 6.7, 4.96, 8); for (const x of [-5, -1, 3, 7]) pane(m, x, 4.3, 5, 1.2, 1.6); m.back(); m.at(0, 0, 0, -Math.PI / 2); framing(m, -4.9, 5.1, 3.5, 6.7, 8.66, 4); pane(m, 1.4, 4.3, 8.7, 1.2, 1.6); pane(m, 0, 8, 8.65, 1.3, 1.9); pane(m, 0, 1, 8, 1.3, 1.6); m.back();
  gable(m, -8.6, 7.2, -4.9, 5.1, 6.7, 7.2, { sag: 0.55, over: 0.95, twist: 0.7 });
  for (const x of [-5.6, -0.6]) { m.at(x, 7.7, 3.4, 0); m.color(1.3, 1.15, 1.05); m.box(-1.05, 1.05, -0.8, 1.7, -2, 1.1, 'plaster', { skip: 'tbn' }); m.color(); framing(m, -1.05, 1.05, -0.8, 1.7, 1.14, 1); pane(m, 0, 0, 1.16, 1.2, 1.45); m.at(0, 0, 0, Math.PI / 2); gable(m, -1.1, 2.2, -1.05, 1.05, 1.7, 1.7, { over: 0.45, sag: 0.05 }); m.back().back(); } // dormers
  // the wing: three storeys, each leaning out further than the one below
  m.at(9.6, 0, 1.4); m.color(1.2); m.box(-3.4, 3.4, -1.5, 3.7, -5.6, 5.2, 'wall', { metres: 3.2, skip: 'tb' }); m.color(1.35, 1.2, 1.1); m.box(-3.8, 3.8, 3.7, 6.7, -5.8, 5.7, 'plaster', { skip: 't' }); m.box(-4.2, 4.2, 6.7, 9.6, -6, 6.2, 'plaster', { skip: 't' }); m.color(1.3); for (let k = 0; k <= 6; k++) { m.beam([-3.6 + k * 1.2, 3.6, 5], [-3.6 + k * 1.2, 3.6, 5.95], 0.26); m.beam([-3.9 + k * 1.3, 6.6, 5.5], [-3.9 + k * 1.3, 6.6, 6.45], 0.26); } m.color();
  framing(m, -3.8, 3.8, 3.7, 6.7, 5.76, 4); framing(m, -4.2, 4.2, 6.7, 9.6, 6.26, 5); for (const x of [-1.9, 1.9]) { pane(m, x, 4.4, 5.78, 1.4, 1.75); pane(m, x, 7.3, 6.28, 1.4, 1.75); } pane(m, 0, 10.5, 6.3, 1.5, 2); pane(m, 0, 1.1, 5.2, 2.1, 1.9);
  for (const s of [-1, 1]) { m.at(0, 0, 0, s * Math.PI / 2); framing(m, -5.7, 5.8, 3.7, 6.7, 3.86, 5); framing(m, -6.2, 6, 6.7, 9.6, 4.26, 5); for (const x of [-3, 0.6, 3.6]) pane(m, x, 7.3, 4.28, 1.2, 1.6); pane(m, 1, 4.4, 3.88, 1.2, 1.6); m.back(); }
  m.at(0, 0, 0, Math.PI / 2); gable(m, -6.2, 6, -4.2, 4.2, 9.6, 7.4, { sag: 0.4, over: 0.95, twist: -0.6 }); m.back().back();
  // a round stair tower on the corner with a hat that has slipped
  m.color(1.25).round(-8.7, 4.2, [[2.5, -1.5], [2.25, 0.6], [2.2, 7.2]], 'wall', { sides: 10, metres: 3.2, cap: false }); m.color(1.3, 1.15, 1.05).round(-8.7, 4.2, [[2.2, 7.2], [2.65, 7.8], [2.65, 10.2]], 'plaster', { sides: 10, cap: false }).color(); m.at(-8.7, 0, 4.2); for (let k = 0; k < 10; k++) { m.at(0, 0, 0, (k + 0.5) / 10 * TURN); m.color(1.35).beam([-0.8, 7.8, 2.5], [-0.8, 10.2, 2.5], 0.2).beam([-0.85, 9, 2.54], [0.85, 9, 2.54], 0.16).color(); if (k % 2 === 0) pane(m, 0, 8.3, 2.5, 0.95, 1.45); if (k === 1 || k === 9) pane(m, 0, 3.6, 2.08, 0.8, 1.4); m.back(); } m.at(0, 10.1, 0, 0, 1, 0.05, 0.07).color(1.5).round(0, 0, [[3.35, -0.25], [2.1, 1.7], [1.05, 4.4], [0.5, 6.4], [0.02, 8.2]], 'thatch', { sides: 10, metres: 3.4 }).color().beam([0, 8, 0], [0.1, 9.6, 0], 0.1, 'gold'); m.back().back();
  chimney(M, -3.2, -3.6, 0, 15.2, 1.5); chimney(M, 12.9, -1, 0, 18, 1.35); chimney(M, 4.6, -4.9, -1, 13.6, 1.2);
  // the porch and its door
  m.color(1.4); for (const x of [-1.9, 1.5]) { m.beam([x, -0.4, 6.4], [x, 3.1, 6.4], 0.32); m.beam([x, 2.3, 6.4], [x + (x < 0 ? 0.8 : -0.8), 3.1, 6.4], 0.18); } m.beam([-2.3, 3.1, 6.4], [1.9, 3.1, 6.4], 0.34); m.box(-2.4, 2, 0, 0.18, 4.4, 6.9, 'flag'); m.box(-2, 1.6, -0.3, 0.1, 6.9, 7.5, 'flag'); m.color(1.5); m.quad(v(-2.6, 2.95, 7.2), v(2.2, 2.95, 7.2), v(2, 4.3, 4.9), v(-2.4, 4.3, 4.9), 'thatch', v(0, 1, 1), { metres: 3 }); m.color(1.9); m.quad(v(-1.1, 0.18, 4.5), v(0.7, 0.18, 4.5), v(0.7, 2.85, 4.5), v(-1.1, 2.85, 4.5), 'door', v(0, 0, 1)); m.color();
  for (const x of [-2.1, 1.7]) M.lantern(x, 3, 6.9, { big: 1.1 }); for (const x of [-6, 5.6]) { m.beam([x, 3.2, 4.6], [x, 3.4, 6.1], 0.16); M.lantern(x, 3.35, 6, { big: 1.2 }); } M.lantern(9.6, 3.45, 7.2, { big: 1.4 }); m.beam([9.6, 3.4, 5.2], [9.6, 3.5, 7.4], 0.18);
  M.banners.push(...hang(M, 7.1, 6.5, 5.9, 1, 2.3, 'red banner'), ...hang(M, 12.2, 6.5, 6.4, 1, 2.3));
  // everything people leave outside
  bench(m, -5.2, 0, 6.2, 0.05); bench(m, 4.4, 0, 6.3, -0.1); for (const [x, z] of [[-3.1, 5.5], [-3.7, 6.3], [6, 7.4], [6.8, 7.1], [13.7, 5]]) barrel(m, x, 0, z, 1.05); barrel(m, 6.4, 1, 7.25, 1); crate(m, 13.8, 0, 7, 1, 0.3); crate(m, 13.2, 0, 8.3, 0.8, 0.9); crate(m, 13.7, 1, 7.1, 0.7, 0.6); cart(m, -12.6, 0, 7.5, 0.7);
  for (let k = 0; k < 14; k++) m.limb([[-10.8 + (k % 5) * 0.42, 0.2 + Math.floor(k / 5) * 0.38, -3.6, 0.2], [-10.8 + (k % 5) * 0.42, 0.2 + Math.floor(k / 5) * 0.38, -1.4, 0.2]], 'flora', { sides: 6, ...BARK });
  m.color(1.6); m.box(-6.5, -4.3, 0.75, 0.86, 8.3, 9.4, 'timber', { metres: 2 }); for (const x of [-6.2, -4.6]) m.box(x, x + 0.14, 0, 0.75, 8.5, 9.2, 'timber'); m.color(); bench(m, -5.4, 0, 9.9, 0); bench(m, -5.4, 0, 7.8, 0); m.round(-5.1, 8.8, [[0.1, 0.86], [0.12, 1.12]], 'gold', { sides: 6 }); m.round(-5.7, 9, [[0.1, 0.86], [0.12, 1.12]], 'gold', { sides: 6 });
  m.back();
  // the sign on its own oak post by the road, creaking in the wind
  const sp = main.point(track.along({ at: [90, -28] }) + 4, e + 3.1); m.at(sp.x, track.groundHeight(sp.x, sp.z), sp.z, main.sample(track.along({ at: [90, -28] })).heading + Math.PI); m.color(1.5).beam([0, -0.8, 0], [0.1, 6.2, 0], 0.42).beam([0.1, 5.8, 0], [2.9, 6, 0], 0.26).beam([0.1, 4.3, 0], [1.6, 5.85, 0], 0.2).color(); for (let k = 0; k < 5; k++) m.lump(Math.sin(k * 1.3) * 0.6, 0.1, Math.cos(k * 1.3) * 0.6, [0.4, 0.35, 0.4], 'rock', { sides: 5, rings: 3 }); M.lantern(0.55, 5.7, 0.35, { big: 1.2 }); M.sign = { at: M.world(1.75, 5.85, 0), turn: main.sample(track.along({ at: [90, -28] })).heading + Math.PI }; m.back();

  // the arch over the start: two timber towers on stone feet, a gallery between them with the name on it
  const s0 = main.point(0), half = e + 0.8; m.at(s0.x, s0.y, s0.z, main.sample(0).heading); 
  for (const s of [-1, 1]) { const x = s * (half + 0.75); m.color(1.3).round(x, 0, [[1.5, -1.5], [1.25, 1.2], [1.15, 2.2]], 'wall', { sides: 8, metres: 3 }).color(1.4); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.beam([x + a * 0.8, 2, b * 0.8], [x + a * 0.68, 9.4, b * 0.68], 0.3); for (const h of [3.6, 5.6, 7.6]) for (const z of [-0.75, 0.75]) { m.beam([x - 0.75, h, z], [x + 0.75, h, z], 0.2); m.beam([x - 0.75, h, z], [x + 0.75, h + 2, z], 0.14); } m.color(1.3, 1.15, 1.05).box(x - 0.95, x + 0.95, 7.8, 9.6, -0.95, 0.95, 'plaster').color(); for (const z of [0, Math.PI]) { m.at(x, 0, 0, z); pane(m, 0, 8.1, 0.95, 0.9, 1.2); m.back(); } m.color(1.6).round(x, 0, [[1.75, 9.4], [0.95, 11], [0.4, 12.8], [0.02, 14.2]], 'roof', { sides: 8, metres: 3 }).color().beam([x, 14, 0], [x, 15.4, 0], 0.09, 'gold'); M.pennants.push(M.world(x, 15.3, 0)); for (const z of [-1.5, 1.5]) M.lantern(x - s * 1.4, 6.6, z * 0.6, { big: 1.25, halo: z > 0 }); }
  m.color(1.35); for (const z of [-0.7, 0.7]) { m.beam([-half, 6.6, z], [half, 6.6, z], 0.42); m.beam([-half, 8.2, z], [half, 8.2, z], 0.26); for (let k = -5; k <= 5; k++) m.beam([k * half / 5, 6.6, z], [k * half / 5, 8.2, z], 0.17); for (const s of [-1, 1]) m.beam([s * half, 4.4, z], [s * (half - 2.8), 6.5, z], 0.28); } m.box(-half, half, 6.72, 6.82, -0.75, 0.75, 'timber'); m.color();
  m.color(1.5); for (const z of [-1, 1]) m.quad(v(-half * 0.98, 8.25, z * 1.15), v(half * 0.98, 8.25, z * 1.15), v(half * 0.96, 9.5, 0), v(-half * 0.96, 9.5, 0), 'thatch', v(0, 1, z), { metres: 3 }); m.color();
  for (const k of [-0.72, 0.72]) M.banners.push(...hang(M, k * half, 6.4, -0.95, 1.7, 1.9, k > 0 ? 'violet banner' : 'red banner'));
  M.title = { at: M.world(0, 7.4, -0.95), turn: main.sample(0).heading + Math.PI }; m.back();
  for (const s of [-1, 1]) { const p = main.point(0, s * (half + 0.75)); M.take(p.x, p.z, 2); }
  // the village
  for (const h of [[112, -47, 1.4, 8, 6, 4], [109, -66, 0.9, 7, 6, 3.7], [103, -84, 0.5, 9, 6.5, 4.2], [84, -95, 0, 7.5, 6, 3.8], [66, -96, -0.2, 8.5, 6.5, 4], [125, -36, 1.2, 7, 6, 4.4], [122, -60, 1.3, 8, 6, 4], [60, -52, 1.2, 7, 5.6, 3.7], [47, -40, 0.8, 6.5, 5.5, 3.6]]) { const p = onMap(h), q = main.point(main.nearest(p)); cottage(M, h[0], h[1], Math.atan2(q.x - p.x, q.z - p.z) + (M.random() - 0.5) * 0.4, h[3], h[4], h[5], { roof: h[0] % 2 ? 'roof' : 'thatch', rise: h[4] * 0.85 }); }
  for (const [r, u] of [[105, -40], [81, -88], [52, -47], [74, -49]]) { const p = onMap([r, u]); if (!M.free(p.x, p.z, 2, 2)) continue; const g = track.groundHeight(p.x, p.z); cart(m, p.x, g, p.z, r); barrel(m, p.x + 2, g, p.z + 1); crate(m, p.x + 2.4, g, p.z - 0.6, 0.9, 0.5); M.take(p.x, p.z, 3); }
}

// ---------------------------------------------------------------- C. the Royal Citadel

function citadel(M) {
  const { m, track, main, e, castle, under } = M, L = main.length;
  // walls under the ramparts, down to the ground, with arches wherever a road goes through
  for (let i = 0; i < main.segments; i++) {
    const here = main.samples[i], s = i * main.step, t = s + main.step; if (!castle(here) || s >= M.wood[0]) continue;
    const ring = Math.hypot(here.x - KEEP.x, here.z - KEEP.z) > 27; if (!ring && here.y < 7) continue;
    for (const side of [-1, 1]) {
      const a = main.point(s, side * (e + 0.46)), b = main.point(t, side * (e + 0.46)), out = a.clone().sub(main.point(s)).setY(0), mid = a.clone().lerp(b, 0.5), low = [a, b].map((p) => under(p.x, p.z, here.y - 1, 1.3)), gap = Math.max(...low.map((q) => q ?? -99));
      const floor = gap > -99 ? Math.min(here.y - 0.9, gap + 5.6) : Math.min(track.groundHeight(a.x, a.z), track.groundHeight(b.x, b.z)) - 1.5;
      m.part('wall', () => { const bands = here.y - floor > 5 ? [floor, floor + 2.2, floor + 5, 0] : [floor, 0]; for (let q = 0; q + 1 < bands.length; q++) { const last = q + 2 === bands.length, g = 1.12 + 0.22 * Math.sin(i * 0.7 + q * 2); m.color(...(q === 0 && bands.length > 2 ? [0.66, 0.78, 0.72] : q === 1 ? [0.92, 0.98, 1] : [g, g, g * 1.03])); m.quad(v(a.x, bands[q], a.z), v(b.x, bands[q], b.z), last ? b.clone().setY(b.y - 0.8) : v(b.x, bands[q + 1], b.z), last ? a.clone().setY(a.y - 0.8) : v(a.x, bands[q + 1], a.z), 'wall', out, { u: s / 4, w: bands[q] / 4 }); }
        const back = out.clone().normalize().multiplyScalar(-0.6), A = a.clone().add(back), B = b.clone().add(back), at = (p, y) => v(p.x, y, p.z); // the same wall from inside, and its underside over a road
        m.color(0.85).quad(at(A, floor), at(B, floor), at(B, b.y - 0.8), at(A, a.y - 0.8), 'wall', back, { u: s / 4, w: floor / 4 }); if (gap > -99) m.quad(at(a, floor), at(b, floor), at(B, floor), at(A, floor), 'wall', v(0, -1, 0)); for (const [p, P, n] of [[a, A, v(-here.tx, 0, -here.tz)], [b, B, v(here.tx, 0, here.tz)]]) m.quad(at(p, floor), at(P, floor), at(P, p.y - 0.8), at(p, p.y - 0.8), 'wall', n); m.color(); });
      const far = Math.hypot(mid.x - KEEP.x, mid.z - KEEP.z) > 40, tall = here.y - floor;
      if (!far || tall < 7) continue;
      const p = main.point(s + 1, side * (e + 0.46)); m.at(p.x, 0, p.z, Math.atan2(out.x, out.z));
      if (i % 5 === 0) { m.color(1.25).box(-0.8, 0.8, floor, here.y - 4.2, -0.2, 1.3, 'wall').box(-0.8, 0.8, here.y - 4.2, here.y - 1.4, -0.2, 0.7, 'wall').color(1.6).quad(v(-0.8, here.y - 4.2, 1.3), v(0.8, here.y - 4.2, 1.3), v(0.8, here.y - 3.3, 0.7), v(-0.8, here.y - 3.3, 0.7), 'flag', v(0, 1, 1)).color(); }
      else if (i % 5 === 2) pane(m, 0.4, here.y - 5.6, 0.02, 1.4, 2.5); else if (i % 5 === 3 && i % 2) M.torch(0, Math.max(floor + 4.2, here.y - 9), 0.05);
      m.color(1.5).box(-1.05, 1.05, here.y - 1.55, here.y - 1.15, 0, 0.35, 'flag').color(); // a string course
      if (i % 20 === 7) M.banners.push(...hang(M, 0.4, here.y - 2, 0.35, 2.1, 5.4, i % 40 === 7 ? 'violet banner' : 'red banner'));
      m.back();
    }
  }
  // the keep in the middle of it all
  const k = KEEP, sides = 12, R = 8.7; M.take(k.x, k.z, 12);
  tower(M, k.x, k.z, 6.2, R, 37, { sides, spire: 0, lit: 0, flare: 1 }); tower(M, k.x, k.z, 37, 5.6, 53, { sides, spire: 2.1, lit: 3, flare: 1 });
  m.at(k.x, 0, k.z); for (let j = 0; j < sides; j++) { const a = (j + 0.5) / sides * TURN; m.at(0, 0, 0, a); const q = R * Math.cos(Math.PI / sides) * 0.97; for (const [y, h, n] of [[14.2, 3, 2], [20, 3.4, 3], [27, 3, 2]]) if (j % n === 0) pane(m, 0, y, q - 0.05, 1.6, h, j % 4 === 0 ? 'cold window' : 'warm window'); if (j % 3 === 1) { m.color(1.2).box(-0.9, 0.9, 6, 24, q - 0.3, q + 0.95, 'wall').color(); m.at(0, 24, q + 0.3); m.color(1.6).round(0, 0, [[1.05, 0], [0.5, 1.6], [0.02, 4.4]], 'roof', { sides: 4, turn: Math.PI / 4 }).color(); m.back(); } if (j % 4 === 2) M.torch(0, 11 + (j % 3), q + 0.05); if (j % 6 === 3) M.banners.push(...hang(M, 0, 34, q + 0.2, 3, 9)); m.back(); } m.back();
  for (let j = 0; j < 4; j++) { const a = j * TURN / 4 + 0.5, x = k.x + Math.sin(a) * R * 1.06, z = k.z + Math.cos(a) * R * 1.06; tower(M, x, z, 27, 1.7, 41, { sides: 8, spire: 2.6, lit: 2, corbel: false }); m.at(x, 0, z).color(1.2).round(0, 0, [[0.1, 23.6], [2.05, 27.2]], 'wall', { sides: 8, cap: false }).color().back(); }
  // towers along the outside, wherever no road is in the way
  for (const [deg, r, top, far] of [[2, 3.4, 25, 49.5], [34, 3.8, 30, 50], [92, 4.2, 33, 50.5], [118, 3.2, 24, 49], [146, 4, 29, 50], [176, 3, 22, 49], [-28, 3.2, 21, 49]]) {
    const a = deg * Math.PI / 180, p = onMap([40 + Math.cos(a) * far, 24 + Math.sin(a) * far]); let ok = false;
    for (const more of [0, 1.5, 3, 5]) { const x = p.x + (p.x - k.x) / far * more, z = p.z + (p.z - k.z) / far * more; if (track.ribbons.some((q) => q.samples.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < (q.edge + r * 1.2 + 0.6) ** 2))) continue; tower(M, x, z, track.groundHeight(x, z) - 1.5, r, top, { banner: Math.atan2(x - k.x, z - k.z), lit: 3 }); M.take(x, z, r * 1.4); ok = true; (M.towers ??= []).push({ x, z, top, r }); break; }
    if (!ok) (M.missing ??= []).push(deg);
  }
  // a high walk from the keep to the biggest tower, right over the ramparts
  for (const t of (M.towers ?? []).filter((q) => q.top >= 29).slice(0, 3)) {
    const a = v(k.x, 24.5, k.z), b = v(t.x, 24.5, t.z), dir = b.clone().sub(a), long = dir.length(), turn = Math.atan2(dir.x, dir.z); m.at(a.x, 24.5, a.z, turn); m.color(1.3).box(-1.2, 1.2, -0.7, 0, R - 0.5, long - t.r + 0.4, 'wall'); for (const s of [-1, 1]) { m.box(s * 1.2 - 0.18, s * 1.2 + 0.18, 0, 0.9, R - 0.5, long - t.r + 0.4, 'wall'); for (let q = R; q < long - t.r; q += 1.8) m.box(s * 1.2 - 0.18, s * 1.2 + 0.18, 0.9, 1.45, q, q + 0.9, 'wall'); }
    for (const [z0, way] of [[R - 0.4, 1], [long - t.r + 0.3, -1]]) for (let q = 0; q < 6; q++) { const u = q / 6, n = (q + 1) / 6, y = (f) => -0.7 - 7 * (1 - Math.sqrt(1 - (1 - f) ** 2)); for (const x of [-0.9, 0.9]) m.beam([x, y(u), z0 + way * u * 8], [x, y(n), z0 + way * n * 8], 0.5, 'wall'); } m.color(); m.back(); (M.walks ??= []).push({ a: v(a.x, 24.5, a.z).addScaledVector(dir, R / long), b: v(a.x, 24.5, a.z).addScaledVector(dir, (long - t.r) / long) });
  }
  // gates the road goes through
  const portal = main.samples.findIndex((p, i) => i * main.step < L * 0.4 && Math.hypot(p.x - k.x, p.z - k.z) < 45.5 && p.y < 3), exit = main.samples.findIndex((p, i) => i > portal + 5 && Math.hypot(p.x - k.x, p.z - k.z) > 44.6);
  M.portal = portal * main.step; M.exit = exit * main.step;
  // (nothing may stick up through a road that passes overhead: then the way out stands a little further in, or that road is gate enough)
  for (const [at, way] of [[M.portal, -1], [M.exit, 1]]) { let s = at; if (way > 0) for (let k = 0; k < 16; k++) { const q = main.point(at - way * k + way * 0.8); if (!M.blocks(q, main.sample(at - way * k).heading, [-e - 3.5, e + 3.5], [-1, 1], q.y + 4.7, q.y + 10.2, 0.4)) { s = at - way * k; break; } if (k === 15) s = null; } if (s === null) continue;
    const p = main.point(s + way * 0.8), h = main.sample(s).heading; m.at(p.x, p.y, p.z, h); m.color(1.35); m.archway(e * 2 + 7, 10.4, e * 2 + 1, 6, -1, 1, 'wall', { sides: 6, base: -1.5 }); m.color(); archTrim(m, e + 0.5, 6, 2); (M.gates ??= []).push({ ribbon: main, s: s + way * 0.8, half: e + 0.5, tall: 6, name: 'undercroft' }); m.at(0, 0, 0, way < 0 ? Math.PI : 0); for (const q of [-1, 1]) { M.torch(q * (e + 1.3), 3.2, 1.05); M.banners.push(...hang(M, q * (e + 1.9), 9.6, 1.05, 1.8, 4.4, 'violet banner')); } pane(m, 0, 7.4, 1, 2, 2.6); for (const q of [-3.4, 3.4]) pane(m, q, 7.4, 1, 1.4, 2.1); m.back().back(); }
  const top = (deg) => { const a = deg * Math.PI / 180, p = onMap([40 + Math.cos(a) * 36, 24 + Math.sin(a) * 36, 13]); return main.nearest(p); }, from = L * 0.72;
  const outer = (deg) => { let best = from, d = 1e9; for (let s = from; s < L; s += 2) { const p = main.sample(s), a = deg * Math.PI / 180, x = KEEP.x - Math.cos(a) * 36, z = KEEP.z + Math.sin(a) * 36, q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; best = s; } } return best; };
  for (const [deg, o] of [[20, {}], [104, { tall: 9.2, high: 13.4 }]]) gatehouse(M, main, outer(deg), { leg: 3.4, inner: 0.55, foot: -10, ...o });
  const into = track.along({ at: [6, -10] }); gatehouse(M, main, into + 13, { tall: 5.2, high: 5.6, leg: 1.4, top: false, towers: false, foot: -8, banners: null });
  // the undercroft: ribs, a painted vault, torches on every other pillar
  for (let i = 0; i < main.segments; i++) {
    const here = main.samples[i], s = i * main.step, t = s + main.step; if (s < M.portal || s > M.exit) continue; const covered = here.tunnel;
    const H = (d) => 5.75 - 1.9 * (Math.abs(d) / e) ** 3, n = 6; m.color(0.95);
    if (covered) for (let q = 0; q < n; q++) { const d0 = -e + 2 * e * q / n, d1 = -e + 2 * e * (q + 1) / n; m.quad(main.point(s, d0, H(d0)), main.point(s, d1, H(d1)), main.point(t, d1, H(d1)), main.point(t, d0, H(d0)), 'wall', v(0, -1, 0), { u: q, w: s / 4 }); }
    for (const side of [-1, 1]) { if (covered) { const a = main.point(s, side * e, -0.3), b = main.point(t, side * e, -0.3), o = main.point(s).sub(a).setY(0); m.color(1.1); m.quad(a, b, b.clone().setY(b.y + 4.3), a.clone().setY(a.y + 4.3), 'wall', o, { u: s / 4 }); }
      if (i % 4 === 0 && covered) { const p = main.point(s, side * (e + 0.2)); m.at(p.x, p.y, p.z, here.heading + (side > 0 ? -Math.PI / 2 : Math.PI / 2)); m.color(1.4).round(0, 0, [[0.55, -0.2], [0.55, 0.5], [0.36, 0.7], [0.34, 3.2], [0.6, 3.9]], 'flag', { sides: 8, metres: 3 }).color(); if (i % 8 === 0) M.torch(0, 2.7, 0.32); m.back(); } }
    if (i % 4 === 0 && covered) { m.color(1.4); for (let q = 0; q < 8; q++) { const d0 = -e + 2 * e * q / 8, d1 = -e + 2 * e * (q + 1) / 8, a = main.point(s, d0, H(d0) - 0.12), b = main.point(s, d1, H(d1) - 0.12); m.beam([a.x, a.y, a.z], [b.x, b.y, b.z], 0.42, 'flag'); } } m.color();
  }
  // the courtyard: its wall, gatehouses, a well, a yard of straw men and stalls
  const cut = track.cuts[0]; if (cut) {
    const out = cut.half + 6.2, step = 4; for (let s = 16; s < cut.length - 16; s += step) { const a = cut.point(s, -out), b = cut.point(s + step, -out); if (track.nearAnyRoad(a.x, a.z, 3) || track.nearAnyRoad(b.x, b.z, 3)) continue; const lo = Math.min(track.groundHeight(a.x, a.z), track.groundHeight(b.x, b.z)) - 1.5, high = 8.2, d = b.clone().sub(a), turn = Math.atan2(d.x, d.z), long = Math.hypot(d.x, d.z) + 0.12, y = Math.max(a.y, b.y);
      m.at(a.x, 0, a.z, turn); m.color(1.15).box(-1.3, 0, lo, y + high, 0, long, 'wall', { u: s / 4 }).color(1.35).box(-1.45, -1.05, y + high, y + high + 0.85, 0, long, 'wall').box(-0.32, 0.12, y + high, y + high + 0.5, 0, long, 'wall'); for (let q = 0; q < long - 0.5; q += 2) m.box(-0.32, 0.12, y + high + 0.5, y + high + 1.25, q, q + 1.05, 'wall'); m.color(); const n = Math.round(s / step); m.at(0, 0, long / 2, Math.PI / 2); if (n % 4 === 1) { M.torch(0, y + 3.4, 0.02); } if (n % 4 === 3) M.banners.push(...hang(M, 0, y + 7.4, 0.05, 1.9, 4.6, n % 8 === 3 ? 'red banner' : 'violet banner')); if (n % 4 === 2) pane(m, 0, y + 4.6, 0.02, 1, 1.8); m.back().back(); }
    for (const s of [15, cut.length * 0.5, cut.length - 15]) { const p = cut.point(s, -out - 1.6); if (!track.nearAnyRoad(p.x, p.z, 4)) { tower(M, p.x, p.z, track.groundHeight(p.x, p.z) - 1.5, 3, p.y + 15, { banner: null, lit: 3 }); M.take(p.x, p.z, 4.5); } }
    for (const [at, way] of [[16, 1], [cut.length - 16, -1]]) { const s = gateSpot(M, cut, at, way, 1.3, 2.2); if (s === null) continue; gatehouse(M, cut, s, { tall: 7.4, high: 9.8, leg: 1.3, towers: false, deep: 2.2 }); }
    const spot = (s, d) => { const p = cut.point(s, d); p.y = track.groundHeight(p.x, p.z); return p; };
    const well = spot(cut.length * 0.42, -cut.half - 3.4); m.at(well.x, well.y, well.z, 0.4); m.color(1.4).round(0, 0, [[1.05, -0.3], [1, 0.85], [0.75, 0.85], [0.75, 0.2]], 'wall', { sides: 9, metres: 2.4, cap: false }).color(1.5); for (const x of [-0.95, 0.95]) m.beam([x, 0, 0], [x, 2.4, 0], 0.17); m.beam([-1, 1.7, 0], [1, 1.7, 0], 0.13); m.color(); gable(m, -0.95, 0.95, -0.75, 0.75, 2.4, 0.8, { over: 0.25, sag: 0, ends: 'timber' }); m.back(); M.take(well.x, well.z, 2); cut.landmark = well;
    for (const [q, d] of [[0.3, -1], [0.58, -1], [0.66, -1]]) { const p = spot(cut.length * q, d * (cut.half + 3.2)); if (!M.free(p.x, p.z, 1.4, 1.2)) continue; barrel(m, p.x, p.y, p.z); crate(m, p.x + 1.1, p.y, p.z + 0.4, 0.95, 0.4); crate(m, p.x - 0.9, p.y, p.z + 0.9, 0.8, 0.2); m.beam([p.x + 0.2, p.y, p.z - 1.3], [p.x + 0.2, p.y + 1.9, p.z - 1.3], 0.14).beam([p.x - 0.5, p.y + 1.4, p.z - 1.3], [p.x + 0.9, p.y + 1.4, p.z - 1.3], 0.12); m.round(p.x + 0.2, p.z - 1.3, [[0.3, p.y + 0.8], [0.34, p.y + 1.5], [0.1, p.y + 1.6]], 'leather', { sides: 7 }); m.lump(p.x + 0.2, p.y + 1.95, p.z - 1.3, [0.2, 0.22, 0.2], 'leather', { sides: 6, rings: 3 }); M.take(p.x, p.z, 2.4); }
  }
}
// a king nobody remembers, in stone, leaning on his sword
export function statue(m, x, y, z, turn, size = 1, broken = false) {
  m.at(x, y, z, turn, size).color(1.5).box(-0.95, 0.95, -1.5, 1.1, -0.95, 0.95, 'wall', { metres: 2.6 }).box(-1.1, 1.1, 1.1, 1.35, -1.1, 1.1, 'flag').color(1.7);
  m.round(0, 0, [[0.62, 1.35], [0.5, 2.3], [0.42, 3], [0.56, 3.5], [0.4, 3.95]], 'rock', { sides: 7, squash: 0.75, metres: 3 }); for (const s of [-1, 1]) { m.limb([[s * 0.55, 3.65, 0, 0.17], [s * 0.6, 3, 0.25, 0.14], [s * 0.1, 2.75, 0.55, 0.11]], 'rock', { sides: 5 }); m.lump(s * 0.55, 3.72, 0, [0.24, 0.2, 0.24], 'rock', { sides: 6, rings: 3, rough: 0.1 }); }
  if (!broken) { m.lump(0, 4.35, 0.03, [0.25, 0.33, 0.27], 'rock', { sides: 7, rough: 0.08 }).round(0, 0, [[0.27, 4.5], [0.31, 4.75]], 'flag', { sides: 7, cap: false }); m.round(0, 0.2, [[0.05, 3.6], [0.2, 4.2]], 'rock', { sides: 5, cap: false }); }
  m.box(-0.07, 0.07, 1.35, 2.75, 0.5, 0.62, 'flag').box(-0.3, 0.3, 2.6, 2.72, 0.48, 0.64, 'flag').color().back();
}

// ---------------------------------------------------------------- E. the Arcane Ruins

function ruins(M) {
  const { m, track, main, e, random } = M, c = onMap([-48, 11]), ground = track.groundHeight(c.x, c.z), from = track.along({ at: [-29, 27] }) - 6, to = track.along({ at: [-49, -14] }) + 2;
  const column = (x, z, high, r, whole) => { const y = track.groundHeight(x, z) - 0.6; m.at(x, y, z, random() * 6, 1, (random() - 0.5) * 0.09, (random() - 0.5) * 0.09).color(1.5).box(-r * 1.5, r * 1.5, 0, 0.9, -r * 1.5, r * 1.5, 'flag').round(0, 0, [[r * 1.15, 0.9], [r, 1.4], [r * 0.9, high]], 'wall', { sides: 9, metres: 3 }); if (whole) m.round(0, 0, [[r * 0.9, high], [r * 1.35, high + 0.6]], 'flag', { sides: 9 }).box(-r * 1.5, r * 1.5, high + 0.6, high + 1.1, -r * 1.5, r * 1.5, 'flag'); m.color(); for (let k = 0; k < 3; k++) rune(m, 0, 2 + k * 1.05, r * 0.99, 0.42, k + Math.floor(x), k % 2 * 2.1); m.back(); M.take(x, z, r * 2); };
  let n = 0;
  for (let s = from; s < to; s += 6.5) for (const side of [1, -1]) {
    const out = side * (e + 2.9 + random() * 1.3), p = main.point(s, out); if (track.nearAnyRoad(p.x, p.z, 1.9) || !M.free(p.x, p.z, 1.9, 0.8)) continue; const kind = n++ % 4;
    if (kind < 2) column(p.x, p.z, 3.5 + random() * 5.5, 0.75 + random() * 0.25, random() < 0.45);
    else if (kind === 2) { M.crystal(p.x, track.groundHeight(p.x, p.z), p.z, 1.5 + random() * 0.9, n % 3 ? ICE : VIOLET); M.pillar(p.x, p.z, 0.45, p.y + 3); M.take(p.x, p.z, 1.2); }
    else { const y = track.groundHeight(p.x, p.z), a = random() * 6; for (let k = 0; k < 3; k++) m.color(1.4).at(p.x + Math.sin(a) * k * 1.15, y + 0.5, p.z + Math.cos(a) * k * 1.15, a, 1, 1.45).round(0, 0, [[0.7, 0], [0.7, 0.95]], 'wall', { sides: 8, metres: 3 }).back().color(); M.take(p.x, p.z, 2.5); }
  }
  // two great arches over the road, one of them only half there
  for (const [s, whole] of [[from + 19, true], [from + 66, false]]) {
    const p = main.point(s), half = e + 1.1; m.at(p.x, p.y, p.z, main.sample(s).heading); m.color(1.45);
    for (const side of [-1, 1]) { const tall = whole || side > 0 ? 8.2 : 4.6; m.box(side * (half + 0.9) - 1, side * (half + 0.9) + 1, -2, tall, -1.05, 1.05, 'wall', { metres: 3.4 }); m.box(side * (half + 0.9) - 1.2, side * (half + 0.9) + 1.2, tall - 0.4, tall, -1.25, 1.25, 'flag'); m.color(); for (let k = 0; k < 4; k++) for (const z of [0, Math.PI]) { m.at(side * (half + 0.9), 1.5 + k * 1.3, 0, z); rune(m, 0, 0, 1.06, 0.6, k + side); m.back(); } m.color(1.45); }
    const N = 11; for (let k = 0; k < N; k++) { if (!whole && k > 2 && k < 9) continue; const a = Math.PI * k / N, b = Math.PI * (k + 1) / N, R = half + 0.2, P = (t, r) => [Math.cos(t) * r * -1, 8 + Math.sin(t) * r * 0.62]; m.part('wall', () => { const [x0, y0] = P(a, R), [x1, y1] = P(b, R), [x2, y2] = P(b, R + 1.5), [x3, y3] = P(a, R + 1.5); for (const z of [-1, 1]) m.quad(v(x0, y0, z * 0.9), v(x1, y1, z * 0.9), v(x2, y2, z * 0.9), v(x3, y3, z * 0.9), 'wall', v(0, 0, z), { metres: 3 }); m.quad(v(x0, y0, -0.9), v(x0, y0, 0.9), v(x1, y1, 0.9), v(x1, y1, -0.9), 'wall', v(0, -1, 0)); m.quad(v(x3, y3, -0.9), v(x3, y3, 0.9), v(x2, y2, 0.9), v(x2, y2, -0.9), 'flag', v(-(x2 + x3), 8, 0)); for (const [x, y, X, Y] of [[x0, y0, x3, y3], [x1, y1, x2, y2]]) m.quad(v(x, y, -0.9), v(x, y, 0.9), v(X, Y, 0.9), v(X, Y, -0.9), 'wall', v(x === x0 ? -1 : 1, 0, 0)); }); }
    m.color().back(); for (const side of [-1, 1]) { const q = main.point(s, side * (half + 0.9)); M.take(q.x, q.z, 2); }
  }
  // the middle of the loop: a ring of standing stones round a door to somewhere else
  m.at(c.x, ground, c.z); m.color(1.3).round(0, 0, [[7.5, -0.8], [7.4, 0.28]], 'flag', { sides: 16 }).round(0, 0, [[4.4, 0.28], [4.3, 0.6]], 'flag', { sides: 14 }).color(); for (let k = 0; k < 9; k++) { const a = k / 9 * TURN + 0.2; m.at(Math.sin(a) * 6.3, 0.2, Math.cos(a) * 6.3, a + Math.PI, 1, (random() - 0.5) * 0.12); const h = 2.4 + (k * 7 % 5) * 0.45; m.color(1.4).box(-0.55, 0.55, 0, h, -0.3, 0.3, 'rock', { metres: 3 }).color(); rune(m, 0, h * 0.55, 0.32, 0.7, k); m.back(); }
  M.gate = { x: c.x, y: ground + 0.6, z: c.z, turn: Math.atan2(main.point(from + 40).x - c.x, main.point(from + 40).z - c.z) }; m.at(0, 0.6, 0, M.gate.turn); m.color(1.5); for (let k = 0; k < 14; k++) { const a = -0.4 + (Math.PI + 0.8) * k / 14, b = -0.4 + (Math.PI + 0.8) * (k + 1) / 14, P = (t, r) => [Math.cos(t) * r, 2.6 + Math.sin(t) * r]; const A = P(a, 2.25), B = P(b, 2.25), C = P(b, 2.95), D = P(a, 2.95); for (const z of [-1, 1]) m.quad(v(...A, z * 0.45), v(...B, z * 0.45), v(...C, z * 0.45), v(...D, z * 0.45), 'flag', v(0, 0, z), { metres: 2.5 }); m.quad(v(...A, -0.45), v(...A, 0.45), v(...B, 0.45), v(...B, -0.45), 'flag', v(0, 2.6, 0).sub(v(...A, 0))); m.quad(v(...D, -0.45), v(...D, 0.45), v(...C, 0.45), v(...C, -0.45), 'flag', v(...D, 0).sub(v(0, 2.6, 0))); if (k % 2) { m.color(); const g = P((a + b) / 2, 2.6); m.at(g[0], g[1] - 0.28, 0); rune(m, 0, 0, 0.47, 0.5, k); m.at(0, 0, 0, Math.PI); rune(m, 0, 0, 0.47, 0.5, k); m.back().back(); m.color(1.5); } } m.color(); m.back().back();
  M.lights.push({ x: c.x, y: ground + 3.4, z: c.z, reach: 17, power: 2.4, color: VIOLET }); M.glows.push(Object.assign(v(c.x, ground + 3.2, c.z), { color: '#a060ff' })); M.take(c.x, c.z, 8);
  for (const [dx, dz, s] of [[4.9, 2, 1.7], [-4.4, -3.4, 1.4], [3.4, -4.7, 2]]) M.crystal(c.x + dx, ground + 0.3, c.z + dz, s, s > 1.9 ? VIOLET : ICE);
  statue(m, c.x - 9.4, track.groundHeight(c.x - 9.4, c.z - 3), c.z - 3, 1, 1.25, true); M.take(c.x - 9.4, c.z - 3, 2.4);
}
function rune(m, x, y, z, size, k, turn = 0) { // a few strokes that glow
  const S = [[[0, -1, 0, 1], [0, 1, 0.6, 0.4], [0, 0.3, 0.6, -0.2]], [[-0.4, -1, -0.4, 1], [0.4, -1, 0.4, 1], [-0.4, 0.2, 0.4, -0.2]], [[0, -1, 0, 1], [-0.5, 0.5, 0, 1], [0.5, 0.5, 0, 1]], [[-0.4, -1, 0.4, 0], [0.4, 0, -0.4, 1]], [[-0.5, -1, 0, 0], [0.5, -1, 0, 0], [0, 0, 0, 1]], [[-0.4, -1, -0.4, 1], [-0.4, 1, 0.4, 0.4], [0.4, 0.4, -0.4, -0.1]]][((k % 6) + 6) % 6];
  m.at(0, 0, 0, turn).hue(k % 3 ? '#59b8ff' : '#a877ff', 1.25); for (const [a, b, c, d] of S) { const dx = c - a, dy = d - b, l = Math.hypot(dx, dy), nx = -dy / l * 0.1, ny = dx / l * 0.1, P = (p, q) => v(x + p * size * 0.55, y + q * size * 0.5, z + 0.015); m.quad(P(a - nx, b - ny), P(a + nx, b + ny), P(c + nx, d + ny), P(c - nx, d - ny), 'glow', v(0, 0, 1)); } m.color().back();
}

// ---------------------------------------------------------------- D. Moonfall Bridge

function bridge(M) {
  const { m, track, main, e } = M, from = track.along({ at: [-12, -28] }) - 9, to = track.along({ at: [-20, 9] });
  gatehouse(M, main, from - 5, { tall: 9, high: 12.6, leg: 3.6, foot: -9 });
  for (let s = from + 9; s < to; s += 13) for (const side of [-1, 1]) { const p = main.point(s, side * (e + 1.05)); if (track.ribbons.some((r) => r.samples.some((q) => Math.abs(q.y - p.y) < 4 && (r !== main || Math.abs(q.x - p.x) + Math.abs(q.z - p.z) < 60) && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (r.edge + 0.6) ** 2))) continue; m.at(p.x, p.y, p.z, main.sample(s).heading); const h = main.sample(s).heading, deep = M.blocks(p, h, [-1, 1], [-1, 1], -7.6 + p.y, p.y - 1, 1) ? -0.7 : -5; m.color(1.3).box(-0.9, 0.9, deep, 0.95, -0.95, 0.95, 'wall').round(0, 0, [[0.3, deep * 1.5], [1.25, deep]], 'wall', { sides: 4, turn: Math.PI / 4 }).color().back(); statue(m, p.x, p.y + 0.4, p.z, main.sample(s).heading - side * Math.PI / 2, 0.72); }
}

// ---------------------------------------------------------------- campfires

function camps(M) {
  const { m, track, random } = M; M.people = [];
  const camp = (r, u, seats, { tent = true, size = 1, who = 'knight' } = {}) => {
    const p = onMap([r, u]); if (track.nearAnyRoad(p.x, p.z, 4)) return; const y = track.groundHeight(p.x, p.z); M.fire(p.x, y, p.z, size); M.pillar(p.x, p.z, 0.9 * size, y + 1.4); M.take(p.x, p.z, 4.2);
    for (let k = 0; k < seats; k++) { const a = k / seats * TURN + r, d = 2.5 * size, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, g = track.groundHeight(x, z), t = a + Math.PI; if (track.nearAnyRoad(x, z, 1)) continue; if (k % 3 !== 2) { m.limb([[x - Math.cos(t) * 1.1, g + 0.28, z + Math.sin(t) * 1.1, 0.3], [x + Math.cos(t) * 1.1, g + 0.3, z - Math.sin(t) * 1.1, 0.26]], 'flora', { sides: 7, ...BARK }); M.people.push({ kind: 'sitter', x, y: g + 0.12, z, turn: t }); } else M.people.push({ kind: who, x: p.x + Math.sin(a) * (d + 0.7), y: g, z: p.z + Math.cos(a) * (d + 0.7), turn: t }); }
    if (tent) { const a = r * 1.7, x = p.x + Math.sin(a) * 6.4, z = p.z + Math.cos(a) * 6.4; if (M.free(x, z, 3, 0) || !track.nearAnyRoad(x, z, 3)) { const g = track.groundHeight(x, z); m.at(x, g, z, a + Math.PI); m.part('violet robe', () => { m.color(1.3); for (const s of [-1, 1]) m.quad(v(s * 1.6, -0.1, -2), v(s * 1.6, -0.1, 2), v(0, 2.3, 2), v(0, 2.3, -2), 'violet robe', v(s, 1, 0)); }); m.color(0.5).tri(v(-1.6, -0.1, -2), v(1.6, -0.1, -2), v(0, 2.3, -2), 'dark cloak', [[0, 0], [1, 0], [0.5, 1]], v(0, 0, -1)); m.tri(v(-1.5, -0.1, 1.2), v(1.5, -0.1, 1.2), v(0, 2.2, 1.2), 'dark cloak', [[0, 0], [1, 0], [0.5, 1]], v(0, 0, 1)); m.color(1.5); for (const q of [-2, 2]) for (const s of [-1, 1]) m.beam([s * 1.7, -0.2, q], [-s * 0.2, 2.6, q], 0.1); m.color().back(); M.take(x, z, 2.8); } }
  };
  camp(-83, -48, 5, { size: 1.15 }); camp(-60, -92, 4); if (track.cuts[1]) track.cuts[1].landmark = onMap([-60, -92]); camp(-30, -90, 3); camp(-118, -28, 4); camp(76, 80, 3, { tent: false, who: 'wizard' }); camp(110, 82, 4); camp(-88, 28, 3, { who: 'wizard' }); camp(56, 104, 3);
}

// ---------------------------------------------------------------- B. the Whispering Woods

const firs = new Map(), FIRS = [17, 25, 12, 30, 21, 15]; // their heights
function fir(kind) { // six different trees, every bough its own
  if (firs.has(kind)) return firs.get(kind);
  const [high, wide, levels, start, droop, lean] = [[17, 3.6, 10, 0.16, 0.42, 0.2], [25, 4.2, 13, 0.24, 0.6, -0.5], [12, 3.4, 8, 0.1, 0.3, 0.3], [30, 4.4, 14, 0.36, 0.72, 0.6], [21, 2.7, 12, 0.14, 0.75, 0], [15, 4.6, 8, 0.3, 0.2, -0.8]][kind], m = new Mason(40 + kind), r = m.random;
  m.color(1.6).limb([[0, -0.8, 0, high * 0.03 + 0.08], [0.05, 0.5, 0, high * 0.021], [lean * 0.4, high * 0.5, 0, high * 0.012], [lean, high * 0.97, 0, 0.03]], 'flora', { sides: 6, ...BARK });
  for (let i = 0; i < levels; i++) {
    const t = i / (levels - 1), y = high * lerp(start, 0.965, t ** 0.92), long = wide * (1 - t) ** 0.8 * (0.8 + r() * 0.35) + 0.45, n = t > 0.8 ? 4 : 5 + (i % 2), x = lean * (y / high) ** 1.4;
    for (let k = 0; k < n; k++) {
      if (r() < 0.1) continue;
      const a = k / n * TURN + i * 1.1 + r() * 0.5, q = long * (0.75 + r() * 0.4), s = Math.sin(a), c = Math.cos(a), dy = -q * droop * (0.7 + r() * 0.6), half = q * 0.46, P = (o, side, h) => v(x + s * o + c * side, y + h, c * o - s * side), shade = (0.62 + 0.5 * t + r() * 0.3) * 1.25;
      const A = P(0, 0, 0.18), B = P(q * 0.55, half, dy * 0.42 - half * 0.32), C = P(q * 0.55, -half, dy * 0.42 - half * 0.32), D = P(q, 0, dy), E = P(q * 0.55, 0, dy * 0.34 + 0.1);
      const uv = (o, side) => [0.25 + side * 0.24, o]; m.color(shade * 0.8, shade, shade);
      m.tri(A, E, B, 'flora', [uv(0.02, 0), uv(0.55, 0), uv(0.5, 1)], UP); m.tri(A, C, E, 'flora', [uv(0.02, 0), uv(0.5, -1), uv(0.55, 0)], UP); m.tri(E, D, B, 'flora', [uv(0.55, 0), uv(0.99, 0), uv(0.5, 1)], UP); m.tri(E, C, D, 'flora', [uv(0.55, 0), uv(0.5, -1), uv(0.99, 0)], UP);
    }
  }
  const g = m.geometry('flora'); g.userData.high = high; firs.set(kind, g); return g;
}
function gnarl(m, x, y, z, turn, size, random) { // an old bare tree reaching over the road, hung with moss
  m.at(x, y - 0.5, z, turn, size).color(1.7); const bark = { sides: 7, ...BARK };
  m.limb([[0, 0, 0, 0.95], [0.1, 1.2, 0.1, 0.62], [-0.3, 3.4, 0.5, 0.5], [0.2, 5.6, 1.4, 0.4], [-0.2, 7.4, 3, 0.26], [0.5, 8.5, 5.2, 0.14], [0.2, 8.3, 7.4, 0.03]], 'flora', bark); for (let k = 0; k < 5; k++) { const a = k * 1.26 + random(); m.limb([[0, 0.7, 0, 0.4], [Math.sin(a) * 1.1, 0.3, Math.cos(a) * 1.1, 0.26], [Math.sin(a) * 2.1, -0.4, Math.cos(a) * 2.1, 0.1]], 'flora', { sides: 5, ...BARK }); }
  const twigs = [[[0.2, 5.6, 1.4, 0.26], [1.9, 7.4, 1, 0.16], [3.2, 9.6, 1.9, 0.03]], [[-0.3, 3.8, 0.6, 0.28], [-2, 5.6, 0, 0.18], [-3.2, 8.4, 0.6, 0.03]], [[-0.2, 7.4, 3, 0.18], [-1.7, 8.9, 4, 0.1], [-2.4, 9.4, 5.8, 0.02]], [[0.4, 8.3, 4.8, 0.12], [1.6, 9, 6.2, 0.07], [2, 8.6, 7.6, 0.02]], [[-2, 5.6, 0, 0.14], [-3.6, 6, -1.4, 0.03]], [[1.9, 7.4, 1, 0.12], [2.4, 8.8, -0.8, 0.02]]];
  for (const t of twigs) { m.color(1.7).limb(t, 'flora', { sides: 5, ...BARK }); for (let j = 1; j < t.length; j++) for (let k = 0; k < 6; k++) { const [tx, ty, tz] = t[j], a = k * 1.05 + j + random() * 0.6, q = 0.9 + random() * 0.9, s = Math.sin(a), c = Math.cos(a), P = (o, side, h) => v(tx + s * o + c * side, ty + h, tz + c * o - s * side), g = 0.8 + random() * 0.5; m.color(g * 0.8, g, g); m.tri(P(0, 0, 0.2), P(q * 0.5, q * 0.4, -q * 0.5), P(q * 0.8, 0, -q * 1.25), 'flora', [[0.25, 0.02], [0.49, 0.5], [0.25, 0.98]], UP); m.tri(P(0, 0, 0.2), P(q * 0.5, -q * 0.4, -q * 0.5), P(q * 0.8, 0, -q * 1.25), 'flora', [[0.25, 0.02], [0.01, 0.5], [0.25, 0.98]], UP); } }
  m.color().back();
}

function woods(M) {
  const { m, track, main, e, random, take, free } = M, { x0, z0, size, nx, nz } = track.ground, dry = (x, z, h = 0.4) => track.groundHeight(x, z) > track.water + h;
  const open = (x, z) => { const r = -x, u = z; return (r > 44 && r < 80 && u > -56 && u < -8) || (Math.hypot(r - 40, u - 24) < 46.5) || (r > 96 && r < 127 && u > -34 && u < 62) || (Math.hypot(r + 48, u - 11) < 16) || (r > -60 && r < 40 && u > 40 && u < 150 && u - 40 > Math.abs(r + 5) * 0.25 && !(r > 4 && u > 60 && u < 74)); }; // tavern yard, castle, ruins, and the view to the lake and the moon
  const thick = (x, z) => { const r = -x, u = z; return (u > 44 && r > 52) || (r < -58 && u < 0) || (u < -62 && r < 0) ? 1 : 0.42; };
  // gnarled trees first: they lean over the road
  for (let k = 0, tries = 0; k < MOONLIT.gnarled && tries < 900; tries++) {
    const s = random() * main.length, side = random() < 0.5 ? 1 : -1, here = main.sample(s); if (here.deck || here.tunnel) continue; const p = main.point(s, side * (e + 5 + random() * 2.5)); if (random() > thick(p.x, p.z) || open(p.x, p.z) || !free(p.x, p.z, 4.4, 5) || !dry(p.x, p.z)) continue;
    const y = track.groundHeight(p.x, p.z), on = main.point(s); const turn = Math.atan2(on.x - p.x, on.z - p.z) + (random() - 0.5) * 0.7, size = 0.95 + random() * 0.45; if (M.blocks(p, turn, [-3.8 * size, 3.8 * size], [-2, 8.6 * size], y + 5.4, y + 11 * size, 1)) continue; gnarl(m, p.x, y, p.z, turn, size, random); // (never into a road that passes higher up) take(p.x, p.z, 1.6); k++;
  }
  // the firs, by the hundred
  const cells = new Map();
  for (let k = 0, tries = 0; k < MOONLIT.firs && tries < 14000; tries++) {
    const x = x0 + 8 + random() * (nx * size - 16), z = z0 + 8 + random() * (nz * size - 16), { off } = track.roadEdge(x, z); if (off < 5 || random() > thick(x, z) * (off < 40 ? 1 : 0.45) || open(x, z) || !dry(x, z) || !free(x, z, 6.4, off < 24 ? 1.5 : 2.6)) continue;
    const patch = [Math.floor(x / 72), Math.floor(z / 72)], kind = (Math.abs(patch[0] * 2 + patch[1] * 3) + Math.floor(random() * 3) * 2) % 6, big = 0.75 + random() * 0.6, y = track.groundHeight(x, z), key = `${patch},${kind}`; if (!cells.has(key)) cells.set(key, []); let warm = 0; for (const l of M.lights) { const d = Math.hypot(l.x - x, l.z - z); if (d < l.reach * 1.1 && (!l.color)) warm += (1 - d / l.reach / 1.1) * l.power * 0.3; }
    cells.get(key).push({ x, y, z, big, off, turn: random() * 6.28, warm }); if (off < 28) M.pillar(x, z, (0.03 * FIRS[kind] + 0.06) * big, y + 5); take(x, z, 1.1); k++;
  }
  const dummy = new THREE.Object3D(), tone = new THREE.Color();
  for (const [key, list] of cells) { const mesh = new THREE.InstancedMesh(fir(+key.split(',')[2]).clone(), retro('flora'), list.length); list.forEach((t, i) => { dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(0, t.turn, 0); dummy.scale.set(t.big, t.big * (0.9 + (i % 3) * 0.12), t.big); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); const g = 0.82 + (i * 7 % 10) * 0.045; mesh.setColorAt(i, tone.setRGB(g * (1 + t.warm), g * (1 + t.warm * 0.5), g * (1 + t.warm * 0.15))); }); mesh.castShadow = list.some((t) => t.off < 14); // too far from the road to throw a shadow on it otherwise
    mesh.receiveShadow = true; mesh.computeBoundingSphere(); track.group.add(mesh); }
  // ferns by the road
  const fern = new Mason(77); for (let k = 0; k < 6; k++) { const a = k / 6 * TURN, s = Math.sin(a), c = Math.cos(a), P = (o, side, h) => v(s * o + c * side, h, c * o - s * side); fern.color(1.15 + (k % 2) * 0.25, 1.4 + (k % 2) * 0.25, 1.15); fern.tri(P(0, 0, -0.05), P(0.5, 0.17, 0.44), P(0.95, 0, 0.2), 'flora', [[0.25, 0.02], [0.46, 0.5], [0.25, 0.98]], UP); fern.tri(P(0, 0, -0.05), P(0.5, -0.17, 0.44), P(0.95, 0, 0.2), 'flora', [[0.25, 0.02], [0.04, 0.5], [0.25, 0.98]], UP); }
  const shape = fern.geometry('flora'), plots = new Map(); for (let k = 0, tries = 0; k < MOONLIT.ferns && tries < 9000; tries++) { const s = random() * main.length, side = random() < 0.5 ? 1 : -1, p = main.point(s, side * (e + 1.6 + random() ** 1.6 * 15)); if (main.sample(s).tunnel || track.nearAnyRoad(p.x, p.z, 1) || !dry(p.x, p.z) || Math.hypot(p.x - KEEP.x, p.z - KEEP.z) < 46) continue; const key = `${Math.floor(p.x / 72)},${Math.floor(p.z / 72)}`; if (!plots.has(key)) plots.set(key, []); plots.get(key).push(p.setY(track.groundHeight(p.x, p.z))); k++; }
  for (const list of plots.values()) { const mesh = new THREE.InstancedMesh(shape.clone(), retro('flora'), list.length); list.forEach((p, i) => { dummy.position.copy(p); dummy.rotation.set(0, random() * 6, 0); dummy.scale.setScalar(0.7 + random() * 0.9); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); }); mesh.computeBoundingSphere(); mesh.receiveShadow = true; mesh.userData.all = list.length; track.extras.push(mesh); track.group.add(mesh); }
  // boulders, fallen trunks and toadstools that shine
  for (let k = 0, tries = 0; k < MOONLIT.rocks && tries < 4000; tries++) { const x = x0 + random() * nx * size, z = z0 + random() * nz * size, { off } = track.roadEdge(x, z), r = 0.5 + random() ** 2 * 2; if (off < 3.5 + r || off > 46 || !free(x, z, 3 + r, r) || track.groundHeight(x, z) < track.water - 1 || Math.hypot(x - KEEP.x, z - KEEP.z) < 45) continue; const y = track.groundHeight(x, z); m.color(1.1).lump(x, y + r * 0.2, z, [r, r * (0.6 + random() * 0.5), r * 0.85], 'rock', { sides: 7, rings: 4 }).color(); take(x, z, r); k++; }
  for (let k = 0, tries = 0; k < 13 && tries < 600; tries++) { const s = random() * main.length, side = random() < 0.5 ? 1 : -1, p = main.point(s, side * (e + 6 + random() * 6)); if (main.sample(s).deck || thick(p.x, p.z) < 1 || !free(p.x, p.z, 4.5, 4) || !dry(p.x, p.z)) continue; const a = random() * 6, y = track.groundHeight(p.x, p.z), q = (d) => { const x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; return [x, track.groundHeight(x, z) + 0.45, z]; }; m.color(1.6).limb([[...q(-3.6), 0.62], [...q(0), 0.55], [...q(3.8), 0.36]], 'flora', { sides: 8, ...BARK }); for (const d of [-1.5, 1, 2.4]) { const b = q(d); m.limb([[...b, 0.16], [b[0] + 0.7, b[1] + 1.2, b[2] + 0.3, 0.03]], 'flora', { sides: 4, ...BARK }); } m.color(1.1, 1.3, 1.1).lump(p.x, y + 0.95, p.z, [0.7, 0.16, 0.7], 'ground', { sides: 7, rings: 3 }).color(); take(p.x, p.z, 3.4); shrooms(M, q(0.8)[0] + 0.5, y, q(0.8)[2] + 0.5, 5); k++; }
  for (let k = 0, tries = 0; k < 24 && tries < 900; tries++) { const s = random() * main.length, side = random() < 0.5 ? 1 : -1, p = main.point(s, side * (e + 3 + random() * 4)); if (main.sample(s).deck || main.sample(s).tunnel || thick(p.x, p.z) < 1 || !free(p.x, p.z, 2.4, 1) || !dry(p.x, p.z)) continue; shrooms(M, p.x, track.groundHeight(p.x, p.z), p.z, 6); take(p.x, p.z, 1); k++; }
}
function shrooms(M, x, y, z, n) {
  const { m, random } = M; for (let k = 0; k < n; k++) { const a = k * 2.4, d = 0.18 + k * 0.13, h = 0.25 + random() * 0.6, r = h * (0.5 + random() * 0.25), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; m.hue('#6fb5b0', 0.5).round(px, pz, [[0.06, y - 0.1], [0.035, y + h * 0.6], [0.05, y + h]], 'glow', { sides: 6, cap: false })
      // the cap in four bands, darkest at the rim, light only from the gills underneath
      .hue('#0f5a58', 0.8).round(px, pz, [[r, y + h - 0.05], [r * 0.97, y + h + r * 0.14]], 'glow', { sides: 9, cap: false }).hue('#137a74', 0.85).round(px, pz, [[r * 0.97, y + h + r * 0.14], [r * 0.78, y + h + r * 0.38]], 'glow', { sides: 9, cap: false })
      .hue('#1b978b', 0.85).round(px, pz, [[r * 0.78, y + h + r * 0.38], [r * 0.42, y + h + r * 0.57]], 'glow', { sides: 9, cap: false }).hue('#2cb5a4', 0.85).round(px, pz, [[r * 0.42, y + h + r * 0.57], [0.01, y + h + r * 0.64]], 'glow', { sides: 9 })
      .hue('#a8ffe9', 1.15).round(px, pz, [[0.03, y + h - 0.09], [r * 0.94, y + h - 0.045]], 'glow', { sides: 9, cap: false });
    if (r > 0.2) for (let q = 0; q < 5; q++) { const b = q * 2.4 + k, o = r * (0.3 + (q % 3) * 0.2); m.hue('#9ff0df', 0.9).lump(px + Math.sin(b) * o, y + h + r * (0.6 - (o / r) ** 2 * 0.5), pz + Math.cos(b) * o, [r * 0.1, r * 0.05, r * 0.1], 'glow', { sides: 5, rings: 3, rough: 0 }); }
    m.color(); }
  M.lights.push({ x, y: y + 0.9, z, reach: 5.5, power: 1.5, color: TEAL }); M.glows.push(Object.assign(v(x, y + 0.5, z), { color: '#2fd6c0', size: 0.5 }));
}
