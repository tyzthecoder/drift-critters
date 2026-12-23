// Every ramp of every map at every speed, from every side of the road; and somebody mashing all the buttons for a while on every map.
import test from 'node:test';
import assert from 'node:assert/strict';
const pen = new Proxy({}, { get: (_, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
const { Track } = await import('../js/track.js'), { TRACKS } = await import('../js/tracks.js'), { Race } = await import('../js/race.js');
const { DRIVERS, BOT_VEHICLES, DIFFICULTIES, combine } = await import('../js/roster.js');

function put(track, road, s, side, speed, turn = 0) {
  const race = new Race(track, [{ stats: combine(DRIVERS[0], BOT_VEHICLES[0]), player: true }], DIFFICULTIES[1], () => 0.5), me = race.player, { car, bot } = me;
  const { heading } = road.sample(s), at = road.point(s, side * road.half, 0.4), middle = road.point(s, 0, 0);
  race.time = 1;
  car.placeAt(at, heading + turn); car.velocity.set(Math.sin(heading + turn) * speed, 0, Math.cos(heading + turn) * speed);
  if (road !== track.main) { me.on = bot.force = bot.cut = road; bot.useShortcut = bot.mayCut = bot.inCut = true; s = road.from + road.span * s / road.length; s = track.locate(middle.x, middle.z, s)?.s ?? s; }
  me.progress = ((s % track.length) + track.length) % track.length; me.checkpoint = Math.floor(me.progress / (track.length / track.checkpoints));
  return { race, me, car };
}
for (const plan of TRACKS) test(plan.name, { timeout: 60000 }, () => {
  const track = new Track(plan);
  for (const road of track.ribbons) for (const ramp of road.ramps) for (const speed of [6, 18, 30, 42]) for (const side of [-0.7, 0, 0.7]) for (const turn of [-0.2, 0.1]) {
    const { race, me, car } = put(track, road, Math.max(0.1, ramp.from - (speed < 20 ? 3 : 12)), side, speed, turn), from = me.progress, base = car.position.y, what = `${road.plan?.name ?? 'main road'} at ${speed} m/s, side ${side}, turned ${turn}`;
    me.autopilot = true; let top = 0;
    for (let f = 0; f < 600 && me.progress - from < 90; f++) {
      race.step({}, 1 / 60); car.events.length = 0;
      assert.ok(Number.isFinite(car.position.x + car.position.y + car.position.z + car.speed), what);
      if (f < 90) top = Math.max(top, car.position.y - base);
      for (const e of race.events.splice(0)) assert.notEqual(e.type, 'respawn', `${what}: put back`);
    }
    assert.ok(top < ramp.height + 9, `${what}: ${top.toFixed(1)} m up`);
    assert.ok(me.progress - from > 60, `${what}: only ${(me.progress - from).toFixed(0)} m further`);
  }
  let seed = 5; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const part of [0.1, 0.6]) {
    const { race, me, car } = put(track, track.main, track.length * part, 0, 20); let input = {};
    for (let f = 0; f < 60 * 25; f++) {
      if (f % 17 === 0) input = { throttle: +(random() < 0.85), brake: +(random() < 0.1), steer: random() < 0.3 ? 0 : random() * 2 - 1, drift: random() < 0.4, special: random() < 0.1, front: Math.round(random() * 2 - 1) };
      race.step(input, 1 / 60); car.events.length = race.events.length = 0;
      assert.ok(Number.isFinite(car.position.x + car.position.y + car.position.z + car.heading) && car.speed < 60 && car.position.y > track.groundY - 12, `lost in the world at ${car.position.toArray().map(Math.round)}`);
    }
    race.respawn(me); me.autopilot = true; const from = me.progress;
    for (let f = 0; f < 60 * 15; f++) { race.step({}, 1 / 60); car.events.length = race.events.length = 0; }
    assert.ok(me.progress - from > 100, 'put back on the road, you can drive on');
  }
});
