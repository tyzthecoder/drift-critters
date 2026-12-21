import * as THREE from 'three';

const smooth = (a,b,x) => { const t = THREE.MathUtils.clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };

// The original models are watertight, unrigged meshes. Blend the forearm
// vertices toward the rotating wheel and keep the torso, legs and head intact.
// Each view owns its mesh copy so multiple instances never animate each other.
export class DriverPose {
  constructor(model, wheel, seat) {
    this.wheel = wheel;
    this.seat = seat;
    this.armMeshes = [];
    this.inverse = new THREE.Quaternion();
    this.hands = [-1,1].map(side => ({
      rest: new THREE.Vector3(side*.165,.315,.33),
      delta: new THREE.Vector3(),
    }));
    if (!wheel) return;
    model.traverse(mesh => {
      if (!mesh.isMesh || mesh.name !== 'body') return;
      const base = mesh.geometry.attributes.position;
      if (!base) return;
      const vertices = [];
      for (let i=0;i<base.count;i++) {
        const x=base.getX(i), y=base.getY(i), z=base.getZ(i);
        // Arm extends forward of the body, above the knees, below the head.
        const weight=smooth(.075,.25,z)*smooth(.085,.15,Math.abs(x))*
          smooth(.15,.235,y)*(1-smooth(.37,.43,y));
        if (weight>.001) vertices.push({i,x,y,z,weight,hand:x<0?0:1});
      }
      if (!vertices.length) return;
      mesh.geometry=mesh.geometry.clone();
      mesh.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled=false;
      this.armMeshes.push({geometry:mesh.geometry,vertices});
    });
  }
  update(bodyQuaternion) {
    if (!this.armMeshes.length) return;
    this.inverse.copy(bodyQuaternion).invert();
    for (const {rest,delta} of this.hands) {
      // Preserve the original grip offset from the wheel and cancel the
      // torso lean at the wrist, letting the shoulder and elbow flex.
      delta.copy(rest).add(this.seat).sub(this.wheel.position)
        .applyQuaternion(this.wheel.quaternion).add(this.wheel.position)
        .sub(this.seat).applyQuaternion(this.inverse).sub(rest);
    }
    for (const {geometry,vertices} of this.armMeshes) {
      const a=geometry.attributes.position;
      for (const {i,x,y,z,weight,hand} of vertices) {
        const d=this.hands[hand].delta;
        a.setXYZ(i,x+d.x*weight,y+d.y*weight,z+d.z*weight);
      }
      a.needsUpdate=true;
      // All driver materials are flat-shaded; face normals are derived in the shader.
    }
  }
  dispose() { for (const {geometry} of this.armMeshes) geometry.dispose(); this.armMeshes.length=0; }
}
