import test from 'node:test';
import assert from 'node:assert/strict';
import { CUPS, TRACKS } from '../js/tracks.js';
import { DIFFICULTIES, DRIVERS, VEHICLES, combine } from '../js/roster.js';
import { addRace, cleanTracks, CUSTOM, customCup, freshHistory, freshTable, HISTORY_KEY, loadHistory, mergeHistory, packCup, playable, recordResult, standings, trophyOf, unpackCup, validateHistory } from '../js/championship.js';
import { cupReward } from '../js/garage-economy.js';
import { exportSave, importSave } from '../js/save-file.js';
import { nextCupSetup, roundStandings, startSetup } from '../js/online-modes.js';
import { cupEmblem, trophyArt } from '../js/cup-art.js';

const store = (data = {}) => { const m = new Map(Object.entries(data)); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('every racing map is in exactly one cup, four in each, and each cup has a picture of its own', () => {
  assert.equal(CUPS.length, 5);
  assert.ok(CUPS.every((c) => c.tracks.length === 4));
  assert.deepEqual(CUPS.flatMap((c) => c.tracks).sort(), TRACKS.map((t) => t.id).sort());
  for (const c of CUPS) for (const id of c.tracks) assert.equal(TRACKS.find((t) => t.id === id).cup, c.id);
  assert.equal(new Set(CUPS.map((c) => cupEmblem(c).replace(/cup\d+/g, ''))).size, 5);
  assert.equal(new Set([1, 2, 3, 4].map((p) => trophyArt(trophyOf(p)))).size, 4);
});

test('the table counts points, shows who moved, and breaks ties by wins', () => {
  const table = freshTable();
  addRace(table, ['a', 'b', 'c']);
  let rows = standings(table);
  assert.deepEqual(rows.map((r) => [r.who, r.points, r.moved]), [['a', 15, 0], ['b', 12, 0], ['c', 10, 0]]);
  addRace(table, ['c', 'b', 'a']); // a and c both have a win and a third place now: the last race decides
  rows = standings(table);
  assert.deepEqual(rows.map((r) => [r.who, r.points, r.gained, r.moved]), [['c', 25, 15, 2], ['a', 25, 10, -1], ['b', 24, 12, -1]]);
});

test('a better place and tougher opponents always pay at least as much, and never less than before', () => {
  for (let place = 1; place <= 8; place++) {
    assert.ok(cupReward(place) >= 120 + (8 - place) * 20);
    if (place > 1) assert.ok(cupReward(place) < cupReward(place - 1));
    assert.ok(cupReward(place, 'hard') > cupReward(place, 'normal') && cupReward(place, 'normal') > cupReward(place, 'easy'));
    assert.ok(cupReward(place, 'normal', 2) < cupReward(place, 'normal', 4) && cupReward(place, 'normal', 8) === cupReward(place, 'normal', 4));
  }
  assert.equal(cupReward(9), 0);
});

test('a custom Grand Prix takes 2 to 8 different maps that exist', () => {
  assert.deepEqual(cleanTracks(['coral', 'coral', 'nowhere', 'city']), ['coral', 'city']);
  assert.equal(cleanTracks(TRACKS.map((t) => t.id)).length, 8);
  assert.equal(playable(customCup(['coral'])), false);
  assert.equal(playable(customCup(['coral', 'city'])), true);
});

const result = (more = {}) => ({ cup: 'ocean', level: 'hard', place: 2, points: 47, races: 4, when: 1, driver: 'cat', ...more });
test('results are kept per cup and difficulty, and only a better one counts as better', () => {
  let { history, better } = recordResult(freshHistory(), result());
  assert.ok(better);
  ({ history, better } = recordResult(history, result({ place: 4, points: 30, when: 2 })));
  assert.ok(!better);
  assert.deepEqual(history.best['ocean-hard'], { place: 2, points: 47, wins: 0, runs: 2 });
  ({ history, better } = recordResult(history, result({ place: 1, points: 50, when: 3 })));
  assert.ok(better && history.best['ocean-hard'].wins === 1 && history.done === 3);
  assert.deepEqual(validateHistory(JSON.parse(JSON.stringify(history)), true), history);
  assert.equal(recordResult(history, result({ cup: 'nope' })).history, history);
  assert.throws(() => validateHistory({ best: { 'ocean-hard': { place: 0 } } }, true));
  assert.deepEqual(validateHistory({ best: { 'x-y': 1 }, log: [7] }), freshHistory());
  const both = mergeHistory(history, history);
  assert.deepEqual([both.log.length, both.done, both.best['ocean-hard']], [3, 3, history.best['ocean-hard']]);
});

test('championships travel with the save file, and saves from before them still load', () => {
  const { history } = recordResult(freshHistory(), result()), a = store({ [HISTORY_KEY]: JSON.stringify(history), 'drift-critters-trophies': '{"city-normal":1}', 'drift-critters-settings': JSON.stringify({ cup: CUSTOM, customCup: ['coral', 'city'], onlineCup: 'ocean' }) }), b = store();
  importSave(exportSave(a), b);
  assert.deepEqual(loadHistory(b), history);
  assert.equal(JSON.parse(b.getItem('drift-critters-trophies'))['city-normal'], 1);
  assert.deepEqual(JSON.parse(b.getItem('drift-critters-settings')).customCup, ['coral', 'city']);
  const old = JSON.stringify({ format: 'drift-critters-save', version: 1, progress: { trophies: { 'grass-hard': 2 }, 'best-laps': { autumn: 30 }, 'best-trials-v4': { city: 90 }, settings: { cup: 'desert' } } });
  importSave(old, b);
  assert.equal(JSON.parse(b.getItem('drift-critters-best-laps')).autumn, 30);
  assert.deepEqual(loadHistory(b), history);
});

test('a championship can be left between two races and carried on, but not tampered with', () => {
  const entries = DRIVERS.slice(0, 8).map((driver, i) => ({ driver, vehicle: VEHICLES[i % 3], paint: {}, player: i === 7 || undefined, name: driver.name, ride: 'x', stats: combine(driver, VEHICLES[i % 3]) }));
  const table = addRace(freshTable(), entries.map((e) => e.driver.id)), cup = CUPS[4], text = packCup({ cup, index: 1, level: DIFFICULTIES[2], entries, table });
  const kit = { drivers: DRIVERS, vehicles: VEHICLES, levels: DIFFICULTIES }, back = unpackCup(text, kit);
  assert.deepEqual([back.cup.id, back.index, back.level.id, back.entries.filter((e) => e.player).length], ['ocean', 1, 'hard', 1]);
  assert.deepEqual(standings(back.table), standings(table));
  for (const change of [(v) => { v.index = 9; }, (v) => { v.places[0][1] = [1, 1, 1]; v.places[1][1] = [1]; }, (v) => { v.entries[0].stats.topSpeed = 50; }, (v) => { v.tracks = ['city']; }]) { const v = JSON.parse(text); change(v); assert.equal(unpackCup(JSON.stringify(v), kit), null); }
  assert.equal(unpackCup('{', kit), null);
  // stats just inside the limits: what the driver and the ride really have counts, with your own upgrades
  const cheat = JSON.parse(text); for (const e of cheat.entries) e.stats.topSpeed = 3.9;
  const fair = unpackCup(JSON.stringify(cheat), { ...kit, tuned: (ride) => ({ ...ride, stats: { ...ride.stats, topSpeed: ride.stats.topSpeed * 1.02 } }) });
  fair.entries.forEach((e, i) => assert.ok(Math.abs(e.stats.topSpeed - entries[i].stats.topSpeed * (e.player ? 1.02 : 1)) < 1e-9));
});

test('friends can race a whole cup, map by map, with the same table for everybody', () => {
  const cup = CUPS.find((c) => c.id === 'ocean'), line = Array.from({ length: 4 }, (_, i) => ({ driver: 'cat', owner: i ? 'bot' : 'host' }));
  let setup = { ...startSetup('gp', cup.tracks[0], line, true, { cup: cup.id, tracks: cup.tracks }), roundId: 1 };
  const raced = [];
  for (let round = 0; round < 4; round++) {
    raced.push(setup.track);
    const order = setup.entries.map((e) => ({ slot: e.slot, finished: 60 + e.slot })).sort((a, b) => a.slot - b.slot);
    const res = roundStandings(setup, { order, racers: order }, [{ id: 'host' }]);
    assert.equal(res.final, round === 3);
    if (!res.final) setup = { ...nextCupSetup(setup, res, [{ id: 'host' }], 'city'), roundId: round + 2 };
    else { const table = freshTable(); for (const o of [...setup.history, res.rows.map((r) => r.slot)]) addRace(table, o); assert.deepEqual(standings(table).map((r) => [r.who, r.points]), [[0, 60], [1, 48], [2, 40], [3, 32]]); assert.deepEqual(standings(table).map((r) => r.points), [0, 1, 2, 3].map((s) => res.totals[s])); }
  }
  assert.deepEqual(raced, cup.tracks);
});
