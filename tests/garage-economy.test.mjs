import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {VEHICLES,DRIVERS,combine} from '../js/roster.js';
import {freshGarage,earn,coins,ownsRide,buyRide,buyUpgrade,resetUpgrades,tunedRide,raceReward,cupReward,validateGarage,mergeGarage,GARAGE_KEY} from '../js/garage-economy.js';
import {exportSave,importSave} from '../js/save-file.js';
import {lineUp} from '../js/spectate.js';
test('coins reward finished races and cups, purchases are permanent and funds cannot go negative',()=>{
 let g=freshGarage();
 assert.ok(ownsRide(g,'kart'));assert.ok(!ownsRide(g,'roadster'));assert.equal(buyRide(g,'roadster'),null);
 assert.equal(raceReward(1),116);assert.equal(raceReward(8),60);assert.equal(raceReward(0),0);
 assert.equal(cupReward(1),260);g=earn(g,1000);
 g=buyRide(g,'roadster');assert.equal(coins(g),700);g=buyRide(g,'rally');assert.equal(coins(g),0);
 assert.equal(buyRide(g,'rally'),null);assert.equal(buyUpgrade(g,'kart','weight'),null);
});
test('three upgrade slots per ride, repeated stats allowed, stock time trials and refund work',()=>{
 let g=earn(freshGarage(),1000);const kart=VEHICLES[0];
 for(let i=0;i<3;i++)g=buyUpgrade(g,kart.id,'weight');
 assert.equal(coins(g),730);assert.equal(buyUpgrade(g,kart.id,'grip'),null);
 const tune=tunedRide(kart,g);assert.equal(tune.stats.weight,kart.stats.weight*1.24);assert.equal(tune.stats.grip,kart.stats.grip);
 assert.equal(tunedRide(kart,g,false),kart);
 assert.deepEqual(lineUp({driver:DRIVERS[0],vehicle:kart,tunedVehicle:tune,paint:{}},true)[0].stats,combine(DRIVERS[0],tune));
 g=buyUpgrade(g,'car','grip');assert.equal(g.mods.car.length,1);g=resetUpgrades(g,kart.id);assert.equal(coins(g),940);assert.equal(g.mods.car.length,1);
 assert.throws(()=>validateGarage({earned:1000,owned:[],mods:{kart:['drift','drift','drift','drift']}}));
 assert.throws(()=>validateGarage({earned:1000,owned:[],mods:{kart:[['drift']]}}));
});
test('portable saves preserve purchases and tunes and repeated imports never duplicate coins',()=>{
 let g=buyRide(earn(freshGarage(),1000),'roadster');g=buyUpgrade(g,'roadster','drift');
 const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
 const a=storage(),b=storage();a.setItem(GARAGE_KEY,JSON.stringify(g));const raw=exportSave(a);
 importSave(raw,b);importSave(raw,b);assert.deepEqual(JSON.parse(b.getItem(GARAGE_KEY)),g);
 assert.deepEqual(mergeGarage(g,g),g);
});
test('both new low-poly assets have a complete moving car rig',()=>{
 for(const id of ['roadster','rally']){
  const glb=readFileSync(new URL('../models/vehicles/'+id+'.glb',import.meta.url));
  assert.equal(glb.toString('ascii',0,4),'glTF');
  const json=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
  for(const name of ['body','seat','steering_wheel','wheel_FL','wheel_FR','wheel_RL','wheel_RR'])assert.ok(json.nodes.some(n=>n.name===name),id+' '+name);
  assert.ok(json.meshes.reduce((n,m)=>n+m.primitives.reduce((s,p)=>s+json.accessors[p.indices].count/3,0),0)<2600);
 }
});
