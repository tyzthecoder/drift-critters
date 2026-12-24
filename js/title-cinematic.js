import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Title-only set: reuses the original car and Starsky. No second renderer, physics,
// post-processing buffers, video download or new model assets.
const LOOK = { fov: 31, distance: 1.85, shadowSize: 1024, fps: 60, lowFps: 30 };
const smooth = (a,b,t) => { const x=THREE.MathUtils.clamp((t-a)/(b-a),0,1); return x*x*(3-2*x); };
const curve = (t,p,a,b,c,d) => smooth(a,b,t%p)*(1-smooth(c,d,t%p));

// Starsky holds his tail out to one side, then flicks it briskly across.
// One second of stillness, 180 ms to cross; the tip follows just behind.
export function titleTail(t) {
  const phase=Math.max(0,t)%2.36;
  if(phase<1.18) return -1+2*smooth(1,1.18,phase);
  return 1-2*smooth(2.18,2.36,phase);
}

export function titleIdle(t, reduced=false) {
  if (reduced) return { free:0, scratch:0, rev:0, blink:0, ear:0, breath:0, turn:0, tail:0 };
  const free=curve(t,13.6,2.5,3.2,5.2,6);
  const scratch=curve(t,13.6,3.2,3.55,4.9,5.2)*Math.sin(t*23);
  const rev=Math.max(curve(t,13.6,8.1,8.8,9.0,9.8),curve(t,13.6,10.1,10.4,10.5,11)*.47);
  const blink=Math.max(curve(t,4.9,1.15,1.23,1.28,1.4),curve(t,13.6,4.1,4.24,4.65,4.9));
  return {free,scratch,rev,blink,ear:curve(t,7.3,5.4,5.49,5.62,5.82),breath:Math.sin(t*1.9),turn:Math.sin(t*.49),tail:titleTail(t)};
}

// Blink frames are temporary derivatives of the existing face atlas, not edits to
// the GLB, the shared texture or its UVs. Starsky's eyes are painted, not bones.
function blinkFrames(map) {
  if (!map?.image || map.image.width!==512 || map.image.height!==512) return [];
  return [.55,1].map(shut=>{
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(map.image,0,0);
    for (const side of [-1,1]) {
      const x=128+side*.128*320, y=128-.022*320;
      const rgb=ctx.getImageData(Math.round(x),Math.round(y-28),1,1).data;
      const fur='rgb('+rgb[0]+','+rgb[1]+','+rgb[2]+')';
      ctx.save(); ctx.beginPath(); ctx.ellipse(x,y,25,22,0,0,Math.PI*2); ctx.clip();
      ctx.fillStyle=fur; ctx.beginPath();
      ctx.moveTo(x-28,y-24);ctx.lineTo(x+28,y-24);
      ctx.lineTo(x+28,y-14+34*shut);
      ctx.quadraticCurveTo(x,y-5+34*shut,x-28,y-14+34*shut); ctx.closePath();ctx.fill();
      if(shut===1){ ctx.strokeStyle='#493527';ctx.lineWidth=2.2;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-19,y+2);ctx.quadraticCurveTo(x,y+10,x+19,y+2);ctx.stroke(); }
      ctx.restore();
    }
    const texture=new THREE.CanvasTexture(canvas);
    texture.flipY=map.flipY;texture.colorSpace=map.colorSpace;texture.magFilter=map.magFilter;texture.minFilter=map.minFilter;texture.anisotropy=map.anisotropy;
    return texture;
  });
}

