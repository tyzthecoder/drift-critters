// The worldwide server itself (server/worker.js) on a real SQLite database in memory, with real drives
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { drive, TRACKS } from './tools/drives.mjs';
import worker from '../server/worker.js';
import { checkRun, TAKEN, VERSION } from '../server/check.js';
import { lapsOf, runFrom } from '../server/import-run.mjs';
import { decodeReplay } from '../js/replay.js';
import { packGhost } from '../js/storage.js';
import { DRIVERS, VEHICLES } from '../js/roster.js';
import { fetchWorldTimes, VERSION as GAME } from '../js/world-trials.js';
import { roads } from '../tools/make-roads.mjs';

const folder = new URL('../server/migrations/', import.meta.url);
function database() { // as much of D1 as the server uses
  const db = new DatabaseSync(':memory:'); for (const f of readdirSync(folder).sort()) db.exec(readFileSync(new URL(f, folder), 'utf8'));
  const prepare = (sql) => { const s = db.prepare(sql); let args = []; const made = {
    bind: (...a) => { args = a; return made; }, first: async () => { const r = s.get(...args); return r ? { ...r } : null; },
    all: async () => ({ results: s.all(...args).map((r) => ({ ...r })) }), run: async () => ({ meta: { changes: Number(s.run(...args).changes) } }) }; return made; };
  return { db, prepare, batch: async (list) => { const out = []; for (const s of list) out.push(await s.all()); return out; } };
}
const me = 'ab'.repeat(16), other = 'cd'.repeat(16), KEY = 'only the owner knows';
function server() {
  const DB = database(), env = { DB, IMPORT_KEY: KEY }, call = async (path, body, headers = {}) => { const r = await worker.fetch(new Request(`https://x${path}`, body && { method: 'POST', body: JSON.stringify({ version: VERSION, device: me, ...body }), headers }), env); return { status: r.status, ...await r.json() }; };
  const older = (seconds) => DB.db.prepare('UPDATE tickets SET created = created - ?').run(Math.round(seconds * 1000)); // so much later
  const race = async ({ car, run }, more = {}) => { const { ticket } = await call('/api/start', { nickname: 'TurboFrog', ...car, ...more }); older(run.time + 3); return call('/api/submit', { ticket, ...run, ...more }); };
  return { DB, call, older, race };
}
const tuned = ['topSpeed', 'topSpeed', 'grip'], stock = drive('lakeside'), fast = drive('lakeside', 'cat', 'kart', tuned);

