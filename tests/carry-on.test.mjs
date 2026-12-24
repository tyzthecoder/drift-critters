// Carrying on with a race after a crash: laps, checkpoints and places agree, nobody lands in a hole, and rubbish isn't used.
import test from 'node:test';
import assert from 'node:assert/strict';
const pen = new Proxy({}, { get: (_, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
const kept = {}; globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: (k) => { delete kept[k]; } };
const { Track } = await import('../js/track.js'), { TRACKS } = await import('../js/tracks.js'), { Race } = await import('../js/race.js');
const { DRIVERS, VEHICLES, DIFFICULTIES, combine } = await import('../js/roster.js'), { carryOn, saveUnfinished, unfinished } = await import('../js/crash-log.js');
const entries = Array.from({ length: 8 }, (_, i) => ({ player: i === 0, stats: combine(DRIVERS[i], VEHICLES[i % 3]) }));

test('wherever the race stopped, everybody stands safely on the road with laps and checkpoints that agree', () => {
  for (const plan of TRACKS) {
    const track = new Track(plan), step = track.length / track.checkpoints;
    for (let k = 0; k < 24; k++) {
      const progress = Math.max(0, k / 8 * track.length - (k % 8 ? 0 : 20)) /* rolled back over the line */, laps = Array.from({ length: Math.floor(k / 8) }, () => 30), race = new Race(track, entries, DIFFICULTIES[1], () => 0.5);
      carryOn(race, { time: 100, progress, laps, gaps: [0, 0, 0, 0, -30, 40, 15], lapStart: 60 });
      race.racers.forEach((r, i) => {
        const what = `${plan.id} at ${Math.round(progress)}, racer ${i}`, { position: p } = r.car;
        assert.equal(Math.floor(r.checkpoint / track.checkpoints), r.laps.length, `${what}: the next checkpoint is no lap`);
        assert.ok(r.checkpoint * step < (r.laps.length + 1) * track.length, what);
        assert.ok(!track.main.sample(r.progress + 0.01).gap && !track.hazard?.(track.main.point(r.progress)), `${what}: in a hole`);
        for (const o of race.racers.slice(0, i)) assert.ok(Math.hypot(o.car.position.x - p.x, o.car.position.z - p.z) > 0.9, `${what}: inside another kart`);
      });
      assert.equal(race.resumed, true);
    }
  }
});

test('rolled back over the line and carried on: crossing it again is not another lap', () => {
  const track = new Track(TRACKS.find((t) => t.id === 'lakeside')), race = new Race(track, entries.slice(0, 1), DIFFICULTIES[1], () => 0.5), you = race.player;
  carryOn(race, { time: 60, progress: track.length - 10, laps: [40], lapStart: 40 }); you.autopilot = true;
  for (let f = 0; f < 60 * 8; f++) race.step({}, 1 / 60);
  assert.equal(you.laps.length, 1);
});

test('a damaged unfinished race is not offered', () => {
  const good = { track: 'city', progress: 100, time: 30, laps: [] };
  saveUnfinished(good); assert.ok(unfinished());
  for (const bad of [{ time: -5 }, { time: null }, { time: 1e9 }, { laps: [0] }, { laps: ['x'] }, { laps: [-3] }, { progress: null }]) { saveUnfinished({ ...good, ...bad }); assert.equal(unfinished(), null, JSON.stringify(bad)); }
});
