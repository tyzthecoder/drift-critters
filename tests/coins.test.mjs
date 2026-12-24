import test from 'node:test';
import assert from 'node:assert/strict';
import { freshGarage, earn, coins, buyDriver, ownsDriver, validateGarage, mergeGarage, buyUpgrade, claimRaceReward, raceReward } from '../js/garage-economy.js';
import { DRIVERS } from '../js/roster.js';
import { lineUp } from '../js/spectate.js';

test('Zwip costs 5000 and Starsky 7500, bought once with garage coins', () => {
  let g = earn(freshGarage(), 4999);
  assert.equal(buyDriver(g, 'otter'), null);
  g = buyDriver(earn(g, 1), 'otter');
  assert.ok(ownsDriver(g, 'otter') && ownsDriver(g, 'cat') && !ownsDriver(g, 'starsky'));
  assert.equal(coins(g), 0);
  assert.equal(buyDriver(earn(g, 7499), 'starsky'), null);
  g = buyDriver(earn(g, 7600), 'starsky');
  assert.equal(coins(g), 100);
  assert.equal(buyDriver(g, 'starsky'), null);
  assert.deepEqual(validateGarage(JSON.parse(JSON.stringify(g))), g);
  assert.deepEqual(mergeGarage(g, freshGarage()), g);
  assert.equal(buyUpgrade(g, 'starsky', 'grip'), null);
});
test('garages saved before drivers cost coins keep everything', () => {
  const g = validateGarage({ earned: 900, owned: ['roadster'], mods: { roadster: ['drift'] } });
  assert.equal(coins(g), 540);
  assert.deepEqual(g.drivers, []);
});
test('ten drivers share eight places, and only Starsky drifts and handles better than Zwip', () => {
  assert.equal(lineUp(null).length, 8);
  const you = { driver: DRIVERS[8], vehicle: { id: 'kart', name: 'k', stats: DRIVERS[0].stats, paint: [{}] }, paint: {} };
  assert.equal(lineUp(you).length, 8);
  assert.ok(lineUp(you).at(-1).player);
  const zwip = DRIVERS.find((d) => d.id === 'otter');
  for (const d of DRIVERS) if (d !== zwip && d.id !== 'starsky') assert.ok(d.stats.drift < zwip.stats.drift && d.stats.grip < zwip.stats.grip, d.name);
});
test('drift challenges pay a coin per 100 points, once, solo and online', () => {
  const run = (score, more = {}) => ({ lapLimit: 3, driftScore: { score }, player: { place: 1, finished: 90, laps: [30, 30, 30] }, ...more });
  const race = run(12345);
  assert.equal(claimRaceReward(race, 'drift'), 123);
  assert.equal(claimRaceReward(race, 'drift'), 0);
  assert.equal(claimRaceReward(run(4000), 'online', 2), 40);
  assert.equal(claimRaceReward(run(99), 'drift'), 0);
  assert.equal(claimRaceReward(run(9000, { player: { finished: null, laps: [30] } }), 'drift'), 0);
  assert.equal(claimRaceReward({ ...run(0), driftScore: undefined }, 'drift'), 0);
  assert.equal(claimRaceReward({ ...run(0), driftScore: undefined }, 'single'), raceReward(1));
});
test('a sprint pays a third of a race, once', () => {
  const race = { lapLimit: 1, player: { place: 2, finished: 30, laps: [30] } };
  assert.equal(claimRaceReward(race, 'sprint'), Math.round(raceReward(2) / 3));
  assert.equal(claimRaceReward(race, 'sprint'), 0);
});
