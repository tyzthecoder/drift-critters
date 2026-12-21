import test from 'node:test';
import assert from 'node:assert/strict';
import { DRIVERS } from '../js/roster.js';
import { garageViewport, turnStudio } from '../js/garage.js';

test('new character names keep legacy save and leaderboard IDs and performance',()=>{
  const old = ['frog','toucan','elf'].map(id=>DRIVERS.find(d=>d.id===id));
  assert.deepEqual(old.map(d=>d.name),['Chad','Skate','Rivet']);
  assert.deepEqual(old.map(d=>d.stats),[
    {topSpeed:.99,acceleration:1.18,grip:1.08,drift:1.02,weight:.8},
    {topSpeed:.98,acceleration:1.24,grip:.97,drift:1.03,weight:.65},
    {topSpeed:.99,acceleration:1.08,grip:1.06,drift:1.06,weight:.75}
  ]);
});
test('showroom viewport matches the actual desktop and mobile layout',()=>{
  assert.deepEqual(garageViewport({left:480,right:1280,top:0,bottom:720},1280,720,640,360),{left:240,bottom:0,width:400,height:360});
  assert.deepEqual(garageViewport({left:0,right:400,top:0,bottom:320},400,800,200,400),{left:0,bottom:240,width:200,height:160});
});
test('showroom turns smoothly, honours manual hold and reduced motion',()=>{
  const s={hold:2,goal:1,angle:0,reveal:0};
  assert.ok(turnStudio(s,.1,false)>0);assert.ok(s.angle>0&&s.angle<1);assert.equal(s.goal,1);
  turnStudio(s,.1,true);assert.equal(s.angle,1);assert.equal(s.reveal,1);
  s.hold=0;turnStudio(s,1,false);assert.ok(s.goal>1);const goal=s.goal;turnStudio(s,1,true);assert.equal(s.goal,goal);
});
