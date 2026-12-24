import test from 'node:test';
import assert from 'node:assert/strict';
import { DRIVERS } from '../js/roster.js';

test('new character names keep legacy save and leaderboard IDs and performance',()=>{
  const old = ['frog','toucan','elf'].map(id=>DRIVERS.find(d=>d.id===id));
  assert.deepEqual(old.map(d=>d.name),['Chad','Skate','Rivet']);
  assert.deepEqual(old.map(d=>d.stats),[
    {topSpeed:.99,acceleration:1.18,grip:1.08,drift:1.02,weight:.8},
    {topSpeed:.98,acceleration:1.24,grip:.97,drift:1.03,weight:.65},
    {topSpeed:.99,acceleration:1.08,grip:1.06,drift:1.06,weight:.75}
  ]);
});
