import test from 'node:test';
import assert from 'node:assert/strict';
import {exportSave,importSave,inspectSave} from '../js/save-file.js';
const p='drift-critters-';
const store = data => {
 const map = new Map(Object.entries(data).map(([k,v])=>[p+k,JSON.stringify(v)]));
 return { getItem:k=>map.get(k)??null, setItem:(k,v)=>map.set(k,v), removeItem:k=>map.delete(k), map };
};
const get=(s,k)=>JSON.parse(s.getItem(p+k));
test('portable saves omit private credentials and copy preferences and records',()=>{
 const src=store({settings:{pixelSize:2,shadowQuality:'low',driver:'frog',playerName:'private'},'world-profile':{device:'secret',nickname:'Private'},'best-laps':{city:42},'career-v1':{finishes:5,tracks:{city:{finishes:5,medal:2}}}});
 const raw=exportSave(src);
 assert(!raw.includes('secret'));assert(!raw.includes('private'));assert(!raw.includes('world-profile'));
 const dest=store({'world-profile':{device:'other'},settings:{pixelSize:0}});
 importSave(raw,dest);
 assert.equal(get(dest,'settings').pixelSize,2);assert.equal(get(dest,'settings').shadowQuality,'low');assert.equal(get(dest,'career-v1').finishes,5);
 assert.equal(get(dest,'best-laps').city,42);assert.equal(get(dest,'world-profile').device,'other');
});
test('merges better records and highest progress, repeated imports are idempotent',()=>{
 const src=store({'best-laps':{city:55},'best-drifts':{city:500},'career-v1':{finishes:3,tracks:{city:{medal:3}}},'trial-board-v3':{city:[{time:120,lap:38,driver:'cat',vehicle:'kart',rescues:0}]}});
 const dest=store({'best-laps':{city:44},'best-drifts':{city:200},'career-v1':{finishes:7,tracks:{city:{finishes:7,medal:1}}}});
 const raw=exportSave(src);importSave(raw,dest);importSave(raw,dest);
 assert.equal(get(dest,'best-laps').city,44);assert.equal(get(dest,'best-drifts').city,500);
 assert.equal(get(dest,'career-v1').finishes,7);assert.equal(get(dest,'career-v1').tracks.city.medal,3);
 assert.equal(get(dest,'trial-board-v3').city.length,1);
});
test('rejects malformed values without partial writes, ignores unapproved keys',()=>{
 const dest=store({'best-laps':{city:44}});
 const raw=JSON.stringify({format:'drift-critters-save',version:1,progress:{'best-laps':{city:20},settings:{pixelSize:999}}});
 assert.throws(()=>importSave(raw,dest));assert.equal(get(dest,'best-laps').city,44);
 assert.throws(()=>inspectSave('bad'));assert.throws(()=>inspectSave(' '.repeat(1024*1024+1)));
 const valid=JSON.stringify({format:'drift-critters-save',version:1,progress:{'world-profile':{device:'bad'},settings:{playerName:'bad'}}});
 importSave(valid,dest);assert.equal(dest.getItem(p+'world-profile'),null);assert.deepEqual(get(dest,'settings'),{});
});
test('a save from before the last driving update keeps its trial times, apart from the new ones',()=>{
 const row={time:80,lap:26,driver:'cat',vehicle:'kart',rescues:0};
 const dest=store({'best-trials-v8':{city:79}});
 importSave(exportSave(store({'best-trials-v5':{city:80},'best-trials-v6':{city:78},'trial-board-v5':{city:[row]},'trial-board-v6':{city:[row]}})),dest);
 assert.deepEqual([get(dest,'best-trials-v5'),get(dest,'best-trials-v6'),get(dest,'best-trials-v8'),get(dest,'trial-board-v5').city,get(dest,'trial-board-v6').city],[{city:80},{city:78},{city:79},[row],[row]]);
 assert.equal(dest.getItem(p+'trial-board-v8'),'{}');
});
test('rolls back completed writes after quota failure',()=>{
 const src=store({'best-laps':{city:20},settings:{pixelSize:2}});
 const dest=store({'best-laps':{city:44}});const write=dest.setItem;
 dest.setItem=(k,v)=>{if(k===p+'settings')throw Error('quota');write(k,v)};
 assert.throws(()=>importSave(exportSave(src),dest));assert.equal(get(dest,'best-laps').city,44);
});
