import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Car, TUNING } from '../js/car.js';
import { Particles, TIER_COLORS } from '../js/effects.js';
import { encodeReplay, decodeReplay, replayBoostTier } from '../js/replay.js';
globalThis.location ??= {search:''};
const { Lobby, packEffects, applyEffects } = await import('../js/online.js');

test('charge tiers and boost release propagate over the unchanged multiplayer car packet',()=>{
 const car=new Car(), other=new Car(), events={change(){},start(){},go(){}};
 car.charge=TUNING.boostCharge[2]; car.drifting=1;
 const host=new Lobby({},events), guest=new Lobby({},events);
 host.isHost=true;host.going=true;host.id='host';
 host.race={racers:[{owner:'host',car,progress:0,finished:null,laps:[]}]};host.myIndex=0;
 guest.race={racers:[{remote:true,car:other}]}; guest.myIndex=1;
 let sent;host.send=m=>{sent=m;guest.fromHost(m);};
 host.tick(.06);
 assert.equal(sent.cars[0].length,17);
 assert.equal(other.tier,3);assert.equal(other.drifting,1);
 car.endDrift(true);
 host.tick(.06);
 assert.equal(other.tier,0);assert.equal(other.boostTier,3);assert.ok(other.boostLeft>0);
 assert.equal(other.events.filter(e=>e.type==='boost').length,1);
 host.tick(.06);
 assert.equal(other.events.filter(e=>e.type==='boost').length,1);
 assert.equal(applyEffects(other,[99,1,15,3,1,0,0]),false);
 assert.equal(other.boostTier,3);
 // Older hosts send no extra field; position packets still apply.
 guest.fromHost({type:'cars',cars:sent.cars});
 assert.equal(other.drifting,0);
 car.boostLeft=0;host.tick(.06);assert.equal(other.boostTier,0);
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
