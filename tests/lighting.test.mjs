import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Sky, ContactShadows, lightingProfile, shadowQuality } from '../js/sky.js';
import { TRACKS } from '../js/tracks.js';
const pen = { createRadialGradient: () => ({addColorStop(){}}), fillRect(){} };
globalThis.document ??= {createElement:()=>({getContext:()=>pen})};
test('all track palettes have balanced finite lighting and configurable stable shadows',()=>{
  for(const track of TRACKS){
    const profile=lightingProfile(track.look);
    assert(profile.ambient>0 && profile.ambient<track.look.ambientPower);
    assert(profile.sun>0 && profile.fill>0);
    const sky=new Sky(track.look,[],'high');
    assert.equal(sky.sun.shadow.mapSize.x,2048);
    sky.setQuality('low'); assert.equal(sky.sun.shadow.mapSize.x,1024);
    sky.setQuality('off'); assert.equal(sky.sun.castShadow,false);
    sky.setQuality('invalid'); assert.equal(sky.sun.castShadow,true);
    assert.equal(shadowQuality(undefined),'high');
    sky.update({position:new THREE.Vector3()}, {root:new THREE.Object3D()},1);
    assert(Number.isFinite(sky.sun.position.x));
    sky.dispose();
  }
});
test('contact shadows follow banks and fade when airborne, hide underwater or during rescue',()=>{
  const contacts=new ContactShadows(), root=new THREE.Object3D(), car={heading:0,carryLeft:0};
  let normal=new THREE.Vector3(.25,1,.2).normalize();
  const camera={position:new THREE.Vector3(0,5,-8)}, track={water:-Infinity,raycastDown:()=>({normal,y:0})};
  const racers=[{view:{root},car}];
  contacts.update(track,racers,camera,'high');
  const mesh=contacts.meshes[0]; assert(mesh.visible);
  assert(new THREE.Vector3(0,1,0).applyQuaternion(mesh.quaternion).distanceTo(normal)<1e-6);
  const opacity=mesh.material.opacity;
  root.position.y=2; contacts.update(track,racers,camera,'high');
  assert(mesh.visible && mesh.material.opacity<opacity);
  root.position.y=5; contacts.update(track,racers,camera,'high'); assert(!mesh.visible);
  root.position.y=0; track.water=1; contacts.update(track,racers,camera,'off'); assert(!mesh.visible);
  track.water=-Infinity; car.carryLeft=1; contacts.update(track,racers,camera,'off'); assert(!mesh.visible);
  car.carryLeft=0; contacts.update(track,racers,camera,'off'); assert(mesh.visible && mesh.material.opacity>opacity);
  contacts.update(track,[],camera,'off'); assert(!mesh.visible);
  contacts.dispose();
});
test('day and night sky gradient is finite and uses the same single directional shadow caster',()=>{
  for(const track of TRACKS){
    const sky=new Sky(track.look,[],'high');
    const colors=sky.dome.geometry.attributes.color.array;
    assert(colors.every(Number.isFinite));
    assert(colors.some((v,i)=>i>3&&v!==colors[i%3]));
    let casters=0;sky.group.traverse(o=>{if(o.isLight&&o.castShadow)casters++;});
    assert.equal(casters,1);
    if(!track.look.night)assert(sky.far.children.some(o=>o.geometry?.type==='CircleGeometry'));
    sky.dispose();
  }
});
