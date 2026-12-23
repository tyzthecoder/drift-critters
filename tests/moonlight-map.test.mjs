// The map of Moonlight Tavern looked at by a machine, all the way round and across: what you see is what you hit, and nothing stands
// on a road. `node tests/tools/map-scan.mjs moonlight` prints where; tests/tools/map-shots.mjs takes pictures of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
globalThis.self ??= globalThis;
const { scan, triangles, inKart, groups } = await import('./tools/map-scan.mjs');
const { Track } = await import('../js/track.js'), { TRACKS } = await import('../js/tracks.js'), { Car } = await import('../js/car.js');
const { ChaseCamera } = await import('../js/camera.js'), { rayDistance } = await import('../js/ray-grid.js'), { Race } = await import('../js/race.js');
const { DRIVERS, VEHICLES, DIFFICULTIES, combine } = await import('../js/roster.js');

const track = new Track(TRACKS.find((t) => t.id === 'moonlight')), T = triangles(track), { main, cuts } = track;
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const speed = (car, v) => car.velocity.set(Math.sin(car.heading) * v, 0, Math.cos(car.heading) * v);
const at = (list) => groups(list).slice(0, 5).map((g) => JSON.stringify(g)?.slice(0, 160)).join('\n');

test('every road, every half metre, from edge to edge: nothing stands on it, hangs in it, grows through it or is missing', () => {
  const found = scan(track, { T });
  for (const what of ['inRoad', 'leaves', 'grass', 'sunk', 'flicker', 'stuck']) assert.ok(found[what].length <= (what === 'leaves' ? 2 : 0), `${what}: ${found[what].length}\n${at(found[what])}`);
  assert.ok(found.ghost.length < 30, `things you see but drive through: ${found.ghost.length}\n${at(found.ghost)}`);
  assert.ok(found.invisible.length < 12, `walls you can not see: ${found.invisible.length}\n${at(found.invisible)}`);
});

test('the six places where karts drove straight through a pier or a gate', () => {
  for (const [s0, d] of [[27, -4.5], [274, 5], [732, -5], [745, -5.5], [750, 0], [758, 5]]) {
    const car = new Car(), from = s0 - 14; car.placeAt(main.point(from, d), main.sample(from).heading); speed(car, 30);
    for (let i = 0; i < 56; i++) {
      const aim = main.point(from + i * 0.5 + 8, d), want = Math.atan2(aim.x - car.position.x, aim.z - car.position.z), off = Math.atan2(Math.sin(want - car.heading), Math.cos(want - car.heading));
      car.step({ throttle: 1, brake: 0, steer: Math.max(-1, Math.min(1, off * 3)), drift: false }, 1 / 60, track);
      assert.equal(inKart(T, car.position.x, car.position.y, car.position.z, car.heading), null, `inside something at ${s0}, ${d}`);
      assert.ok(!car.events.some((e) => e.type === 'hit'), `ran into something at ${s0}, ${d}`); car.events.length = 0;
    }
    assert.ok(car.speed > 28);
  }
});

test('a block of stone: you slide along it, you never end up inside, you can back away, and the road above or below is free', () => {
  const world = Object.create(track), box = [[-3, 10], [3, 10], [3, 14], [-3, 14]]; world.walls = new Map(); world.blocks = new Map(); world.addBlock(box, 5, 0); world.nearAnyRoad = undefined;
  const push = (x, y, z) => { const p = new THREE.Vector3(x, y, z), n = world.pushOut(p, 0.8); return [p, n]; };
  let [p, n] = push(0, 1, 9.6); assert.ok(n && Math.abs(p.z - 9.2) < 1e-6 && n.z < -0.99);        // straight against the front
  [p, n] = push(1, 1, 10.5); assert.ok(n && p.z <= 9.21);                                          // too deep in after one step: out the way it came
  [p, n] = push(0, 6, 12); assert.equal(n, null); [p, n] = push(0, -3, 12); assert.equal(n, null); // over it, and well below it
  // bricks side by side are one flat wall: no edge to catch on
  for (let k = 0; k < 20; k++) world.addBlock([[20, k * 2], [21, k * 2], [21, k * 2 + 2], [20, k * 2 + 2]], 5, 0);
  for (let z = 1; z < 39; z += 0.13) { [p, n] = push(19.5, 1, z); assert.ok(n.x < -0.999, `caught at ${z}`); }
});

