// Racing with friends: what goes over the line, what is made of it, and what happens when the line breaks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Car, TUNING } from '../js/car.js';
import { Track } from '../js/track.js';
import { TRACKS } from '../js/tracks.js';
import { Race } from '../js/race.js';
import { DIFFICULTIES, DRIVERS, VEHICLES, combine } from '../js/roster.js';
import { KART_BYTES, NetClock, newer, readKart, writeKart } from '../js/net-packets.js';
import { NetKart, SMOOTH } from '../js/net-kart.js';
import { Link, LINK } from '../js/net-link.js';
import { startSetup, roundStandings } from '../js/online-modes.js';
import { dice, Table } from './tools/net-table.mjs';
const pen = new Proxy({}, { get: (_, k) => (/Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };

const maps = new Map(), map = (id) => { if (!maps.has(id)) maps.set(id, new Track(TRACKS.find((t) => t.id === id))); return maps.get(id); };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), sorted = (l) => [...l].sort((a, b) => a - b), part = (l, p) => sorted(l)[Math.floor((l.length - 1) * p)];

test('a kart survives the trip in 42 bytes, 45 with a drift score, and nonsense is refused', () => {
  const car = new Car(), view = new DataView(new ArrayBuffer(KART_BYTES)), out = {};
  car.placeAt({ x: -123.4567, y: 12.3456, z: 987.6543 }, 2.5); car.velocity.set(31.5, -4.25, -12.1); car.drifting = -1; car.charge = TUNING.boostCharge[2]; car.steer = -0.5; car.boostLeft = 1.2; car.boostTier = 3; car.boostExtra = 9; car.grounded = false; car.surface = 'sand';
  assert.equal(writeKart(view, 0, 6, { car, progress: 1234.56, finished: null }, 61.234), 42);
  assert.ok(readKart(view, 0, out));
  assert.ok(far(out, car.position) < 0.002); assert.ok(Math.abs(out.heading - 2.5) < 0.001); assert.ok(Math.abs(out.vx - 31.5) < 0.01); assert.ok(Math.abs(out.t - 61.234) < 0.001); assert.ok(Math.abs(out.progress - 1234.56) < 0.01);
  assert.deepEqual([out.index, out.drifting, out.tier, out.boostTier, out.grounded, out.surface, out.score, out.finished], [6, -1, 3, 3, false, 'sand', null, false]);
  assert.equal(writeKart(view, 0, 1, { car, progress: 0, finished: 3, driftScore: { score: 123456 } }, -2, true), 45);
  assert.ok(readKart(view, 0, out)); assert.equal(out.score, 123456); assert.equal(out.t, -2); assert.ok(out.finished);
  assert.equal(readKart(new DataView(view.buffer, 0, 20), 0, out), false);
  car.velocity.set(NaN, Infinity, 0); car.position.x = NaN; writeKart(view, 0, 1, { car, progress: NaN, finished: null }, 1); readKart(view, 0, out);
  assert.ok([out.x, out.vx, out.vy, out.progress].every(Number.isFinite));
  assert.ok(newer(3, 65534)); assert.ok(!newer(65534, 3)); assert.ok(!newer(5, 5));
});

test('the clock of the lobby is found through an uneven line', () => {
  const random = dice(3), clock = new NetClock();
  for (let k = 0; k < 40; k++) { const there = 40 + random() * 60, back = 40 + random() * 60, sent = k * 500; clock.add(sent, sent + there + 98765, sent + there + back); }
  assert.ok(Math.abs(clock.goal - 98765) < 15, String(clock.goal));
  clock.add(100, NaN, 200); clock.add(300, 5, 200); assert.ok(Math.abs(clock.goal - 98765) < 15);
});

test('a full line: old positions are left out instead of piling up, and messages still go', () => {
  const sent = [], lane = { readyState: 'open', bufferedAmount: 0, send: (b) => sent.push(b) }, on = {};
  const conn = { peer: 'x', open: true, on: (n, f) => { on[n] = f; }, send: (m) => sent.push(m), peerConnection: { createDataChannel: (name, o) => { assert.equal(o.ordered, false); assert.equal(o.maxRetransmits, 0); return lane; } } };
  let closed = 0; const link = new Link(conn, { closed: () => closed++, message() {}, packet() {} });
  assert.ok(link.fast(new Uint8Array(50))); lane.bufferedAmount = LINK.full + 1;
  for (let k = 0; k < 100; k++) assert.equal(link.fast(new Uint8Array(50)), false);
  assert.equal(sent.length, 1); assert.ok(link.slow > 2 && link.slow <= LINK.slowest);
  assert.ok(link.send({ type: 'vote' })); on.error(new Error('one message failed')); assert.equal(closed, 0, 'one failed message is no reason to hang up');
  conn.open = false; on.close(); on.close(); assert.equal(closed, 1);
});

// bots race, and somebody watches them through NetKart
const tapes = new Map();
function tape(id, seconds = 30) {
  if (tapes.has(id)) return tapes.get(id);
  const track = map(id), random = dice(7), keep = Math.random; Math.random = random;
  const entries = DRIVERS.slice(0, 8).map((driver, i) => ({ name: driver.name, driver, stats: combine(driver, VEHICLES[i % VEHICLES.length]) })), race = new Race(track, entries, DIFFICULTIES[2], random), frames = [];
  for (let n = 0; n < seconds * 60; n++) {
    race.step({ throttle: 0, brake: 0, steer: 0 }, 1 / 60);
    frames.push({ t: race.time, k: race.racers.map((r, i) => { const view = new DataView(new ArrayBuffer(KART_BYTES)); writeKart(view, 0, i, r, race.time); return { view, at: r.car.position.clone(), warps: r.car.warps }; }) });
  }
  Math.random = keep;
  const out = { track, entries, frames }; tapes.set(id, out); return out;
}
function watched({ track, entries, frames }) { const race = new Race(track, entries, DIFFICULTIES[2], dice(5)); for (const r of race.racers) { r.net = r.remote = new NetKart(r, track); r.autopilot = false; } return race; }

test('friends are shown where they are now, not where they were: 100 ms there and back, uneven, some lost', () => {
  for (const id of ['lakeside', 'skyway']) {
    const film = tape(id), race = watched(film), random = dice(11), mail = [], wrong = [], late = []; let under = 0, jumps = 0;
    film.frames.forEach((f, n) => {
      if (n % 2 === 0) f.k.forEach((k, i) => { if (random() > 0.01) mail.push({ at: f.t + 0.05 + random() * 0.01, i, view: k.view }); });
      race.time = f.t;
      for (let m = mail.length - 1; m >= 0; m--) if (mail[m].at <= f.t) { const [p] = mail.splice(m, 1); race.racers[p.i].net.take((s) => readKart(p.view, 0, s), f.t); }
      race.racers.forEach((r, i) => {
        const before = r.car.position.clone(); r.net.step(race, 1 / 60, false); r.car.events.length = 0;
        if (f.t < 2) return;
        const { at, warps } = f.k[i]; wrong.push(far(r.car.position, at)); late.push(far(film.frames[n - 4].k[i].at, at));
        if (warps === film.frames[n - 8].k[i].warps && far(before, r.car.position) > 3) jumps++;
        const floor = film.track.raycastDown(r.car.position.x, r.car.position.y + 1.2, r.car.position.z, 3); if (floor && r.car.position.y < floor.y - 0.2) under++;
      });
    });
    assert.ok(part(wrong, 0.5) < 0.35, `${id}: usually ${part(wrong, 0.5).toFixed(2)} m off`); assert.ok(part(wrong, 0.95) < 1.3, `${id}: ${part(wrong, 0.95).toFixed(2)} m`);
    assert.ok(part(late, 0.5) > 1.5, 'and that is much less than showing the last news');
    assert.ok(under < wrong.length * 0.005, `${id}: ${under} times under the road`); assert.ok(jumps <= 12, `${id}: ${jumps} jumps`);
  }
});

test('old news and the same news twice are thrown away', () => {
  const film = tape('lakeside'), race = watched(film), { net } = race.racers[0], give = (n) => net.take((s) => readKart(film.frames[n].k[0].view, 0, s), film.frames[n].t);
  assert.ok(give(400)); assert.ok(give(404)); assert.equal(give(402), false); assert.equal(give(404), false); assert.ok(give(406)); assert.equal(net.count, 3);
});

test('no news: a computer drives on, also halfway along another route and over the finish line, and nobody stands frozen', () => {
  let slow = 0, all = 0;
  for (const [id, cuts] of [['lakeside', [2.6, 8, 14]], ['skyway', [4, 8, 17]]]) for (const cut of cuts) {
    const film = tape(id), race = watched(film), from = [];
    for (const [n, f] of film.frames.entries()) {
      if (f.t > cut + 5) break;
      race.time = f.t; if (f.t < cut && n % 2 === 0) race.racers.forEach((r, i) => r.net.take((s) => readKart(f.k[i].view, 0, s), f.t));
      race.racers.forEach((r, i) => { r.net.step(race, 1 / 60, false); r.car.events.length = 0; if (f.t > cut && from[i] === undefined) from[i] = r.net.last.progress; });
    }
    race.racers.forEach((r, i) => { all++; if (r.net.way - from[i] < 90) slow++; assert.ok(r.net.way - from[i] > 0, `${id} ${cut}: kart ${i} went nowhere`); assert.ok(r.progress <= film.track.length, 'laps only count when the owner says so'); });
  }
  assert.ok(slow <= all * 0.08, `${slow} of ${all} hardly moved`);
});

// ---- whole lobbies
const entries = (ids) => [...ids.map((owner, i) => ({ owner, driver: DRIVERS[i].id, vehicle: 'kart' })), ...DRIVERS.slice(ids.length, 6).map((d) => ({ owner: 'bot', driver: d.id, vehicle: 'kart' }))];
const makeRace = (setup, me) => {
  const list = setup.entries.map((e, slot) => { const driver = DRIVERS.find((d) => d.id === e.driver); return { ...e, slot, name: driver.name, driver, human: e.owner !== 'bot', stats: combine(driver, VEHICLES[0]), player: e.owner === me || undefined }; });
  const race = new Race(map(setup.track), list, DIFFICULTIES[1], dice(9)); race.player.autopilot = true; return race;
};
async function sit(names, options) { const table = await new Table(options).open(makeRace); await table.gather(names); return table; }
const setupFor = (table, mode = 'single') => startSetup(mode, 'lakeside', entries(table.seats.map((s) => s.lobby.id)));
// how long every kart stood still on a screen, while racing
function frozen(seats) { const was = new Map(), still = new Map(); let worst = 0; return { look() { for (const s of seats) if (!s.lobby.closed && s.race && s.race.time > 2) s.race.racers.forEach((r, i) => { const key = s.name + i, p = was.get(key); if (r.finished === null && p && far(p, r.car.position) < 0.02) { const n = (still.get(key) ?? 0) + 1; still.set(key, n); worst = Math.max(worst, n / 60); } else still.set(key, 0); was.set(key, r.car.position.clone()); }); }, get worst() { return worst; } }; }
const run = (name, f) => test(name, { timeout: 120000 }, f);

run('three players over a bad line see the same race at the same moment', async () => {
  const t = await sit(['Ann', 'Bo', 'Cy'], { delay: 50, jitter: 15, loss: 0.02 });
  try {
    for (const s of t.seats) assert.deepEqual(s.lobby.players.map((p) => p.name).sort(), ['Ann', 'Bo', 'Cy']);
    await t.race(setupFor(t)); await t.pass(4);
    const off = [], clocks = []; const bytes = t.net.bytes, since = t.net.time;
    await t.pass(8, () => t.seats.forEach((s, k) => { const real = t.seats[0].race; clocks.push(Math.abs(s.race.time - real.time)); s.race.racers.forEach((r, i) => { const src = r.owner === 'bot' ? t.seats[0] : t.seats.find((x) => x.lobby.id === r.owner); if (src !== s && Math.abs(src.race.time - s.race.time) < 0.001) off.push(far(r.car.position, src.race.racers[i].car.position)); }); }));
    assert.ok(part(clocks, 0.95) < 0.04, `clocks ${part(clocks, 0.95)}`); assert.ok(off.length > 1000); assert.ok(part(off, 0.5) < 0.4, `${part(off, 0.5)} m`); assert.ok(part(off, 0.95) < 1.8, `${part(off, 0.95)} m`);
    const each = (t.net.bytes - bytes) * 8 / (t.net.time - since) / 3; assert.ok(each < 110, `${each.toFixed(0)} kbit/s each`);
  } finally { t.close(); }
});

run('the host looks at another tab: the race goes on for everybody (it used to freeze)', async () => {
  const t = await sit(['Ann', 'Bo']);
  try {
    await t.race(setupFor(t)); await t.pass(5); t.seats[0].frames = false;
    const f = frozen([t.seats[1]]); await t.pass(10, () => f.look());
    assert.ok(f.worst < 1.5, `stood still for ${f.worst} s`); assert.ok(Math.abs(t.seats[0].race.time - t.seats[1].race.time) < 0.1); assert.deepEqual(t.seats[1].notes, []); assert.equal(t.seats[1].left, null);
  } finally { t.close(); }
});

run('a short interruption: nobody freezes, nobody is thrown out, and the same host stays', async () => {
  const t = await sit(['Ann', 'Bo', 'Cy']);
  try {
    await t.race(setupFor(t)); await t.pass(5); const [host, bo] = t.seats, f = frozen(t.seats);
    t.net.cut.add(bo.lobby.id); await t.pass(6, () => f.look()); t.net.cut.delete(bo.lobby.id); await t.pass(5, () => f.look());
    assert.ok(f.worst < 1.5, `stood still for ${f.worst} s`); assert.ok(host.lobby.isHost && !bo.lobby.isHost); assert.equal(bo.left, null); assert.equal(bo.lobby.recovering, false);
    assert.equal(host.lobby.players.length, 3); assert.ok(host.lobby.players.every((p) => !p.away)); const racer = host.race.racers.find((r) => r.owner === bo.lobby.id); assert.ok(racer.remote, 'they drive their own kart again');
    assert.ok(far(racer.car.position, bo.race.player.car.position) < 3);
  } finally { t.close(); }
});

run('the host\'s connection dies: the next player takes over, the race goes on, and the old host can come back', async () => {
  const t = await sit(['Ann', 'Bo', 'Cy']);
  try {
    await t.race(setupFor(t)); await t.pass(5); const [ann, bo, cy] = t.seats, f = frozen([bo, cy]), before = bo.race.time;
    t.net.cut.add(ann.lobby.id); await t.pass(24, () => f.look());
    assert.ok(f.worst < 1.5, `stood still for ${f.worst} s`); assert.ok(bo.lobby.isHost && bo.promoted); assert.equal(cy.lobby.hostId, bo.lobby.id); assert.ok(Math.abs(bo.race.time - before - 24) < 0.2); assert.ok(Math.abs(bo.race.time - cy.race.time) < 0.05);
    assert.ok(bo.notes.some((n) => /Ann lost connection/.test(n)), bo.notes.join()); assert.ok(!bo.notes.some((n) => /left/.test(n)), 'losing the line is not leaving'); assert.equal(bo.left, null);
    t.net.cut.clear(); await t.pass(14);
    assert.equal(t.seats.filter((s) => s.lobby.isHost).length, 1); assert.equal(new Set(t.seats.map((s) => s.lobby.hostId)).size, 1); assert.equal(ann.left, null); assert.ok(t.seats.every((s) => s.lobby.players.length === 3 && s.lobby.players.every((p) => !p.away)));
  } finally { t.close(); }
});

run('the host leaves on purpose: at once somebody else is host, in the lobby and in a race, and the code still works', async () => {
  const t = await sit(['Ann', 'Bo', 'Cy']);
  try {
    const { code } = t.seats[0].lobby; t.seats[0].lobby.close(); await t.pass(2); const [, bo, cy] = t.seats;
    assert.ok(bo.lobby.isHost); assert.equal(cy.lobby.hostId, bo.lobby.id); assert.deepEqual(cy.lobby.players.map((p) => p.name), ['Bo', 'Cy']); assert.ok(cy.notes.some((n) => /Ann left/.test(n)));
    await t.pass(8); const di = t.seat('Di'), joining = di.lobby.join(code); await t.pass(2); await joining;
    assert.equal(di.lobby.hostId, bo.lobby.id); assert.equal(cy.lobby.players.length, 3);
    t.seats.splice(0, 1); await t.race(setupFor(t)); await t.pass(5); bo.lobby.close(); await t.pass(3);
    assert.ok(cy.lobby.isHost); assert.equal(di.lobby.hostId, cy.lobby.id); const time = di.race.time, f = frozen([cy, di]); await t.pass(4, () => f.look()); assert.ok(f.worst < 1.5); assert.ok(di.race.time > time + 3.8);
    assert.ok(cy.race.racers.every((r) => !!r.remote === (r.owner === di.lobby.id)), 'the new host drives the bots');
  } finally { t.close(); }
});

run('laps, finishes and drift points arrive exactly, only from who drives them, and results count once', async () => {
  const t = await sit(['Ann', 'Bo'], { delay: 60, jitter: 20, loss: 0.1 });
  try {
    await t.race(setupFor(t, 'drift')); await t.pass(4); const [ann, bo] = t.seats, mine = bo.race.player, seen = ann.race.racers.find((r) => r.owner === bo.lobby.id);
    assert.equal(ann.race.racers.length, 2, 'only people'); mine.driftScore = { score: 4321, step() {} }; bo.race.onlineDrift = true; await t.pass(0.6); assert.equal(seen.netDrift, 4321);
    mine.laps = [20.123456, 21.5, 19.75]; mine.finished = bo.race.time; await t.pass(0.6); assert.deepEqual(seen.laps, mine.laps); assert.equal(seen.finished, mine.finished);
    bo.lobby.link.send({ type: 'laps', roundId: 99, laps: [1], finished: 1 }); bo.lobby.link.send({ type: 'laps', roundId: ann.lobby.setup.roundId, laps: [NaN], finished: 1 }); await t.pass(0.5); assert.deepEqual(seen.laps, mine.laps);
    ann.race.rank(); const result = roundStandings(ann.lobby.setup, ann.race, ann.lobby.players); ann.lobby.publishRound(result); ann.lobby.publishRound(result); await t.pass(0.5); assert.equal(ann.results, 1); assert.equal(bo.results, 1);
    ann.lobby.finished(); await t.pass(0.5); assert.ok(bo.ended);
  } finally { t.close(); }
});

run('somebody whose map takes long to load isn\'t left behind: a computer drives until they are there', async () => {
  const t = await sit(['Ann', 'Bo', 'Cy']);
  try {
    const [ann, , cy] = t.seats; cy.slowLoad = 48000; ann.lobby.start(setupFor(t)); await t.pass(30); assert.equal(ann.lobby.going, false, 'the others wait'); assert.deepEqual(ann.lobby.loading.map((p) => p.name), ['Cy']);
    await t.pass(16.5); assert.ok(ann.lobby.going); const kart = ann.race.racers.find((r) => r.owner === cy.lobby.id); assert.ok(!kart.remote && kart.autopilot);
    await t.pass(4); assert.ok(kart.remote, 'handed over'); assert.ok(!cy.lobby.hold); assert.ok(Math.abs(cy.race.time - ann.race.time) < 0.05); assert.ok(far(cy.race.player.car.position, kart.car.position) < 3);
  } finally { t.close(); }
});

run('three races in a row and somebody leaving leave nothing behind', async () => {
  const t = await sit(['Ann', 'Bo', 'Cy']);
  try {
    const [ann, bo, cy] = t.seats;
    for (let r = 1; r <= 3; r++) {
      await t.race(setupFor(t)); await t.pass(4.5); assert.ok(t.seats.every((s) => s.lobby.going && s.race.time > 0.8 && s.lobby.setup.roundId === r));
      ann.lobby.finished(); for (const s of [bo, cy]) s.lobby.finished(); await t.pass(0.3); assert.ok(t.seats.every((s) => !s.lobby.going && !s.lobby.race));
    }
    assert.equal(ann.lobby.links.size, 2); assert.equal(ann.lobby.strangers.size, 0); cy.lobby.close(); await t.pass(1); assert.equal(ann.lobby.links.size, 1); assert.deepEqual(bo.lobby.players.map((p) => p.name), ['Ann', 'Bo']);
    bo.lobby.close(); ann.lobby.close(); await t.pass(1); assert.equal(t.net.peers.size, 0, 'nobody is still on the line');
  } finally { t.close(); }
});

// "For him it said he was in first, for me I was in first, and everyone was frozen in place"
run('a line so slow that news is almost a second old: nobody stands frozen, and both screens agree about who is first', async () => {
  const t = await sit(['Ann', 'Bo'], { delay: 30, jitter: 60, loss: 0.02 });
  try {
    t.net.delay = 850; await t.pass(8); await t.race(setupFor(t)); await t.pass(8); const f = frozen(t.seats), [ann, bo] = t.seats; let differ = 0, looks = 0, off = [];
    await t.pass(25, () => {
      f.look(); looks++; const first = (s, id) => { const r = s.race.racers.find((x) => x.owner === id); return r.progress; };
      const [a, b] = [ann, bo].map((s) => first(s, ann.lobby.id) - first(s, bo.lobby.id)); off.push(Math.abs(a - b));
      if (Math.sign(a) !== Math.sign(b) && Math.abs(a - b) > 6) differ++;
    });
    assert.ok(f.worst < 1.5, `stood still for ${f.worst} s`); assert.ok(differ / looks < 0.35, // only while they pass each other: that is heard of a second later, and they do so often in a close race. It was 100%
       `they disagree ${(100 * differ / looks).toFixed(0)}% of the time`); assert.ok(part(off, 0.5) < 8, `${part(off, 0.5)} m apart`);
    assert.ok(t.seats.every((s) => s.race.racers.filter((r) => r.remote).every((r) => !r.net.pretend)), 'you see what they really do, not what a computer would have done');
  } finally { t.close(); }
});

run('the race starts and then not a word comes through: computers drive on, nobody stands on the grid for ever', async () => {
  const t = await sit(['Ann', 'Bo']);
  try {
    t.net.loss = 1; await t.race(setupFor(t)); const f = frozen(t.seats); await t.pass(14, () => f.look()); // the messages come through, the karts don't
    assert.ok(t.seats.every((s) => s.race.time > 9)); assert.ok(f.worst < 2, `stood still for ${f.worst} s`); for (const s of t.seats) for (const r of s.race.racers) assert.ok(r.progress > 60, `${s.name}: ${r.name} is at ${r.progress}`);
  } finally { t.close(); }
});

run('two parts of a lobby that lost each other become one again, also when the first host isn\'t host any more', async () => {
  const t = await sit(['Ann', 'Bo', 'Cy']);
  try {
    await t.race(setupFor(t)); await t.pass(3); const [ann, bo, cy] = t.seats, cut = async (s, seconds, rest) => { t.net.cut.add(s.lobby.id); await t.pass(seconds); t.net.cut.delete(s.lobby.id); await t.pass(rest); };
    await cut(ann, 4, 4); await cut(cy, 8, 4); await cut(cy, 19, 5); await cut(bo, 14, 40);
    assert.equal(t.seats.filter((s) => s.lobby.isHost).length, 1, t.seats.map((s) => s.name + s.lobby.isHost).join()); assert.equal(new Set(t.seats.map((s) => s.lobby.hostId)).size, 1); assert.ok(t.seats.every((s) => s.left === null && s.lobby.players.length === 3));
  } finally { t.close(); }
});

run('gone for longer than your place is kept: you get your own kart back as long as the race goes on, unless you left on purpose', async () => {
  const t = await sit(['Ann', 'Bo', 'Cy']);
  try {
    await t.race(setupFor(t)); await t.pass(3); const [ann, , cy] = t.seats; t.net.cut.add(cy.lobby.id); await t.pass(29);
    assert.ok(!ann.lobby.players.some((p) => p.id === cy.lobby.id), 'the place was given up'); t.net.cut.clear(); await t.pass(12);
    assert.equal(cy.left, null); assert.deepEqual(ann.lobby.players.map((p) => p.name).sort(), ['Ann', 'Bo', 'Cy']); const racer = ann.race.racers.find((r) => r.owner === cy.lobby.id); assert.ok(racer?.remote && racer.human);
    cy.lobby.close(); await t.pass(2); assert.equal(ann.lobby.players.length, 2); assert.equal(ann.lobby.seats?.size ?? 0, 0);
  } finally { t.close(); }
});
