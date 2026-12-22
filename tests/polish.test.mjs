import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {CarView, Car} from '../js/car.js';
import {Particles} from '../js/effects.js';
import {RECIPES} from '../js/synth.js';
function view() {
 const vehicle=new THREE.Group();
 for(const [name,x,z] of [['wheel_FL',.5,.6],['wheel_FR',-.5,.6],['wheel_RL',.5,-.6],['wheel_RR',-.5,-.6]]) {
   const part=new THREE.Group();part.name=name;part.position.set(x,.25,z);vehicle.add(part);
 }
 const body=new THREE.Group();body.name='body';vehicle.add(body);
 const seat=new THREE.Group();seat.name='seat';seat.position.set(0,.3,-.16);vehicle.add(seat);
 return new CarView(vehicle,new THREE.Group());
}
test('driver remains planted with rigid chassis at speed',()=>{
 const v=view(),car=new Car();car.velocity.z=25;car.forwardSpeed=25;
 for(let i=0;i<180;i++) {
  v.update(car,1,1/60);
  assert.equal(v.driver.position.y,.3);
  assert.equal(v.chassis.scale.y,1);
 }
 assert.notEqual(v.wheels[0].part.rotation.x,0);
});
test('landing, steering and rough wheel movement settle without seat bob',()=>{
 const v=view(),c=new Car();c.velocity.z=20;c.forwardSpeed=20;c.steer=.8;c.sideLoad=.7;c.wheelTravel=[.14,0,0,-.1];v.land(15);
 v.update(c,1,.1);
 assert(Number.isFinite(v.chassis.position.y));assert(Math.abs(v.chassis.position.y)<=.075);assert(v.wheels[0].part.rotation.y>0);
 c.steer=0;c.sideLoad=0;c.wheelTravel=[0,0,0,0];
 for(let i=0;i<60;i++)v.update(c,1,.1);
 assert(Math.abs(v.chassis.position.y)<.001);assert(Math.abs(v.wheels[0].part.rotation.y)<.001);
});
test('expired particles stay hidden and wind samples are finite',()=>{
 const p=new Particles(),m=new THREE.Matrix4();p.spawn(new THREE.Vector3(),0,0,0,new THREE.Color('white'),1,.01,0);
 p.update(.02);p.bits.mesh.getMatrixAt(0,m);assert.equal(m.elements[0],0);p.update(.02);
 assert(RECIPES.wind().every(x=>Number.isFinite(x)&&Math.abs(x)<=1));
});

test('driver commits more dramatically to both steering directions and smoothly settles',()=>{
 const v=view(),c=new Car();c.velocity.z=25;c.forwardSpeed=25;c.steer=1;c.drifting=1;c.sideLoad=1;c.slip=-.45;
 for(let i=0;i<90;i++)v.update(c,1,1/60);
 assert.ok(v.driverRoll<-.39);assert.ok(v.driverYaw>.15);assert.ok(v.handTurn>1);
 c.steer=-1;c.drifting=-1;c.sideLoad=-1;c.slip=.45;
 let previous=v.driverRoll;
 for(let i=0;i<90;i++){v.update(c,1,1/60);assert.ok(Math.abs(v.driverRoll-previous)<.12);previous=v.driverRoll;}
 assert.ok(v.driverRoll>.39);assert.ok(v.driverYaw<-.15);assert.ok(v.handTurn<-1);
 c.steer=c.drifting=c.sideLoad=c.slip=0;
 for(let i=0;i<120;i++)v.update(c,1,1/60);
 assert.ok(Math.abs(v.driverRoll)<.001);assert.ok(Math.abs(v.handTurn)<.001);
 assert.equal(v.driver.position.y,.3);
});
