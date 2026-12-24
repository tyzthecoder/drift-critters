import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder, COLORED, onMap } from '../builder.js?v=20261228-clubhouse';

// Aviator Danger: a road floating above a sea of clouds, a giant hot air balloon, push panels,
// and a thunderstorm underneath the clouds.
export const SKY = {
  cloudHeight: 1,     // the top of the cloud sea, in metres
  clearWidth: 14,     // metres either side of the road kept free of big clouds where it dives through
  clearHeight: 10,    // ...for road this close in height to the clouds
  fadeFrom: 6,        // clouds closer to the camera than this are invisible...
  fadeTo: 30,         // ...and fully solid from this far away
  stormBelow: -3,     // below this the storm is at full strength
  pushPower: 12,      // m/s² that the outside panels on the safe path shove you sideways
  rain: 900,          // raindrops around the camera in the storm
  flashEvery: [2, 6], // seconds between lightning flashes
};

const v = (x, y, z) => new THREE.Vector3(x, y, z);

// clouds fade away as the camera gets close, instead of filling the whole screen with white
function fadeNear(material, opacity = 1) {
  material.transparent = true;
  material.depthWrite = false;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fadeFrom = { value: SKY.fadeFrom };
    shader.uniforms.fadeTo = { value: SKY.fadeTo };
    shader.uniforms.most = { value: opacity };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCloudDistance;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCloudDistance = -mvPosition.z;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCloudDistance;\nuniform float fadeFrom, fadeTo, most;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= most * smoothstep(fadeFrom, fadeTo, vCloudDistance);');
  };
  return material;
}
const { smoothstep, lerp } = THREE.MathUtils;