test('the server is for the driving, the roads, drivers and cars of this very game', () => {
  assert.equal(VERSION, GAME); assert.deepEqual(JSON.parse(readFileSync(new URL('../server/roads.json', import.meta.url), 'utf8')), roads(), 'run node tools/make-roads.mjs');
});
test('an upgraded run gets on the list, with its upgrades and a replay that plays, and is still there later', async () => {
  const { race, call } = server(), done = await race(fast);
  assert.deepEqual(done, { status: 200, rank: 1, improved: true, replaySaved: true, best_ms: Math.round(fast.run.time * 1000) });
  const { rows: [row], version } = await call('/api/records?track=lakeside&version=' + VERSION);
  assert.equal(version, VERSION); assert.deepEqual([row.nickname, row.mods, row.vehicle, row.version], ['TurboFrog', tuned, 'kart', VERSION]);
  const replay = await call('/api/replay?id=' + row.replay_id);
  assert.deepEqual(replay.mods, tuned); assert.ok(decodeReplay(replay.replay, replay.time_ms / 1000, replay.rescues).length > 300);
  assert.equal((await call('/api/replay?id=' + '0'.repeat(32))).status, 404);
});
test('only a better time replaces your time, and the rank counts players', async () => {
  const { race, call } = server(), [quick, slow] = [stock, fast].sort((a, b) => a.run.time - b.run.time);
  assert.equal((await race(slow)).improved, true); assert.equal((await race(quick, { device: other, nickname: 'Biscuit' })).rank, 1);
  const again = await race(quick); assert.ok(again.improved); const worse = await race(slow); assert.equal(worse.improved, false); assert.equal(worse.best_ms, Math.round(quick.run.time * 1000));
  assert.equal((await call('/api/records?track=lakeside')).rows.length, 2);
  assert.equal((await call('/api/delete', { device: other })).deleted, true); assert.deepEqual((await call('/api/records?track=lakeside')).rows.map((r) => r.nickname), ['TurboFrog']);
});
test('one row for a player on a map and a driving, whatever they drive or are called; a shared name is not a shared row', async () => {
  const { DB, race, call } = server(), [quick, slow] = [stock, fast].sort((a, b) => a.run.time - b.run.time), third = 'ef'.repeat(16), list = async (v = VERSION) => (await call('/api/records?track=lakeside&version=' + v)).rows;
  await race(slow); await race(quick, { nickname: 'NewName' }); await race(slow, { nickname: 'OtherCar' }); // three runs, two cars, three names, one player
  assert.deepEqual((await list()).map((r) => [r.nickname, r.time_ms]), [['NewName', Math.round(quick.run.time * 1000)]]);
  assert.equal((await race(slow, { device: other, nickname: 'NewName' })).rank, 2, 'somebody else with that name');
  assert.equal((await race(quick, { device: third, nickname: 'Third' })).rank, 2, 'the same time, but later'); assert.equal((await race(slow, { device: other, nickname: 'NewName' })).rank, 3);
  assert.deepEqual((await list()).map((r) => r.nickname), ['NewName', 'Third', 'NewName']);
  await race(slow, { version: 'handling-6' }); assert.equal((await list('handling-6')).length, 1); assert.equal((await list()).length, 3, 'another driving is another list');
  const before = DB.db.prepare('SELECT COUNT(*) AS n FROM records').get().n; await call('/api/records?track=lakeside'); assert.equal(DB.db.prepare('SELECT COUNT(*) AS n FROM records').get().n, before, 'looking removes nothing');
});
test('a ticket is for one race, one browser and a real amount of time', async () => {
  const { call, older } = server(), start = async () => (await call('/api/start', { nickname: 'TurboFrog', ...stock.car })).ticket, refused = async (body, why) => { const r = await call('/api/submit', { ...stock.run, ...body }); assert.equal(r.status, 403); assert.match(r.error, why); };
  await refused({ ticket: await start() }, /clock/);
  let ticket = await start(); older(200); await refused({ ticket, device: other }, /ticket/); assert.equal((await call('/api/submit', { ticket, ...stock.run })).status, 200); await refused({ ticket }, /ticket/);
  ticket = await start(); older(3 * 3600); await refused({ ticket }, /ticket/); await refused({ ticket: 'f'.repeat(32) }, /ticket/); await refused({}, /ticket/);
});
test('a game from before the update can still send its times: on that driving\'s list, never on the new one', async () => {
  const { race, call, older } = server(), before = 'handling-6'; assert.deepEqual(TAKEN, [VERSION, before]);
  assert.equal((await race(stock, { version: before })).status, 200);
  assert.deepEqual((await call('/api/records?track=lakeside&version=' + VERSION)).rows, [], 'not ranked with the new driving');
  const now = await call('/api/records?track=lakeside&version=' + VERSION), then = await call('/api/records?track=lakeside&version=' + before);
  assert.deepEqual(now.older.map((r) => r.version), [before, 'handling-2', 'handling-2'], 'but still there'); assert.equal(then.rows.length, 1); assert.equal(then.version, before);
  assert.equal((await race(fast)).rank, 1); assert.equal((await call('/api/records?track=lakeside&version=' + before)).rows.length, 1, 'your new time does not replace the old one');
  const { ticket } = await call('/api/start', { nickname: 'TurboFrog', ...stock.car, version: before }); older(200);
  assert.equal((await call('/api/submit', { ticket, ...stock.run })).status, 403, 'a ticket is for one kind of driving');
});
test('a server that only knows the driving before never has its times ranked as new ones', async () => {
  const was = globalThis.fetch; globalThis.fetch = async () => new Response(JSON.stringify({ track: 'lakeside', version: 'handling-6', rows: [{ nickname: 'A' }], older: [{ nickname: 'B' }] }));
  try { const got = await fetchWorldTimes('lakeside'); assert.deepEqual([got.version, got.rows, got.older.map((r) => r.nickname)], [GAME, [], ['A', 'B']]); } finally { globalThis.fetch = was; }
});
test('made-up cars and names never get a ticket', async () => {
  const { call } = server();
  for (const bad of [{ mods: ['grip', 'grip', 'grip', 'grip'] }, { mods: ['turbo'] }, { mods: 'grip' }, { mods: { length: 0 } }, { track: 'nowhere' }, { track: 'constructor' }, { driver: 'x' }, { vehicle: 'x' }, { nickname: 'x' }, { nickname: '<b>bold</b>' }, { device: 'short' }, { version: 'handling-4' }])
    assert.equal((await call('/api/start', { nickname: 'TurboFrog', ...stock.car, ...bad })).status, 400, JSON.stringify(bad));
  assert.equal((await call('/api/start', { nickname: 'TurboFrog', ...stock.car, mods: undefined })).status, 200, 'no upgrades is fine');
  for (const id of DRIVERS) for (const v of VEHICLES) assert.equal((await call('/api/start', { nickname: 'TurboFrog', track: 'moonlight', driver: id.id, vehicle: v.id, mods: ['drift', 'drift', 'weight'] })).status, 200);
});
test('edited runs are refused', async () => {
  const { race, call } = server(), { run } = stock, { time, laps } = run;
  const quicker = Uint8Array.from(atob(run.replay), (c) => c.charCodeAt(0)), half = []; for (let i = 0; i < quicker.length; i += 40) half.push(...quicker.slice(i, i + 20));
  const still = Uint8Array.from({ length: quicker.length }, (_, i) => quicker[i % 20]), text = (b) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(''));
  const n = half.length / 20, fastTime = (n - 1) / 10;
  for (const [why, bad] of Object.entries({
    'a shorter time than the recording': { time: time - 5, laps: [laps[0] - 5, laps[1], laps[2]] }, 'laps that are not the time': { laps: [1, 1, 1] }, 'two laps': { laps: [time / 2, time / 2] }, 'laps in other places': { laps: [laps[0] - 4, laps[1] + 4, laps[2]] },
    'no recording': { replay: undefined }, 'a broken recording': { replay: 'AAAA' }, 'standing still': { replay: text(still) }, 'driven at double speed': { time: fastTime, laps: laps.map((t) => t * fastTime / time), replay: text(half) },
    'another map': { track: 'city' }, 'negative rescues': { rescues: -1 }, 'no number': { time: 'fast' } })) assert.ok((await race({ car: stock.car, run }, bad)).status >= 400, why);
  assert.deepEqual((await call('/api/records?track=lakeside')).rows, []);
});
test('every map: a real run is accepted', () => {
  for (const [i, { id }] of TRACKS.entries()) { const { car, run } = drive(id, DRIVERS[i % DRIVERS.length].id, VEHICLES[i % VEHICLES.length].id, i % 2 ? ['topSpeed', 'acceleration', 'drift'] : []); assert.ok(run.time > 30, id); checkRun(car, run); }
});
test('the times of the first server are kept, apart from the new ones', async () => {
  const { call } = server(), { rows, older } = await call('/api/records?track=lakeside');
  assert.deepEqual(rows, []); assert.deepEqual(older.map((r) => [r.nickname, r.time_ms, r.version]), [['Aid700', 55600, 'handling-2'], ['Tzzyzz', 63100, 'handling-2']]);
  assert.equal((await call('/api/records?track=tomb&version=handling-2')).rows[0].time_ms, 72683);
  for (const r of older) { const replay = await call('/api/replay?id=' + r.replay_id); assert.ok(decodeReplay(replay.replay, replay.time_ms / 1000, replay.rescues).length > 300); }
});
test('an earlier run can be imported by the owner only, once, and only when its recording is right', async () => {
  const ghost = { driver: 'cat', vehicle: 'kart', time: stock.run.time, frames: stock.frames }, board = [{ time: stock.run.time, lap: Math.min(...stock.run.laps), driver: 'cat', vehicle: 'kart', rescues: 0 }];
  const backup = (g, b = board, n = 8) => ({ [`drift-critters-ghost-v${n}-lakeside`]: JSON.stringify(packGhost(g)), [`drift-critters-trial-board-v${n}`]: JSON.stringify({ lakeside: b }) });
  lapsOf(ghost, 'lakeside').forEach((t, i) => assert.ok(Math.abs(t - stock.run.laps[i]) < 0.1, `lap ${i + 1}: ${t} ${stock.run.laps[i]}`));
  const run = runFrom(backup(ghost), 'lakeside'), { call } = server(), key = { authorization: `Bearer ${KEY}` };
  assert.throws(() => runFrom(backup(ghost, [{ ...board[0], lap: 9 }]), 'lakeside'), /best lap/); assert.throws(() => runFrom(backup({ ...ghost, frames: ghost.frames.slice(0, 400) }), 'lakeside'));
  assert.equal((await call('/api/import', { nickname: 'Tzzyzz', ...run })).status, 403); assert.equal((await call('/api/import', { nickname: 'Tzzyzz', ...run }, { authorization: 'Bearer no' })).status, 403);
  assert.equal((await call('/api/import', { nickname: 'Tzzyzz', ...run, time: run.time - 1 }, key)).status, 400);
  assert.equal((await call('/api/import', { nickname: 'Tzzyzz', ...run }, key)).imported, true); assert.equal((await call('/api/import', { nickname: 'Tzzyzz', ...run }, key)).imported, false);
  const { rows } = await call('/api/records?track=lakeside'); assert.equal(rows.length, 1); assert.equal(rows[0].source, 'import');
  assert.deepEqual([runFrom(backup(ghost), 'lakeside').version, runFrom(backup(ghost, board, 6), 'lakeside').version], ['handling-8', 'handling-6'], 'an old run is never put on the new list');
});
