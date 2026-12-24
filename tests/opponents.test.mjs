import test from 'node:test';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { TRACKS } from '../js/tracks.js';
import { Race } from '../js/race.js';
import { DIFFICULTIES, DRIVERS, VEHICLES, combine } from '../js/roster.js';

const pen = new Proxy({}, { get: (_, k) => (/Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}) });
globalThis.document ??= { createElement() { return { getContext() { return pen; } }; } };

test('Hard is a good deal faster than Normal and Normal than Easy, and none of them need rescuing', () => {
  for (const id of ['autumn', 'neon', 'canyon', 'cove']) {
    const track = new Track(TRACKS.find((t) => t.id === id));
    // the middle of three races: one unlucky shove into a boulder says nothing about the level
    const times = DIFFICULTIES.map((level) => [5, 6, 7].map((start) => {
      let seed = start, rescues = 0; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      const race = new Race(track, Array.from({ length: 8 }, (_, i) => ({ name: `b${i}`, driver: DRIVERS[i], stats: combine(DRIVERS[i], VEHICLES[i % 5]) })), level, random);
      while (race.time < 200 && race.racers.some((r) => r.finished === null)) { race.step(null, 1 / 60); rescues += race.events.splice(0).filter((e) => e.type === 'respawn').length; }
      assert.ok(race.racers.every((r) => r.finished !== null), `${id} ${level.id}: everybody finishes`);
      assert.ok(rescues <= 1, `${id} ${level.id}: ${rescues} rescues`);
      return race.racers.reduce((sum, r) => sum + r.finished, 0) / 8;
    }).sort((a, b) => a - b)[1]);
    const [easy, normal, hard] = times.map((t) => t);
    assert.ok(normal < easy - 5 && hard < normal - 1.8, `${id}: ${times.map((t) => t.toFixed(1))}`);
  }
});

test('opponents only get a few percent of help to stay near you, and no other advantage', () => {
  for (const level of DIFFICULTIES) assert.ok(level.pace <= 1 && (level.behind ?? 0) <= 0.05 && (level.ahead ?? 0) <= 0.1, level.id);
});

test('opponents who fly onto the High Planks of Skyway Works at full speed stay on them', { timeout: 60000 }, () => {
  const track = new Track(TRACKS.find((t) => t.id === 'skyway')), planks = track.cuts.find((c) => c.plan.name === 'High Planks');
  let fell = 0, went = 0;
  for (let start = 1; start <= 8; start++) for (const level of DIFFICULTIES.slice(1)) {
    let seed = start * 97; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const race = new Race(track, Array.from({ length: 8 }, (_, i) => ({ driver: DRIVERS[i], stats: combine(DRIVERS[i], VEHICLES[i % 5]) })), level, random), on = race.racers.map(() => null);
    while (race.time < 200 && race.racers.some((r) => r.finished === null)) {
      race.step(null, 1 / 60); fell += race.events.splice(0).filter((e) => e.type === 'fall').length;
      race.racers.forEach((r, i) => { r.car.events.length = 0; if (r.on === planks && on[i] !== planks) went++; on[i] = r.on; });
    }
  }
  assert.ok(went > 60, `${went} took them`); // it's still worth taking
  assert.ok(fell <= 2, `${fell} fell off`);
});

test('two friends over the line in the same moment have the same order on every computer', () => {
  const track = new Track(TRACKS[0]), entries = Array.from({ length: 3 }, (_, i) => ({ name: `${i}`, driver: DRIVERS[i], stats: combine(DRIVERS[i], VEHICLES[0]) }));
  for (const mine of [0, 1, 2]) {
    const race = new Race(track, entries, DIFFICULTIES[1]); race.sharedOrder = true; // what Lobby.attach does
    race.racers.forEach((r, i) => { r.finished = i ? 60.5 : 61; r.progress = 900 + (i === mine ? 40 : 0); }); // your own kart is always a bit further on your own screen
    race.rank(); assert.deepEqual(race.order.map((r) => r.name), ['1', '2', '0']);
  }
});
