import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { countVotes, FINAL_SECONDS, RANDOM_MAP, REVEAL_SECONDS, voteChoices, voteResult, VOTE_SECONDS, revealRun } from '../js/map-vote.js';
import { compatibleTracks } from '../js/online-modes.js';
import { TRACKS } from '../js/tracks.js';
globalThis.location ??= { search: '' };
const { Lobby, PROTOCOL } = await import('../js/online.js');
const people = (...ids) => ids.map((id) => ({ id, name: id, driver: 'cat', protocol: PROTOCOL }));

test('every map is on the list, highest count wins, ties and empty votes are drawn, random picks a real map', () => {
  assert.equal(voteChoices(compatibleTracks('single')).length, TRACKS.length);
  const o = ['a', 'b', 'c'], p = people('host', 'x', 'y', 'z');
  assert.deepEqual(voteResult(o, { host: 'a', x: 'b', y: 'b' }, p, () => 0), { winner: 'b', track: 'b', votes: 2, tie: false });
  assert.equal(voteResult(o, { host: 'a', x: 'b', y: 'b' }, people('host'), () => 0).track, 'a', 'votes of people who left do not count');
  const drawn = new Set([0, 0.3, 0.6, 0.99].map((r) => voteResult(o, { host: 'a', x: 'c' }, p, () => r).track));
  assert.deepEqual([...drawn].sort(), ['a', 'c']);
  assert.ok(voteResult(o, { host: 'a', x: 'c' }, p, () => 0).tie);
  assert.deepEqual(voteResult(o, {}, p, () => 0.99), { winner: RANDOM_MAP, track: 'c', votes: 0, tie: false });
  assert.deepEqual(voteResult(o, { host: RANDOM_MAP, x: RANDOM_MAP, y: 'a' }, p, () => 0.5), { winner: RANDOM_MAP, track: 'b', votes: 2, tie: false });
  assert.equal(countVotes(o, { host: 'nonsense' }, p).get('a'), 0);
});

// a host and three guests, with messages copied like the real connection does
function table(ids = ['guest', 'third', 'fourth']) {
  const started = [], host = new Lobby({}, { change() {}, voted: (t) => started.push(t) });
  Object.assign(host, { isHost: true, id: 'host', players: people('host', ...ids) });
  const guests = Object.fromEntries(ids.map((id) => { const g = new Lobby({}, { change() {} }); g.id = id; g.players = host.players; g.link = { send: (m) => host.fromGuest({ peer: id }, structuredClone(m)) }; return [id, g]; }));
  for (const id of ids) host.links.set(id, { open: true, close() {}, send: (m) => guests[id].fromHost(structuredClone({ ...m, ...(m.vote ? { vote: { ...m.vote, ballots: { ...m.vote.ballots } } } : {}) })) });
  return { host, guests, started };
}
test('several clients: votes and clock are shared, one vote each, changing it, forged ones refused, a last chance, one result', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const { host, guests, started } = table(), all = compatibleTracks('single');
    assert.ok(host.beginVote(all)); assert.ok(!host.beginVote(all), 'only one vote at a time');
    for (const g of Object.values(guests)) { assert.deepEqual(g.vote.options, all); assert.equal(g.vote.until, host.vote.until); }
    host.castVote(all[0]); guests.guest.castVote(all[5]); guests.guest.castVote(all[6]);
    assert.equal(countVotes(all, host.vote.ballots, host.players).get(all[5]), 0, 'the old vote is gone');
    assert.equal(guests.third.vote.ballots.guest, all[6]);
    host.acceptVote('stranger', host.vote.id, all[1]); host.acceptVote('third', 99, all[1]); host.acceptVote('third', host.vote.id, 'moon');
    assert.equal(Object.keys(host.vote.ballots).length, 2);
    guests.third.castVote(all[6]); mock.timers.tick(5000);
    assert.equal(host.vote.winner, null);
    guests.fourth.castVote(all[0]); // everybody voted: a short last chance
    assert.ok(host.vote.final); assert.equal(host.vote.until - Date.now(), FINAL_SECONDS * 1000); assert.equal(guests.guest.vote.until, host.vote.until);
    guests.fourth.castVote(all[6]); // changed at the last moment, which doesn't start the clock again
    assert.equal(host.vote.until - Date.now(), FINAL_SECONDS * 1000);
    mock.timers.tick(FINAL_SECONDS * 1000);
    assert.equal(host.vote.track, all[6]);
    for (const g of Object.values(guests)) { assert.equal(g.vote.track, all[6]); assert.equal(g.vote.votes, 3); }
    host.castVote(all[1]); assert.equal(host.vote.ballots.host, all[0], 'too late');
    mock.timers.tick(REVEAL_SECONDS * 1000);
    assert.deepEqual(started, [all[6]]); assert.equal(host.vote, null);
    mock.timers.tick(60000); assert.equal(started.length, 1, 'never starts twice');
    for (const g of [...Object.values(guests), host]) g.close();
  } finally { mock.timers.reset(); }
});
test('somebody leaves during the vote: their vote goes, and nobody waits for them', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  try {
    const { host, guests, started } = table(), all = compatibleTracks('drift');
    host.beginVote(all); host.castVote(all[1]); guests.guest.castVote(all[2]); guests.third.castVote(all[2]);
    host.drop('guest'); assert.equal(host.vote.ballots.guest, undefined); assert.ok(!host.vote.final);
    host.drop('fourth'); assert.ok(host.vote.final, 'the two left have both voted');
    mock.timers.tick(FINAL_SECONDS * 1000); mock.timers.tick(REVEAL_SECONDS * 1000);
    assert.equal(started.length, 1); assert.ok([all[1], all[2]].includes(started[0]));
    // nobody votes at all
    host.beginVote(all); mock.timers.tick(VOTE_SECONDS * 1000);
    assert.equal(host.vote.winner, RANDOM_MAP); assert.ok(all.includes(host.vote.track)); for (const g of [...Object.values(guests), host]) g.close();
  } finally { mock.timers.reset(); }
});
test('somebody with an older version has to refresh first', () => {
  const host = new Lobby({}, { change() {} }); Object.assign(host, { isHost: true, id: 'host', players: [...people('host'), { id: 'old', protocol: 3 }] });
  assert.ok(!host.beginVote(compatibleTracks('single'))); host.close();
});
test('the reveal runs over voted maps only and stops on the winner; no run when all agree', () => {
  const all = compatibleTracks('single'), run = (winner, ballots) => revealRun(winner, all, ballots, people('a', 'b', 'c'));
  assert.deepEqual(run(all[0], { a: all[0], b: all[0], c: all[0] }), []); assert.deepEqual(run(RANDOM_MAP, {}), []);
  const split = run(all[2], { a: all[0], b: all[2], c: RANDOM_MAP });
  assert.equal(split.at(-1), all[2]); assert.deepEqual(new Set(split), new Set([all[0], all[2], RANDOM_MAP])); assert.ok(split.length < 13);
});