export class TitleCinematic {
  constructor(view) {
    this.view=view; this.time=0; this.lastDraw=-Infinity; this.nextDraw=0;
    this.asideGoal=this.aside=.2; // how far he sits from the middle, as part of the width: half of what a menu covers
    this.below=false; // the menu is under him instead of beside him: a phone held up
    this.scene=new THREE.Scene();
    this.scene.background=new THREE.Color('#b6a18a');
    this.scene.fog=new THREE.FogExp2('#b6a18a',.068);
    this.camera=new THREE.PerspectiveCamera(LOOK.fov,1,.05,35);
    const scene=this.scene, boxes=[];
    const box=(x,y,z,w,h,d,color,rot=0)=>{
      const shape=new THREE.BoxGeometry(w,h,d).rotateY(rot).translate(x,y,z), paint=new THREE.Color(color).toArray();
      shape.setAttribute('color',new THREE.BufferAttribute(new Float32Array(shape.attributes.position.count*3).map((_,i)=>paint[i%3]),3));
      boxes.push(shape);
    };
    box(0,-.09,0,24,.18,24,'#7c776e');
    // Quiet roadside workshop / timber frontage, deliberately behind the portrait.
    box(-2,1.6,-4.5,18,3.2,.2,'#a28a6c');
    box(-2,.18,-4.35,18,.22,.23,'#5c574b');
    for(let i=0;i<13;i++) box(-10+i*1.4,1.7,-4.32,.12,3.4,.16,'#6e6250');
    box(-2,3.3,-4.3,18,.22,.55,'#594e41');
    for(let i=0;i<3;i++) {
      const x=-3.6+i*1.2;
      box(x,1.75,-4.29,1.04,1.1,.06,'#566d6a');
      box(x,1.75,-4.23,.055,1.1,.035,'#66594b');
      box(x,1.75,-4.23,1.04,.055,.035,'#66594b');
      box(x,1.17,-4.24,1.16,.09,.14,'#6c5a48');
    }
    box(-5,.44,-2.8,1.5,.88,.8,'#8f795c',.1);
    box(-5,1,-2.8,1.55,.22,.85,'#604e3d',.1);
    box(3.8,.35,-3.6,.75,.7,.72,'#b48d57');
    const set=new THREE.Mesh(mergeGeometries(boxes),new THREE.MeshLambertMaterial({vertexColors:true})); // the whole street is one thing to draw
    set.receiveShadow=true;scene.add(set);
    scene.add(new THREE.HemisphereLight('#d8e7e5','#7c6859',1.55));
    this.key=new THREE.DirectionalLight('#ffe0ae',2.4);
    this.key.position.set(-3,5,4); this.key.target.position.set(0,.65,0);
    Object.assign(this.key.shadow.camera,{left:-2,right:2,top:2,bottom:-2,near:.2,far:12});
    this.key.shadow.mapSize.set(LOOK.shadowSize,LOOK.shadowSize);
    this.key.shadow.bias=-.0004;this.key.shadow.normalBias=.018;
    scene.add(this.key,this.key.target);
    const rim=new THREE.DirectionalLight('#f7b47d',1.15);rim.position.set(3,2,-3);scene.add(rim);
    const fill=new THREE.DirectionalLight('#dbeaff',.55);fill.position.set(4,2,3);scene.add(fill);
    scene.add(view.root);
    this.blinks=[];
    view.driver.traverse(o=>{
      if(!o.isSkinnedMesh || !o.material?.map) return;
      const original=o.material.map, frames=blinkFrames(original);
      if(!frames.length) return;
      // loadModel caches shared materials: clone before changing any map.
      o.material=o.material.clone();
      this.blinks.push({material:o.material,original,frames});
    });
    // Keep car texture and geometry, give paint a broad highlight under the key.
    view.chassis.traverse(o=>{
      if(!o.isMesh || o.isSkinnedMesh || !o.material?.map) return;
      const m=o.material;
      o.material=new THREE.MeshStandardMaterial({map:m.map,color:m.color,vertexColors:m.vertexColors,roughness:.58,metalness:.13,flatShading:m.flatShading});
    });
    this.focus=new THREE.Vector3(); this.target=new THREE.Vector3();
    this.initialSeat=view.driverSeat.clone();
  }

