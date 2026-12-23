import test from 'node:test';
import assert from 'node:assert/strict';
import { drive, measure, RIDERS } from '../tools/route-lab.mjs';
import { Track } from '../js/track.js';
import { TRACKS } from '../js/tracks.js';
import { Race } from '../js/race.js';
import { Car } from '../js/car.js';
import { flowing } from '../js/themes/currents.js';
import { STYLES } from '../js/themes/routes.js';
import { BOT_VEHICLES, DIFFICULTIES, DRIVERS, combine } from '../js/roster.js';

const built = new Map(), track = (id) => { if (!built.has(id)) built.set(id, new Track(TRACKS.find((t) => t.id === id))); return built.get(id); };
const dice = (seed = 5) => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const field = () => Array.from({ length: 8 }, (_, i) => ({ stats: combine(DRIVERS[i], BOT_VEHICLES[i % BOT_VEHICLES.length]) }));

test('every route is a road of its own: it bends, it is as long as it should be, and has a name, a style and a landmark', () => {
  for (const { id, split } of TRACKS) {
    if (split) continue;
    const t = track(id);
    assert.ok(t.cuts.length >= 2, id);
    for (const c of t.cuts) {
      const name = `${id} ${c.plan.name}`;
      assert.ok(c.plan.name && STYLES[c.plan.style] && c.half * 2 >= 7.9, name);
      assert.ok(c.length > c.span * 0.65, `${name}: ${c.length.toFixed(0)} m instead of ${c.span.toFixed(0)}`);
      let straight = 0, longest = 0, turned = 0;
      for (const p of c.samples) { turned += Math.abs(p.curve) * c.step; straight = Math.abs(p.curve) < 1 / 130 ? straight + c.step : 0; longest = Math.max(longest, straight); }
      assert.ok(turned > 2.6, `${name} turns only ${turned.toFixed(1)}`);
      assert.ok(longest < 46, `${name} has ${longest.toFixed(0)} m of straight road`);
      assert.ok(c.samples.every((p) => Math.abs(p.slope) < 0.4), `${name} has a step in it`);
    }
    assert.ok(t.cuts.filter((c) => c.landmark).length >= t.cuts.length - 1, `${id} landmarks`);
  }
});

test('on Maple Ridge, and one map of every other cup, no way round is the obvious one', { timeout: 120000 }, () => {
  for (const id of ['autumn', 'neon', 'dunes', 'cove', 'coral', 'atlantis']) for (const cut of track(id).cuts) {
    const rows = measure(track(id), cut, { skills: ['normal', 'hard'], riders: RIDERS.slice(0, 3), seeds: [1, 2] }), mean = rows.reduce((s, r) => s + r.diff, 0) / rows.length;
    assert.ok(Math.abs(mean) < 0.95, `${id} ${cut.plan.name}: ${mean.toFixed(2)} s`);
    assert.ok(rows.every((r) => r.put === 0), `${id} ${cut.plan.name}: put back`);
  }
});

test('opponents spread over the routes instead of following each other, and beginners keep to the easy ones', { timeout: 60000 }, () => {
  for (const [level, low, high] of [[DIFFICULTIES[0], 0, 0.3], [DIFFICULTIES[1], 0.2, 0.8], [DIFFICULTIES[2], 0.3, 0.92]]) {
    let went = 0, could = 0;
    for (const id of ['autumn', 'abyss']) {
      const t = track(id), race = new Race(t, field(), level, dice()), seen = race.racers.map(() => null);
      while (race.time < 200 && race.racers.some((r) => r.finished === null)) { race.step(null, 1 / 60); race.events.length = 0; race.racers.forEach((r, i) => { r.car.events.length = 0; if (r.on !== seen[i]) { if (r.on && r.finished === null) went++; seen[i] = r.on; } }); }
      assert.ok(race.racers.every((r) => r.finished !== null), id);
      could += 24 * t.cuts.length;
    }
    assert.ok(went / could >= low && went / could <= high, `${level.id}: ${went} of ${could}`);
  }
});

test('a lap counts exactly once, whichever way you go', () => {
  for (const id of ['autumn', 'wreck', 'abyss', 'skyway']) for (const cut of [null, ...track(id).cuts]) {
    const t = track(id), race = new Race(t, [{ stats: {} }], DIFFICULTIES[2], dice()), r = race.racers[0];
    r.bot.force = cut; r.bot.plan(true); race.time = 0;
    let on = false;
    while (race.time < 220 && r.finished === null) { race.step({}, 1 / 60); race.events.length = 0; r.car.events.length = 0; on ||= r.on === cut; }
    assert.equal(r.laps.length, 3, `${id} ${cut?.plan.name}`);
    assert.ok(on);
  }
});

test('currents push along their own lane only, rest when their pulse says so, and vents throw a kart up once', () => {
  assert.equal(flowing(undefined, 5), 1);
  assert.equal(flowing([3, 3], 4.5), 0);
  assert.equal(flowing([3, 3], 1.5), 1);
  const t = track('atlantis'), c = t.streams.find((x) => x.on === t.main && x.power > 0), s = (c.s0 + c.s1) / 2, here = t.main.sample(s);
  const push = (d) => { const car = new Car({}); car.placeAt(t.main.point(s, d, 0.3), here.heading); car.velocity.set(here.tx * 20, 0, here.tz * 20); t.advanceHazards(5, 0.1); t.affect(car, 0.1); return car.velocity.x * here.tx + car.velocity.z * here.tz - 20; };
  assert.ok(push((c.lane[0] + c.lane[1]) / 2) > 1);
  assert.ok(push(c.lane[0] - 2.4) <= 0.01);
  const a = track('abyss'), vent = a.vents[0], car = new Car({});
  car.placeAt(vent.at.clone(), 0); a.advanceHazards(1, 0.1); a.affect(car, 1 / 60);
  assert.ok(car.velocity.y > 5 && car.events.some((e) => e.type === 'vent'));
  car.velocity.y = 0; car.grounded = true; car.position.copy(vent.at); a.affect(car, 1 / 60);
  assert.equal(car.velocity.y, 0);
});

test('the same race goes the same way twice: everything that moves only depends on the clock', () => {
  const run = () => drive(new Track(TRACKS.find((t) => t.id === 'coral')), { stats: {}, skill: 'hard', from: 50, to: 400, laps: 1 }).times[0];
  assert.equal(run(), run());
});
