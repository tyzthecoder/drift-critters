import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readFileSync } from 'node:fs';
import { makeMusic, MENU_MUSIC } from '../js/music.js';
import { DRIVERS, VEHICLES } from '../js/roster.js';
import { lineUp, spectatorCandidates, chooseSpectator, canReturnToLobby } from '../js/spectate.js';
import { DriverPose } from '../js/driver-pose.js';
import { Car, CarView, pickTrick, signatureOf, TRICKS } from '../js/car.js';

test('independent grids retain all drivers, player at back and solo modes intact',()=>{
 const player={driver:DRIVERS[3],vehicle:VEHICLES[0],paint:{}};
 const grid=lineUp(player,false,()=>.31);
 assert.equal(grid.length,8);assert.equal(new Set(grid.map(r=>r.driver.id)).size,8);
 assert.equal(grid.at(-1).player,true);assert.ok(grid.every(r=>!('team' in r)&&!('team' in r.driver)));
 assert.equal(lineUp(player,true).length,1);assert.equal(lineUp(null).length,8);
});
test('spectate prefers humans, cycles, switches from finished target, guards lobby',()=>{
 const player={owner:'host',human:true,finished:12}, a={owner:'bot',finished:null}, b={owner:'guest',human:true,finished:null};
 const race={player,racers:[a,b,player]};const players=[{id:'host'},{id:'guest'}];
 assert.equal(chooseSpectator(race,player),b);assert.equal(chooseSpectator(race,b,1),a);
 assert.equal(chooseSpectator(race,a,-1),b);assert.equal(canReturnToLobby(race,players),false);
 assert.equal(canReturnToLobby(race,[players[0]]),true);
 b.finished=13;assert.equal(chooseSpectator(race,b),a);assert.equal(canReturnToLobby(race,players),true);
 a.finished=14;assert.deepEqual(spectatorCandidates(race),[]);assert.equal(chooseSpectator(race,a),null);
});
test('host sends final laps and race-ended to spectators before returning to lobby',async()=>{
 globalThis.location={search:''};const {Lobby}=await import('../js/online.js');
 const sent=[];let ended=0;const host=new Lobby({}, {change(){}});
 host.isHost=true;host.racing=true;host.going=true;host.setup={roundId:1};host.race={racers:[{owner:'host',laps:[20,21,22],finished:63}]};host.links.set('guest',{open:true,send:m=>sent.push(m)});
 host.finished();assert.deepEqual(sent.map(m=>m.type),['laps','race-ended','lobby']);assert.deepEqual(sent[0].laps,[20,21,22]);assert.equal(sent[0].finished,63);assert.equal(host.race,null);
 const guest=new Lobby({}, {ended(){ended++}});guest.setup={roundId:1};guest.racing=guest.going=true;guest.fromHost(sent[1]);
 assert.equal(ended,1);assert.equal(guest.going,false);
});
test('relaxed original stereo music is deterministic, bounded and loops without a jump',()=>{
 const a=makeMusic(MENU_MUSIC),b=makeMusic(MENU_MUSIC),c=makeMusic({root:45,scale:'dorian',bpm:102});
 assert.equal(a.samples.length,Math.round(60/84*4*8*a.rate));assert.equal(a.right.length,a.samples.length);
 assert.deepEqual(a.samples,b.samples);assert.notDeepEqual(a.samples,a.right);assert.notEqual(a.samples.length,c.samples.length);
 for(const channel of [a.samples,a.right,c.samples,c.right]){
   assert.ok(channel.every(x=>Number.isFinite(x)&&Math.abs(x)<=.681));
   assert.ok(Math.abs(channel[0]-channel.at(-1))<.08);
 }
});
globalThis.self??=globalThis;console.error=()=>{}; // GLTFLoader cannot decode the face textures outside a browser; only the shapes matter here
async function critter(id){
 const b=readFileSync(new URL('../models/drivers/'+id+'.glb',import.meta.url));
 const {scene}=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
 let mesh;scene.traverse(o=>{if(o.isSkinnedMesh&&!(mesh?.geometry.attributes.position.count>o.geometry.attributes.position.count))mesh=o;});
 return {model:scene,mesh};
}
function skinned({model,mesh}){
 model.updateMatrixWorld(true);mesh.skeleton.update();
 return Array.from({length:mesh.geometry.attributes.position.count},(_,i)=>mesh.getVertexPosition(i,new THREE.Vector3()));
}
// how much of vertex i follows the named bone
function weight({mesh},i,name){
 const {skinIndex,skinWeight}=mesh.geometry.attributes;let sum=0;
 for(let k=0;k<4;k++) if(mesh.skeleton.bones[skinIndex.getComponent(i,k)].name===name) sum+=skinWeight.getComponent(i,k);
 return sum;
}
const seat=new THREE.Vector3(0,.29,-.16), column=new THREE.Vector3(0,.669,.743).normalize();
function steering(turn=0){const w=new THREE.Group();w.position.set(0,.59,.26);w.quaternion.setFromAxisAngle(column,turn);return w;}