export function buildSky(track) {
  const { main, look, random, plan } = track;
  const build = new Builder();
  const { x0, z0, nx, nz, size } = track.ground;

  // ---- the cloud sea: big flat puffs, a few drifting
  const puff = (x, y, z, r) => new THREE.IcosahedronGeometry(r, 1).scale(1, 0.45, 1).translate(x, y, z);
  const shape = mergeGeometries([puff(0, 0, 0, 9), puff(8, -1, 3, 7), puff(-8, -1.5, -2, 7), puff(2, 1.5, -5, 6), puff(-3, 1, 6, 6)]);
  const count = 150;
  const clouds = new THREE.InstancedMesh(shape, fadeNear(new THREE.MeshLambertMaterial({ color: look.clouds, emissive: look.clouds, emissiveIntensity: 0.25, flatShading: true })), count);
  const dummy = new THREE.Object3D();
  const spread = 220;
  // no cloud right on the road where it dives through the cloud sea: you can always see where you're going
  const roadSamples = track.ribbons.flatMap((r) => r.samples);
  const inTheWay = (x, z, y, reach) => roadSamples.some((p) => Math.abs(p.y - y) < SKY.clearHeight && (p.x - x) ** 2 + (p.z - z) ** 2 < reach * reach);
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 20; tries++) {
    const x = x0 + nx * size / 2 + (random() - 0.5) * (nx * size + spread), z = z0 + nz * size / 2 + (random() - 0.5) * (nz * size + spread);
    const y = SKY.cloudHeight - 4 + random() * 4, big = 1 + random() * 1.3;
    if (inTheWay(x, z, y, SKY.clearWidth + 16 * big)) continue;
    dummy.position.set(x, y, z);
    dummy.rotation.y = random() * 6.3;
    dummy.scale.setScalar(big);
    dummy.updateMatrix();
    clouds.setMatrixAt(placed++, dummy.matrix);
  }
  clouds.count = placed;
  track.group.add(clouds);
  // thin wisps right where the road passes through, so it still feels like diving into the clouds
  const wispShape = puff(0, 0, 0, 5);
  const wisps = new THREE.InstancedMesh(wispShape, fadeNear(new THREE.MeshLambertMaterial({ color: look.clouds, emissive: look.clouds, emissiveIntensity: 0.35, flatShading: true }), 0.55), 40);
  let w = 0;
  for (const p of roadSamples) {
    if (w >= 40 || Math.abs(p.y - SKY.cloudHeight) > 4 || random() < 0.6) continue;
    const side = random() < 0.5 ? -1 : 1, out = 9 + random() * 8;
    dummy.position.set(p.x + p.lx * side * out, SKY.cloudHeight - 1 + random() * 2, p.z + p.lz * side * out);
    dummy.rotation.y = random() * 6.3;
    dummy.scale.setScalar(0.8 + random() * 0.8);
    dummy.updateMatrix();
    wisps.setMatrixAt(w++, dummy.matrix);
  }
  wisps.count = w;
  track.group.add(wisps);
  // dark storm clouds hanging under the sea, lit from inside by the lightning
  const stormClouds = new THREE.InstancedMesh(shape, fadeNear(new THREE.MeshLambertMaterial({ color: look.stormClouds, flatShading: true })), 60);
  let stormy = 0;
  for (let tries = 0; stormy < 60 && tries < 1200; tries++) {
    const x = x0 + nx * size / 2 + (random() - 0.5) * (nx * size + 80), z = z0 + nz * size / 2 + (random() - 0.5) * (nz * size + 80);
    const y = SKY.cloudHeight - 12 - random() * 6, big = 1.5 + random();
    if (inTheWay(x, z, y, SKY.clearWidth + 16 * big)) continue;
    dummy.position.set(x, y, z);
    dummy.rotation.y = random() * 6.3;
    dummy.scale.set(big, 1 + random(), big);
    dummy.updateMatrix();
    stormClouds.setMatrixAt(stormy++, dummy.matrix);
  }
  stormClouds.count = stormy;
  track.group.add(stormClouds);
  // the sea of storm far below, so the storm has a floor to look at
  const floor = new THREE.Mesh(new THREE.CircleGeometry(600, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: look.stormFloor }));
  floor.position.set(x0 + nx * size / 2, -60, z0 + nz * size / 2);
  track.group.add(floor);

  // ---- the giant hot air balloon over turn 1, with its ropes reaching down both sides of the road
  for (const spec of plan.balloons ?? []) {
    const s = track.along(spec), mid = main.point(s), top = mid.y + 34;
    const stripes = look.balloon;
    for (let k = 0; k < 16; k++) { // envelope: a fat teardrop in coloured gores
      for (let r = 0; r < 7; r++) {
        const a0 = k / 16 * Math.PI * 2, a1 = (k + 1) / 16 * Math.PI * 2, t0 = r / 7, t1 = (r + 1) / 7;
        const radius = (t) => Math.sin(Math.PI * (0.12 + t * 0.88)) * 14 * (t < 0.3 ? 0.55 + t * 1.5 : 1);
        const height = (t) => top - 12 + t * 26;
        const p = (a, t) => v(mid.x + Math.sin(a) * radius(t), height(t), mid.z + Math.cos(a) * radius(t));
        build.quad(p(a0, t0), p(a1, t0), p(a1, t1), p(a0, t1), stripes[k % stripes.length], v(Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)));
      }
    }
    // basket hangs high above the road, ropes ("load tapes") run down to both edges
    const basket = top - 17;
    const ring = [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]];
    build.box(ring.map(([x, z]) => v(mid.x + x, basket - 2.4, mid.z + z)), ring.map(([x, z]) => v(mid.x + x, basket, mid.z + z)), look.basket[0]);
    build.box(ring.map(([x, z]) => v(mid.x + x * 1.1, basket - 0.4, mid.z + z * 1.1)), ring.map(([x, z]) => v(mid.x + x * 1.1, basket, mid.z + z * 1.1)), look.basket[1]);
    for (const along of [-14, -7, 0, 7, 14]) {
      for (const side of [-1, 1]) {
        const foot = main.point(s + along, side * (main.edge + 0.4)), from = v(mid.x + side * 1.4, top - 12, mid.z);
        const dir = foot.clone().sub(from), len = dir.length(), across = v(dir.z, 0, -dir.x).normalize().multiplyScalar(0.12);
        build.quad(from.clone().sub(across), from.clone().add(across), foot.clone().add(across), foot.clone().sub(across), look.rope, across.clone().cross(dir));
        build.quad(from.clone().add(across), from.clone().sub(across), foot.clone().sub(across), foot.clone().add(across), look.rope, dir.clone().cross(across));
        const peg = [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]];
        build.box(peg.map(([x, z]) => v(foot.x + x, foot.y - 0.3, foot.z + z)), peg.map(([x, z]) => v(foot.x + x, foot.y + 0.7, foot.z + z)), look.basket[0]);
        track.addPost(foot.x, foot.z, 0.35, foot.y + 6, foot.y - 2);
        void len;
      }
    }
  }

  // ---- push panels along the outside of the safe path: they shove you towards the edge
  const pushers = [];
  const cut = track.shortcut;
  for (const { from, to, side } of plan.pushers ?? []) {
    const s0 = from * cut.length, s1 = to * cut.length;
    for (let s = s0; s < s1; s += cut.step) {
      const k = Math.floor(s / cut.step), color = look.push[k % 2];
      const a = cut.point(s, side * cut.half * 0.45, 0.03), b = cut.point(s, side * cut.half, 0.03);
      const c = cut.point(s + cut.step, side * cut.half, 0.03), d = cut.point(s + cut.step, side * cut.half * 0.45, 0.03);
      build.quad(a, b, c, d, color);
      if (k % 2 === 0) { // a chevron pointing outwards
        const m0 = cut.point(s + 0.2, side * cut.half * 0.6, 0.05), m1 = cut.point(s + cut.step / 2, side * cut.half * 0.85, 0.05), m2 = cut.point(s + cut.step - 0.2, side * cut.half * 0.6, 0.05);
        build.tri(m0, m1, m2, look.push[2]);
      }
    }
    pushers.push({ s0, s1, side });
    (track.pushers ??= []).push({ s0, s1, side }); // bots read these to keep away
  }
  if (pushers.length) {
    track.forces.push((car, dt) => {
      if (!car.grounded) return;
      for (let i = 0; i < cut.segments; i++) {
        if (!cut.inside(i, car.position.x, car.position.z)) continue;
        const s = (i + cut.hit.u) * cut.step, d = cut.hit.d, here = cut.samples[i];
        if (Math.abs(car.position.y - here.y) > 2) continue;
        for (const p of pushers) {
          if (s < p.s0 || s > p.s1 || d * p.side < cut.half * 0.45 || d * p.side > cut.half + 0.5) continue;
          car.velocity.x += here.lx * p.side * SKY.pushPower * dt;
          car.velocity.z += here.lz * p.side * SKY.pushPower * dt;
        }
        return;
      }
    });
  }

  const mesh = build.mesh(COLORED);
  mesh.castShadow = true;
  track.group.add(mesh);

  // ---- the storm: darker sky and fog, rain around the camera, lightning
  const drops = new Float32Array(SKY.rain * 6);
  const rainGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(drops, 3));
  const rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: '#b9c6e6', transparent: true, opacity: 0, fog: false }));
  rain.frustumCulled = false;
  track.group.add(rain);
  const seeds = Array.from({ length: SKY.rain }, () => [random() * 60 - 30, random() * 30, random() * 60 - 30, 0.6 + random() * 0.4]);
  // from above, in the sunshine, the storm is a soft shadow under the clouds; dive into it and it turns dark
  const haze = new THREE.Color(look.clouds).lerp(new THREE.Color(look.horizon), 0.45), hazyFloor = new THREE.Color(look.horizon).lerp(new THREE.Color('#8f86b4'), 0.25), stormGrey = new THREE.Color(look.stormClouds), floorGrey = new THREE.Color(look.stormFloor);
  const dark = new THREE.Color(look.stormFog), stormTop = new THREE.Color('#33507e'), white = new THREE.Color('#ffffff');
  let nextFlash = 3, flash = 0;
  track.weather = (camera, sky, time, dt) => {
    const storm = 1 - smoothstep(camera.position.y, SKY.stormBelow, SKY.cloudHeight + 2);
    if (storm > 0.5 && time > nextFlash) {
      flash = 1;
      nextFlash = time + lerp(...SKY.flashEvery, random());
      track.thunder = 0.5 + random() * 0.5;
    }
    flash = Math.max(0, flash - dt * 7);
    const bright = flash * (0.6 + 0.4 * Math.sin(time * 60)) * storm;
    sky.fog.color.copy(sky.base.fog).lerp(dark, storm).lerp(white, bright * 0.5);
    sky.dome.material.color.copy(white).lerp(stormTop, storm * 0.85).lerp(white, bright * 0.6);
    sky.ambient.intensity = lerp(sky.base.ambient, sky.base.ambient * 0.45, storm) + bright * 3;
    sky.fill.intensity = lerp(sky.base.fill, sky.base.fill * 0.35, storm) + bright * 0.6;
    sky.sun.intensity = lerp(sky.base.sun, sky.base.sun * 0.15, storm);
    sky.fog.near = lerp(look.fog[0], 20, storm);
    sky.fog.far = lerp(look.fog[1], 140, storm);
    stormClouds.material.color.copy(haze).multiplyScalar(0.8).lerp(stormGrey, storm);
    stormClouds.material.emissive.copy(haze).multiplyScalar(0.3 * (1 - storm)); stormClouds.material.emissive.r += bright; stormClouds.material.emissive.g += bright; stormClouds.material.emissive.b += bright * 1.2;
    floor.material.color.copy(hazyFloor).multiplyScalar(0.6).lerp(floorGrey, storm);
    floor.material.emissive.copy(hazyFloor).multiplyScalar(0.55 * (1 - storm));
    rain.material.opacity = storm * 0.7;
    if (storm <= 0) return;
    const c = camera.position;
    seeds.forEach((d, i) => {
      d[1] -= dt * 38 * d[3];
      if (d[1] < -6) { d[1] += 30; d[0] = random() * 60 - 30; d[2] = random() * 60 - 30; }
      const x = c.x + d[0], y = c.y + d[1] - 8, z = c.z + d[2];
      drops.set([x, y, z, x - 0.15, y - 1.2, z], i * 6);
    });
    rainGeometry.attributes.position.needsUpdate = true;
  };
}
