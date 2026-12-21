import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { makeMusic, MENU_MUSIC } from '../js/music.js';
import { DRIVERS, VEHICLES } from '../js/roster.js';
import { lineUp, spectatorCandidates, chooseSpectator, canReturnToLobby } from '../js/spectate.js';
import { DriverPose } from '../js/driver-pose.js';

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
test('host sends final cars and race-ended to spectators before returning to lobby',async()=>{
 globalThis.location={search:''};const {Lobby}=await import('../js/online.js');
 const sent=[];let ended=0;const host=new Lobby({}, {change(){}});
 host.isHost=true;host.racing=true;host.going=true;host.race={racers:[]};host.links.set('guest',{open:true,send:m=>sent.push(m)});
 host.finished();assert.deepEqual(sent.map(m=>m.type),['cars','race-ended','lobby']);assert.equal(host.race,null);
 const guest=new Lobby({}, {ended(){ended++}});guest.racing=guest.going=true;guest.fromHost(sent[1]);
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
function bodyFromGLB(id){
 const b=readFileSync(new URL('../models/drivers/'+id+'.glb',import.meta.url));
 const n=b.readUInt32LE(12);const gltf=JSON.parse(b.subarray(20,20+n));const node=gltf.nodes.find(x=>x.name==='body');
 const accessor=gltf.accessors[gltf.meshes[node.mesh].primitives[0].attributes.POSITION], v=gltf.bufferViews[accessor.bufferView];
 const offset=20+n+8+v.byteOffset+(accessor.byteOffset??0), points=new Float32Array(accessor.count*3);
 for(let i=0;i<points.length;i++) points[i]=b.readFloatLE(offset+i*4);
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(points,3));
 const mesh=new THREE.Mesh(geo);mesh.name='body'; const model=new THREE.Group();model.add(mesh);return {model,mesh,geo,points};
}
test('all eight real driver meshes flex their forearms independently of the original geometry',()=>{
 for(const {id} of DRIVERS){
  const {model,mesh,geo,points}=bodyFromGLB(id), seat=new THREE.Vector3(0,.29,-.16);
  const wheel=new THREE.Group();wheel.position.set(0,.59,.26);
  const pose=new DriverPose(model,wheel,seat);assert.ok(pose.armMeshes[0].vertices.length>25,id);
  assert.notEqual(mesh.geometry,geo);const q=new THREE.Quaternion();
  wheel.quaternion.setFromAxisAngle(new THREE.Vector3(0,.669,.743),.8);q.setFromAxisAngle(new THREE.Vector3(0,0,1),.2);
  pose.update(q);
  const a=mesh.geometry.attributes.position.array;assert.ok(a.some((x,i)=>Math.abs(x-points[i])>.01),id);
  for(let i=0;i<points.length/3;i++) if(points[i*3+1]>.45) assert.equal(a[i*3+1],points[i*3+1],id);
  wheel.quaternion.identity();q.identity();pose.update(q);
  assert.ok(a.every((x,i)=>Math.abs(x-points[i])<1e-6),id);pose.dispose();
 }
});

test('all eight meshes keep feet planted and firm grips on extreme turns',()=>{
 const axis=new THREE.Vector3(0,.669,.743).normalize(), roll=new THREE.Quaternion().setFromEuler(new THREE.Euler(.18,.22,-.48));
 const p=new THREE.Vector3(), actual=new THREE.Vector3(), expected=new THREE.Vector3();
 for(const {id} of DRIVERS){
  const {model,mesh}=bodyFromGLB(id), seat=new THREE.Vector3(0,.29,-.16);
  const wheel=new THREE.Group();wheel.position.set(0,.59,.26);wheel.quaternion.setFromAxisAngle(axis,1.3);
  const pose=new DriverPose(model,wheel,seat);pose.update(roll);
  const v=mesh.geometry.attributes.position;
  let grips=0, feet=0;
  for(const {i,x,y,z,grip,planted} of pose.armMeshes[0].vertices){
   p.set(x,y,z);actual.set(v.getX(i),v.getY(i),v.getZ(i)).applyQuaternion(roll);
   assert.ok(Number.isFinite(actual.length()),id);
   if(grip>.995){
    expected.copy(p).add(seat).sub(wheel.position).applyQuaternion(wheel.quaternion).add(wheel.position).sub(seat);
    assert.ok(actual.distanceTo(expected)<.005,id);grips++;
   } else if(planted>.995&&grip<.001){
    assert.ok(actual.distanceTo(p)<.005,id);feet++;
   }
  }
  assert.ok(grips>0&&feet>0,id);pose.dispose();
 }
});