test('all rigged drivers sit exactly as modelled at rest and share their geometry',async()=>{
 for(const {id} of DRIVERS){
  const c=await critter(id), geometry=c.mesh.geometry, before=skinned(c);
  const pose=new DriverPose(c.model,steering(),seat);pose.update({});
  assert.equal(c.mesh.geometry,geometry,id);
  skinned(c).forEach((p,i)=>assert.ok(p.distanceTo(before[i])<.02,`${id} vertex ${i} moved ${p.distanceTo(before[i])}`));
  pose.dispose();
 }
});
test('all keep feet planted and firm grips however far they lean',async()=>{
 for(const {id} of DRIVERS) for(const side of [-1,1]){
  const c=await critter(id), before=skinned(c), wheel=steering(side*1.3);
  const pose=new DriverPose(c.model,wheel,seat);
  pose.update({roll:-side*1.1,pitch:.2,yaw:side*.3,slide:side*.17,knee:side},1/60);
  let grips=0,feet=0;
  skinned(c).forEach((p,i)=>{
   assert.ok(Number.isFinite(p.length()),id);
   if(weight(c,i,'hand_L')>.99||weight(c,i,'hand_R')>.99){
    const want=before[i].clone().add(seat).sub(wheel.position).applyQuaternion(wheel.quaternion).add(wheel.position).sub(seat);
    assert.ok(p.distanceTo(want)<.005,`${id} hand off by ${p.distanceTo(want)}`);grips++;
   } else if(weight(c,i,'foot_L')>.99||weight(c,i,'foot_R')>.99){
    assert.ok(p.distanceTo(before[i])<.005,`${id} foot off by ${p.distanceTo(before[i])}`);feet++;
   }
  });
  assert.ok(grips>10&&feet>10,`${id} ${grips} ${feet}`);pose.dispose();
 }
});
test('no trick dips the kart or its driver into the road, snaps, or outlasts its jump',async()=>{
 for(const {id} of DRIVERS) for(const name of Object.keys(TRICKS)) for(const steer of [-1,1]){
  const c=await critter(id), vehicle=new THREE.Group();
  for(const [n,x,z] of [['wheel_FL',.6,.7],['wheel_FR',-.6,.7],['wheel_RL',.6,-.7],['wheel_RR',-.6,-.7]]){
   const part=new THREE.Mesh(new THREE.CylinderGeometry(.27,.27,.2,12).rotateZ(Math.PI/2));part.name=n;part.position.set(x,.27,z);vehicle.add(part);
  }
  const body=new THREE.Mesh(new THREE.BoxGeometry(.9,.4,1.9).translate(0,.4,0));body.name='body';vehicle.add(body);
  const wheel=steering();wheel.name='steering_wheel';vehicle.add(wheel);
  const at=new THREE.Group();at.name='seat';at.position.copy(seat);vehicle.add(at);
  const v=new CarView(vehicle,c.model),car=new Car(), air=.7;
  car.grounded=false;car.airTime=.2;car.velocity.z=25;car.forwardSpeed=25;
  v.trick({air,steer});v.move.name=name;
  let previous=v.rig.quaternion.clone(), lowest=Infinity;
  for(let t=0;t<air;t+=1/60){
   v.update(car,1,1/60);v.root.updateMatrixWorld(true);
   for(const p of skinned(c)) lowest=Math.min(lowest,p.applyMatrix4(c.mesh.matrixWorld).y);
   lowest=Math.min(lowest,new THREE.Box3().setFromObject(body,true).min.y);
   assert.ok(v.rig.quaternion.angleTo(previous)<.6,`${name} jumps ${v.rig.quaternion.angleTo(previous)}`);previous.copy(v.rig.quaternion);
  }
  assert.equal(v.move,null,name+' ends before the landing');
  assert.ok(lowest>-.005,`${id} ${name} goes ${lowest} under`);
 }
});
test('tricks: directions, everybody\'s own, combos that pay, and never one that cannot be finished',()=>{
 for(const {id} of DRIVERS){const own=signatureOf(id);assert.ok(own&&TRICKS[own].name,id);assert.equal(pickTrick({air:.8,special:true,signature:own}),own);assert.equal(pickTrick({air:.8,signature:own}),own);}
 assert.equal(new Set(DRIVERS.map(d=>signatureOf(d.id))).size,DRIVERS.length);
 assert.equal(pickTrick({air:.8,front:1}),'frontflip');assert.equal(pickTrick({air:.8,front:-1}),'backflip');
 assert.equal(pickTrick({air:.8,steer:1}),'barrel');assert.equal(pickTrick({air:.8,steer:-1,front:-1}),'spin');
 for(let air=.05;air<1;air+=.05)for(const w of [{},{front:1},{steer:1},{special:true,signature:'saucer'}])assert.ok(TRICKS[pickTrick({...w,air})].air<=air);
 const fall=(h)=>({raycastDown:(x,y,z,r)=>y<=r+h&&y-r<=h?{y:h,normal:{x:0,y:1,z:0},surface:'road'}:null,pushOut:()=>null,pads:[]});
 const world=fall(0),c=new Car();c.position.y=3;c.velocity.set(0,8,30);c.grounded=false;c.airTime=.1;let landed=null,left=0;
 for(let i=0;i<120&&!landed;i++){const press=c.trickLeft<.05&&i%2===0;left=c.trickLeft;c.step({throttle:1,brake:0,steer:0,front:c.trick%2?-1:1,drift:press},1/60,world);landed=c.events.find(e=>e.type==='trickland');}
 assert.ok(landed.count>=2&&landed.multiplier>1&&landed.power>8,JSON.stringify(landed));assert.ok(left<.05);assert.ok(c.boostLeft>.8&&c.spinLeft===0);
 const plain=new Car();plain.position.y=3;plain.velocity.set(0,8,30);plain.grounded=false;for(let i=0;i<120&&!plain.grounded;i++)plain.step({throttle:1,brake:0,steer:0,drift:false},1/60,world);
 assert.equal(plain.boostLeft,0);assert.ok(plain.speed>29.5,'a landing keeps its speed');
});

test('hold drift through a jump to slide on touchdown, release to land normally', () => {
  const world = { pads: [], pushOut: () => null,
    raycastDown: (x,y,z,r) => y <= r ? { y:0, normal:{x:0,y:1,z:0}, surface:'road' } : null };
  for (const side of [-1, 1]) for (const hold of [true, false]) {
    const c = new Car();
    c.position.y = 3;
    c.velocity.set(0,8,30);
    c.grounded = false;
    c.airTime = .1;
    const events = [];
    for (let i = 0; i < 120 && !c.grounded; i++) {
      c.step({ throttle:1, brake:0, steer:side, drift:hold || i === 0 }, 1/60, world);
      events.push(...c.events.map(e => e.type));
      c.events.length = 0;
      if (!c.grounded) {
        assert.equal(c.drifting, 0);
        assert.equal(c.charge, 0);
      }
    }
    assert.ok(c.grounded && c.boostLeft > 0);
    assert.equal(c.drifting, hold ? side : 0);
    assert.equal(events.filter(e => e === 'driftentry').length, hold ? 1 : 0);
    assert.ok(events.includes('trickland') && !events.includes('hop'));
  }
});
