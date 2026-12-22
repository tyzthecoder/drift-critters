import test from 'node:test';
import assert from 'node:assert/strict';
import { freshCareer, earn, buy, owns, balance, coinsFor, loadCareer, saveCareer } from '../js/career.js';
import { inspectSave, exportSave } from '../js/save-file.js';
import { DRIVERS } from '../js/roster.js';
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test('Zwip costs 5000, can be bought once and stays bought in saves', () => {
  let p = earn(freshCareer(), 4995);
  assert.equal(owns(p, 'otter'), false);
  assert.equal(buy(p, 'otter'), null);
  p = buy(earn(p, 505), 'otter');
  assert.equal(balance(p), 500);
  assert.equal(buy(p, 'otter'), null);
  const s = store(); saveCareer(p, s);
  assert.equal(owns(loadCareer(s), 'otter'), true);
  assert.equal(balance(loadCareer(s)), 500);
  assert.equal(inspectSave(exportSave(s))['career-v1'].owned.otter, 1);
  assert.equal(owns(p, 'cat'), true);
  assert.equal(buy(p, 'starsky'), null);
  p = buy(earn(p, 7000), 'starsky');
  assert.equal(owns(p, 'starsky'), true);
  assert.equal(balance(p), 0);
});
test('better places and harder bots pay more; Zwip is best at drift and handling', () => {
  const race = (place, level) => coinsFor({ competitive: true, place, level });
  assert.ok(race(1) > race(2) && race(8) > 0 && race(1, 'hard') > race(1) && race(1) > race(1, 'easy'));
  const zwip = DRIVERS.find((d) => d.id === 'otter');
  for (const d of DRIVERS) if (d !== zwip) assert.ok(d.stats.drift < zwip.stats.drift && d.stats.grip < zwip.stats.grip, d.name);
});