test('racing into things from every side at any speed: no way through, no way off the map, always a way out', () => {
  const random = dice(77); let deep = 0, steps = 0, fell = 0, stuck = 0, runs = 260;
  for (let n = 0; n < runs; n++) {
    const road = track.ribbons[random() < 0.6 ? 0 : random() < 0.5 ? 1 : 2], s = 4 + random() * (road.length - 8), car = new Car();
    car.placeAt(road.point(s, (random() * 2 - 1) * (road.half - 1)), road.sample(s).heading + (random() < 0.5 ? 0 : Math.PI) + (random() * 2 - 1) * 1.2); speed(car, [12, 25, 33, 40][n % 4]);
    const steer = random() - 0.5, drift = random() < 0.3;
    const go = (frames, input) => { for (let i = 0; i < frames; i++) { car.step({ throttle: 0, brake: 0, steer: 0, drift: false, ...input }, 1 / 60, track); car.events.length = 0; steps++; assert.ok(Number.isFinite(car.position.lengthSq())); if (car.position.y < track.water - 1.5) return false; const p = car.position; if (car.grounded && inKart(T, p.x, p.y, p.z, car.heading, { half: 0.12, long: 0.12, low: 0.5, high: 1.2 })) deep++; } return true; };
    if (!go(150, { throttle: 1, steer, drift })) { fell++; continue; }
    if (car.speed > 3) continue;
    const from = car.position.clone(); let out = false; for (const input of [{ brake: 1 }, { throttle: 1, steer: 1 }, { brake: 1, steer: 1 }, { throttle: 1, steer: -1 }]) { go(110, input); if (from.distanceTo(car.position) > 1.5) { out = true; break; } }
    if (!out) stuck++;
  }
  assert.ok(fell <= 1, `${fell} of ${runs} fell into the water`); assert.ok(stuck <= 2, `${stuck} of ${runs} could not get away again`); assert.ok(deep < steps * 0.002, `${deep} of ${steps} steps with the middle of the kart inside something`);
});

test('the mouths of both routes are level with the road', () => {
  for (const cut of cuts) for (const s of [2, 5, 8, cut.length - 8, cut.length - 5, cut.length - 2]) for (const d of [-3, 0, 3]) {
    const p = cut.point(s, d), q = main.nearest(p), c = main.sample(q), away = Math.hypot(p.x - c.x, p.z - c.z); if (away > main.half) continue;
    const l = main.point(q, 1), side = Math.sign((p.x - c.x) * (l.x - c.x) + (p.z - c.z) * (l.z - c.z)); assert.ok(Math.abs(main.point(q, side * away).y - p.y) < 0.16, `${cut.plan.name} ${s} ${d}: a step of ${(main.point(q, side * away).y - p.y).toFixed(2)}`);
  }
});

