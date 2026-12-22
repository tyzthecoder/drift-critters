import test from 'node:test';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { TRACKS } from '../js/tracks.js';
import { Race } from '../js/race.js';
import { Bot } from '../js/bots.js';
import { Assist, ASSIST_LEVELS, defaultAssist } from '../js/assist.js';
import { Car } from '../js/car.js';
import { DIFFICULTIES, DRIVERS, VEHICLES, combine } from '../js/roster.js';
const pen = new Proxy({}, { get: (_, k) => (/Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}) });
globalThis.document ??= { createElement() { return { getContext() { return pen; } }; } };
const tracks = new Map(), track = (id) => { if (!tracks.has(id)) tracks.set(id, new Track(TRACKS.find((t) => t.id === id))); return tracks.get(id); };
const dice = (seed = 7) => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const start = (id, level, stats) => { const race = new Race(track(id), [{ player: true, stats }], DIFFICULTIES[1], dice()); race.time = -0.02; race.assist.set(level); return race; };
const hands = (race, cut = null) => { const r = race.player, b = new Bot(r.car, race.track, { ...DIFFICULTIES[2], pace: 1 }, 0, dice()); b.skill = 1; b.plan = function () { this.cut = cut; this.useShortcut = !!cut; }; b.plan(); let far = 0, since = 0; return () => { if (r.progress > far + 3) { far = r.progress; since = race.time; } else if (race.time - since > 6) { since = race.time; race.respawn(r); } return { ...b.think(r.progress, 1 / 60, race.cars, 0), device: 'gamepad' }; }; };
const race_ = (cut, id) => track(id).cuts.indexOf(cut);
const finish = (race, input, limit = 150) => { while (race.player.finished === null && race.time < limit) { race.step(input(), 1 / 60); race.player.car.events.length = 0; race.events.length = 0; } return race.player.finished; };

