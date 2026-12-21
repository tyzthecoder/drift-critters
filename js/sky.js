import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { smoothstep } = THREE.MathUtils;

function softDot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const pen = canvas.getContext('2d'), glow = pen.createRadialGradient(16, 16, 1, 16, 16, 16);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.35, '#ffffff66');
  glow.addColorStop(1, '#ffffff00');
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

// Everything that sets the mood of a track: sky, fog, clouds or stars, sun or moon, glowing lamps.
export class Sky {
  constructor(look, lamps = []) {
    this.group = new THREE.Group();
    this.far = new THREE.Group(); // moves along with the camera
    this.group.add(this.far);
    this.fog = new THREE.Fog(look.horizon, ...look.fog);

    const dome = new THREE.SphereGeometry(340, 20, 18);
    const horizon = new THREE.Color(look.horizon), top = new THREE.Color(look.skyTop), color = new THREE.Color();
    const at = dome.attributes.position, colors = [];
    for (let i = 0; i < at.count; i++) {
      color.copy(horizon).lerp(top, smoothstep(at.getY(i) / 340, 0.02, 0.6));
      colors.push(color.r, color.g, color.b);
    }
    dome.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const paint = { fog: false, depthWrite: false };
    this.dome = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, ...paint }));
    this.far.add(this.dome);

    if (look.clouds) {
      const puff = (x, y, z, size) => new THREE.IcosahedronGeometry(size, 1).scale(1, 0.55, 1).translate(x, y, z);
      const shape = mergeGeometries([puff(0, 0, 0, 13), puff(13, -1.5, 2, 9), puff(-13, -2, -1, 8), puff(4, 4, 1, 8)]);
      const clouds = this.clouds = new THREE.InstancedMesh(shape, new THREE.MeshLambertMaterial({ color: look.clouds, emissive: look.clouds, emissiveIntensity: 0.35, flatShading: true, fog: false }), 14);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2 + Math.sin(i * 7) * 0.2, reach = 215 + Math.sin(i * 3.1) * 40;
        dummy.position.set(Math.sin(a) * reach, 62 + Math.sin(i * 5.7) * 22, Math.cos(a) * reach);
        dummy.rotation.y = a + Math.PI / 2;
        dummy.scale.setScalar(0.8 + 0.35 * Math.sin(i * 2.3));
        dummy.updateMatrix();
        clouds.setMatrixAt(i, dummy.matrix);
      }
      this.far.add(clouds);
    }
    if (look.stars) {
      const spots = [];
      for (let i = 0; i < 260; i++) {
        const a = i * 0.5698403 * Math.PI * 2, y = 0.12 + 0.85 * ((i * 0.7548777) % 1), flat = Math.sqrt(1 - y * y);
        spots.push(Math.sin(a) * flat * 320, y * 320, Math.cos(a) * flat * 320);
      }
      const stars = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
      this.far.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: '#e8e4ff', size: 1.6, sizeAttenuation: false, ...paint })));
      const moon = new THREE.Mesh(new THREE.CircleGeometry(24, 12), new THREE.MeshBasicMaterial({ color: '#f3eccf', ...paint }));
      moon.position.set(-120, 130, 250);
      moon.lookAt(0, 0, 0);
      this.far.add(moon);
    }

    this.ambient = new THREE.AmbientLight(new THREE.Color().setRGB(...look.ambient), look.ambientPower);
    this.group.add(this.ambient);
    this.base = { fog: this.fog.color.clone(), ambient: look.ambientPower, sun: look.sunPower }; // for weather to change and restore
    const sun = this.sun = new THREE.DirectionalLight(look.sun, look.sunPower);
    this.sunOffset = new THREE.Vector3(...(look.night ? [-12, 24, 18] : [-14, 26, -12]));
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, far: 70 });
    sun.shadow.normalBias = 0.05;
    this.group.add(sun, sun.target);

    if (look.night) {
      // the lamps are painted light, not real lights, which would be slow
      const dot = softDot(), add = { map: dot, color: '#ffce7a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
      const heads = new THREE.BufferGeometry().setFromPoints(lamps);
      this.group.add(new THREE.Points(heads, new THREE.PointsMaterial({ ...add, size: 5, opacity: 0.8 })));
      const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...add, opacity: 0.3 }), lamps.length);
      lamps.forEach((p, i) => pools.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y - 3.55, p.z)));
      this.group.add(pools);
      const beam = this.beam = new THREE.SpotLight('#ffe9b8', 260, 46, 0.55, 0.7, 1.6);
      this.group.add(beam, beam.target);
    }
  }

  update(camera, view, time) {
    const p = view.root.position;
    this.far.position.copy(camera.position);
    if (this.clouds) this.clouds.rotation.y = time * 0.004;
    this.sun.target.position.copy(p);
    this.sun.position.copy(p).add(this.sunOffset);
    if (this.beam) {
      this.beam.position.set(0, 1.1, 0.9).applyMatrix4(view.root.matrixWorld);
      this.beam.target.position.set(0, -0.6, 14).applyMatrix4(view.root.matrixWorld);
    }
  }

  dispose() {
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); o.dispose?.(); });
  }
}