const follow = (p, s) => { let best = s, far = Infinity; for (let k = s - 6; k < s + 8; k += 0.25) { const q = main.sample(k), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < far) { far = d; best = k; } } return best; }; // roads cross over one another here
test('the ramps: from every lane, slow, flat out and boosted, you come down in a free place and drive on', () => {
  for (const { from, to } of track.ramps) for (const v of [14, 25, 33, 42]) for (const d of [-4, 0, 4]) for (const drift of [false, true]) {
    const car = new Car(); car.placeAt(main.point(from - 10, d), main.sample(from - 10).heading); speed(car, v); let flew = 0;
    let s = from - 10; for (let i = 0; i < 400 && (s < to + 22 || !car.grounded); i++) {
      s = follow(car.position, s); const aim = main.point(s + 9, d * 0.6), want = Math.atan2(aim.x - car.position.x, aim.z - car.position.z), off = Math.atan2(Math.sin(want - car.heading), Math.cos(want - car.heading));
      car.step({ throttle: 1, brake: 0, steer: Math.max(-1, Math.min(1, off * 3)), drift: drift && s > from && s < to + 15 }, 1 / 60, track); car.events.length = 0; if (!car.grounded) flew++;
    }
    const c = main.sample(s), name = `ramp ${from.toFixed(0)}, ${v} m/s, lane ${d}${drift ? ', drifting' : ''}`;
    // (drifting off it flat out you may come down on the grass beside the next bend: that is driving, as long as it is a free place)
    const p = car.position, wide = drift && v > 30 ? 14 : 1.5; assert.ok(!inKart(T, p.x, p.y, p.z, car.heading, { half: 0.12, long: 0.12, low: 0.5, high: 1.2 }), `${name}: inside something`);
    assert.ok(s > to + 20 && Math.hypot(c.x - p.x, c.z - p.z) < main.edge + wide && Math.abs(c.y - car.position.y) < 3, `${name}: ended at ${s.toFixed(0)}, ${car.position.toArray().map((n) => n.toFixed(1))}`); if (v > 30) assert.ok(flew > 10, name);
  }
});

test('the camera: always sees the kart, never sits inside stone, and moves in and out without a jolt', () => {
  const head = new THREE.Vector3(), way = new THREE.Vector3(); let hidden = 0, jolts = 0, frames = 0;
  const free = { barriers: track.barriers, solids: [], raycastDown: (...a) => track.raycastDown(...a) };
  for (const options of [{}, { view: 'close' }, { lookBack: true }]) for (const lane of [-6.6, 0, 6.6]) for (const road of track.ribbons) {
    const camera = new THREE.PerspectiveCamera(60, 16 / 9), other = camera.clone(), chase = new ChaseCamera(camera), open = new ChaseCamera(other), car = new Car(), was = new THREE.Vector3(), now = new THREE.Vector3(); let n = 0;
    for (let s = 4; s < road.length - 6; s += 0.4, n++, frames++) {
      const h = road.sample(s).heading + Math.sin(n / 40) * 0.9, p = road.point(s, road === main ? lane : lane * 0.7); car.position.copy(p); car.heading = h; speed(car, 24); car.grounded = true; chase.update(car, p, track, 1 / 60, false, options); open.update(car, p, free, 1 / 60, false, options);
      head.copy(p).setY(p.y + 1.1); const far = way.copy(camera.position).sub(head).length(), hit = rayDistance(new THREE.Ray(head, way.normalize()), far, track.solids); if (hit !== null && hit < far - 0.05) hidden++;
      now.copy(camera.position).sub(other.position); if (n > 2 && now.distanceTo(was) > 0.8) jolts++; was.copy(now);
    }
  }
  assert.ok(hidden <= frames * 0.001, `${hidden} of ${frames} pictures with something in front of the kart`); assert.ok(jolts <= 12, `${jolts} jolts`);
});

test('eight computer drivers finish the race, on the routes too, without getting stuck', () => {
  const race = new Race(track, Array.from({ length: 8 }, (_, i) => ({ name: `b${i}`, driver: DRIVERS[i], stats: combine(DRIVERS[i], VEHICLES[i % VEHICLES.length]) })), DIFFICULTIES[2], dice(11));
  let rescues = 0; while (race.time < 330 && race.racers.some((r) => r.finished === null)) { race.step(null, 1 / 60); rescues += race.events.filter((e) => e.type === 'respawn').length; race.events.length = 0; }
  assert.ok(race.racers.every((r) => r.finished !== null), race.racers.map((r) => `${r.name} ${r.finished}`).join(', ')); assert.ok(rescues <= 2, `${rescues} rescues`);
});
