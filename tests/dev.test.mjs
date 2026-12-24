import test from 'node:test';
import assert from 'node:assert/strict';
import { isDev, apart } from '../js/dev.js';
import { devGarage, validateGarage, coins, ownsRide, ownsDriver, buyUpgrade } from '../js/garage-economy.js';
import { VEHICLES, DRIVERS } from '../js/roster.js';

test('developer mode exists on this computer only', () => {
  for (const url of ['http://localhost:4173/?dev', 'http://127.0.0.1:4173/?quick=lakeside&dev', 'http://[::1]:80/?dev']) assert.ok(isDev(new URL(url)), url);
  for (const url of ['https://tyzthecoder.github.io/drift-critters/?dev', 'https://localhost.example.com/?dev', 'https://example.com/localhost?dev', 'http://192.168.1.5/?dev', 'file:///game.html?dev', 'http://localhost:4173/']) assert.ok(!isDev(new URL(url)), url);
  assert.ok(!isDev(undefined));
});

test('its save is another one: it cannot read, change or list the real one', () => {
  const real = new Map([['drift-critters-garage-v1', 'mine']]), store = { getItem: (k) => real.get(k) ?? null, setItem: (k, v) => real.set(k, v), removeItem: (k) => real.delete(k), key: (i) => [...real.keys()][i] ?? null, get length() { return real.size; } };
  const dev = apart(store); assert.equal(dev.getItem('drift-critters-garage-v1'), null); assert.equal(dev.length, 0);
  dev.setItem('drift-critters-garage-v1', 'all'); assert.equal(dev.key(0), 'drift-critters-garage-v1'); dev.setItem('x', '1'); dev.removeItem('drift-critters-garage-v1');
  assert.equal(real.get('drift-critters-garage-v1'), 'mine'); assert.equal(dev.length, 1);
});

test('everything is unlocked and paid for, still three upgrades on a car', () => {
  let g = validateGarage(devGarage(null)); assert.ok(VEHICLES.every((v) => ownsRide(g, v.id)) && DRIVERS.every((d) => ownsDriver(g, d.id)));
  for (const v of VEHICLES) for (const stat of ['topSpeed', 'grip', 'drift']) g = buyUpgrade(g, v.id, stat);
  assert.ok(coins(g) > 9e8); assert.equal(buyUpgrade(g, VEHICLES[0].id, 'grip'), null);
  assert.deepEqual(devGarage(g).mods, g.mods); // and fitted ones are remembered
});
