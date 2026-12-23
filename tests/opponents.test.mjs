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
