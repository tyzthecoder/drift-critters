// Friends who walk away, and people who come back after the race is over.
import test from 'node:test';
import assert from 'node:assert/strict';
import { canReturnToLobby } from '../js/spectate.js';
import { Table } from './tools/net-table.mjs';

const race = () => { const me = { owner: 'a', finished: 90, progress: 900 }, other = { owner: 'b', finished: null, progress: 300 }; return { time: 90, player: me, racers: [me, other, { owner: 'bot', finished: null, progress: 5 }], me, other }; };
const all = [{ id: 'a' }, { id: 'b' }];
test('a friend who put the phone away does not hold everybody for ever', () => {
  const r = race();
  assert.equal(canReturnToLobby(r, all), false);
  r.time += 40; assert.equal(canReturnToLobby(r, all), false);
  r.time += 6; assert.equal(canReturnToLobby(r, all), true);
  r.other.progress += 30; assert.equal(canReturnToLobby(r, all), false, 'driving again: we wait again');
});
test('a slow friend is waited for as long as it takes', () => {
  const r = race();
  for (let i = 0; i < 300; i++) { r.time += 1; r.other.progress += 2; assert.equal(canReturnToLobby(r, all), false); }
  r.other.finished = r.time; assert.equal(canReturnToLobby(r, all), true);
});
test('before you are done yourself you are not', () => { const r = race(); r.player = r.other; assert.equal(canReturnToLobby(r, all), false); });
test('back in the lobby, a late catch-up or a second start does not pull you into the finished race', async () => {
  const table = await new Table({}).open(() => ({ racers: [], events: [], time: 0, step() {} }));
  try {
    const [host, guest] = await table.gather(['Ann', 'Bo']);
    let starts = 0; const { start } = guest.lobby.events; guest.lobby.events.start = (s) => { starts++; start(s); };
    await table.race({ track: 'lakeside', mode: 'single', entries: [] });
    assert.equal(starts, 1);
    const setup = guest.lobby.setup;
    host.lobby.send({ type: 'start', setup }); await table.pass(0.3);
    assert.equal(starts, 1, 'the same start twice');
    guest.lobby.finished();
    guest.lobby.caughtUp({ racing: true, setup }); await table.pass(0.3);
    assert.equal(starts, 1, 'a race we have finished'); assert.equal(guest.lobby.racing, false);
    host.lobby.finished(); await table.pass(0.3);
    await table.race({ track: 'city', mode: 'single', entries: [] });
    assert.equal(starts, 2, 'the next race does start'); assert.equal(guest.lobby.racing, true);
  } finally { table.close(); }
});