  animate(dt,reduced) {
    this.time+=dt; const t=this.time,a=titleIdle(t,reduced),v=this.view;
    // Wheels stay planted. Only the sprung chassis moves, by millimetres.
    v.chassis.position.y=reduced ? 0 : .006*Math.sin(t*12)+.009*a.rev*Math.sin(t*24);
    v.chassis.rotation.z=.007*a.rev*Math.sin(t*9);
    v.chassis.rotation.x=.014*a.rev;
    v.pose.update({lift:.005*a.breath,pitch:.012*a.breath,headRoll:-.12*a.free+.025*a.turn,
      headPitch:-.09*a.free+.025*a.breath,headYaw:.075*a.turn,
      hands:{L:[a.free,[.055,.015+.027*a.scratch,.238]]},time:reduced?0:t},dt);
    const ear=v.pose.bones.ear_L;
    if(ear) ear.rotateZ(.2*a.ear);
    // The rig's bones are flat rather than parented. Carry the distal joints
    // along the animated base to prevent the tail stretching or separating.
    const {tail_1,tail_2,tail_3}=v.pose.bones;
    if(tail_1 && tail_2 && tail_3){
      tail_1.rotateX(.64);tail_1.rotateY(.46*a.tail);
      v.pose.follow(tail_2,tail_1);tail_2.rotateX(.20);tail_2.rotateY(.36*(reduced?0:titleTail(t-.035)));
      v.pose.follow(tail_3,tail_2);tail_3.rotateX(.19);tail_3.rotateY(.24*(reduced?0:titleTail(t-.07)));
    }
    const frame=a.blink>.72?2:a.blink>.18?1:0;
    for(const b of this.blinks) b.material.map=frame?b.frames[frame-1]:b.original;
    return a;
  }

  // An inexpensive shared reflection map, generated only on a high graphics tier.
  // No screen-sized reflection or depth-of-field passes on any tier.
  reflections(renderer,high) {
    if(!high) { this.releaseReflections(); return; }
    if(this.envTarget || this.envFailed || !renderer.isWebGLRenderer) return;
    let pmrem,room;
    try {
      pmrem=new THREE.PMREMGenerator(renderer);
      room=new RoomEnvironment();
      this.envTarget=pmrem.fromScene(room,.045,.1,30,{size:128});
      this.scene.environment=this.envTarget.texture;
      this.scene.environmentIntensity=.5;
    } catch { this.envFailed=true; }
    finally { room?.dispose();pmrem?.dispose(); }
  }
  releaseReflections() {
    if(!this.envTarget)return;
    this.scene.environment=null;
    this.envTarget.dispose();this.envTarget=null;
  }

  // quick: a computer that can keep up with 60 pictures a second, evenly spaced on a screen that shows more
  render(renderer,dt,reduced,high,force=false,quick=high) {
    const a=this.animate(dt,reduced);
    const interval=1/(quick?LOOK.fps:LOOK.lowFps);
    if(!force && this.time+.002<this.nextDraw) return a;
    this.nextDraw=this.time-this.nextDraw>.2 ? this.time+interval : Math.max(this.time,this.nextDraw+interval);
    this.aside+=(this.asideGoal-this.aside)*(force || reduced ? 1 : 1-Math.exp(-7*Math.min(.1,this.time-Math.max(0,this.lastDraw))));
    this.lastDraw=this.time;
    this.key.castShadow=high && renderer.shadowMap.enabled;
    this.reflections(renderer,high);
    const eye=this.camera, w=renderer.domElement.width,h=renderer.domElement.height;
    const aspect=w/Math.max(1,h);
    const v=this.view;
    v.root.updateMatrixWorld(true);
    const head=v.pose.bones.head;
    if(head) head.getWorldPosition(this.focus);else this.focus.copy(this.initialSeat).add(new THREE.Vector3(0,.55,0));
    this.focus.y+=.13;
    eye.aspect=aspect;
    eye.fov=aspect<1.1?45:LOOK.fov;
    eye.position.copy(this.focus).add(new THREE.Vector3(1.16+.035*a.turn,.17,LOOK.distance));
    this.target.copy(this.focus);this.target.y-=aspect<1.1?.02:.015;
    eye.lookAt(this.target);
    eye.clearViewOffset();
    if(!this.below) eye.setViewOffset(w,h,-w*this.aside,0,w,h);
    else eye.setViewOffset(w,h,0,h*.2,w,h);
    eye.updateProjectionMatrix();
    renderer.setRenderTarget(null);renderer.setScissorTest(false);renderer.render(this.scene,eye);
    return a;
  }
}

export function titleEngine(sound,rev) {
  if (!sound.ctx || !sound.engine) return;
  const now=sound.ctx.currentTime;
  sound.engine.rate.setTargetAtTime(.58+rev*.9,now,.085);
  sound.engine.gain.setTargetAtTime(.035+rev*.055,now,.085);
}
