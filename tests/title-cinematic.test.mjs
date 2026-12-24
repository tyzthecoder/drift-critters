import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CarView } from '../js/car.js';
import { TitleCinematic, titleIdle, titleTail } from '../js/title-cinematic.js';

// Headless geometry test: decode the real GLB skeleton and geometry, substitute
// image dimensions only (no browser or GPU required). Rendering is tested separately.
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
  const data=new Uint8Array(await blob.arrayBuffer());
  const header=new DataView(data.buffer);
  return data[0]===82 ? {width:512,height:512,close(){}} : {width:header.getUint32(16),height:header.getUint32(20),close(){}};
};
const pen={drawImage(){},getImageData(){return {data:[155,125,90,255]}},save(){},restore(){},beginPath(){},ellipse(){},clip(){},moveTo(){},lineTo(){},quadraticCurveTo(){},closePath(){},fill(){},stroke(){}};
globalThis.document={createElement(){return {width:512,height:512,getContext(){return pen}}}};
async function model(name){
  const bytes=await fs.readFile(new URL('../models/'+name+'.glb',import.meta.url));
  return (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;
}
test('title timeline is bounded and respects reduced motion',()=>{
  for(let i=0;i<4000;i++){
    const p=titleIdle(i/100);
    for(const key of ['free','rev','ear','blink']) assert(p[key]>=0&&p[key]<=1);
    assert(Number.isFinite(p.scratch));
  }
  assert(titleIdle(4).free>.9);assert(titleIdle(8.9).rev>.9);
  assert(Object.values(titleIdle(4,true)).every(v=>v===0));
  assert.equal(titleTail(.5),-1);assert.equal(titleTail(1.5),1);
  assert(Math.abs(titleTail(1.09))<.001);assert(Math.abs(titleTail(2.27))<.001);
  assert.equal(titleTail(2.36),-1);
});
test('Starsky has a valid rig, stable arm lengths, visible head and bounded draws',async()=>{
  const view=new CarView(await model('vehicles/car'),await model('drivers/starsky'));
  const shot=new TitleCinematic(view);
  assert(view.pose.skeleton);assert.equal(shot.blinks.length,1);
  let draws=0;
  const renderer={shadowMap:{enabled:true},domElement:{width:1280,height:720},setRenderTarget(){},setScissorTest(){},render(scene,camera){draws++;scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);}};
  for(let i=0;i<1800;i++){
    shot.render(renderer,1/60,false,true,true);
    const bones=view.pose.bones;
    for(const bone of Object.values(bones)) assert(bone.position.toArray().every(Number.isFinite));
    for(const l of view.pose.limbs) if(l.arm) assert((l.root.position.distanceTo(l.mid.position)+l.mid.position.distanceTo(l.end.position))/(l.upper+l.lower)<1.015);
    for(const [parent,child] of [[bones.tail_1,bones.tail_2],[bones.tail_2,bones.tail_3]]) assert(Math.abs(parent.position.distanceTo(child.position)-parent.userData.rest.distanceTo(child.userData.rest))<1e-5);
    const head=bones.head.getWorldPosition(new THREE.Vector3()).project(shot.camera);
    assert(Math.abs(head.x)<.8&&Math.abs(head.y)<.8);
  }
  for(const [width,height] of [[780,390],[390,780],[2560,720]]){
    renderer.domElement={width,height};shot.render(renderer,0,false,false,true);
    const head=view.pose.bones.head.getWorldPosition(new THREE.Vector3()).project(shot.camera);
    assert(Math.abs(head.x)<.8&&Math.abs(head.y)<.8);
  }
  const before=draws;
  for(let i=0;i<600;i++) shot.render(renderer,1/60,false,false);
  assert(draws-before>=190&&draws-before<=201);
  assert.equal(shot.key.castShadow,false);assert.equal(shot.scene.environment,null);
});

test('distal Starsky tail stays above the original Cruiser through its idle cycle',async()=>{
  const view=new CarView(await model('vehicles/car'),await model('drivers/starsky'));
  const shot=new TitleCinematic(view);
  let mesh;view.driver.traverse(o=>{if(o.isSkinnedMesh)mesh=o});
  const bones=view.pose.bones, sk=mesh.skeleton.bones;
  const distal=[sk.indexOf(bones.tail_2),sk.indexOf(bones.tail_3)];
  const ids=mesh.geometry.attributes.skinIndex, weights=mesh.geometry.attributes.skinWeight;
  const tail=[];
  for(let i=0;i<ids.count;i++){let weight=0;for(let q=0;q<4;q++)if(distal.includes(ids.array[4*i+q]))weight+=weights.array[4*i+q];if(weight>.6)tail.push(i);}
  assert(tail.length>0);
  const solid=[view.chassis.getObjectByName('body'),...view.wheels.map(w=>w.part)];
  const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
  for(let t=0;t<13.6;t+=.17){
    shot.time=t;shot.animate(0,false);shot.scene.updateMatrixWorld(true);
    for(const i of tail){
      const v=mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
      ray.set(new THREE.Vector3(v.x,2,v.z),down);
      const hit=ray.intersectObjects(solid,false)[0];
      if(hit)assert(v.y>hit.point.y+.005,'tail vertex crossed the car surface');
    }
  }
});
