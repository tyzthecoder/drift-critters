import * as THREE from 'three';
import { Builder, COLORED, onMap, seeded } from './builder.js?v=20270104-records';
import * as S from './shapes.js?v=20270104-records';
import { instancedProp } from './models.js?v=20270104-records';
import { THEMES } from './themes.js?v=20270104-records';
import { buildDecor } from './themes/decor.js?v=20270104-records';
import { buildGimmicks } from './themes/gimmicks.js?v=20270104-records';
import { buildLandscape } from './themes/landscape.js?v=20270104-records';
import { buildCurrents } from './themes/currents.js?v=20270104-records';
import { buildRouteSights } from './themes/routes.js?v=20270104-records';
import { buildScenery } from './themes/scenery.js?v=20270104-records';
import { CAUSTICS } from './shading.js?v=20270104-records';
import { prepare } from './ray-grid.js?v=20270104-records';
import { TRACKS } from './tracks.js?v=20270104-records';
import { shared } from './cleanup.js?v=20270104-records';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0), spare = new THREE.Vector3(), WHITE = new THREE.Color('#ffffff'), capTint = new THREE.Color();
const LAMPLIGHT = shared(new THREE.MeshBasicMaterial({ vertexColors: true })); // glows by itself
const CELL = 12;
const cellKey = (x, z) => (Math.floor(x / CELL) + 500) * 1000 + Math.floor(z / CELL) + 500;
const NOTHING = [];
const HEAD = 1.5; // metres from the wheels to the top of a driver's head: what hangs lower than this is in the way

function addToCells(cells, item, minX, minZ, maxX, maxZ) {
  for (let x = Math.floor(minX / CELL); x <= Math.floor(maxX / CELL); x++) {
    for (let z = Math.floor(minZ / CELL); z <= Math.floor(maxZ / CELL); z++) {
      const key = cellKey(x * CELL, z * CELL);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(item);
    }
  }
}

// What every track offers the cars and the camera:
//   raycastDown(x, y, z, reach) -> { y, normal, surface } or null
//   pushOut(position, radius)   -> moves position out of walls, returns the wall's normal or null
//   pads                        -> boost pads: { x, y, z, sin, cos }
//   solids                      -> meshes the camera must not go through
//   barriers                    -> the solids that fence the cars in, the camera stays inside them too
export class World {
  constructor() {
    this.group = new THREE.Group();
    this.solids = [];
    this.barriers = [];
    this.pads = [];
    this.walls = new Map(); // straight lines seen from above, sorted into map cells
    this.blocks = new Map(); // solid shapes seen from above, sorted the same way
    this.push = new THREE.Vector3();
  }

  // a wall seen from above, from (ax, az) to (bx, bz). Cars higher than its top drive over it, cars lower than its bottom under it.
  addWall(ax, az, bx, bz, topA = Infinity, topB = topA, bottom = -Infinity) {
    addToCells(this.walls, { ax, az, bx, bz, topA, topB, bottom }, Math.min(ax, bx) - 2, Math.min(az, bz) - 2, Math.max(ax, bx) + 2, Math.max(az, bz) + 2);
  }

  addPost(x, z, radius, top = Infinity, bottom = -Infinity) { this.addWall(x - radius, z, x + radius, z, top, top, bottom); }

  // a solid thing with a shape: corners [[x, z]...] going round (convex), standing from `bottom` up to `top`. Unlike a wall it has an inside,
  // so a kart that ends up in the middle of it is put back beside it, and it stops the driver's head as well as the wheels
  addBlock(corners, top, bottom) {
    let turn = 0; corners.forEach(([x, z], i) => { const [u, w] = corners[(i + 1) % corners.length]; turn += x * w - u * z; });
    const c = turn < 0 ? [...corners].reverse() : corners, xs = c.map((p) => p[0]), zs = c.map((p) => p[1]), sides = [];
    c.forEach(([x, z], i) => { const [u, w] = c[(i + 1) % c.length], long = Math.hypot(u - x, w - z); if (long > 1e-4) sides.push({ x, z, tx: (u - x) / long, tz: (w - z) / long, long }); });
    if (sides.length > 2) addToCells(this.blocks, { sides, top, bottom }, Math.min(...xs) - 2, Math.min(...zs) - 2, Math.max(...xs) + 2, Math.max(...zs) + 2);
  }
  addPillar(x, z, radius, top, bottom = -Infinity) { this.addBlock(Array.from({ length: 8 }, (_, k) => [x + Math.sin(k * Math.PI / 4) * radius, z + Math.cos(k * Math.PI / 4) * radius]), top, bottom); }

  // out of every solid shape, the one we're deepest in first: that way a row of stones side by side feels like one smooth wall
  pushOutOfBlocks(position, radius) {
    const near = this.blocks.get(cellKey(position.x, position.z));
    if (!near) return false;
    let touched = false;
    for (let again = 0; again < 4; again++) {
      let deepest = 1e-4, nx = 0, nz = 0;
      for (const { sides, top, bottom } of near) {
        if (position.y + HEAD < bottom || position.y > top - 0.25) continue;
        let out = -Infinity, face = null, along = 0;
        for (const s of sides) { // how far outside each side are we? the largest counts
          const dx = position.x - s.x, dz = position.z - s.z, d = dx * s.tz - dz * s.tx;
          if (d > out) { out = d; face = s; along = dx * s.tx + dz * s.tz; if (d >= radius) break; }
        }
        if (out >= radius) continue;
        let x = face.tz, z = -face.tx, d = out;
        if (out > 0 && (along < 0 || along > face.long)) { // off a corner
          const k = along < 0 ? 0 : face.long; x = position.x - face.x - face.tx * k; z = position.z - face.z - face.tz * k; d = Math.hypot(x, z); x /= d; z /= d;
        }
        if (radius - d > deepest) { deepest = radius - d; nx = x; nz = z; }
      }
      if (!nx && !nz) break;
      position.x += nx * deepest; position.z += nz * deepest;
      this.push.x += nx; this.push.z += nz;
      touched = true;
    }
    return touched;
  }

