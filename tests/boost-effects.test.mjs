import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Car, TRICK_LIST, TUNING } from '../js/car.js';
import { NetKart } from '../js/net-kart.js';
import { KART_BYTES, readKart, writeKart } from '../js/net-packets.js';
import { Particles, TIER_COLORS } from '../js/effects.js';
import { encodeReplay, decodeReplay, replayBoostTier } from '../js/replay.js';

test('charge tiers, boosts, tricks, spins and landings of a friend show up here, each exactly once',()=>{
 const car=new Car(), other=new Car(), view=new DataView(new ArrayBuffer(KART_BYTES)), driver={car,progress:0,finished:null,laps:[]};
 const racer={car:other,progress:0,finished:null,laps:[]}, net=new NetKart(racer,null), race={time:0};
 car.position.set(0,1,0);car.velocity.set(0,0,20);
 let sent=0;const events=[];
 const news=()=>{writeKart(view,0,0,driver,race.time);assert.ok(net.take(s=>readKart(view,0,s),race.time));sent++;};
 const pass=(n=2)=>{for(let k=0;k<n;k++){race.time+=1/60;car.position.z+=20/60;net.step(race,1/60,false);events.push(...other.events.splice(0).map(e=>e.type));}};
 const count=(type)=>events.filter(e=>e===type).length;
 news();pass();car.charge=TUNING.boostCharge[2];car.drifting=1;news();pass();
 assert.equal(other.tier,3);assert.equal(other.drifting,1);assert.equal(count('driftentry'),1);
 car.endDrift(true);news();pass();
 assert.equal(other.tier,0);assert.equal(other.boostTier,3);assert.ok(other.boostLeft>0);assert.equal(count('boost'),1);assert.equal(count('driftboost'),1);
 for(let k=0;k<5;k++){car.boostLeft-=1/30;news();pass();}
 assert.equal(count('boost'),1);
 car.boostLeft=0;news();pass();assert.equal(other.boostTier,0);
 car.grounded=false;car.velocity.y=-6;car.trick=1;car.trickName=TRICK_LIST[1];car.trickSide=-1;news();pass();news();pass();
 assert.equal(count('trick'),1);assert.equal(other.trickName,TRICK_LIST[1]);assert.equal(other.trickSide,-1);assert.equal(other.grounded,false);
 car.grounded=true;car.velocity.y=0;car.trick=0;car.trickName=null;news();pass();assert.equal(count('trickland'),1);assert.equal(count('land'),1);
 car.spinLeft=.8;news();pass();news();pass();assert.equal(count('spin'),1);assert.ok(other.spinLeft>0);
 assert.ok(sent>10);
});

test('existing replay format preserves new boost colors and infers older recorded releases',()=>{
 const f=(i,drift,boost,tier)=>[i*.1,1,0,0,0,0,1,0,20,drift,boost,0,1,0,tier];
 const legacy=Array.from({length:41},(_,i)=>i<10?f(i,1,0,3):i<36?f(i,0,1,0):f(i,0,0,0));
 assert.equal(replayBoostTier(legacy,20,20),3);
 const modern=legacy.map((p,i)=>i>=10&&i<36?[...p.slice(0,14),3]:p);
 const decoded=decodeReplay(encodeReplay(modern,2),2);
 assert.equal(replayBoostTier(decoded,10,10),3);
 assert.equal(replayBoostTier(decoded,20,10),0);
 assert.equal(replayBoostTier([f(0,0,1,0)],0,10),0);
});

test('ghost particles actually emit tier-colored sparks and boost flames, and clear on seek',()=>{
 const particles=new Particles(), car=new Car(), root=new THREE.Group(), rig=new THREE.Group();
 root.add(rig);
 const view={root,rig,wheels:[{part:new THREE.Object3D(),front:false},{part:new THREE.Object3D(),front:false}]};
 const racer={car,view,ghost:true};
 car.charge=TUNING.boostCharge[2];car.drifting=1;
 particles.emitFrom([racer],{},1/60);
 assert.equal(particles.bits.next,2);
 const color=new THREE.Color();particles.bits.mesh.getColorAt(0,color);
 assert.equal(color.getHexString(),new THREE.Color(TIER_COLORS[3]).multiplyScalar(1.7).getHexString());
 car.endDrift(true);particles.emitFrom([racer],{},1/60);
 assert.equal(particles.bits.next,4);
 root.visible=false;particles.emitFrom([racer],{},1/60);assert.equal(particles.bits.next,4);
 particles.clear();assert.ok([...particles.bits.items,...particles.puffs.items].every(p=>p.life===0));
});
