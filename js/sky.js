import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Air } from './air.js?v=20261229-worldwide';
import { NightSky } from './themes/night-sky.js?v=20261229-worldwide';
import { buildBackdrop } from './backdrop.js?v=20261229-worldwide';

const { smoothstep } = THREE.MathUtils;

// One stable directional shadow map: quality trades resolution for GPU cost.
export const SHADOWS = {
  high: { size: 2048, reach: 39 },
  low: { size: 1024, reach: 26 },
  off: { size: 1024, reach: 26 },
};
export function shadowQuality(value) {
  return Object.hasOwn(SHADOWS, value) ? value : 'high';
}
export function lightingProfile(look) {
  return {
    ambient: look.ambientPower * (look.night ? 0.57 : 0.39),
    sun: look.sunPower * (look.night ? 1.17 : 1.23),
    fill: look.night ? 0.50 : 0.91,
  };
}

// Cheap, soft ambient occlusion where a kart meets the ground, even with
// dynamic shadows off. Shared geometry, one small texture, no extra render pass.
const UP = new THREE.Vector3(0, 1, 0);
export class ContactShadows {
  constructor() {
    this.group = new THREE.Group();
    this.geometry = new THREE.PlaneGeometry(2.6, 3.9).rotateX(-Math.PI / 2);
    const size = 32, pixels = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const radius = Math.hypot((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1);
      const i = (y * size + x) * 4;
      pixels.set([255, 255, 255, Math.round(255 * (1 - smoothstep(radius, .15, .98)) ** 1.5)], i);
    }
    this.texture = new THREE.DataTexture(pixels, size, size);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    this.meshes = [];
    this.yaw = new THREE.Quaternion();
  }
  update(track, racers, camera, quality) {
    for (let i = 0; i < racers.length; i++) {
      const { car, view } = racers[i], p = view.root.position;
      if (!this.meshes[i]) {
        const mesh = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({
          map: this.texture, color: '#17232b', transparent: true, opacity: .36,
          depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        }));
        this.group.add(mesh);
        this.meshes.push(mesh);
      }
      const mesh = this.meshes[i];
      mesh.visible = false;
      if (car.carryLeft > 0 || p.distanceToSquared(camera.position) > 60 ** 2) continue;
      const hit = track.raycastDown(p.x, p.y + .35, p.z, 4.5);
      if (!hit || hit.y < track.water + .025) continue;
      const gap = Math.max(0, p.y - hit.y);
      if (gap > 3.5) continue;
      mesh.position.set(p.x, hit.y, p.z).addScaledVector(hit.normal, .055);
      mesh.quaternion.setFromUnitVectors(UP, hit.normal).multiply(this.yaw.setFromAxisAngle(UP, car.heading));
      mesh.scale.setScalar(1 + gap * .10);
      mesh.material.opacity = (quality === 'off' ? .6 : .40) * (1 - gap / 3.5);
      mesh.visible = true;
    }
    for (let i = racers.length; i < this.meshes.length; i++) this.meshes[i].visible = false;
  }
  dispose() {
    this.geometry.dispose(); this.texture.dispose();
    for (const mesh of this.meshes) mesh.material.dispose();
    this.group.clear();
  }
}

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
  constructor(look, lamps = [], quality = 'high') {
    this.group = new THREE.Group();
    this.far = new THREE.Group(); // moves along with the camera
    this.contacts = new ContactShadows();
    this.group.add(this.far, this.contacts.group);
    this.fog = new THREE.Fog(look.horizon, ...look.fog);

    const dome = new THREE.SphereGeometry(340, 48, 28);
    const horizon = new THREE.Color(look.horizon), top = new THREE.Color(look.skyTop), color = new THREE.Color();
    const at = dome.attributes.position, colors = [];
    // Warm/cool atmospheric scattering, baked into the dome instead of a full-screen effect.
    const sunward = new THREE.Vector3(...(look.night ? [-19,27,24] : [-23,29,-17])).normalize();
    const direction = new THREE.Vector3(), glow = new THREE.Color(look.sun);
    const zenith=top.clone().multiplyScalar(look.night?.72:.84);
    for (let i = 0; i < at.count; i++) {
      direction.fromBufferAttribute(at,i).normalize();
      color.copy(horizon).lerp(top,smoothstep(direction.y,0,.65)).lerp(zenith,smoothstep(direction.y,.55,1));
      const facing=Math.max(0,direction.dot(sunward));
      color.lerp(glow,Math.pow(facing,12)*(look.night?.12:.35));
      color.lerp(glow,Math.pow(facing,85)*(look.night?.10:.33));
      colors.push(color.r, color.g, color.b);
    }
    dome.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const paint = { fog: false, depthWrite: false };
    this.dome = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, ...paint }));
    this.far.add(this.dome);

    if (!look.night) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(10,32),new THREE.MeshBasicMaterial({color:look.sun,...paint}));
      disc.position.copy(sunward).multiplyScalar(308);disc.lookAt(0,0,0);
      this.far.add(disc);
    }
    if (look.painted) this.far.add((this.painted = new NightSky(look, this.dome)).group);
    if (look.backdrop) this.far.add(buildBackdrop(look));
    if (look.air) {
      this.air = new Air(look.air, this.airDot = softDot());
      this.group.add(this.air.mesh);
    }
    if (look.clouds) {
      const flat = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -2.2) p.setY(i, -2.2 - (p.getY(i) + 2.2) * -0.12); return g; }; // flat underneath, heaped up on top
      const puff = (x, y, z, size) => flat(new THREE.IcosahedronGeometry(size, 1).scale(1, 0.8, 0.8).translate(x, y, z));
      const shape = mergeGeometries([puff(-1, 1.5, 0, 9), puff(9, 0, 2, 7.2), puff(-11, -0.5, -1, 6.6), puff(4, 5, -1, 6.4), puff(17.5, -1.6, 0, 4.4), puff(-18.5, -1.8, 1, 3.8), puff(-6, 4, 2, 5)]);
      const clouds = this.clouds = new THREE.InstancedMesh(shape, new THREE.MeshLambertMaterial({ color: look.clouds, emissive: look.clouds, emissiveIntensity: 0.42, flatShading: true, fog: false }), 18);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * Math.PI * 2 + Math.sin(i * 7) * 0.2, reach = 215 + Math.sin(i * 3.1) * 40;
        dummy.position.set(Math.sin(a) * reach, 62 + Math.sin(i * 5.7) * 22, Math.cos(a) * reach);
        dummy.rotation.y = a + (i % 2) * Math.PI; // their long side to you
        dummy.scale.set(0.9 + 0.4*Math.sin(i*2.3),0.7+0.18*Math.cos(i*3.3),0.85+0.27*Math.sin(i*4.1));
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

    const profile = lightingProfile(look);
    this.ambient = new THREE.AmbientLight(new THREE.Color().setRGB(...look.ambient), profile.ambient);
    this.fill = new THREE.HemisphereLight(look.skyTop, look.grass[0], profile.fill);
    this.group.add(this.ambient, this.fill);
    this.base = { fog: this.fog.color.clone(), ...profile }; // weather restores this palette
    const sun = this.sun = new THREE.DirectionalLight(look.sun, profile.sun);
    this.sunOffset = new THREE.Vector3(...look.light ?? (look.night ? [-19, 27, 24] : [-23, 29, -17]));
    // the direction the shadow camera looks, for snapping it to its pixel grid
    this.sunTurn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(this.sunOffset, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
    this.toSun = new THREE.Quaternion();
    this.snap = new THREE.Vector3();
    this.setQuality(quality);
    this.group.add(sun, sun.target);

    if (look.night) {
      // the lamps are painted light, not real lights, which would be slow
      const dot = this.lampTexture = softDot(), add = { map: dot, color: '#ffce7a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
      const heads = new THREE.BufferGeometry().setFromPoints(lamps);
      this.group.add(new THREE.Points(heads, new THREE.PointsMaterial({ ...add, size: 5, opacity: 0.8 })));
      const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...add, opacity: 0.3 }), lamps.length);
      lamps.forEach((p, i) => pools.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y - 3.55, p.z)));
      this.group.add(pools);
      const beam = this.beam = new THREE.SpotLight('#ffe9b8', 260, 46, 0.55, 0.7, 1.6);
      this.group.add(beam, beam.target);
    }
  }

  setDetail(share) { if (this.air) this.air.mesh.visible = share > 0.5; }

  setQuality(value) {
    const quality = shadowQuality(value);
    if (quality === this.quality) return;
    this.quality = quality;
    const { size, reach } = SHADOWS[quality], { shadow } = this.sun;
    this.sun.castShadow = quality !== 'off';
    shadow.dispose();
    shadow.map = shadow.mapPass = null;
    shadow.mapSize.set(size, size);
    Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 96 });
    shadow.camera.updateProjectionMatrix();
    Object.assign(shadow, { radius: 2.5, bias: -0.00025, normalBias: 0.035, needsUpdate: true });
  }

  update(camera, view, time) {
    const p = view.root.position;
    this.far.position.copy(camera.position);
    this.air?.update(camera, time);
    this.painted?.update(time);
    if (this.clouds) this.clouds.rotation.y = time * 0.004;
    // move the shadow in whole shadow-map pixels, so its edges don't crawl and flicker as you drive
    const { reach, size } = SHADOWS[this.quality];
    const texel = reach * 2 / size;
    const snapped = this.snap.copy(p).applyQuaternion(this.toSun.copy(this.sunTurn).invert());
    snapped.x = Math.round(snapped.x / texel) * texel;
    snapped.y = Math.round(snapped.y / texel) * texel;
    snapped.applyQuaternion(this.sunTurn);
    this.sun.target.position.copy(snapped);
    this.sun.position.copy(snapped).add(this.sunOffset);
    if (this.beam) {
      this.beam.position.set(0, 1.1, 0.9).applyMatrix4(view.root.matrixWorld);
      this.beam.target.position.set(0, -0.6, 14).applyMatrix4(view.root.matrixWorld);
    }
  }

  dispose() {
    this.contacts.dispose();
    this.painted?.dispose();
    this.contacts.group.removeFromParent();
    this.lampTexture?.dispose();
    this.airDot?.dispose();
    this.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); o.dispose?.(); });
  }
}
