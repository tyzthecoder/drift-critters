import * as THREE from 'three';

const smooth = (a,b,x) => { const t = THREE.MathUtils.clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };

// Original fused low-poly meshes, deformed locally like a two-zone rig:
// feet/hips stay in the seat, shoulders follow the body, wrists follow the
// steering wheel. Every view owns its geometry, including multiplayer bots.
export class DriverPose {
  constructor(model, wheel, seat) {
    this.wheel = wheel;
    this.seat = seat;
    this.armMeshes = [];
    this.inverse = new THREE.Quaternion();
    this.point = new THREE.Vector3();
    this.target = new THREE.Vector3();
    if (!wheel) return;
    model.traverse(mesh => {
      if (!mesh.isMesh || mesh.name !== 'body') return;
      const base = mesh.geometry.attributes.position;
      if (!base) return;
      const vertices = [];
      for (let i=0;i<base.count;i++) {
        const x=base.getX(i), y=base.getY(i), z=base.getZ(i);
        const grip=smooth(.085,.24,z)*smooth(.065,.137,Math.abs(x))*
          smooth(.165,.235,y)*(1-smooth(.37,.43,y));
        // Counter the group's rotation at the hips and feet; let upper
        // legs and the waist flex into the more pronounced body lean.
        const planted=1-smooth(.105,.245,y);
        if (grip>.001 || planted>.001) vertices.push({i,x,y,z,grip,planted});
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
    const {point,target}=this;
    for (const {geometry,vertices} of this.armMeshes) {
      const a=geometry.attributes.position;
      for (const {i,x,y,z,grip,planted} of vertices) {
        point.set(x,y,z);
        if (planted>.001) {
          target.copy(point).applyQuaternion(this.inverse);
          point.lerp(target,planted);
        }
        if (grip>.001) {
          // Rotate the actual paw vertices around the wheel, not simply
          // their centre. This keeps the grip shape coherent at extreme angles.
          target.set(x,y,z).add(this.seat).sub(this.wheel.position)
            .applyQuaternion(this.wheel.quaternion).add(this.wheel.position)
            .sub(this.seat).applyQuaternion(this.inverse);
          point.lerp(target,grip);
        }
        a.setXYZ(i,point.x,point.y,point.z);
      }
      a.needsUpdate=true;
      // All driver materials are flat-shaded; face normals are derived in the shader.
    }
  }
  dispose() { for (const {geometry} of this.armMeshes) geometry.dispose(); this.armMeshes.length=0; }
}
