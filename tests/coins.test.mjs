import test from 'node:test';
import assert from 'node:assert/strict';
import { freshGarage, earn, coins, buyDriver, ownsDriver, validateGarage, mergeGarage, buyUpgrade } from '../js/garage-economy.js';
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
test('nine drivers share eight places, and Zwip is best at drift and handling', () => {
  assert.equal(lineUp(null).length, 8);
  const you = { driver: DRIVERS[8], vehicle: { id: 'kart', name: 'k', stats: DRIVERS[0].stats, paint: [{}] }, paint: {} };
  assert.equal(lineUp(you).length, 8);
  assert.ok(lineUp(you).at(-1).player);
  const zwip = DRIVERS.find((d) => d.id === 'otter');
  for (const d of DRIVERS) if (d !== zwip) assert.ok(d.stats.drift < zwip.stats.drift && d.stats.grip < zwip.stats.grip, d.name);
});
