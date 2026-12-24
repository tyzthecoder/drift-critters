import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {VEHICLES,DRIVERS,STAT_NAMES,combine,statBars} from '../js/roster.js';
import {freshGarage,earn,coins,ownsRide,buyRide,buyUpgrade,resetUpgrades,tunedRide,cleanMods,fitUpgrades,raceReward,claimRaceReward,cupReward,validateGarage,mergeGarage,GARAGE_KEY} from '../js/garage-economy.js';
import {exportSave,importSave} from '../js/save-file.js';
import {lineUp} from '../js/spectate.js';
import {rankTrial,loadTrialBoard,TRIAL_BOARD_KEY} from '../js/trial-board.js';
const pen=new Proxy({},{get:(_,k)=>/Gradient$/.test(String(k))?()=>({addColorStop(){}}):k==='measureText'?()=>({width:10}):()=>{}});
globalThis.document??={createElement:()=>({getContext:()=>pen})};
const {Track}=await import('../js/track.js'),{TRACKS}=await import('../js/tracks.js'),{Race}=await import('../js/race.js');
test('coins reward finished races and cups, purchases are permanent and funds cannot go negative',()=>{
 let g=freshGarage();
 assert.ok(ownsRide(g,'kart'));assert.ok(!ownsRide(g,'roadster'));assert.equal(buyRide(g,'roadster'),null);
 assert.deepEqual([1,2,3,4,5,6,7,8].map(raceReward),[200,180,160,140,120,100,80,60]);assert.equal(raceReward(0),0);assert.equal(raceReward(9),0);
 assert.equal(cupReward(1),420);g=earn(g,1000);
 g=buyRide(g,'roadster');assert.equal(coins(g),700);g=buyRide(g,'rally');assert.equal(coins(g),0);
 assert.equal(buyRide(g,'rally'),null);assert.equal(buyUpgrade(g,'kart','weight'),null);
});
test('three upgrade slots per ride, repeated stats allowed, upgrades reach the race and refund work',()=>{
 let g=earn(freshGarage(),1000);const kart=VEHICLES[0];
 for(let i=0;i<3;i++)g=buyUpgrade(g,kart.id,'weight');
 assert.equal(coins(g),730);assert.equal(buyUpgrade(g,kart.id,'grip'),null);
 const tune=tunedRide(kart,g);assert.equal(tune.stats.weight,kart.stats.weight*1.24);assert.equal(tune.stats.grip,kart.stats.grip);
 assert.equal(tunedRide(VEHICLES[1],g),VEHICLES[1]);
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
 for(const id of ['roadster','rally','vortex']){
  const glb=readFileSync(new URL('../models/vehicles/'+id+'.glb',import.meta.url));
  assert.equal(glb.toString('ascii',0,4),'glTF');
  const json=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
  for(const name of ['body','seat','steering_wheel','wheel_FL','wheel_FR','wheel_RL','wheel_RR'])assert.ok(json.nodes.some(n=>n.name===name),id+' '+name);
  assert.ok(json.meshes.reduce((n,m)=>n+m.primitives.reduce((s,p)=>s+json.accessors[p.indices].count/3,0),0)<15000);
 }
});

test('Vortex is an earned-only endgame unlock and retains the three-slot limit',()=>{
 const elite=VEHICLES.find(v=>v.id==='vortex');
 assert.equal(elite.price,10000);
 assert.equal(buyRide(earn(freshGarage(),9999),elite.id),null);
 let save=buyRide(earn(freshGarage(),10400),elite.id);
 assert.equal(coins(save),400);
 for(let i=0;i<3;i++)save=buyUpgrade(save,elite.id,'topSpeed');
 assert.equal(buyUpgrade(save,elite.id,'drift'),null);
 assert.equal(coins(save),130);
 assert.equal(coins(resetUpgrades(save,elite.id)),400);
 assert.ok(lineUp(null,false,()=>.999).every(r=>r.vehicle.id!==elite.id));
});

test('bars go past the ordinary range instead of stopping, and show what the upgrades add',()=>{
 const elite=VEHICLES.find(v=>v.id==='vortex'), biscuit=DRIVERS[0];
 const bars=statBars(biscuit,elite);
 assert.deepEqual(bars.filter(b=>b.value>1).map(b=>b.name),['Speed','Acceleration']);
 for(const d of DRIVERS)for(const ride of VEHICLES)for(const key of Object.keys(ride.stats)){
   const one=statBars(d,fitUpgrades(ride,[key]),ride),three=statBars(d,fitUpgrades(ride,[key,key,key]),ride);
   three.forEach((b,i)=>{const mine=i===Object.keys(STAT_NAMES).indexOf(key);
     assert.ok(b.value<1.24&&b.overflow===b.value>1);
     assert.equal(b.base,statBars(d,ride)[i].value);
     assert.ok(mine?b.value>one[i].value||b.value===.08:b.value===b.base,`${d.id} ${ride.id} ${key}`);});
 }
});