test('off: the car gets exactly what the player does, and moves exactly as without any of this', () => {
  const race = start('lakeside', 'off'), t = track('lakeside'), bare = new Car(race.player.stats);
  bare.placeAt(race.player.car.position, race.player.car.heading);
  const input = { throttle: 1, brake: 0, steer: 0.4, drift: false, device: 'gamepad' };
  assert.equal(race.assist.help(input, race.player, t), input);
  const drive = hands(race);
  for (let i = 0; i < 1500; i++) {
    const now = { ...drive() };
    race.step(now, 1 / 60);
    bare.step(race.time >= 0 ? now : { throttle: 0, brake: 0, steer: 0, drift: false }, 1 / 60, t);
    if (race.player.car.draft || race.player.car.carryLeft) break;
  }
  assert.equal(race.player.car.ease, null);
  assert.deepEqual(race.player.car.position.toArray(), bare.position.toArray());
  assert.equal(race.player.car.heading, bare.heading);
});
test('it is not an autopilot: with only the gas held nobody gets round', () => {
  for (const id of ['lakeside', 'mushroom', 'sakura', 'canyon']) for (const level of ['light', 'full']) {
    const race = start(id, level);
    finish(race, () => ({ throttle: 1, brake: 0, steer: 0, drift: false }), 45);
    assert.ok(race.player.laps.length === 0 && race.player.progress < race.track.length * 0.6, `${id} ${level} got ${race.player.progress.toFixed(0)} m by itself`);
  }
});
test('a good driver without help still beats the same hands with it', () => {
  let off = 0, light = 0, full = 0;
  for (const id of ['lakeside', 'autumn', 'neon', 'mushroom']) { const run = (l) => { const r = start(id, l); return finish(r, hands(r)); }; off += run('off'); light += run('light'); full += run('full'); }
  assert.ok(off < light && off < full, `${off.toFixed(1)} ${light.toFixed(1)} ${full.toFixed(1)}`);
});
test('every map, kart and level: races finish, drifts boost, and slower or faster karts stay that way', () => {
  for (const plan of TRACKS) for (const level of ['light', 'full']) {
    const race = start(plan.id, level, combine(DRIVERS[TRACKS.indexOf(plan) % DRIVERS.length], VEHICLES[TRACKS.indexOf(plan) % VEHICLES.length]));
    assert.ok(finish(race, hands(race), 220), `${plan.id} ${level} finishes`);
    assert.ok(race.stats.driftBoosts > 3, `${plan.id} ${level} boosts`);
  }
  const pace = (topSpeed) => { const race = start('lakeside', 'full', { topSpeed }); return finish(race, hands(race)); };
  assert.ok(pace(1.12) < pace(0.9) - 3);
});
test('shortcuts and second routes can still be taken with full assist', () => {
  for (const id of ['lakeside', 'mushroom', 'windmill', 'dunes', 'tomb', 'canyon', 'aviator']) for (const cut of track(id).cuts) {
    const ride = (level) => {
      const race = start(id, level), drive = hands(race, cut), { car } = race.player, s0 = Math.max(4, cut.from - 28), here = race.track.main.sample(s0);
      car.placeAt(race.track.main.point(s0, 0, 0.1), here.heading); car.velocity.set(here.tx * 24, 0, here.tz * 24); race.player.progress = s0; race.player.checkpoint = Math.floor(s0 / (race.track.length / race.track.checkpoints));
      let on = 0;
      while (race.player.progress < cut.from + cut.span + 10 && race.time < 60) { race.step(drive(), 1 / 60); const p = race.player.car.position, spot = race.track.locate(p.x, p.z, race.player.progress); if (spot?.ribbon === cut && spot.off === 0) on++; }
      return on;
    };
    const alone = ride('off'), helped = ride('full');
    assert.ok(helped >= alone * 0.55, `${id} route ${race_(cut, id)}: ${helped} steps on it with help, ${alone} without`);
  }
});
test('drifts start more easily and spins are shorter with help, and only then', () => {
  const t = track('lakeside'), begins = (level) => {
    const race = start('lakeside', level), { car } = race.player;
    car.placeAt(t.main.point(20, 0, 0.1), t.main.sample(20).heading); car.velocity.set(Math.sin(car.heading) * 20, 0, Math.cos(car.heading) * 20); race.player.progress = 20;
    for (let i = 0; i < 50; i++) race.step({ throttle: 1, brake: 0, steer: 0.27, drift: i > 5, device: 'keyboard' }, 1 / 60);
    const drifting = !!car.drifting; car.spinOut(); return [drifting, car.spinLeft];
  };
  const [off, offSpin] = begins('off'), [light, lightSpin] = begins('light'), [full, fullSpin] = begins('full');
  assert.deepEqual([off, light, full], [false, true, true]);
  assert.ok(offSpin === 0.9 && lightSpin < offSpin && fullSpin < lightSpin);
});
test('full brakes gently before a sharp corner, never for a boost or a drift', () => {
  const t = track('autumn'), sharp = t.main.samples.reduce((best, p, i) => (i > 60 && Math.abs(p.curve) > Math.abs(t.main.samples[best].curve) ? i : best), 60), s = sharp * t.main.step - 14, race = start('autumn', 'full'), { car } = race.player;
  car.placeAt(t.main.point(s), t.main.sample(s).heading); car.velocity.set(Math.sin(car.heading) * 32, 0, Math.cos(car.heading) * 32); car.forwardSpeed = 32; race.player.progress = s;
  const input = { throttle: 1, brake: 0, steer: 0, drift: false }, brake = (more = {}) => new Assist('full').help({ ...input, ...more }, race.player, t).brake;
  assert.ok(brake() > 0.05 && brake() <= 0.6); assert.equal(brake({ drift: true }), 0);
  assert.equal(new Assist('light').help(input, race.player, t).brake, 0);
  car.boostLeft = 1; assert.equal(brake(), 0);
});
test('bots and people on other computers never get it; new players get what suits their controls', () => {
  const race = new Race(track('lakeside'), [{ player: true }, {}, { remote: { step() {} } }], DIFFICULTIES[1], dice());
  race.time = 1; race.assist.set('full');
  for (let i = 0; i < 30; i++) race.step({ throttle: 1, brake: 0, steer: 0, drift: false }, 1 / 60);
  assert.ok(race.player.car.ease); assert.equal(race.racers[1].car.ease, null); assert.equal(race.racers[2].car.ease, null);
  assert.equal(defaultAssist('gamepad'), 'full'); assert.equal(defaultAssist('keyboard'), 'light');
  assert.deepEqual(ASSIST_LEVELS, ['off', 'light', 'full']);
});