  pushOut(position, radius) {
    this.push.set(0, 0, 0);
    let touched = this.blocks.size > 0 && this.pushOutOfBlocks(position, radius);
    for (const { ax, az, bx, bz, topA, topB, bottom } of this.walls.get(cellKey(position.x, position.z)) ?? NOTHING) {
      if (position.y < bottom) continue; // driving underneath it
      const dx = bx - ax, dz = bz - az;
      const t = clamp(((position.x - ax) * dx + (position.z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      if (topA !== Infinity && position.y > topA + (topB - topA) * t - 0.25) continue; // up on top of it
      const nx = position.x - ax - dx * t, nz = position.z - az - dz * t;
      const distance = Math.hypot(nx, nz);
      if (distance >= radius || distance < 1e-6) continue;
      position.x += nx / distance * (radius - distance);
      position.z += nz / distance * (radius - distance);
      this.push.x += nx / distance;
      this.push.z += nz / distance;
      touched = true;
    }
    return touched && this.push.lengthSq() > 1e-6 ? this.push.normalize() : null;
  }
}

// Things you can smash: radius in metres, slow = share of your speed it costs, back = seconds before it's put back.
export const BREAKABLE = {
  cone: { radius: 0.45, slow: 0.01, back: 12 },
  bush: { radius: 0.8, slow: 0.03, back: 15 },
  pumpkin: { radius: 0.55, slow: 0.035, back: 15 },
  fence: { radius: 1.25, slow: 0.04, back: 15 },
  gravestone: { radius: 0.5, slow: 0.07, back: 18 },
  crate: { radius: 0.6, slow: 0.04, back: 14 },
  barrel: { radius: 0.5, slow: 0.04, back: 14 },
  bin: { radius: 0.4, slow: 0.025, back: 14 },
  pot: { radius: 0.45, slow: 0.025, back: 14 },
  shell: { radius: 0.45, slow: 0.025, back: 14 },
  urn: { radius: 0.4, slow: 0.025, back: 14 },
  hay: { radius: 0.7, slow: 0.05, back: 15 },
  chevron_l: { radius: 1.0, slow: 0.025, back: 16 },
  chevron_r: { radius: 1.0, slow: 0.025, back: 16 },
  tyres: { radius: 0.5, slow: 0.06, back: 15 },
  arrow_l: { radius: 1.0, slow: 0.025, back: 16 },
  arrow_r: { radius: 1.0, slow: 0.025, back: 16 },
};
// metres between the road's edge and a kart that would touch any of these, so a wide drift never ends in a hay bale. Least: where there
// is no room for that. Signs just make it, the tyre stacks don't
const ROADSIDE = 3, ROADSIDE_LEAST = 1.65;
const SMASH = { touch: 0.5, launch: 0.85, up: [4, 8], spin: 12, gravity: 22, fade: 2.2 }; // how smashed things fly

// Ramps start level with the road and get steeper towards the lip, so you roll onto them without a knock and are thrown off properly.
export const RAMP_CURVE = 1.7;
export const rampLift = (ramp, along) => ramp.height * Math.max(0, along) ** RAMP_CURVE; // along: 0 at the start, 1 at the lip
const keep = (to, ribbon, i, u, s, d, off, main, along) => { to.ribbon = ribbon; to.i = i; to.u = u; to.s = s; to.d = d; to.off = off; to.main = main; to.along = along; };
const RAMP_LOW = 0.6; // the walls under a ramp end this far below its surface: a kart pressed into its springs must never hit them from above
const CURB = 0.9;              // width of the red and white edge
const SHOULDER = 5;            // grass strip that dives under the surrounding ground
const SHOULDER_DROP = 0.22;    // metres down per metre out
const REACH = 30;              // further than this from any road counts as off the map
const CHECKPOINT_GAP = 30;     // metres between checkpoints
const SOLID_CLEAR = 4.5;       // trees and rocks with trunks stay this far from the road edge (barriers stand at 1.6)
// automatic boost pads: corners tighter than 1/corner metres that turn more than `turn` radians, followed by at least
// `straight` metres of straight road, get a pad `after` metres past their exit, `side` metres towards the outside;
// at most `count` pads per lap, `apart` metres apart; pads in the plan within `launch` metres of a ramp or gap always stay
const PADS = { corner: 1 / 45, calm: 1 / 60, turn: 1.0, straight: 26, after: 6, side: 2.5, count: 4, apart: 110, launch: 45, grid: 45 }; // grid: metres behind the start line kept free
const MOUTH = { reach: 2.5, grow: 2 }; // barrier gap where a shortcut meets the road: metres past its edge, and extra pieces each side
const RAMP_FENCE = 0.35;       // flat tracks: road this high above the ground gets rails on both sides
const ROUTE_WALL = 1 / 30;     // bends on a route tighter than this get a wall round the outside
const RAIL_REACH = 1.6;        // metres of invisible wall above every barrier and rail
const JOIN = { above: 0.04, slope: 0.12, climb: 0.12, merge: 10 }; // shortcut mouths: metres above the main road's grass shoulder, the steepest ease down after it,
                                                      // and metres before the end where it already runs alongside the main road

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (values, reach, closed) => values.map((_, i) => {
  let sum = 0;
  for (let k = -reach; k <= reach; k++) {
    sum += values[closed ? (i + k + values.length) % values.length : clamp(i + k, 0, values.length - 1)];
  }
  return sum / (reach * 2 + 1);
});

// A road: cross-sections every 2 m along a spline. s is metres along it, d is metres to the left of the middle.
class Ribbon {
  // tags: for each point, a list of words for the stretch from that point to the next one (see tracks.js)
  constructor(points, { closed = false, half, curb = 0, banked = false, bridges = [], tags = [], raised = Infinity }) {
    Object.assign(this, { closed, half, edge: half + curb, curb });
    const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
    curve.arcLengthDivisions = 3000;
    const n = this.segments = Math.round(curve.getLength() / 2);
    const spots = curve.getSpacedPoints(n);
    if (closed) spots.pop();
    const at = (i) => spots[closed ? (i + n) % n : clamp(i, 0, n)];
    this.step = curve.getLength() / n;
    this.length = this.step * n;
    this.samples = spots.map((p, i) => {
      const a = at(i - 1), b = at(i + 1);
      const flat = Math.hypot(b.x - a.x, b.z - a.z);
      const tx = (b.x - a.x) / flat, tz = (b.z - a.z) / flat;
      return { x: p.x, y: p.y, z: p.z, tx, tz, lx: tz, lz: -tx, slope: (b.y - a.y) / flat, heading: Math.atan2(tx, tz), bridge: false, bank: 0,
        deck: p.y > raised }; // high enough above flat ground to stand on pillars
    });
    const turn = this.samples.map((p, i) => {
      const a = this.samples[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = this.samples[closed ? (i + 1) % n : Math.min(n, i + 1)];
      return wrap(b.heading - a.heading) / (2 * this.step);
    });
    smooth(turn, 2, closed).forEach((c, i) => { this.samples[i].curve = c; }); // 1 / corner radius, positive = left
    if (banked) smooth(turn.map((c) => clamp(c * 4.5, -0.16, 0.16)), 5, closed).forEach((b, i) => { this.samples[i].bank = b; });
    for (const [from, to] of bridges) {
      for (let s = this.nearest(from); s < this.nearest(to); s += this.step) this.sample(s + 0.01).bridge = true;
    }
    // where each road point is, in metres along the road
    const lengths = curve.getLengths(curve.arcLengthDivisions), count = points.length;
    this.at = points.map((_, i) => lengths[Math.round(i / (closed ? count : count - 1) * curve.arcLengthDivisions)]);
    tags.forEach((words, i) => {
      if (!words?.length) return;
      const from = this.at[i], to = i + 1 < count ? this.at[i + 1] : this.length;
      for (let k = Math.ceil(from / this.step); k * this.step < to; k++) {
        const p = this.samples[k % this.segments];
        for (const word of words) p[word] = true;
        if (words.includes('roof') || words.includes('stairs') || words.includes('gap')) p.deck = true;
      }
    });
    this.hit = { u: 0, d: 0 };
  }

  sample(s) {
    const i = Math.floor(s / this.step);
    return this.samples[this.closed ? ((i % this.segments) + this.segments) % this.segments : clamp(i, 0, this.segments)];
  }

  // metres along the road at the point closest to a Vector3
  nearest({ x, z }) {
    let best = 0, distance = Infinity;
    this.samples.forEach((p, i) => {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < distance) { distance = d; best = i; }
    });
    return best * this.step;
  }

  // a place on the road, d metres left of the middle
  point(s, d = 0, lift = 0, out = new THREE.Vector3()) {
    const k = s / this.step + 1e-6, i = Math.floor(k), u = k - i;
    const a = this.sample((i + 0.5) * this.step), b = this.sample((i + 1.5) * this.step);
    return out.set(
      lerp(a.x + a.lx * d, b.x + b.lx * d, u),
      lerp(this.height(a, d), this.height(b, d), u) + lift,
      lerp(a.z + a.lz * d, b.z + b.lz * d, u),
    );
  }

  height(p, d) {
    const inner = clamp(d, -this.edge, this.edge), out = Math.abs(d);
    let y = p.y - inner * p.bank;
    if (this.curb) y += 0.07 * clamp((out - this.half) / this.curb, 0, 1) * (1 - ((d > 0 ? p.openL : p.openR) ?? 0)); // no kerb to bump over where a route leaves or joins
    return out > this.edge ? y - (out - this.edge) * SHOULDER_DROP : y;
  }

  // is (x, z) between cross-sections i and i + 1? Fills in this.hit with how far along and how far sideways
  inside(i, x, z) {
    const a = this.samples[i], b = this.samples[(i + 1) % this.samples.length];
    const past = (x - a.x) * a.tx + (z - a.z) * a.tz;
    if (past < 0) return false;
    const left = (x - b.x) * b.tx + (z - b.z) * b.tz;
    if (left >= 0) return false;
    const u = past / (past - left);
    this.hit.u = u;
    this.hit.d = (x - lerp(a.x, b.x, u)) * lerp(a.lx, b.lx, u) + (z - lerp(a.z, b.z, u)) * lerp(a.lz, b.lz, u);
    return true;
  }
}

const hills = (x, z) => Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.052) + 0.5 * Math.sin(x * 0.11 + z * 0.09) + 0.25 * Math.cos(x * 0.21 - z * 0.17);

export class Track extends World {
  constructor(plan, options = {}) {
    super();
    Object.assign(this, { plan, id: plan.id, name: plan.name, look: plan.look });
    this.random = seeded(plan.seed ?? 1);
    CAUSTICS.value.set(0, 0); // themes/ocean.js switches them on
    this.water = plan.water ?? -Infinity;
    this.found = { y: 0, normal: new THREE.Vector3(), surface: 'road' };
    this.spots = {}; // prop name -> where to put each copy

    this.groundY = plan.groundY ?? 0;
    this.offroad = plan.offroad ?? 'grass'; // what the ground off the road counts as
    this.main = new Ribbon(plan.road.map(([r, u, h]) => onMap([r, u, h])), {
      closed: true, half: plan.width / 2, curb: CURB, banked: plan.banked ?? true, bridges: (plan.bridges ?? []).map((b) => b.map(onMap)),
      tags: plan.road.map((p) => (typeof p[3] === 'string' ? p[3].split(' ') : [])), raised: plan.flat ? this.groundY + 2.2 : Infinity,
    });
    this.length = this.main.length;
    this.ribbons = [this.main];
    // every way off the main road: the plan's shortcut first, then its extra routes. this.shortcut is the first one.
    this.routesOpen = options.shortcuts !== false;
    this.cuts = [plan.shortcut, ...(plan.routes ?? [])].filter(Boolean).map((way) => this.addShortcut(way));
    this.shortcut = this.cuts[0];
    this.openKerbs();
    // Invisible checkpoint corridors do not change road surfaces, scenery, barriers or bot path planning.
    this.progressRoutes = (plan.progressRoutes ?? []).map(route => {
      const from = this.along(route.from), to = this.along(route.to);
      const points = [this.main.point(from), ...route.points.map(onMap), this.main.point(to)];
      const ribbon = new Ribbon(points, { half: route.width / 2 });
      return Object.assign(ribbon, { from, span: (to - from + this.length) % this.length, progressOnly: true });
    });
    this.checkpoints = Math.round(this.length / CHECKPOINT_GAP);

    this.near = new Map(); // road pieces a wheel could be standing on
    this.far = new Map();  // road pieces that could be the closest one
    for (const ribbon of [...this.ribbons, ...this.progressRoutes]) {
      for (let i = 0; i < ribbon.segments; i++) {
        const { x, z } = ribbon.samples[i];
        const indexes = ribbon.progressOnly ? [[this.far, ribbon.edge + 3]] : [[this.near, ribbon.edge + SHOULDER + 3], [this.far, ribbon.edge + REACH + 3]];
        for (const [cells, r] of indexes) {
          addToCells(cells, { ribbon, i }, x - r, z - r, x + r, z + r);
        }
      }
    }

    this.ramps = (plan.ramps ?? []).map((ramp) => {
      const from = this.along(ramp);
      return { from, to: from + ramp.length, height: ramp.height, wide: ramp.wide };
    });
    this.main.ramps = this.ramps;
    // a route's own ramps: { at: share of its length, length, height }
    for (const cut of this.cuts) cut.ramps = (cut.plan.ramps ?? []).map(({ at, length, height }) => ({ from: cut.length * at, to: cut.length * at + length, height }));
    // road pieces with a ramp on them, so nobody has to look for ramps anywhere else
    for (const ribbon of this.ribbons) {
      ribbon.rampSpots = new Set();
      for (const r of ribbon.ramps) for (let i = Math.floor(r.from / ribbon.step); i <= Math.ceil(r.to / ribbon.step); i++) ribbon.rampSpots.add(i % ribbon.segments);
    }
    this.nearestTwo = { best: { ribbon: null }, honest: { ribbon: null } }; // see locate()
    this.physicsAnimations = []; // collision-bearing scenery, advanced by Race
    this.animations = []; // (time, dt, cars) => {} every frame
    this.forces = [];     // (car, dt) => {} every physics step
    this.extras = [];     // meshes that are only decoration, see setDetail
    this.breakables = []; // smashable props, see BREAKABLE
    this.breakCells = new Map();
    // plan.ownLook: the theme draws the ground, roads and walls itself. What you drive on and bump into is made here as always
    this.stonework = []; // (a theme with its own look also stands its own piers, see moonlight.js)
    this.buildGround();
    this.buildRoads();
    this.buildBarriers();
    this.placeProps();
    THEMES[plan.theme]?.(this);
    buildGimmicks(this);
    buildCurrents(this);
    buildScenery(this);
    buildDecor(this);
    buildRouteSights(this);
    buildLandscape(this);
    this.clearRoadside();
    if (options.shortcuts === false) this.closeShortcuts();
  }

  // Shortcuts off: a barrier with a sign across both ends. The dirt behind it is no better than the grass and doesn't count
  // as a way round, so there is nothing to gain by squeezing past either. Bots and the little map don't know them any more.
  closeShortcuts() {
    const build = new Builder(), stripes = ['#e2435a', '#fff3ee'];
    for (const cut of this.cuts) {
      cut.shut = true;
      const free = (s) => [-1, 0, 1].every((k) => { const p = cut.point(s, k * cut.half); for (let i = 0; i < this.main.segments; i++) if (this.main.inside(i, p.x, p.z) && Math.abs(this.main.hit.d) < this.main.edge + 0.6) return false; return true; });
      for (const from of [0, 1]) {
        let s = 1;
        while (s < cut.length * 0.4 && !free(from ? cut.length - s : s)) s += 1;
        const at = from ? cut.length - s - 1 : s + 1, here = cut.sample(at), w = cut.half + (cut.dirt && !here.deck ? 1.6 : 0.2), n = Math.max(6, Math.round(w * 2 / 1.1));
        for (let k = 0; k < n; k++) {
          const a = cut.point(at, -w + k * 2 * w / n), b = cut.point(at, -w + (k + 1) * 2 * w / n), t = new THREE.Vector3(here.tx * 0.45, 0, here.tz * 0.45);
          const ring = [a, b, b.clone().add(t), a.clone().add(t)];
          build.box(ring.map((p) => p.clone().setY(p.y - 0.6)), ring.map((p) => p.clone().setY(p.y + 1.15)), stripes[k % 2]);
        }
        const l = cut.point(at, -w), r = cut.point(at, w);
        this.addWall(l.x, l.z, r.x, r.z, l.y + 1.15 + RAIL_REACH, r.y + 1.15 + RAIL_REACH, Math.min(l.y, r.y) - 1.5);
        // the sign: a round no-entry board on a pole, readable from both sides
        const m = cut.point(at, 0), sides = 14, up = m.y + 2.35;
        for (const dir of [1, -1]) {
          const p = (rad, i, out) => new THREE.Vector3(m.x + here.lx * Math.cos(i / sides * Math.PI * 2) * rad + here.tx * out * dir, up + Math.sin(i / sides * Math.PI * 2) * rad, m.z + here.lz * Math.cos(i / sides * Math.PI * 2) * rad + here.tz * out * dir);
          const face = new THREE.Vector3(here.tx * dir, 0, here.tz * dir);
          for (let i = 0; i < sides; i++) {
            build.quad(p(0.05, i, 0.1), p(0.05, i + 1, 0.1), p(0.95, i + 1, 0.1), p(0.95, i, 0.1), '#d8483e', face);
            build.quad(p(0.95, i, 0.1), p(0.95, i + 1, 0.1), p(1.1, i + 1, 0.08), p(1.1, i, 0.08), '#fff3ee', face);
          }
          const bar = (x, y) => new THREE.Vector3(m.x + here.lx * x + here.tx * 0.13 * dir, up + y, m.z + here.lz * x + here.tz * 0.13 * dir);
          build.quad(bar(-0.65, -0.16), bar(0.65, -0.16), bar(0.65, 0.16), bar(-0.65, 0.16), '#fff3ee', face);
        }
        const pole = [[-0.07, -0.07], [0.07, -0.07], [0.07, 0.07], [-0.07, 0.07]].map(([x, z]) => new THREE.Vector3(m.x + x, 0, m.z + z));
        build.box(pole.map((q) => q.clone().setY(m.y)), pole.map((q) => q.clone().setY(up)), '#6e7486');
      }
    }
    const mesh = build.mesh(COLORED);
    mesh.castShadow = true;
    this.group.add(mesh);
    this.solids.push(mesh);
    this.closedCuts = this.cuts;
    this.cuts = [];
    this.shortcut = null;
  }

  // forces from the track on a car, every physics step: sand pits pull you in and slow you down,
  // push panels shove you sideways. Themes add more to this.forces.
  affect(car, dt) {
    this.smash(car);
    for (const force of this.forces) force(car, dt);
  }

  advanceHazards(time, dt) {
    if (dt) this.hazardTime = time;
    for (const animate of this.physicsAnimations) animate(time, dt);
  }

  // metres along the main road for something placed by the plan: { at: [right, up] } snaps to the closest road,
  // { point: i, offset } counts from road point i, which is needed where the road passes over itself
  along({ at, point, offset = 0 }) {
    if (point !== undefined) return (this.main.at[point] + offset + this.length) % this.length;
    return this.main.nearest(onMap(at));
  }

  addShortcut(plan) {
    // Leave room for two karts and a little drift on both sides. Keep the sky split at its authored width.
    if (plan.style) plan = { ...plan, width: Math.max(11, plan.width + 1.5) };
    const points = plan.points.map((p) => onMap(p)), tags = plan.points.map((p) => (typeof p[3] === 'string' ? p[3].split(' ') : []));
    // where it leaves and comes back: the closest bit of road, or { point, offset } where the road passes over itself
    const from = plan.from ? this.along(plan.from) : this.main.nearest(points[0]), to = plan.to ? this.along(plan.to) : this.main.nearest(points.at(-1));
    const start = this.main.point(from), end = this.main.point(to), last = points.length - 1;
    points.forEach((p, i) => { p.y += lerp(start.y, end.y, i / last); });
    points[0] = start;
    points[last] = end;
    if (plan.style) {
      // Ease the initial turn and the approach to the merge without moving either checkpoint.
      for (const [i, s] of [[1, from + 12], [last - 1, to - 12]]) {
        const p = points[i];
        p.lerp(this.main.point(s).setY(p.y), 0.18);
      }
    }
    // where it joins the main road again it swings in alongside it first, so you merge instead of crossing at an angle
    if (!this.plan.split) {
      const back = this.main.sample(to), prev = points[last - 1];
      const side = Math.sign((prev.x - back.x) * back.lx + (prev.z - back.z) * back.lz) || 1;
      const merge = this.main.point(to - JOIN.merge, side * (this.main.half - plan.width / 2));
      if (Math.hypot(merge.x - prev.x, merge.z - prev.z) > JOIN.merge * 0.6) { points.splice(last, 0, merge.setY(end.y)); tags.splice(last, 0, []); }
    }
    const cut = new Ribbon(points, { half: plan.width / 2, tags });
    // Where it leaves and joins the main road: tucked just under the main road's surface (so the main road is drawn on top),
    // then laid just above the main road's grass shoulder (so you never drive across a strip of grass to get on it),
    // then eased down to its own height no steeper than JOIN.slope.
    const fixed = new Array(cut.samples.length).fill(false), floor = new Array(cut.samples.length);
    for (const [n, p] of cut.samples.entries()) {
      if (p.deck || p.bridge) continue; // up over the road, not on it
      for (let i = 0; i < this.main.segments; i++) {
        if (!this.main.inside(i, p.x, p.z) || Math.abs(this.main.hit.d) > this.main.edge + SHOULDER + plan.width / 2) continue;
        if (Math.abs(this.main.samples[i].y - p.y) > 4.5) continue; // passes over or under it
        const { d } = this.main.hit, road = this.main.samples[i];
        const across = [-1, 0, 1].map((k) => d + k * plan.width / 2);
        // any of it on the main road: tucked under it; all of it out on the grass edge: lifted onto that
        if (across.some((x) => Math.abs(x) <= this.main.edge)) p.y = Math.min(...across.map((x) => this.main.height(road, clamp(x, -this.main.edge, this.main.edge)))) - 0.08;
        else { // just above the main road's grass edge where it lies under it (never up to the road itself, which can be banked), only ever lifted
          const edge = across.filter((x) => Math.abs(x) > this.main.edge).map((x) => this.main.height(road, clamp(x, -this.main.edge - SHOULDER, this.main.edge + SHOULDER)));
          floor[n] = Math.max(...edge) + JOIN.above;
        }
        fixed[n] = floor[n] === undefined;
        break;
      }
    }
    const list = cut.samples, step = cut.step;
    const steepest = (plan.slope ?? JOIN.slope) * step;
    // leaving the main road's grass edge it climbs or drops no faster than JOIN.climb: no step where the two meet
    const climb = JOIN.climb * step;
    for (let n = 1; n < list.length; n++) if (!fixed[n]) list[n].y = Math.min(list[n].y, list[n - 1].y + climb);
    for (let n = list.length - 2; n >= 0; n--) if (!fixed[n]) list[n].y = Math.min(list[n].y, list[n + 1].y + climb);
    floor.forEach((low, n) => { if (low !== undefined) list[n].y = Math.max(list[n].y, low); });
    for (let n = 1; n < list.length; n++) if (!fixed[n]) list[n].y = Math.max(list[n].y, list[n - 1].y - steepest);
    for (let n = list.length - 2; n >= 0; n--) if (!fixed[n]) list[n].y = Math.max(list[n].y, list[n + 1].y - steepest);
    this.levelMouths(cut);
    for (let n = 0; n < list.length; n++) { // and the slope the car feels, from the new heights
      const a = list[Math.max(0, n - 1)], b = list[Math.min(list.length - 1, n + 1)];
      list[n].slope = (b.y - a.y) / Math.max(0.1, Math.hypot(b.x - a.x, b.z - a.z));
    }
    // how far along the lap each of its points counts as: stretched evenly in the middle, but where it runs
    // alongside the main road it counts the same as the main road there, so joining it never sets you back
    const span = (to - from + this.length) % this.length;
    let most = 0;
    cut.laps = list.map((p, n) => {
      const even = span * n / (list.length - 1);
      const near = clamp(this.gap(from, this.main.nearest(p)), 0, span);
      const q = this.main.sample(this.main.nearest(p)), apart = Math.hypot(q.x - p.x, q.z - p.z) - this.main.edge;
      const end = smoothstep(n / (list.length - 1), 0.6, 0.85); // only towards its far end, where it comes back alongside
      return (most = Math.max(most, even, lerp(even, near, (1 - smoothstep(apart, 3, 16)) * end))); // and only ever ahead of the even stretch
    });
    cut.laps[list.length - 1] = span;
    // paved: a proper second road (a split path), drawn like the main one; floating ones have hard edges
    const near = list[Math.max(0, list.length - 12)], home = this.main.sample(to);
    const mergeSide = Math.sign((near.x - home.x) * home.lx + (near.z - home.z) * home.lz) || 1; // which side of the main road it comes back on
    const first = list[Math.min(list.length - 1, 10)], away = this.main.sample(from);
    const side = Math.sign((first.x - away.x) * away.lx + (first.z - away.z) * away.lz) || 1; // and which side it leaves on
    Object.assign(cut, { from, to, span, dirt: !plan.paved, plan, side, mergeSide, flow: [], flowMain: [] });
    if (plan.paved && this.plan.floating) for (const p of cut.samples) p.deck = p.open = true; // no barriers up there: bots take care
    if (plan.deck) for (const p of cut.samples) if (p.y > this.groundY + 1.5) p.deck = p.open = true; // planks up in the air, no rails
    this.ribbons.push(cut);
    return cut;
  }

  steepest(cut) { return Math.max(...cut.samples.slice(1).map((p, i) => Math.abs(p.y - cut.samples[i].y))) / cut.step; }

  // the kerb of the main road lies flat where a route's own road crosses it, and comes up again over two pieces either side
  openKerbs() {
    const { main } = this, n = main.segments;
    if (!this.routesOpen) return;
    for (const [key, side] of [['openL', 1], ['openR', -1]]) {
      const open = main.samples.map((_, i) => { const p = main.point(i * main.step, side * main.edge); return this.cuts.some((cut) => cut.samples.some((q) => Math.abs(q.y - p.y) < 2 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (cut.half + 1) ** 2)); });
      open.map((on, i) => (on ? 1 : open[(i + 1) % n] || open[(i - 1 + n) % n] ? 0.5 : 0)).forEach((k, i) => { main.samples[i][key] = k; });
    }
  }

  // where a route leaves a road that leans into its bend, it leans along with it and lies on the same plane, so the two
  // are one piece of paving with no step and no verge across it. Further on it eases back to level and to its own height.
  levelMouths(cut) {
    const { main } = this, list = cut.samples, n = list.length, held = new Array(n).fill(false), most = Math.max(JOIN.climb, cut.plan?.slope ?? 0, this.steepest(cut)) * cut.step;
    // the height of the main road's surface at (x, z), carried on as far as `far` metres past its edge
    const plane = (x, z, y, far) => {
      let best = null, away = main.edge + far;
      for (let i = 0; i < main.segments; i++) if (main.inside(i, x, z) && Math.abs(main.hit.d) < away && Math.abs(main.samples[i].y - y) < 3) {
        const a = main.samples[i], b = main.samples[(i + 1) % main.segments], { u, d } = main.hit; away = Math.abs(d); best = lerp(a.y - d * a.bank, b.y - d * b.bank, u);
      }
      return best;
    };
    list.forEach((p, k) => {
      const y = plane(p.x, p.z, p.y, cut.half + 1); if (y === null) return;
      const [l, r] = [1, -1].map((q) => plane(p.x + p.lx * q * cut.half, p.z + p.lz * q * cut.half, p.y, cut.half * 2 + 3) ?? y);
      held[k] = true; p.y = (y * 2 + l + r) / 4 - 0.03; p.bank = clamp((r - l) / (2 * cut.half), -0.2, 0.2);
    });
    const first = held.indexOf(false), last = held.lastIndexOf(false), ease = Math.round(16 / cut.step);
    if (first < 1 || last > n - 2) return;
    for (let k = first; k <= last; k++) list[k].bank = list[first - 1].bank * (1 - smoothstep(k - first + 1, 0, ease)) + list[last + 1].bank * (1 - smoothstep(last + 1 - k, 0, ease));
    for (let k = first; k <= last; k++) list[k].y = clamp(list[k].y, list[k - 1].y - most, list[k - 1].y + most);
    for (let k = last; k >= first; k--) list[k].y = clamp(list[k].y, list[k + 1].y - most, list[k + 1].y + most);
    for (let again = 0; again < 3; again++) { const y = list.map((p) => p.y); for (let k = first; k <= last; k++) list[k].y = (y[k - 1] + y[k] * 2 + y[k + 1]) / 4; } // no kinks
  }

  // ------------------------------------------------------------ what cars and cameras ask

  rampLift(ramp, along) { return rampLift(ramp, along); }

  raycastDown(x, y, z, reach) {
    const out = this.found;
    out.y = this.groundHeight(x, z, out.normal);
    out.surface = this.offroad;
    if (out.y > y + 0.3) out.y = -Infinity;
    let paved = -1; out.main = false; // -1: only the land so far, 0: a grass verge, 1: a road
    for (const { ribbon, i } of this.near.get(cellKey(x, z)) ?? NOTHING) {
      if (!ribbon.inside(i, x, z)) continue;
      const { u, d } = ribbon.hit, off = Math.abs(d);
      const a = ribbon.samples[i], b = ribbon.samples[(i + 1) % ribbon.samples.length];
      if (a.gap || off > ribbon.edge + (a.bridge || a.deck || a.tunnel ? 0 : SHOULDER)) continue;
      let height = lerp(ribbon.height(a, d), ribbon.height(b, d), u), slope = lerp(a.slope, b.slope, u);
      if (a.stairs) { height = ribbon.height(a, d); slope = 0; } // flat steps: you bounce down them
      if (ribbon.rampSpots.size) {
        if (ribbon.rampSpots.has(i)) {
          const s = (i + u) * ribbon.step;
          for (const ramp of ribbon.ramps) {
            if (s < ramp.from || s > ramp.to || off > (ramp.wide ?? ribbon.half)) continue;
            const long = ramp.to - ramp.from, along = (s - ramp.from) / long, lift = rampLift(ramp, along);
            if (height + lift > y + 0.1) continue; // beside or under it
            height += lift;
            slope += ramp.height * RAMP_CURVE * along ** (RAMP_CURVE - 1) / long;
          }
        }
      }
      if (height > y + 0.3) continue;
      const verge = off > ribbon.edge; // the paving of one road is never buried under the grass verge of the other
      if (!verge && (paved === 0 || (paved === 1 && ribbon === this.main)) && out.y < height + 0.9) paved = 1; // and where two overlap you drive on the main road
      else if (height <= out.y || (paved === 1 && (verge || out.main) && height < out.y + 0.9)) continue;
      paved = verge ? 0 : 1; out.main = !verge && ribbon === this.main;
      const tx = lerp(a.tx, b.tx, u), tz = lerp(a.tz, b.tz, u);
      const tilt = off > ribbon.edge ? -Math.sign(d) * SHOULDER_DROP : -lerp(a.bank, b.bank, u); // height gained per metre left
      out.y = height;
      out.normal.set(-tx * slope - tz * tilt, 1, -tz * slope + tx * tilt).normalize();
      out.surface = off > ribbon.edge ? this.offroad : ribbon.shut ? this.offroad : ribbon.dirt ? 'dirt' : a.stairs ? 'stairs' : 'road';
    }
    return out.y >= y - reach ? out : null;
  }

  // the height of the grass, exactly as drawn: two flat triangles per square
  groundHeight(x, z, normal) {
    const { x0, z0, size, nx, nz, heights } = this.ground;
    const gx = clamp((x - x0) / size, 0, nx - 0.001), gz = clamp((z - z0) / size, 0, nz - 0.001);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, row = nx + 1;
    const a = heights[j * row + i], b = heights[j * row + i + 1], c = heights[(j + 1) * row + i], d = heights[(j + 1) * row + i + 1];
    const dx = fx >= fz ? b - a : d - c, dz = fx >= fz ? d - b : c - a;
    if (normal) normal.set(-dx / size, 1, -dz / size).normalize();
    return a + dx * fx + dz * fz;
  }

  // Where along the lap is (x, z)? `near` is the last known answer, so cutting across the map doesn't count.
  // Returns { s, d, off, ok } or null when far away from every road.
  locate(x, z, near, cut = null) {
    const { best, honest } = this.nearestTwo; // the two candidates, used again every time
    best.ribbon = honest.ribbon = null;
    for (const { ribbon, i } of this.far.get(cellKey(x, z)) ?? NOTHING) {
      if (ribbon.shut || !ribbon.inside(i, x, z)) continue;
      const { u, d } = ribbon.hit, off = Math.max(0, Math.abs(d) - ribbon.edge);
      if (off > (ribbon.progressOnly ? 0 : REACH)) continue;
      const along = (i + u) * ribbon.step;
      const s = ribbon.progressOnly ? (ribbon.from + ribbon.span * along / ribbon.length) % this.length
        : ribbon === this.main ? along : this.cutLap(along, ribbon);
      const main = ribbon === this.main; // standing on both: the main road's own s is exact, a shortcut's is only stretched to fit
      if (this.better(best, off, main, near, s)) keep(best, ribbon, i, u, s, d, off, main, along);
      if (!this.better(honest, off, main, near, s)) continue;
      const delta = Math.abs(this.gap(near, s));
      if (delta >= 45) {
        // A short ground-level corner cut may cross the projection of a tight hairpin.
        // Only extend the normal window after actual off-road travel; never for distant
        // track sections, raised roads, bridges or a player who simply teleports.
        const a = ribbon.samples[i], past = cut ? this.gap(cut.start, s) : 0;
        if (!(cut && !this.plan.floating && !a.deck && !a.bridge && !a.tunnel && !a.gap
          && off <= 5 && cut.distance >= 12 && cut.distance <= 85
          && delta <= 110 && past >= 0 && past <= Math.min(110, cut.distance * 2.4 + 12))) continue;
      }
      keep(honest, ribbon, i, u, s, d, off, main, along);
    }
    if (!best.ribbon) return null;
    // standing on a piece of road you shouldn't have reached yet is cheating, grass is just grass
    const ok = !!honest.ribbon && (honest.off === 0 || best.off > 0 || !!best.ribbon.progressOnly), { ribbon, i, u, s, d, off, main, along } = ok ? honest : best;
    const a = ribbon.samples[i], progressOnly = !!ribbon.progressOnly;
    const y = progressOnly ? this.groundHeight(x, z) : lerp(a.y, ribbon.samples[(i + 1) % ribbon.samples.length].y, u); // over a hole too, so falling in is noticed
    return { s, d, off, y, main, tx: a.tx, tz: a.tz, ribbon, along, raised: !!(a.deck || a.bridge), progressOnly, ok };
  }

  // An invisible corridor must not block a real road or a nearby honest
  // grass projection merely because the corridor overlaps it.
  better(than, off, main, near, s) {
    return !than.ribbon || off < than.off || (off === than.off && (main !== than.main ? main : Math.abs(this.gap(near, s)) < Math.abs(this.gap(near, than.s))));
  }

  // A real forward crossing can complete the last checkpoint even when
  // a wide shortcut briefly loses the road projection near the finish.
  finishCrossing(previous, position) {
    if (!previous) return false;
    const gate = this.main.samples[0];
    const along = (p) => (p.x - gate.x) * gate.tx + (p.z - gate.z) * gate.tz;
    const a = along(previous), b = along(position);
    if (a >= 0 || b < 0 || b <= a) return false;
    const u = -a / (b - a);
    const x = lerp(previous.x, position.x, u), z = lerp(previous.z, position.z, u);
    const d = (x - gate.x) * gate.lx + (z - gate.z) * gate.lz;
    const width = this.main.edge + (this.plan.floating || gate.deck ? 2 : REACH);
    if (Math.abs(d) > width) return false;
    const y = lerp(previous.y, position.y, u);
    const ground = this.main.height(gate, clamp(d, -this.main.edge, this.main.edge));
    return y >= ground - (this.plan.floating || gate.deck ? 2.5 : 5);
  }

  // metres along the lap for a place `at` metres along the shortcut, and back again
  cutLap(at, cut = this.shortcut) {
    const { laps, step, from } = cut, k = clamp(at / step, 0, laps.length - 1.001), i = Math.floor(k);
    return (from + lerp(laps[i], laps[i + 1], k - i)) % this.length;
  }
  cutAt(lap, cut = this.shortcut) { // lap: metres past the shortcut's start
    const { laps, step } = cut;
    let i = 0;
    while (i < laps.length - 2 && laps[i + 1] < lap) i++;
    return (i + clamp((lap - laps[i]) / Math.max(1e-6, laps[i + 1] - laps[i]), 0, 1)) * step;
  }

  // shortest way along the lap from s1 to s2, negative = backwards
  gap(s1, s2) {
    const half = this.length / 2;
    return ((s2 - s1 + half) % this.length + this.length) % this.length - half;
  }

  // ------------------------------------------------------------ building it

  // distance from the edge of the closest road, and that road's height there
  roadEdge(x, z) {
    let off = Infinity, y = 0;
    for (const ribbon of this.ribbons) {
      for (const p of ribbon.samples) {
        if (p.bridge || p.deck) continue;
        const ex = x - p.x, ez = z - p.z, reach = off + ribbon.edge, square = ex * ex + ez * ez;
        if (reach <= 0 || square >= reach * reach) continue; // further than what we have: no need for the exact distance
        const d = Math.sqrt(square) - ribbon.edge;
        off = d;
        y = ribbon.height(p, clamp((x - p.x) * p.lx + (z - p.z) * p.lz, -ribbon.edge, ribbon.edge));
      }
    }
    return { off, y };
  }

  buildGround() {
    const size = 4, margin = 76, { plan, look } = this;
    const xs = this.main.samples.map((p) => p.x), zs = this.main.samples.map((p) => p.z);
    const x0 = Math.min(...xs) - margin, z0 = Math.min(...zs) - margin;
    const nx = Math.ceil((Math.max(...xs) + margin - x0) / size), nz = Math.ceil((Math.max(...zs) + margin - z0) / size);
    const heights = new Float32Array((nx + 1) * (nz + 1));
    this.ground = { x0, z0, size, nx, nz, heights };
    const shore = new Uint8Array(heights.length);
    const lakes = (plan.lakes ?? []).map(({ at, size: [rx, rz] }) => ({ ...onMap(at), rx, rz }));
    const solidRoad = this.ribbons.flatMap((r) => r.samples.filter((p) => !p.bridge && !p.deck));
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = x0 + i * size, z = z0 + j * size;
        const { off, y } = this.roadEdge(x, z);
        // the land follows the height of all nearby road, closest counts most
        let sum = 0, weight = 0;
        for (const p of solidRoad) {
          const w = 1 / ((x - p.x) ** 2 + (z - p.z) ** 2 + 1) ** 2;
          sum += p.y * w;
          weight += w;
        }
        const base = plan.flat ? this.groundY : sum / weight;
        let h = base + (hills(x, z) * plan.hills + plan.hills * 0.6) * smoothstep(off, 4, 26);
        h += (plan.ring ?? 16) * smoothstep(off, 30, 85) * (0.75 + 0.25 * hills(x * 0.7, z * 0.7)); // hills all around hide the edge of the world
        let wet = 0;
        for (const lake of lakes) {
          const r = Math.hypot((x - lake.x) / lake.rx, (z - lake.z) / lake.rz) + 0.05 * hills(x * 1.7, z * 1.7);
          wet = Math.max(wet, 1 - smoothstep(r, 0.82, 1.12));
        }
        shore[j * (nx + 1) + i] = wet > 0;
        if (wet) h = lerp(h, this.water - 3.5, wet * smoothstep(off, 1, 7));
        heights[j * (nx + 1) + i] = off < 0.5 ? y - 0.6 : lerp(y - 0.12, h, smoothstep(off, 0.5, 6));
      }
    }

    this.lowerGround();
    if (plan.floating) return; // up in the sky: nothing down there
    if (!plan.ownLook) {
    const build = new Builder(), shade = new THREE.Color(), sand = new THREE.Color(look.sand ?? look.grass[0]);
    const [light, dark] = look.grass.map((c) => new THREE.Color(c));
    const corner = (i, j) => new THREE.Vector3(x0 + i * size, heights[j * (nx + 1) + i], z0 + j * size);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const a = corner(i, j), b = corner(i + 1, j), c = corner(i, j + 1), d = corner(i + 1, j + 1);
        for (const [p, q, r] of [[a, d, b], [a, c, d]]) {
          shade.copy(light).lerp(dark, clamp(0.5 + hills(p.x * 1.3, p.z * 1.3) * 0.4 + (this.random() - 0.5) * 0.5, 0, 1));
          // Broad, low-contrast terrain patches add depth without a texture or new geometry.
          shade.multiplyScalar(0.96+0.085*hills(p.x*.16,p.z*.16)+0.045*hills(p.x*.68,p.z*.68));
          if (shore[j * (nx + 1) + i] && Math.min(p.y, q.y, r.y) < this.water + 0.7) shade.lerp(sand, 0.9);
          build.tri(p, q, r, shade);
        }
      }
    }
    this.group.add(build.mesh(COLORED));
    }

    if (plan.water === undefined) return;
    const w = nx * size, d = nz * size;
    const surface = new THREE.PlaneGeometry(w, d, Math.round(w / 9), Math.round(d / 9)).rotateX(-Math.PI / 2);
    const waterColor=new THREE.Color(look.water), waterTint=new THREE.Color(), horizonTint=new THREE.Color(look.horizon), waterColors=[];
    const positions=surface.attributes.position;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),z=positions.getZ(i);
      waterTint.copy(waterColor).multiplyScalar(.92+.15*hills(x*.7,z*.7)).lerp(horizonTint,.07+.055*Math.sin(x*.12+z*.08));
      waterColors.push(waterTint.r,waterTint.g,waterTint.b);
    }
    surface.setAttribute('color',new THREE.Float32BufferAttribute(waterColors,3));
    this.waves = new THREE.Mesh(surface, new THREE.MeshPhongMaterial({ vertexColors:true, specular:look.sun, shininess:35, flatShading:true, transparent:true, opacity:.90 }));
    this.waves.position.set(x0 + w / 2, this.water, z0 + d / 2);
    this.group.add(this.waves);
  }

  // the land is made of big triangles: on a bend or a hill one of them can stick up through the road, or through the planks of a
  // bridge. Push those corners down until every bit of road lies clear of it
  lowerGround() {
    const { x0, z0, size, nx, nz, heights } = this.ground, row = nx + 1;
    for (const { at, radius } of this.plan.pits ?? []) { // a sand pit is as flat as the road beside it
      const c = onMap(at), y = this.main.sample(this.main.nearest(c)).y;
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const near = 1 - smoothstep(Math.hypot(x0 + i * size - c.x, z0 + j * size - c.z), radius + 3, radius + 14), k = j * row + i;
        if (near > 0) heights[k] = lerp(heights[k], Math.min(heights[k], y - 0.12), near);
      }
    }
    for (let again = 0; again < (this.plan.ownLook ? 9 : 3); again++) {
      let clear = true;
      for (const ribbon of this.ribbons) {
        for (let s = 0; s < ribbon.length; s += 1.5) {
          const here = ribbon.sample(s);
          if (here.gap) continue;
          for (let d = -1; d <= 1; d += 0.25) {
            const x = here.x + here.lx * d * ribbon.edge, z = here.z + here.lz * d * ribbon.edge, y = ribbon.point(s, d * ribbon.edge, 0, spare).y - (here.bridge || here.deck ? 0.35 : 0.06), over = this.groundHeight(x, z) - y;
            if (over <= 0) continue;
            clear = false;
            const i = Math.floor(clamp((x - x0) / size, 0, nx - 0.001)), j = Math.floor(clamp((z - z0) / size, 0, nz - 0.001));
            for (const k of [j * row + i, j * row + i + 1, (j + 1) * row + i, (j + 1) * row + i + 1]) if (heights[k] > y - 0.02) heights[k] = Math.max(y - 0.05, heights[k] - over * 1.5);
          }
        }
      }
      if (clear) return;
    }
  }

  buildRoads() {
    const { look, main } = this;
    const build = new Builder(), structures = new Builder();
    const [roadA, roadB] = look.road, grass = look.grass[1];
    const roadTint = new THREE.Color();
    const shoulderTint = new THREE.Color(grass).lerp(new THREE.Color(roadA), 0.17);
    const w = main.half, e = main.edge, o = e + SHOULDER;
    // Where roads meet every spot is drawn once, by one road: the main road first, then the routes in their order, and grass only where
    // nobody has paved. The others are cut off along that road's own edge, a hand's width under it so that no crack shows.
    const TUCK = 0.25, paving = (road) => road.edge + (road === main || road.dirt ? 0 : CURB);
    const outside = (road, p) => { // metres from p to the edge of a road's paving, below 0 on it
      let least = 8;
      for (const { ribbon, i } of this.near.get(cellKey(p.x, p.z)) ?? NOTHING) {
        if (ribbon !== road || ribbon.samples[i].gap || !ribbon.inside(i, p.x, p.z)) continue;
        const { d } = ribbon.hit; if (Math.abs(ribbon.height(ribbon.samples[i], clamp(d, -road.edge, road.edge)) - p.y) < 2) least = Math.min(least, Math.abs(d) - paving(road));
      }
      return least;
    };
    const cutOff = (t, road, tuck, on) => { // what is left of a triangle outside a road; `on` gets the rest
      const f = t.map((p) => outside(road, p) + tuck), long = [0, 1, 2].map((k) => t[k].distanceTo(t[(k + 1) % 3])), most = Math.max(...long);
      if (Math.min(...f) >= most) return [t];
      if (Math.max(...f) <= -most) { on?.(t); return []; }
      if (most > 0.7) { // small pieces, so the cut follows a bend
        const k = long.indexOf(most), a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], m = a.clone().lerp(b, 0.5);
        return [...cutOff([a, m, c], road, tuck, on), ...cutOff([m, b, c], road, tuck, on)];
      }
      const out = [], inn = [];
      for (let k = 0; k < 3; k++) {
        const n = (k + 1) % 3; (f[k] >= 0 ? out : inn).push(t[k]);
        if (f[k] >= 0 !== f[n] >= 0) { const m = t[k].clone().lerp(t[n], f[k] / (f[k] - f[n])); out.push(m); inn.push(m); }
      }
      const fan = (q) => (q.length < 3 ? [] : q.length === 3 ? [q] : [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]);
      fan(inn).forEach((q) => on?.(q));
      return fan(out);
    };
    const strips = (ribbon, i, edges, paint, tone) => {
      const a = i * ribbon.step, b = a + ribbon.step, twist = Math.abs(ribbon.sample(b + 0.01).bank - ribbon.sample(a + 0.01).bank), mine = this.ribbons.indexOf(ribbon);
      for (let k = 0; k + 1 < edges.length; k++) {
        const wide = edges[k + 1] - edges[k], color = paint(k), verge = Math.max(Math.abs(edges[k]), Math.abs(edges[k + 1])) > paving(ribbon) + 0.01;
        const pieces = Math.max(1, Math.min(5, Math.ceil(wide * twist / 0.02))); // where the road twists, two big triangles would bulge out of it
        for (let n = 0; n < pieces; n++) {
          const d0 = edges[k] + wide * n / pieces, d1 = edges[k] + wide * (n + 1) / pieces;
          const [p, q, r, s] = [ribbon.point(a, d0), ribbon.point(a, d1), ribbon.point(b, d1), ribbon.point(b, d0)];
          let left = [[p, q, r], [p, r, s]];
          for (const [j, road] of this.ribbons.entries()) {
            if (road === ribbon) continue;
            if (verge || j < mine) left = left.flatMap((t) => cutOff(t, road, TUCK));
            else if (ribbon === main && this.routesOpen && Math.abs(d0 + d1) / 2 > w - 0.7) left = left.flatMap((t) => cutOff(t, road, 0, (on) => S.tri(build, ...on, tone, UP))); // no painted edge across the way in
          }
          for (const t of left) S.tri(build, ...t, color, UP); // each its own way up: on the inside of a hairpin one half is folded over
        }
      }
    };
    // a block beside or across the road: from s0 to s1 and d0 to d1, h0 to h1 above the road surface
    const block = (s0, s1, d0, d1, h0, h1, color, target = structures) => {
      const around = [[s0, d0], [s0, d1], [s1, d1], [s1, d0]];
      target.box(around.map(([s, d]) => main.point(s, d, h0)), around.map(([s, d]) => main.point(s, d, h1)), color);
    };
    const pillar = look.pillar ?? look.planks;
    for (let i = 0; i < main.segments; i++) {
      const tone = roadTint.set(roadA).lerp(new THREE.Color(roadB), 0.5 + 0.5 * Math.sin(i * 0.61)).clone(), s = i * main.step, here = main.samples[i];
      if (here.gap) continue;
      if (here.stairs) { // flat steps with a riser at the far end of each, both drawn where the cars feel them
        const next = main.samples[(i + 1) % main.segments], top = (k) => main.height(here, k), low = (k) => main.height(next, k);
        const at = (along, d, y) => { const q = main.point(along, d); q.y = y; return q; };
        const edges = [-e, -w, w, e], paint = [look.curbs[i % 2], i % 2 ? roadA : look.line, look.curbs[i % 2]];
        for (let k = 0; k < 3; k++) {
          const [d0, d1] = [edges[k], edges[k + 1]];
          build.quad(at(s, d0, top(d0)), at(s, d1, top(d1)), at(s + main.step, d1, top(d1)), at(s + main.step, d0, top(d0)), paint[k]);
          if (!next.stairs && !next.deck) continue;
          build.quad(at(s + main.step, d0, top(d0)), at(s + main.step, d1, top(d1)), at(s + main.step, d1, low(d1)), at(s + main.step, d0, low(d0)),
            look.planks[1], new THREE.Vector3(here.tx, 0, here.tz));
        }
        const drop = Math.min(-1, this.groundY - here.y - 0.5); // the staircase stands on the ground
        for (const side of [-1, 1]) block(s, s + main.step, side * (e - 0.01), side * (e + 0.6), drop, 1.0, pillar[i % 2]); // thick side walls
        if (i % 2 === 0) block(s, s + main.step, -e, e, drop, -0.9, pillar[1]); // and is solid underneath
        continue;
      }
      if (here.deck || here.tunnel) { // raised road or tunnel: curbs straight to a hard edge, no grass
        const curb = look.curbs[(i >> 1) % 2], line = i % 4 < 2 ? look.line : tone;
        const colors = [curb, tone, look.line, tone, line, tone, look.line, tone, curb];
        strips(main, i, [-e, -w, -w + 0.35, -w + 0.6, -0.14, 0.14, w - 0.6, w - 0.35, w, e], (k) => colors[k], tone);
        if (here.deck) {
          const under = this.plan.floating ? -2.4 : -0.9; // floating roads are thick slabs
          for (const side of [-1, 1]) block(s, s + main.step, side * (e - 0.3), side * (e + 0.05), under, (side > 0 ? here.openL : here.openR) ? -0.1 : 0.02, pillar[1]);
          block(s, s + main.step, -e, e, under, under + 0.2, pillar[0]); // underside
          const ground = this.groundY;
          if (i % 6 === 0 && !here.roof && !this.plan.floating && !this.plan.ownLook && main.point(s).y > ground + 3) {
            for (const side of [-1, 1]) {
              const foot = main.point(s, side * (w - 1.2));
              if (this.roadBelow(foot.x, foot.z, foot.y - 2)) continue; // never stand a pillar on another road
              block(s, s + 1.1, side * (w - 1.8), side * (w - 0.6), ground - foot.y - 0.5, -0.8, pillar[0]);
              this.addPost(foot.x, foot.z, 0.7, foot.y - 1.5);
            }
          }
        }
        continue;
      }
      if (here.bridge) {
        strips(main, i, [-e, 0, e], () => look.planks[i % 2]);
        for (const side of [-1, 1]) { // the thick edge of the deck, and a post every 8 m
          block(s, s + main.step, side * (e - 0.3), side * e, -0.6, 0.02, look.planks[1]);
          if (i % 4 === 0) block(s, s + 0.5, side * (e - 0.6), side * (e - 0.1), -6, -0.5, look.planks[1]);
        }
        continue;
      }
      const curb = look.curbs[(i >> 1) % 2], line = i % 4 < 2 ? look.line : tone;
      const colors = [shoulderTint, curb, tone, look.line, tone, line, tone, look.line, tone, curb, shoulderTint];
      // no grass verge where a tight bend folds back on itself: it would lie across the road
      const free = (side) => [s, s + main.step].every((q) => [e + 0.8, e + 1.8, e + 3.2, o].every((d) => { const p = main.point(q, side * d); return !main.samples.some((r) => Math.abs(r.y - p.y) < 3 && (r.x - p.x) ** 2 + (r.z - p.z) ** 2 < (e - 0.2) ** 2); }));
      strips(main, i, [free(-1) ? -o : -e, -e, -w, -w + 0.35, -w + 0.6, -0.14, 0.14, w - 0.6, w - 0.35, w, e, free(1) ? o : e], (k) => colors[k], tone);
    }
    for (const cut of this.cuts) if (!cut.dirt) {
      const h = cut.half;
      for (let i = 0; i < cut.segments; i++) {
        const tone = i % 8 < 4 ? roadA : roadB, curb = look.curbs[(i >> 1) % 2];
        strips(cut, i, cut.samples[i].deck ? [-h - CURB, -h, -0.14, 0.14, h, h + CURB] : [-h - SHOULDER, -h - CURB, -h, -0.14, 0.14, h, h + CURB, h + CURB + SHOULDER],
          (k) => (cut.samples[i].deck ? [curb, tone, i % 4 < 2 ? look.line : tone, tone, curb] : [shoulderTint, curb, tone, i % 4 < 2 ? look.line : tone, tone, curb, shoulderTint])[k]);
        if (cut.samples[i].deck) {
          const a = i * cut.step, b = a + cut.step, under = this.plan.floating ? -2.4 : -0.9;
          const ring = [[a, -h - CURB], [a, h + CURB], [b, h + CURB], [b, -h - CURB]];
          structures.box(ring.map(([s, d]) => cut.point(s, d, under)), ring.map(([s, d]) => cut.point(s, d, -0.12)), pillar[i % 2]);
        }
      }
    } else {
      const { half, segments } = cut, [light, dark] = look.dirt;
      // Painted edges keep the lane visible even where the terrain matches the dirt.
      const edges = [-half - SHOULDER, -half, -half + .38, -half * .55, -half * .25, half * .25, half * .55, half - .38, half, half + SHOULDER];
      const colors = [shoulderTint, null, light, dark, light, dark, light, null, shoulderTint];
      for (let i = 0; i < segments; i++) {
        if (!cut.samples[i].deck) {
          colors[1] = colors[7] = look.curbs[(i >> 1) % 2];
          strips(cut, i, edges, k => colors[k]);
          continue;
        }
        // scaffolding: planks on poles
        strips(cut, i, [-half, half], () => look.planks[i % 2]);
        const a = i * cut.step, b = a + cut.step, ring = [[a, -half], [a, half], [b, half], [b, -half]];
        structures.box(ring.map(([s, d]) => cut.point(s, d, -0.35)), ring.map(([s, d]) => cut.point(s, d, -0.12)), look.planks[(i + 1) % 2]);
        if (i % 5 === 2) for (const side of [-1, 1]) {
          const foot = cut.point(a, side * (half - 0.3));
          if (this.roadBelow(foot.x, foot.z, foot.y - 2) || this.main.samples.some((p) => (p.x - foot.x) ** 2 + (p.z - foot.z) ** 2 < (main.edge + 0.8) ** 2)) continue;
          const pole = [[-0.12, -0.12], [0.12, -0.12], [0.12, 0.12], [-0.12, 0.12]];
          structures.box(pole.map(([x, z]) => new THREE.Vector3(foot.x + x, this.groundY - 0.3, foot.z + z)), pole.map(([x, z]) => new THREE.Vector3(foot.x + x, foot.y + 0.7, foot.z + z)), look.ramp[0]);
        }
      }
    }

    // Subtle worn pavement on the racing line, baked into the same road mesh.
    const wear = new THREE.Color(roadA).lerp(new THREE.Color('#34303e'), 0.13);
    for (let i = 3; i < main.segments - 3; i++) {
      const here = main.samples[i], next = main.samples[i + 1];
      const bend = Math.abs(Math.atan2(Math.sin(next.heading - here.heading), Math.cos(next.heading - here.heading)));
      const s = i * main.step;
      if (bend < 0.025 || here.gap || here.stairs || here.bridge || next.gap || next.stairs ||
          this.ramps.some(r => s + main.step >= r.from && s <= r.to)) continue;
      for (const d of [-0.47, 0.47]) {
        const lane = (Math.sin(i * 0.11) * 0.1 + d) * w;
        const a = s + 0.12, b = s + main.step - 0.12;
        build.quad(main.point(a, lane - 0.075, 0.02), main.point(a, lane + 0.075, 0.02),
          main.point(b, lane + 0.075, 0.02), main.point(b, lane - 0.075, 0.02), wear);
      }
    }

    // checkered start line and the gate above it
    const tile = w * 2 / 14;
    for (let row = 0; row < 2; row++) {
      for (let k = 0; k < 14; k++) {
        const s = row * tile - tile, d = -w + k * tile;
        build.quad(main.point(s, d, 0.03), main.point(s, d + tile, 0.03), main.point(s + tile, d + tile, 0.03), main.point(s + tile, d, 0.03),
          (row + k) % 2 ? '#2f2836' : '#f7efdf');
      }
    }
    for (const side of [1, -1]) {
      block(-0.3, 0.3, side * (e + 0.5), side * (e + 1.1), -1, 6.6, look.gate[0]);
      const { x, z } = main.point(0, side * (e + 0.8));
      this.addPost(x, z, 0.3);
    }
    block(-0.22, 0.22, -e - 0.5, e + 0.5, 4.9, 6.2, look.gate[1]);
    for (let k = 0; k < 16; k++) {
      const d = -e + k * e / 8, row = k % 2;
      block(-0.3, 0.3, d, d + e / 8, 5.0 + row * 0.55, 5.55 + row * 0.55, '#f7efdf');
    }

    for (const main of this.ribbons) for (const ramp of main.ramps) {
      const { from, to, height } = ramp, pieces = 14, w = ramp.wide ?? main.half, e = main.edge, piece = (to - from) / pieces, lift = (s) => rampLift(ramp, (s - from) / (to - from));
      const [light, dark] = look.ramp, edge = '#f7efdf', shade = new THREE.Color(dark).multiplyScalar(0.72);
      const patch = (s0, s1, d0, d1, color, up = 0.02) => build.quad(main.point(s0, d0, lift(s0) + up), main.point(s0, d1, lift(s0) + up), main.point(s1, d1, lift(s1) + up), main.point(s1, d0, lift(s1) + up), color);
      for (let i = 0; i < pieces; i++) {
        const s = from + i * piece, t = s + piece, low = lift(s), high = lift(t);
        build.quad(main.point(s, -w, low), main.point(s, w, low), main.point(t, w, high), main.point(t, -w, high), look.ramp[(i >> 1) % 2]);
        for (const side of [-w, w]) {
          const a = main.point(s, side), b = main.point(t, side);
          build.quad(a, b, main.point(t, side, high), main.point(s, side, low), i % 2 ? shade : dark, a.clone().sub(main.point(s)));
          patch(s, t, side, side - Math.sign(side) * 0.45, i % 2 ? edge : '#d66a60'); // striped edges, so you see where it is
          if (high > 0.6) this.addWall(a.x, a.z, b.x, b.z, a.y + low - RAMP_LOW, b.y + high - RAMP_LOW, Math.min(a.y, b.y) - 0.5);
        }
      }
      for (const at of [0.26, 0.52, 0.78]) for (const side of [-1, 1]) for (let k = 0; k < 5; k++) { // big arrows pointing at the sky
        const d0 = k * 0.8, d1 = d0 + 0.8, s0 = from + at * (to - from) + 1.7 - d0 * 0.5, s1 = s0 - 0.4;
        build.quad(main.point(s0 - 1, side * d0, lift(s0 - 1) + 0.025), main.point(s1 - 1, side * d1, lift(s1 - 1) + 0.025), main.point(s1, side * d1, lift(s1) + 0.025), main.point(s0, side * d0, lift(s0) + 0.025), edge);
      }
      patch(to - 0.4, to, -w, w, edge, 0.03);
      const l = main.point(to, -w), r = main.point(to, w);
      build.quad(l, r, main.point(to, w, height), main.point(to, -w, height), shade, main.point(to + 1).sub(main.point(to)));
      for (let k = 0; k < 8; k++) if (k % 2) build.quad(main.point(to + 0.02, -w + k * w / 4, height * 0.55), main.point(to + 0.02, -w + (k + 1) * w / 4, height * 0.55), main.point(to + 0.02, -w + (k + 1) * w / 4, height * 0.9), main.point(to + 0.02, -w + k * w / 4, height * 0.9), light, main.point(to + 1).sub(main.point(to)));
      this.addWall(l.x, l.z, r.x, r.z, l.y + height - RAMP_LOW, r.y + height - RAMP_LOW, Math.min(l.y, r.y) - 0.5);
      if (!this.plan.floating && !main.sample(to).deck) for (const side of [-1, 1]) { // a pennant on each side of the lip
        const foot = main.point(to, side * (e + 0.35)), stick = (h0, h1, half, color) => { const c = [[-half, -half], [half, -half], [half, half], [-half, half]]; build.box(c.map(([x, z]) => foot.clone().add(new THREE.Vector3(x, h0, z))), c.map(([x, z]) => foot.clone().add(new THREE.Vector3(x, h1, z))), color); };
        stick(-0.8, height + 2.3, 0.07, '#f7efdf');
        for (let k = 0; k < 2; k++) { const y = height + 2.2 - k * 0.75, tip = main.point(to - 1.5, side * (e + 0.35), y - 0.3); for (const n of [1, -1]) { build.tri(...(n > 0 ? [foot.clone().setY(foot.y + y), foot.clone().setY(foot.y + y - 0.6), tip] : [foot.clone().setY(foot.y + y - 0.6), foot.clone().setY(foot.y + y), tip]), k ? '#d66a60' : light); } }
      }
    }
    const show = !this.plan.ownLook, solid = structures.mesh(COLORED);
    solid.castShadow = true;
    if (show) this.group.add(build.mesh(COLORED), solid);
    const tunnels = new Builder();
    this.buildTunnels(tunnels);
    if (tunnels.positions.length) { // the camera stays inside them
      const mesh = tunnels.mesh(COLORED);
      mesh.castShadow = true;
      if (show) this.group.add(mesh);
      this.solids.push(mesh);
    }

    this.pads = this.padSpots().map(({ s, side }) => {
      const p = main.point(s, side, 0.01), here = main.sample(s + 0.01);
      const normal = new THREE.Vector3(-here.tx * here.slope + here.tz * here.bank, 1, -here.tz * here.slope - here.tx * here.bank).normalize();
      this.put('boost_pad', p.x, p.y, p.z, here.heading, 1, normal);
      return { x: p.x, y: p.y, z: p.z, s, side, sin: Math.sin(here.heading), cos: Math.cos(here.heading) };
    });
    // on shortcuts and second routes only where the plan asks for them: `pads: [0.4]` = four tenths along it
    for (const cut of this.cuts) for (const part of cut.plan.pads ?? []) {
      const [share, side] = Array.isArray(part) ? part : [part, 0], at = cut.length * share, p = cut.point(at, side, 0.01), here = cut.sample(at);
      this.put('boost_pad', p.x, p.y, p.z, here.heading, 1, new THREE.Vector3(-here.tx * here.slope, 1, -here.tz * here.slope).normalize());
      this.pads.push({ x: p.x, y: p.y, z: p.z, s: NaN, side, cut, at, sin: Math.sin(here.heading), cos: Math.cos(here.heading) });
    }
  }

  // is (x, z) closer than `room` metres to the edge of any road at all, raised ones and bridges included?
  nearAnyRoad(x, z, room) {
    return this.ribbons.some((r) => r.samples.some((p) => !p.gap && (p.x - x) ** 2 + (p.z - z) ** 2 < (r.edge + room) ** 2));
  }

  // Where the boost pads go: the plan's pads that launch you at a ramp or a gap stay where they are, and the rest go
  // where they're most fun, coming out of the big drift corners onto the longest straights, on the line you leave the corner on.
  padSpots() {
    const { main } = this, n = main.segments, P = PADS;
    const planned = this.plan.pads.map((pad) => ({ s: this.along(pad), side: pad.side ?? 0, fixed: pad.fixed }));
    const launch = planned.filter(({ s, fixed }) => fixed || this.ramps.some((r) => this.gap(s, r.from) > 0 && this.gap(s, r.from) < P.launch)
      || [...Array(Math.round(P.launch / main.step))].some((_, k) => main.sample(s + k * main.step).gap));
    if (this.plan.padsAsDrawn) return planned;
    const usable = (s) => {
      const p = main.sample(s), grid = this.gap(0, s) > -P.grid && this.gap(0, s) < 15; // never under the starting grid
      return !grid && !p.gap && !p.stairs && !p.open && !this.ramps.some((r) => s > r.from - 6 && s < r.to + 4);
    };
    const exits = [];
    for (let i = 0; i < n;) {
      if (Math.abs(main.samples[i].curve) < P.corner) { i++; continue; }
      const side = Math.sign(main.samples[i].curve);
      let j = i;
      while (j < i + n && Math.abs(main.samples[j % n].curve) >= P.corner * 0.5 && Math.sign(main.samples[j % n].curve) === side) j++;
      const turn = Math.abs(main.samples.slice(i, j).reduce((a, p) => a + p.curve * main.step, 0));
      let straight = 0; // metres of nearly straight road after it
      while (straight < 200 && Math.abs(main.sample(j * main.step + straight).curve) < P.calm) straight += main.step;
      const s = (j * main.step + P.after) % this.length;
      // big corners onto long straights first, then any decent corner with a bit of straight after it
      if (turn > P.turn * 0.5 && straight > P.straight * 0.5 && usable(s)) exits.push({ s, side: -side * P.side, score: turn * 20 + straight + (turn > P.turn && straight > P.straight ? 1000 : 0) });
      i = Math.max(j, i + 1);
    }
    const chosen = [...launch], extra = planned.filter((p) => p.fixed).length; // `fixed: true` = exactly here, on top of the usual number
    // the automatic ones first, then the plan's own fill any places left
    for (const pad of [...exits.sort((a, b) => b.score - a.score), ...planned.filter((p) => usable(p.s))]) {
      if (chosen.length >= (this.plan.padCount ?? P.count) + extra) break;
      if (chosen.every((c) => Math.abs(this.gap(c.s, pad.s)) > P.apart)) chosen.push(pad);
    }
    return chosen;
  }

  // is there any road under (x, z) lower than y? Pillars must not stand on it
  roadBelow(x, z, y) {
    return this.ribbons.some((r) => r.samples.some((q) => !q.gap && q.y < y && (q.x - x) ** 2 + (q.z - z) ** 2 < (r.edge + 1.5) ** 2));
  }

  // tunnels: walls both sides and a roof, for every stretch tagged 'tunnel'
  buildTunnels(build) {
    const { look } = this, height = 5.2;
    const wall = look.tunnel ?? ['#8f8a86', '#7c7773', '#f0c76a'], lamps = new Builder();
    for (const main of this.ribbons) for (let i = 0, e = main.edge; i < main.segments; i++) {
      if (!main.samples[i].tunnel) continue;
      const s = i * main.step, t = s + main.step;
      const around = (d0, d1) => [[s, d0], [s, d1], [t, d1], [t, d0]];
      const box = (d0, d1, h0, h1, color) => {
        const c = around(d0, d1);
        build.box(c.map(([a, d]) => main.point(a, d, h0)), c.map(([a, d]) => main.point(a, d, h1)), color);
      };
      for (const side of [-1, 1]) {
        box(side * e, side * (e + 1.2), -0.5, height, wall[i % 2]);
        box(side * (e - 0.05), side * (e + 0.02), 2.2, 2.6, wall[2]); // a stripe of lights along the walls
        const a = main.point(s, side * e), b = main.point(t, side * e);
        this.addWall(a.x, a.z, b.x, b.z, a.y + height, b.y + height, Math.min(a.y, b.y) - 1);
      }
      box(-e - 1.2, e + 1.2, height, height + 1.2, wall[1]);
      if (!look.tunnelLights) continue;
      const deep = new THREE.Color(wall[1]).multiplyScalar(0.8), piece = (d0, d1, h0, h1, s0, s1, color, b = build) => {
        const c = [[s0, d0], [s0, d1], [s1, d1], [s1, d0]];
        b.box(c.map(([a, d]) => main.point(a, d, h0)), c.map(([a, d]) => main.point(a, d, h1)), color);
      };
      if (i % 3 === 0) { // a rib across the ceiling and down both walls
        piece(-e, e, height - 0.35, height, s, s + 0.5, deep);
        for (const side of [-1, 1]) piece(side * (e - 0.3), side * e, 0, height, s, s + 0.5, deep);
      }
      if (i % 3 === 1) for (const d of [-e * 0.45, e * 0.45]) piece(d - 0.28, d + 0.28, height - 0.12, height - 0.02, s, s + 2.4, look.tunnelLights[Math.floor(i / 3) % look.tunnelLights.length], lamps); // lamps
      for (const side of [-1, 1]) for (const [h, color] of [[2.22, look.tunnelLights[0]], [2.5, look.tunnelLights[1]]]) piece(side * (e - 0.12), side * (e - 0.04), h, h + 0.1, s, t, color, lamps); // neon tubes along the walls
    }
    if (lamps.positions.length) this.group.add(lamps.mesh(LAMPLIGHT));
  }

  // Designer-specified openings on dry, ground-level road edges.
  barrierGap(s, side) {
    return (this.plan.barrierGaps ?? []).some(g => {
      if (g.side !== side) return false;
      const from = this.along(g.from), to = this.along(g.to);
      return (s - from + this.length) % this.length < (to - from + this.length) % this.length;
    });
  }

  // walls on the outside of sharp turns, along bridges, and wherever the plan asks for one
  buildBarriers() {
    const { main, plan, look } = this;
    const build = new Builder();
    this.barrierSpots = []; // every piece of barrier, for what stands behind or on top of it
    const index = (s) => Math.floor(s / main.step + 0.001) % main.segments;
    for (const side of [1, -1]) {
      // Urban circuits need longer catch walls and protection on the inside
      // of their tightest bends. Existing shortcut mouths and ramp gaps stay open.
      const urban = plan.theme === 'city' && plan.cityBarriers !== false;
      const wanted = main.samples.map((p) => p.curve * side < -(urban ? 1 / 65 : 1 / 40)
        || (urban && p.curve * side > 1 / 27));
      for (const [from, to, rail] of plan.rails ?? []) {
        if (rail !== side) continue;
        for (let i = index(main.nearest(onMap(from))), end = index(main.nearest(onMap(to))); i !== end; i = (i + 1) % main.segments) wanted[i] = true;
      }
      // where the barrier stands across the road: beside a bridge, at the hard edge of a raised road, or out past the curb
      const offset = (i) => { const p = main.samples[(i + main.segments) % main.segments]; return p.bridge ? main.half + 0.5 : p.deck || p.tunnel ? main.edge : main.edge + 1.6; };
      const spot = (i, like = i) => main.point(i * main.step, side * offset(like));
      // beside water: always a barrier, so a wide line doesn't end in the lake
      if (plan.water !== undefined && !plan.floating) {
        main.samples.forEach((p, i) => {
          const wet = [3, 6, 10].some((m) => { const out = main.point(i * main.step, side * (main.edge + m)); return this.groundHeight(out.x, out.z) < this.water + 0.2; });
          if (!p.bridge && !p.deck && wet) wanted[i] = true;
        });
      }
      const grown = wanted.map((_, i) => [-6, -3, 0, 3, 6].some((k) => wanted[(i + k + main.segments) % main.segments]));
      // the main road coming back past itself: no barrier across it
      const blocked = (p) => main.samples.some((q) => !q.bridge && !q.deck && Math.abs(q.y - p.y) < 3 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (main.edge + 1.2) ** 2);
      // shortcut mouths: open just where the shortcut's own road meets the barrier line, plus a little either side
      const touches = main.samples.map((_, i) => {
        const p = spot(i);
        return this.ribbons.some((r) => r !== main && r.samples.some((q) => !q.bridge && Math.abs(q.y - p.y) < 3 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (r.edge + MOUTH.reach) ** 2));
      });
      const mouthOpen = touches.map((_, i) => Array.from({ length: MOUTH.grow * 2 + 1 }, (__, k) => touches[(i + k - MOUTH.grow + main.segments) % main.segments]).some(Boolean));
      // where a split path or shortcut leaves or joins a raised road at the same height, the rail must open up
      const mouth = (p) => this.ribbons.some((r) => r !== main && r.samples.some((q) =>
        Math.abs(q.y - p.y) < 3 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (r.edge - 0.5) ** 2)); // only where its road surface really reaches the rail
      const drawn = new Map(); // the pieces on this side
      for (let i = 0; i < main.segments; i++) {
        const { bridge, deck, tunnel, gap, stairs, open, lx, lz } = main.samples[i];
        if (gap || tunnel || open || main.samples[(i + 1) % main.segments].gap) continue;
        // on flat (city) tracks, the ramps up to raised roads are fenced too, so nobody drops off their side
        const climbing = this.plan.flat && !this.plan.floating && [-3, 0, 3].some((k) => main.samples[(i + k + main.segments) % main.segments].y > this.groundY + RAMP_FENCE);
        const fenced = bridge || deck || climbing;
        if (!fenced && !grown[i]) continue;
        if (!fenced && this.barrierGap((i + 0.5) * main.step, side)) {
          const wet = plan.water !== undefined && [3, 6, 10].some(m => {
            const p = main.point((i + 0.5) * main.step, side * (main.edge + m));
            return this.groundHeight(p.x, p.z) < this.water + 0.2;
          });
          if (!wet) continue;
        }
        const a = spot(i), b = spot(i + 1, i); // both ends the same distance out; a short piece joins it to the next one
        if (!fenced && (blocked(a) || blocked(b) || mouthOpen[i])) continue;
        if (fenced && mouthOpen[i] && !deck && !bridge) continue;
        if (offset(i + 1) !== offset(i)) {
          const c = spot(i + 1), m = c.clone().sub(b), join = [b, c, c.clone().addScaledVector(m.clone().set(-m.z, 0, m.x).normalize(), 0.45), b.clone().addScaledVector(m.clone().set(-m.z, 0, m.x).normalize(), 0.45)];
          const h = look.rail?.height ?? 1.0;
          build.box(join.map((p) => p.clone().setY(p.y - 1.2)), join.map((p) => p.clone().setY(p.y + h)), (look.rail?.colors ?? look.barrier.colors)[0]);
          this.stonework.push({ a: b, b: c, thick: m.clone().set(-m.z, 0, m.x).normalize().multiplyScalar(0.45), height: h, deck: false });
          this.addWall(b.x, b.z, c.x, c.z, Math.max(b.y, c.y) + h + RAIL_REACH, Math.max(b.y, c.y) + h + RAIL_REACH, Math.min(b.y, c.y) - 1.5);
        }
        if (deck && !bridge && (mouth(a) || mouth(b))) continue;
        if (!bridge) this.barrierSpots.push({ i, side, offset: offset(i), height: deck ? (look.rail?.height ?? 1.0) + (stairs ? 0.5 : 0) : look.barrier.height });
        const thick = new THREE.Vector3(lx, 0, lz).multiplyScalar(side * 0.45);
        const corners = [a, b, b.clone().add(thick), a.clone().add(thick)];
        drawn.set(i, { a, b, thick, fenced });
        this.stonework.push({ a, b, thick, height: deck ? look.rail?.height ?? 1 : look.barrier.height, deck, s: i * main.step, side });
        const height = bridge ? 0.8 : deck ? (look.rail?.height ?? 1.0) + (stairs ? 0.5 : 0) : look.barrier.height;
        const color = bridge ? look.planks[i % 2] : deck ? (look.rail?.colors ?? look.barrier.colors)[(i >> 1) % 2] : look.barrier.colors[(i >> 1) % look.barrier.colors.length];
        build.box(corners.map((p) => p.clone().setY(p.y - (deck ? 0.3 : 1.2))), corners.map((p) => p.clone().setY(p.y + height)), color);
        if (!bridge) { // a lighter ledge along the top and a foot along the bottom, so it looks like a cast barrier and not like a plank
          const lip = thick.clone().multiplyScalar(0.18), pale = capTint.set(color).lerp(WHITE, 0.4).clone(), deep = capTint.set(color).multiplyScalar(0.72).clone();
          const outer = [a.clone().add(thick), b.clone().add(thick)], up = (p, y, side) => p.clone().addScaledVector(lip, side).setY(p.y + y);
          for (const [[p, q], way] of [[[a, b], -1], [outer, 1]]) {
            const face = thick.clone().multiplyScalar(way);
            build.quad(up(p, height, way), up(q, height, way), up(q, height + 0.1, way), up(p, height + 0.1, way), pale, face);
            if (!deck) build.quad(up(p, 0.34, 0), up(q, 0.34, 0), up(q, -0.4, way * 2), up(p, -0.4, way * 2), deep, face); // only the faces you can see
          }
          build.quad(up(a, height + 0.1, -1), up(b, height + 0.1, -1), up(outer[1], height + 0.1, 1), up(outer[0], height + 0.1, 1), pale);
        }
        // the wall the cars feel is taller than the rail you see, so a kart bouncing off a bump can't hop over it
        this.addWall(a.x, a.z, b.x, b.z, a.y + height + RAIL_REACH, b.y + height + RAIL_REACH, Math.min(a.y, b.y) - 1.5);
      }
      for (const [i, { a, b, thick, fenced }] of drawn) { // a stack of tyres where a barrier begins or ends: no more bare corners to run into
        if (fenced) continue;
        for (const [next, end, on] of [[i - 1, a, -1], [i + 1, b, 1]]) {
          if (drawn.has((next + main.segments) % main.segments)) continue;
          const along = b.clone().sub(a).setY(0).normalize().multiplyScalar(on * 0.45), p = end.clone().addScaledVector(thick, 0.5).add(along), y = Math.max(this.groundHeight(p.x, p.z), end.y - 0.2) - 0.03;
          if (this.ribbons.some((r) => r !== main && r.samples.some((q) => Math.abs(q.y - p.y) < 3 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (r.edge + 3) ** 2))) continue; // not in the mouth of a shortcut
          this.stonework.push({ end: new THREE.Vector3(p.x, y, p.z) });
          for (let k = 0; k < 3; k++) S.lathe(build, [[0.44, k * 0.3 + 0.3], [0.54, k * 0.3 + 0.21], [0.54, k * 0.3 + 0.09], [0.44, k * 0.3]], k === 1 ? '#e8e2d6' : '#35323c', { sides: 9, at: new THREE.Vector3(p.x, y, p.z) });
          this.addPost(p.x, p.z, 0.4, y + 2.4, y - 1);
        }
      }
    }
    for (const cut of this.cuts) this.routeBarriers(build, cut);
    const mesh = build.mesh(COLORED);
    mesh.castShadow = true;
    this.solids.push(mesh);
    this.barriers.push(mesh);
    if (!plan.ownLook) this.group.add(mesh);
  }

  // routes have rails on their bridges and a low wall round the outside of every tight bend, just like the main road
  routeBarriers(build, cut) {
    const { look } = this, n = cut.segments, out = cut.dirt ? 1.3 : CURB + 0.6, colors = look.barrier.colors, rails = look.rail?.colors ?? colors;
    if (this.plan.split && cut === this.shortcut) return;
    const others = this.ribbons.filter((r) => r !== cut);
    // not across another road, nor where this one comes round again
    const blocked = (p, i, room) => others.some((r) => r.samples.some((q) => Math.abs(q.y - p.y) < 3 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (r.edge + room) ** 2))
      || cut.samples.some((q, k) => Math.abs(k - i) > 6 && Math.abs(q.y - p.y) < 3 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (cut.half + 0.6) ** 2);
    for (const side of [1, -1]) {
      const wanted = cut.samples.map((p) => p.curve * side < -ROUTE_WALL);
      for (let i = 0; i < n; i++) {
        const here = cut.samples[i], raised = (here.deck || here.bridge) && !here.open;
        if (here.gap || here.tunnel || here.open || cut.samples[i + 1]?.gap) continue;
        if (!raised && ![-5, -2, 0, 2, 5].some((k) => wanted[i + k])) continue;
        const d = side * (cut.half + (raised ? 0 : out)), a = cut.point(i * cut.step, d), b = cut.point((i + 1) * cut.step, d);
        if (blocked(a, i, 1.4) || blocked(b, i, 1.4)) continue;
        const thick = new THREE.Vector3(here.lx, 0, here.lz).multiplyScalar(side * 0.4), height = raised ? look.rail?.height ?? 1 : look.barrier.height * 0.9;
        this.stonework.push({ a, b, thick, height, deck: raised, side, cut, s: i * cut.step });
        const color = (raised ? rails : colors)[(i >> 1) % 2], ring = [a, b, b.clone().add(thick), a.clone().add(thick)];
        build.box(ring.map((p) => p.clone().setY(p.y - (raised ? 0.35 : 1.2))), ring.map((p) => p.clone().setY(p.y + height)), color);
        const cap = [a.clone().addScaledVector(thick, -0.15), b.clone().addScaledVector(thick, -0.15), b.clone().addScaledVector(thick, 1.15), a.clone().addScaledVector(thick, 1.15)];
        build.box(cap.map((p) => p.clone().setY(p.y + height)), cap.map((p) => p.clone().setY(p.y + height + 0.1)), capTint.set(color).lerp(WHITE, 0.4).clone());
        this.addWall(a.x, a.z, b.x, b.z, a.y + height + RAIL_REACH, b.y + height + RAIL_REACH, Math.min(a.y, b.y) - 1.5);
      }
    }
  }

  // ------------------------------------------------------------ scenery

  put(name, x, y, z, turn = 0, size = 1, normal) {
    const spot = { x, y, z, turn, size, normal, breakable: BREAKABLE[name] };
    (this.spots[name] ??= []).push(spot);
    if (spot.breakable) this.addBreakable(spot);
  }

  addBreakable(spot) {
    const { x, z } = spot, r = spot.breakable.radius * spot.size;
    addToCells(this.breakCells, spot, x - r, z - r, x + r, z + r);
    this.breakables.push(spot);
  }

  // Whatever you can smash stands well clear of every road, whoever put it there: moved straight out, or left out where it can't and is really in the way.
  // Done last and without this.random, so everything else on the map stays where it was.
  clearRoadside() {
    const kept = [], at = new THREE.Vector3();
    for (const [name, spots] of Object.entries(this.spots)) this.spots[name] = spots.filter((spot) => {
      if (!spot.breakable) return true;
      const reach = spot.breakable.radius * spot.size, room = reach + SMASH.touch + ROADSIDE;
      const floor = (x, z) => this.raycastDown(x, spot.y + 3, z, 12)?.y ?? -Infinity;
      let { x, z } = spot, short = 0, first = 0;
      for (let tries = 0; tries < 8; tries++) {
        let near = null; short = 0;
        for (const r of this.ribbons) for (const p of r.samples) {
          const lack = Math.abs(p.y - spot.y) > 4 ? 0 : r.edge + room - Math.hypot(x - p.x, z - p.z);
          if (lack > short) { short = lack; near = p; }
        }
        if (!tries) first = short;
        if (!near) break;
        const d = Math.hypot(x - near.x, z - near.z), side = Math.sign((x - near.x) * near.lx + (z - near.z) * near.lz) || 1;
        x += (d > 0.5 ? (x - near.x) / d : near.lx * side) * (short + 0.02);
        z += (d > 0.5 ? (z - near.z) / d : near.lz * side) * (short + 0.02);
      }
      if (x !== spot.x || z !== spot.z) {
        const y = floor(x, z) + spot.y - floor(spot.x, spot.z);
        if (short > 0 || !(Math.abs(y - spot.y) < 1.5) || this.groundHeight(x, z) <= this.water + 0.6 || this.pushOut(at.set(x, y, z), reach)
          || kept.some((k) => Math.hypot(k.x - x, k.z - z) < (reach + k.breakable.radius * k.size) * 0.6)) {
          if (first > ROADSIDE - ROADSIDE_LEAST) return false;
        } else Object.assign(spot, { x, y, z });
      }
      kept.push(spot);
      return true;
    });
    this.breakCells.clear();
    this.breakables.length = 0;
    for (const spot of kept) this.addBreakable(spot);
  }

  // a car touching something breakable sends it flying (once loadProps has made its mesh)
  smash(car) {
    if (car.speed < 3) return;
    for (const spot of this.breakCells.get(cellKey(car.position.x, car.position.z)) ?? NOTHING) {
      if (spot.flying || !spot.mesh) continue;
      const reach = spot.breakable.radius * spot.size + SMASH.touch, dx = spot.x - car.position.x, dz = spot.z - car.position.z;
      if (dx * dx + dz * dz > reach * reach || Math.abs(car.position.y - spot.y) > 2.2) continue;
      const { velocity: v } = car, side = (Math.random() - 0.5) * 6;
      spot.flying = { time: 0, at: new THREE.Vector3(spot.x, spot.y, spot.z), turn: spot.quaternion.clone(),
        velocity: new THREE.Vector3(v.x * SMASH.launch + dz * side * 0.3, lerp(...SMASH.up, Math.random()) + car.speed * 0.08, v.z * SMASH.launch - dx * side * 0.3),
        spin: new THREE.Vector3((Math.random() - 0.5) * SMASH.spin, (Math.random() - 0.5) * SMASH.spin, (Math.random() - 0.5) * SMASH.spin) };
      v.x *= 1 - spot.breakable.slow;
      v.z *= 1 - spot.breakable.slow;
      car.events.push({ type: 'smash', power: car.speed, x: spot.x, y: spot.y + 0.5, z: spot.z });
    }
  }

  // flying bits tumble, bounce, shrink away, and are put back a while later
  updateBreakables(time, dt) {
    const matrix = this.matrix ??= new THREE.Matrix4(), q = this.spinQ ??= new THREE.Quaternion(), e = this.spinE ??= new THREE.Euler();
    const scale = this.scaleV ??= new THREE.Vector3();
    for (const spot of this.breakables) {
      const f = spot.flying;
      if (!f || !spot.mesh) continue;
      f.time += dt;
      let size = spot.size;
      if (f.time < SMASH.fade + 1) {
        f.velocity.y -= SMASH.gravity * dt;
        f.at.addScaledVector(f.velocity, dt);
        const floor = this.raycastDown(f.at.x, f.at.y + 1, f.at.z, 30)?.y ?? -Infinity;
        if (f.at.y < floor) { f.at.y = floor; f.velocity.y = Math.abs(f.velocity.y) * 0.35; f.velocity.x *= 0.6; f.velocity.z *= 0.6; f.spin.multiplyScalar(0.6); }
        f.turn.multiply(q.setFromEuler(e.set(f.spin.x * dt, f.spin.y * dt, f.spin.z * dt)));
        size *= Math.max(0, 1 - Math.max(0, f.time - SMASH.fade)); // shrinks away
      } else if (f.time < spot.breakable.back) {
        size = 0;
      } else { // pops back where it was
        const grow = Math.min(1, (f.time - spot.breakable.back) * 3);
        size *= grow * (1 + Math.sin(grow * Math.PI) * 0.25);
        f.at.set(spot.x, spot.y, spot.z);
        f.turn.copy(spot.quaternion);
        if (grow >= 1) spot.flying = null;
      }
      spot.mesh.setMatrixAt(spot.index, matrix.compose(f.at, f.turn, scale.setScalar(Math.max(size, 1e-4))));
      spot.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  placeProps() {
    const { plan, main, random } = this;
    const taken = [];
    const free = (x, z, room) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > room + t.room);
    const take = (x, z, room) => taken.push({ x, z, room });
    const dry = (x, z) => this.groundHeight(x, z) > this.water + 0.6;

    for (const [right, up, size = 1.5] of plan.houses ?? []) {
      const { x, z } = onMap([right, up]);
      const face = main.point(main.nearest({ x, z }));
      const turn = Math.atan2(face.x - x, face.z - z);
      this.put('house', x, this.groundHeight(x, z) - 0.25, z, turn, size);
      take(x, z, 4.2 * size);
      const sin = Math.sin(turn), cos = Math.cos(turn);
      const corners = [[2.5, 2], [-2.5, 2], [-2.5, -2], [2.5, -2]].map(([l, f]) => [x + (l * cos + f * sin) * size, z + (f * cos - l * sin) * size]);
      const roof = this.groundHeight(x, z) + 7 * size;
      corners.forEach(([ax, az], i) => this.addWall(ax, az, ...corners[(i + 1) % 4], roof, roof));
    }

    // rows of fences and lamps beside the road: [from, to, side]
    const along = ([from, to, side], gap, out, each) => {
      const start = main.nearest(onMap(from)), end = start + (main.nearest(onMap(to)) - start + main.length) % main.length;
      for (let s = start; s <= end; s += gap) each(s, side * (main.edge + out));
    };
    for (const row of plan.fences ?? []) {
      along(row, 2.4, 4.6, (s, d) => {
        const a = main.point(s, d), b = main.point(s + 2.4, d);
        const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
        if (this.roadEdge(x, z).off < 2 || !free(x, z, 1)) return;
        const y = this.groundHeight(x, z);
        this.put('fence', x, y - 0.05, z, Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2);
        // fences are smashable now, so no wall
        take(x, z, 0.1);
      });
    }
    this.lamps = [];
    for (const row of plan.lamps ?? []) {
      along(row, 26, 2.6, (s, d) => {
        const p = main.point(s, d);
        if (this.roadEdge(p.x, p.z).off < 1.5 || this.nearAnyRoad(p.x, p.z, 1.5) || !dry(p.x, p.z) || !free(p.x, p.z, 0.6)) return;
        const y = this.groundHeight(p.x, p.z) - 0.05;
        this.put('lamp_post', p.x, y, p.z, 0, 1.25);
        this.lamps.push(new THREE.Vector3(p.x, y + 4, p.z));
        this.addPost(p.x, p.z, 0.15, y + 5);
        take(p.x, p.z, 1);
      });
    }
    for (const { at, size: [columns, rows] } of plan.graves ?? []) {
      const middle = onMap(at);
      for (let i = 0; i < columns * rows; i++) {
        const x = middle.x + (i % columns - (columns - 1) / 2) * 3.4 + (random() - 0.5) * 0.7;
        const z = middle.z + (Math.floor(i / columns) - (rows - 1) / 2) * 4 + (random() - 0.5) * 0.7;
        if (random() < 0.12 || this.roadEdge(x, z).off < 3 || !free(x, z, 0.6)) continue;
        this.put('gravestone', x, this.groundHeight(x, z) - 0.06, z, (random() - 0.5) * 0.5, 1.25 + random() * 0.5);
        take(x, z, 0.8);
      }
    }
    // single props at exact places: [name, right, up, size]
    for (const [name, right, up, size = 1] of plan.props ?? []) {
      const { x, z } = onMap([right, up]);
      this.put(name, x, this.raycastDown(x, 60, z, 200).y, z, random() * 6.3, size);
      take(x, z, 0.6);
    }
    for (const spot of plan.cones ?? []) {
      const { x, z } = onMap(spot);
      this.put('cone', x, this.raycastDown(x, 60, z, 200).y, z, 0, 1.2);
      take(x, z, 0.5);
    }
    // everything else grows wherever there is room
    const { x0, z0, size, nx, nz } = this.ground;
    const solid = { pine: 0.35, round_tree: 0.35, rock: 0.75 }; // trunks and rocks stop you, bushes and pumpkins get smashed
    for (const [name, count, { out = 4, within = 62, scale = [1, 1.7], room = 2 } = {}] of plan.scatter) {
      for (let placed = 0, tries = 0; placed < count && tries < count * 40; tries++) {
        const x = x0 + random() * nx * size, z = z0 + random() * nz * size;
        const { off } = this.roadEdge(x, z);
        if (off < out || off > within || random() < off / within * 0.6 || !dry(x, z) || !free(x, z, room)) continue;
        if (this.nearAnyRoad(x, z, Math.max(out, 1.5))) continue; // not on (or under) a raised road or bridge either
        if (solid[name] && off < SOLID_CLEAR) continue;           // trunks and rocks leave room to drive round them, behind barriers too
        const big = lerp(...scale, random());
        this.put(name, x, this.groundHeight(x, z) - 0.12, z, random() * 6.28, big);
        if (solid[name] && off < REACH) this.addPost(x, z, solid[name] * big, this.groundHeight(x, z) + 4 * big);
        take(x, z, room);
        placed++;
      }
    }
  }

  async loadProps() {
    this.group.add(...await Promise.all(Object.entries(this.spots).map(([name, spots]) => instancedProp(name, spots, this.look.paint))));
    this.group.updateMatrixWorld(true);
    prepare(this.solids);
    prepare(this.barriers);
  }

  // how much of the grass, fans and other extras is shown: 0..1. Only looks, nothing you can bump into
  setDetail(share) {
    for (const mesh of this.extras) {
      const { all, least = 0 } = mesh.userData;
      mesh.visible = share > least;
      if (all) mesh.count = Math.ceil(all * share);
    }
  }

  // place 0 starts right behind the line
  gridSpot(place) {
    const s = this.length - 5 - place * 4.8, d = place % 2 ? -3.3 : 3.3;
    return { position: this.main.point(s, d), heading: this.main.sample(s).heading, s: s - this.length };
  }

  update(time, dt = 1 / 60, cars = []) {
    this.updateBreakables(time, dt);
    for (const animate of this.animations) animate(time, dt, cars);
    if (!this.waves || !this.waves.visible) return;
    if (this.lean && (this.waveTurn = ((this.waveTurn ?? 0) + 1) % 4)) return; // light graphics: slower ripples
    const spots = this.waves.geometry.attributes.position, { array, count } = spots;
    // sin(t + a) = sin t cos a + cos t sin a: the parts with a never change, so only four sines a picture instead of two a corner
    if (this.ripples?.count !== count) {
      const parts = new Float64Array(count * 4);
      for (let i = 0; i < count; i++) {
        const a = array[i * 3] * 0.35, b = array[i * 3 + 2] * 0.31;
        parts[i * 4] = Math.cos(a) * 0.09; parts[i * 4 + 1] = Math.sin(a) * 0.09; parts[i * 4 + 2] = Math.cos(b) * 0.09; parts[i * 4 + 3] = Math.sin(b) * 0.09;
      }
      this.ripples = { count, parts };
    }
    const { parts } = this.ripples, sa = Math.sin(time * 1.1), ca = Math.cos(time * 1.1), sb = Math.sin(time * 0.9), cb = Math.cos(time * 0.9);
    for (let i = 0, k = 0; i < count; i++, k += 4) array[i * 3 + 1] = sa * parts[k] + ca * parts[k + 1] + cb * parts[k + 2] - sb * parts[k + 3];
    spots.needsUpdate = true;
  }

  dispose() {
    this.waves?.material.dispose();
    for (const texture of this.own ?? []) texture.dispose(); // made for this race only
    this.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      else if (o.isMesh) o.geometry.dispose();
    });
  }
}

// options: { shortcuts: false } closes every shortcut and second route
export async function loadTrack(id, options) {
  const track = new Track(TRACKS.find((t) => t.id === id) ?? TRACKS[0], options);
  await track.loadProps();
  return track;
}