test('multiplayer rewards completed races only, once per local race even after spectating',()=>{
 const race={lapLimit:3,player:{finished:null,laps:[35,36],place:2}};
 assert.equal(claimRaceReward(race,'online'),0);
 race.player.finished=105;race.player.laps.push(34);
 assert.equal(claimRaceReward(race,'online'),180);
 assert.equal(claimRaceReward(race,'online'),0);
 assert.equal(claimRaceReward(race,'single'),0);
 const next={lapLimit:3,player:{finished:120,laps:[40,40,40],place:8}};
 assert.equal(claimRaceReward(next,'trial'),0);
 assert.equal(claimRaceReward(next,'online'),60);
 assert.equal(claimRaceReward({lapLimit:3,player:{finished:90,laps:[45,45],place:1}},'online'),0);
 assert.equal(claimRaceReward({lapLimit:3,player:{finished:90,laps:[30,30,30],place:1}},'gp'),200);
});

test('upgrades from a friend, a file or the worldwide list never count for more than three real ones',()=>{
 assert.deepEqual(cleanMods(['grip','grip','grip','topSpeed']),['grip','grip','grip']);
 assert.deepEqual(cleanMods(['nope',7,['drift'],'__proto__','drift']),['drift']);
 for(const odd of [undefined,null,'grip',{length:3},9])assert.deepEqual(cleanMods(odd),[]);
});
test('a time trial run keeps its upgrades on the board and in an exported save, older runs have none',()=>{
 const run={time:52.56,lap:17,driver:'cat',vehicle:'kart',rescues:0};
 let {board}=rankTrial({},'lakeside',run);board=rankTrial(board,'lakeside',{...run,time:51,mods:['grip','topSpeed']}).board;
 assert.deepEqual(board.lakeside,[{...run,time:51,mods:['grip','topSpeed']},run]);
 const m=()=>{const s=new Map();return {getItem:k=>s.get(k)??null,setItem:(k,v)=>s.set(k,v),removeItem:k=>s.delete(k)};},a=m(),b=m();
 a.setItem(TRIAL_BOARD_KEY,JSON.stringify(board));importSave(exportSave(a),b);
 assert.deepEqual(loadTrialBoard(b),board);
});
test('every upgrade changes the driving in a time trial, with the real physics',()=>{
 const plan=TRACKS.find(t=>t.id==='lakeside'),kart=VEHICLES[0],driver=DRIVERS[0];
 const drive=mods=>{ // 12 seconds with the wheel turned half way and drifting from the sixth
  const track=new Track(plan),race=new Race(track,lineUp({driver,vehicle:kart,tunedVehicle:fitUpgrades(kart,mods),paint:{}},true));let early=0;
  for(let i=0;i<60*15;i++){const t=race.time;race.step({throttle:1,brake:0,steer:t>4?.5:0,drift:t>6},1/60);race.player.car.events.length=0;race.events.length=0;if(t<1.5)early=race.player.car.speed;}
  const {position:p}=race.player.car;return {early,at:[p.x,p.z],car:race.player.car};
 };
 const stock=drive([]);
 assert.deepEqual(drive([]).at,stock.at,'the same drive twice ends in the same place');
 const flat={pads:[],pushOut:()=>null,raycastDown:(x,y,z,reach)=>y<=reach?{y:0,normal:{x:0,y:1,z:0},surface:'road'}:null};
 const flatOut=mods=>{const {car}=drive(mods);car.placeAt({x:0,y:0,z:0},0);for(let i=0;i<600;i++)car.step({throttle:1,brake:0,steer:0,drift:false},1/60,flat);return car.speed;};
 assert.ok(flatOut(['topSpeed','topSpeed','topSpeed'])>flatOut([])*1.05,'Speed');
 assert.ok(drive(['acceleration','acceleration','acceleration']).early>stock.early*1.03,'Acceleration');
 for(const key of ['grip','drift'])assert.notDeepEqual(drive([key,key,key]).at,stock.at,key);
 assert.ok(drive(['weight']).car.stats.weight>stock.car.stats.weight);
});
