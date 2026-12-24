import * as THREE from 'three';
import { Builder, COLORED, onMap, seeded } from '../builder.js?v=20261225-moonlight';
import * as S from '../shapes.js?v=20261225-moonlight';
import { boxAt, prism } from './desert.js?v=20261225-moonlight';
import { shared } from '../cleanup.js?v=20261225-moonlight';

// What makes every map look lived in. Nothing here changes the driving, except that you can bump into the big landmarks.
//   on all of them: grass and flowers that sway, painted grid boxes, patched tarmac, flags over the start,
//     sponsor boards and jumping fans behind the barriers, foam, reeds and lily pads along the water
//   asked for in plan.scenery: boats, jetty, lighthouse: [right, up], ghosts, mausoleums, deadTrees, irongates, glowshrooms,
//     tulips: [[right, up, wide, deep]], leafpiles, arches: [road points], torii: count, lanterns, pagodas: [[right, up, size]],
//     cranes: [[right, up, height]], neon, stringlights
export const LANDSCAPE = {
  grass: 5200, flowers: 700, // clumps on a whole map
  grassTo: 26,               // metres from the road: further out nobody sees them
  sway: 0.16,                // how far grass bends in the wind
  boardGap: 9,               // metres between sponsor boards
  fans: 150,                 // people behind the barriers
  foam: 0.75,                // width of the foam line along the water
};

const { lerp, clamp } = THREE.MathUtils;
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const TURN = Math.PI * 2;
const SHIRTS = ['#d66a60', '#58aea6', '#e8bd66', '#8573a8', '#7fb2cc', '#f7efdf', '#e5959e', '#5d9b4f'];
const SKINS = ['#e8c4a0', '#c99470', '#8d5f43', '#f0d3b4'];
// lit from inside: brighter than white, so it glows (see js/post.js)
export const LIT = shared(new THREE.MeshBasicMaterial({ vertexColors: true }));
const bright = (color, power = 1.5) => new THREE.Color(color).multiplyScalar(power);

const breeze = { value: 0 };
const SWAY = shared(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
SWAY.onBeforeCompile = (shader) => {
  shader.uniforms.breeze = breeze;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float breeze;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 root = instanceMatrix[3].xyz;
        transformed.xz += vec2(sin(breeze * 2.1 + root.x * 0.35 + root.z * 0.2), cos(breeze * 1.7 + root.z * 0.3)) * ${LANDSCAPE.sway.toFixed(3)} * transformed.y; }`)
    // lit from above like the ground, so the blades don't turn black on one side
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
};
SWAY.customProgramCacheKey = () => 'swaying-grass';

function shape(faces) { // [[a, b, c, colour]...] into a geometry
  const b = new Builder();
  for (const [p, q, r, color] of faces) b.tri(v(...p), v(...q), v(...r), color);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.colors, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}
const clump = shape([[-0.16, 0.05, 0.42, 0.10], [0.1, -0.12, 0.62, -0.08], [0.16, 0.12, 0.38, 0.2], [-0.05, -0.16, 0.5, -0.22], [0, 0.14, 0.55, 0.05]].flatMap(([x, z, h, lean], i) => {
  const a = i * 2.4, dx = Math.cos(a) * 0.055, dz = Math.sin(a) * 0.055;
  return [[[x - dx, -0.06, z - dz], [x + dx, -0.06, z + dz], [x + lean, h, z + lean * 0.6], i % 2 ? '#e8e8e8' : '#ffffff']];
}));
const flower = (() => {
  const faces = [[[-0.02, -0.05, 0], [0.02, -0.05, 0], [0, 0.4, 0], '#6f9a5c']];
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * TURN, w = 0.55;
    faces.push([[0, 0.4, 0], [Math.sin(a - w) * 0.13, 0.45, Math.cos(a - w) * 0.13], [Math.sin(a + w) * 0.13, 0.45, Math.cos(a + w) * 0.13], '#ffffff']);
  }
  return shape(faces);
})();

// many small things as instances, cut into map squares so what's behind you isn't drawn
function sow(track, geometry, spots, material) {
  const cells = new Map(), dummy = new THREE.Object3D(), color = new THREE.Color();
  for (const s of spots) { const key = `${Math.floor(s.x / 60)},${Math.floor(s.z / 60)}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(s); }
  for (const list of cells.values()) {
    const mesh = new THREE.InstancedMesh(geometry.clone(), material, list.length);
    list.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z); dummy.rotation.set(0, s.turn ?? 0, 0); dummy.scale.set(s.size, s.size * (s.tall ?? 1), s.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (s.color) mesh.setColorAt(i, color.set(s.color));
    });
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    mesh.userData.all = list.length;
    track.extras.push(mesh);
    track.group.add(mesh);
  }
}

export function buildLandscape(track) {
  if (track.plan.ownLook) return; // the theme has its own
  const { main, look, plan } = track, want = plan.scenery ?? {};
  const random = seeded((plan.seed ?? 1) * 31 + 7); // its own dice, so it never moves anything else
  const pick = (list) => list[Math.floor(random() * list.length)];
  const build = new Builder(), solid = new Builder(), lit = new Builder(), paint = new Builder();
  const { x0, z0, size, nx, nz, heights } = track.ground;
  const ground = (x, z) => track.groundHeight(x, z);
  const wet = (x, z) => ground(x, z) < track.water + 0.4;
  const surface = (x, z) => track.raycastDown(x, 80, z, 200)?.y ?? ground(x, z);
  const flat = (s) => { const p = main.sample(s); return !p.deck && !p.bridge && !p.tunnel && !p.gap && !p.stairs; };
  const taken = Object.values(track.spots).flat().map((p) => ({ x: p.x, z: p.z, r: 1.5 }));
  const free = (x, z, room) => !track.nearAnyRoad(x, z, room) && !wet(x, z) && !taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + room * 0.6);
  // somewhere beside the road, `from` to `to` metres off it
  const beside = (from, to) => {
    const s = random() * main.length, side = random() < 0.5 ? -1 : 1;
    return main.point(s, side * (main.edge + lerp(from, to, random())));
  };
  // n places with room for something r metres wide
  const places = (n, from, to, r) => {
    const out = [];
    for (let tries = 0; out.length < n && tries < n * 60; tries++) {
      const p = beside(from, to);
      if (!free(p.x, p.z, r + 2.5)) continue;
      p.y = ground(p.x, p.z);
      taken.push({ x: p.x, z: p.z, r });
      out.push(p);
    }
    return out;
  };
  const stand = (b, at, along, out, a0, a1, b0, b1, y0, y1, color) => { // a box lined up with the road
    const p = (a, d, y) => at.clone().addScaledVector(along, a).addScaledVector(out, d).setY(at.y + y);
    b.box([p(a0, b0, y0), p(a1, b0, y0), p(a1, b1, y0), p(a0, b1, y0)], [p(a0, b0, y1), p(a1, b0, y1), p(a1, b1, y1), p(a0, b1, y1)], color);
  };

  // ---------------------------------------------------------------- grass and flowers
  if (look.tufts?.length && !plan.floating) {
    const greens = [...look.grass, ...look.tufts.slice(0, 2)].map((c) => new THREE.Color(c).multiplyScalar(1.04)), blooms = look.tufts.slice(2);
    const dry = track.offroad === 'sand', grow = (n, list, colors, small, large) => {
      for (let tries = 0; list.length < n && tries < n * 4; tries++) {
        const p = beside(0.6, LANDSCAPE.grassTo * (0.25 + random() * 0.75)), many = 1 + Math.floor(random() * 4); // in little groups
        for (let k = 0; k < many; k++) {
          const x = p.x + (random() - 0.5) * 2.2, z = p.z + (random() - 0.5) * 2.2;
          if (track.nearAnyRoad(x, z, 0.35) || wet(x, z)) continue;
          list.push({ x, z, y: surface(x, z), turn: random() * TURN, size: lerp(small, large, random()), tall: 0.7 + random() * 0.7, color: pick(colors) });
        }
      }
      return list;
    };
    sow(track, clump, grow(dry ? 1300 : LANDSCAPE.grass, [], dry ? look.tufts : greens, 0.8, 1.7), SWAY);
    if (!dry && blooms.length) sow(track, flower, grow(LANDSCAPE.flowers, [], blooms, 0.9, 1.6), SWAY);
    track.animations.push((time) => { breeze.value = time; });
  }

  // ---------------------------------------------------------------- paint on the road
  const strip = (s0, s1, d0, d1, color, lift = 0.02) => paint.quad(main.point(s0, d0, lift), main.point(s0, d1, lift), main.point(s1, d1, lift), main.point(s1, d0, lift), color);
  const plain = (s, room = 3) => [-room, 0, room].every((k) => flat(s + k)) && !track.ramps.some((r) => s > r.from - 4 && s < r.to + 4) && !track.pads.some((p) => Math.abs(track.gap(p.s, s)) < 5);
  for (let place = 0; place < 8; place++) { // a white box for every place on the grid
    const s = track.length - 5 - place * 4.2, d = place % 2 ? -2.6 : 2.6;
    if (!flat(s)) continue;
    strip(s + 1.75, s + 1.95, d - 1.3, d + 1.3, look.line, 0.028);
    for (const side of [-1, 1]) strip(s + 0.6, s + 1.8, d + side * 1.3 - 0.08, d + side * 1.3 + 0.08, look.line, 0.028);
  }
  const tar = new THREE.Color(look.road[0]);
  if (plan.theme !== 'desert') for (let k = 0; k < main.length / 26; k++) { // patches where the road was mended, a bit darker or lighter
    const s = random() * main.length, d = (random() - 0.5) * main.half * 1.5, long = 1.6 + random() * 3.4, wide = 0.8 + random() * 1.4;
    if (!plain(s) || Math.abs(d) + wide > main.half - 0.8 || Math.abs(main.sample(s + long / 2).curve) > 1 / 24) continue;
    const step = 1, tone = tar.clone().multiplyScalar(random() < 0.7 ? 0.87 : 1.08);
    for (let a = 0; a < long; a += step) strip(s + a, s + Math.min(long, a + step), d - wide, d + wide, tone, 0.012);
  }
  if (plan.theme === 'city') {
    for (let s = 40; s < main.length - 40; s += 90 + random() * 50) { // zebra crossings, and drains beside the curb
      if (!plain(s, 6) || Math.abs(main.sample(s).curve) > 1 / 60) continue;
      for (let d = -main.half + 1; d < main.half - 0.8; d += 1.5) strip(s - 1.5, s + 1.5, d, d + 0.75, '#ece6da', 0.022);
    }
    for (let k = 0; k < 26; k++) {
      const s = random() * main.length, d = (random() < 0.5 ? -1 : 1) * (main.half * (0.2 + random() * 0.6));
      if (!plain(s)) continue;
      const at = main.point(s, d, 0.024), r = 0.5;
      for (let j = 0; j < 9; j++) paint.tri(at, v(at.x + Math.sin(j / 9 * TURN) * r, at.y, at.z + Math.cos(j / 9 * TURN) * r), v(at.x + Math.sin((j + 1) / 9 * TURN) * r, at.y, at.z + Math.cos((j + 1) / 9 * TURN) * r), j % 2 ? '#4b4854' : '#565260');
    }
  }

  // ---------------------------------------------------------------- strings of flags over the start
  const rope = (a, b, dip, n, each) => { for (let k = 0; k <= n; k++) { const t = k / n, p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * dip; each(p, k, t); } };
  const line = (target, a, b, dip, color = '#3a3542') => {
    let last = null;
    rope(a, b, dip, 10, (p) => { if (last) S.tube(target, [[last.x, last.y, last.z, 0.03], [p.x, p.y, p.z, 0.03]], color, 3); last = p; });
  };
  const poles = (s, out, tall, color) => { // two poles across the road from each other; null if there's no room
    if (!flat(s)) return null;
    const ends = [-1, 1].map((side) => main.point(s, side * (main.edge + out)));
    if (ends.some((p) => track.nearAnyRoad(p.x, p.z, 1.2) || wet(p.x, p.z) || track.roadBelow(p.x, p.z, p.y - 3))) return null;
    return ends.map((p) => {
      const y = Math.min(surface(p.x, p.z), p.y) - 0.3, top = main.point(s).y + tall;
      S.lathe(build, [[0.16, 0], [0.12, top - y], [0.2, top - y + 0.05], [0.02, top - y + 0.4]], color, { sides: 6, at: v(p.x, y, p.z) });
      track.addPost(p.x, p.z, 0.16, top);
      return v(p.x, top - 0.1, p.z);
    });
  };
  if (!plan.floating) for (const s of [16, 32]) {
    const ends = poles(s, 2.6, 7.4, '#f7efdf');
    if (!ends) continue;
    line(build, ...ends, 1);
    rope(...ends, 1, 26, (p, k) => {
      const dir = ends[1].clone().sub(ends[0]).normalize().multiplyScalar(0.3), color = pick(SHIRTS), low = p.clone().setY(p.y - 0.75);
      build.tri(p.clone().sub(dir), p.clone().add(dir), low, color);
      build.tri(p.clone().add(dir), p.clone().sub(dir), low, color);
    });
  }

  // ---------------------------------------------------------------- behind the barriers: boards and fans
  const fans = [];
  const behind = track.barrierSpots ?? [];
  for (let k = 0, wait = 0; k < behind.length; k++) {
    const { i, side } = behind[k], s = (i + 0.5) * main.step;
    wait -= main.step;
    if (wait > 0 || !flat(s) || !flat(s + 4)) continue;
    const mid = main.point(s + 2, side * (main.edge + 3.1));
    if (track.nearAnyRoad(mid.x, mid.z, 2.4) || wet(mid.x, mid.z) || taken.some((t) => Math.hypot(t.x - mid.x, t.z - mid.z) < 2.6)) continue;
    wait = LANDSCAPE.boardGap;
    const here = main.sample(s + 2), along = v(here.tx, 0, here.tz), out = v(here.lx, 0, here.lz).multiplyScalar(side), y = Math.min(surface(mid.x, mid.z), mid.y);
    const at = mid.clone().setY(y);
    if (random() < 0.45) { // a sponsor board: just shapes and stripes
      const base = pick(['#f7efdf', '#2f2836', '#58aea6', '#e8bd66', '#d66a60', '#7fb2cc']), ink = base === '#f7efdf' ? '#d66a60' : base === '#2f2836' ? '#e8bd66' : '#f7efdf', style = Math.floor(random() * 3);
      for (const a of [-1.7, 1.7]) stand(build, at, along, out, a - 0.08, a + 0.08, 0, 0.16, -0.4, 1.5, '#55505a');
      stand(build, at, along, out, -2.1, 2.1, -0.1, 0.02, 0.75, 1.9, base);
      const face = (a0, a1, y0, y1, color, slant = 0) => {
        const p = (a, yy) => at.clone().addScaledVector(along, a + (yy - y0) * slant).addScaledVector(out, -0.12).setY(at.y + yy);
        build.quad(p(a0, y0), p(a1, y0), p(a1, y1), p(a0, y1), color, out.clone().negate());
      };
      if (style === 0) for (const a of [-1.7, -0.7, 0.3]) face(a, a + 0.55, 0.95, 1.7, ink, 0.7);           // slanted bars
      if (style === 1) { face(-1.8, 1.8, 1.0, 1.14, ink); face(-1.8, 1.8, 1.5, 1.64, ink); face(-0.45, 0.45, 0.95, 1.7, ink); }
      if (style === 2) for (let c = 0; c < 8; c++) for (let r = 0; r < 2; r++) if ((c + r) % 2) face(-1.8 + c * 0.45, -1.35 + c * 0.45, 0.95 + r * 0.38, 1.33 + r * 0.38, ink); // checks
    } else if (fans.length < LANDSCAPE.fans && !plan.scenery?.ghosts) {
      for (let f = 0, n = 2 + Math.floor(random() * 4); f < n; f++) {
        const p = at.clone().addScaledVector(along, (f - n / 2) * 0.95 + random() * 0.3).addScaledVector(out, 0.2 + random() * 1.5);
        fans.push({ x: p.x, z: p.z, y: surface(p.x, p.z), turn: Math.atan2(-out.x, -out.z) + (random() - 0.5) * 0.7, phase: random() * 9, size: 0.95 + random() * 0.3, keen: random(), color: pick(SHIRTS) });
      }
    }
  }
  if (fans.length) {
    for (const cheering of [true, false]) { // arms up and jumping, or just watching
      const list = fans.filter((f) => (f.keen > 0.5) === cheering);
      if (!list.length) continue;
      const b = new Builder(), top = new Builder(), skin = SKINS[cheering ? 0 : 1], shirt = '#ffffff';
      for (const x of [-0.11, 0.11]) S.block(b, x - 0.08, x + 0.08, 0, 0.6, -0.09, 0.09, '#8f93a6', 0.02);
      S.block(top, -0.22, 0.22, 0.55, 1.12, -0.14, 0.14, shirt, 0.05);
      S.ball(b, v(0, 1.36, 0), [0.17, 0.2, 0.17], skin, { sides: 7, rings: 4 });
      S.ball(b, v(0, 1.47, -0.03), [0.185, 0.13, 0.185], '#5a4238', { sides: 7, rings: 3 });
      for (const x of [-1, 1]) S.tube(top, cheering ? [[x * 0.24, 1.05, 0, 0.06], [x * 0.36, 1.32, 0.05, 0.05], [x * 0.34, 1.62, 0.05, 0.05]] : [[x * 0.24, 1.05, 0, 0.06], [x * 0.3, 0.8, 0.05, 0.05], [x * 0.2, 0.7, 0.2, 0.05]], shirt, 5);
      for (const x of [-1, 1]) S.ball(b, cheering ? v(x * 0.34, 1.68, 0.05) : v(x * 0.18, 0.7, 0.24), 0.065, skin, { sides: 5, rings: 3 });
      const crowd = new THREE.InstancedMesh(b.mesh(COLORED).geometry, COLORED, list.length), shirts = new THREE.InstancedMesh(top.mesh(COLORED).geometry, COLORED, list.length), dummy = new THREE.Object3D(), tint = new THREE.Color();
      crowd.frustumCulled = false;
      shirts.instanceMatrix = crowd.instanceMatrix; // always in the same place
      shirts.frustumCulled = false;
      crowd.castShadow = shirts.castShadow = true;
      for (const m of [crowd, shirts]) { m.userData.all = list.length; m.userData.least = 0.4; track.extras.push(m); }
      const place = (time) => {
        list.forEach((f, i) => {
          if (i >= crowd.count) return;
          dummy.position.set(f.x, f.y + (cheering ? Math.abs(Math.sin(time * (4 + f.keen) + f.phase)) * 0.28 : 0), f.z);
          dummy.rotation.set(0, f.turn + Math.sin(time * 0.8 + f.phase) * 0.25, cheering ? Math.sin(time * 4 + f.phase) * 0.06 : 0);
          dummy.scale.setScalar(f.size);
          dummy.updateMatrix();
          crowd.setMatrixAt(i, dummy.matrix);
        });
        crowd.instanceMatrix.needsUpdate = true;
      };
      list.forEach((f, i) => shirts.setColorAt(i, tint.set(f.color)));
      place(0);
      track.group.add(crowd, shirts);
      track.animations.push((time) => { if (crowd.visible) place(time); });
    }
  }

  // ---------------------------------------------------------------- the water's edge
  const shore = []; // points on the shoreline with the way to the water
  if (track.waves) {
    const foam = new Builder(), level = track.water, at = (i, j) => v(x0 + i * size, heights[j * (nx + 1) + i], z0 + j * size);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      for (const face of [[a, d, b], [a, c, d]]) {
        const under = face.filter((p) => p.y < level);
        if (!under.length || under.length === 3) continue;
        const cross = [];
        for (let k = 0; k < 3; k++) { const p = face[k], q = face[(k + 1) % 3]; if ((p.y < level) !== (q.y < level)) cross.push(p.clone().lerp(q, (level - p.y) / (q.y - p.y))); }
        const [p, q] = cross, mid = p.clone().add(q).multiplyScalar(0.5), way = v(q.z - p.z, 0, p.x - q.x).normalize();
        if (way.dot(under[0].clone().sub(mid)) < 0) way.negate();
        const deep = way.clone().multiplyScalar(LANDSCAPE.foam), dry = way.clone().multiplyScalar(-0.35);
        foam.quad(p.clone().add(dry), q.clone().add(dry), q.clone().add(deep), p.clone().add(deep), '#ffffff');
        shore.push({ x: mid.x, z: mid.z, way });
      }
    }
    if (foam.positions.length) {
      const mesh = foam.mesh(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').lerp(new THREE.Color(look.water), look.night ? 0.55 : 0.2), transparent: true, opacity: 0.5, depthWrite: false }));
      mesh.position.y = 0.2;
      track.group.add(mesh);
      track.animations.push((time) => { mesh.material.opacity = 0.42 + Math.sin(time * 1.1) * 0.16; mesh.position.y = 0.19 + Math.sin(time * 1.1) * 0.03; });
    }
    const beach = !!want.beach?.palms || plan.theme === 'desert';
    if (!beach) for (let k = 0; k < shore.length; k += 2) { // reeds with bulrushes, and lily pads further in
      const { x, z, way } = shore[k];
      if (random() < 0.4 && !track.nearAnyRoad(x, z, 2)) for (let r = 0; r < 5; r++) {
        const px = x + (random() - 0.5) * 2.4 + way.x * 0.4, pz = z + (random() - 0.5) * 2.4 + way.z * 0.4, h = 1 + random() * 0.9, y = level - 0.4, lean = (random() - 0.5) * 0.3;
        build.tri(v(px - 0.05, y, pz), v(px + 0.05, y, pz), v(px + lean, y + h + 0.3, pz + lean), r % 2 ? '#7a9a58' : '#8fae68');
        build.tri(v(px + 0.05, y, pz), v(px - 0.05, y, pz), v(px + lean, y + h + 0.3, pz + lean), r % 2 ? '#7a9a58' : '#8fae68');
        if (r % 2) S.tube(build, [[px + lean * 0.7, y + h * 0.75, pz + lean * 0.7, 0.06], [px + lean * 0.9, y + h, pz + lean * 0.9, 0.05]], '#7a5236', 5);
      }
      if (random() < 0.3) for (let r = 0; r < 3; r++) {
        const px = x + way.x * (2.5 + random() * 5) + (random() - 0.5) * 3, pz = z + way.z * (2.5 + random() * 5) + (random() - 0.5) * 3, wide = 0.4 + random() * 0.45, y = level + 0.2;
        if (ground(px, pz) > level - 0.5 || track.nearAnyRoad(px, pz, 0.5)) continue;
        const cut = random() * TURN;
        for (let q = 0; q < 7; q++) build.tri(v(px, y, pz), v(px + Math.sin(cut + q * 0.82) * wide, y, pz + Math.cos(cut + q * 0.82) * wide), v(px + Math.sin(cut + (q + 1) * 0.82) * wide, y, pz + Math.cos(cut + (q + 1) * 0.82) * wide), q % 2 ? '#5f9a5a' : '#6caa64');
        if (random() < 0.4) S.lathe(build, [[0.05, 0], [0.2, 0.1], [0.12, 0.22]], '#f6c3d4', { sides: 6, at: v(px, y, pz) });
      }
    }
  }

  // ---------------------------------------------------------------- landmarks, each map its own
  if (want.boats && track.waves) { // little sailing boats going round
    const b = new Builder();
    S.loft(b, [[-1.7, 0.5], [-0.9, 0.85], [0.6, 0.8], [1.9, 0.1]].map(([z, w]) => [v(-w, 0.55, z), v(-w * 0.6, -0.1, z), v(w * 0.6, -0.1, z), v(w, 0.55, z)]), (i, j) => (j === 3 ? '#c99a66' : j === 1 ? '#d66a60' : '#f7efdf'));
    S.tube(b, [[0, 0.4, 0.3, 0.06], [0, 4.6, 0.3, 0.04]], '#8f6748', 5);
    for (const [p, q, r, color] of [[v(0, 4.5, 0.25), v(0, 1, 0.25), v(0.25, 1, -1.6), '#fbf6ec'], [v(0, 4.2, 0.4), v(0, 1, 0.4), v(-0.15, 0.9, 1.8), '#e8bd66']]) { b.tri(p, q, r, color); b.tri(p, r, q, color); }
    const fleet = [];
    for (const { at, size: [rx, rz] } of plan.lakes ?? []) if (Math.min(rx, rz) > 30) for (let k = 0; k < want.boats; k++) fleet.push({ c: onMap(at), rx: rx * (0.25 + 0.3 * k / want.boats), rz: rz * (0.25 + 0.3 * k / want.boats), phase: k / want.boats * TURN });
    const mesh = new THREE.InstancedMesh(b.mesh(COLORED).geometry, COLORED, Math.max(1, fleet.length)), dummy = new THREE.Object3D();
    mesh.count = fleet.length;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    const place = (time) => {
      fleet.forEach((f, i) => {
        const a = f.phase + time * 0.045;
        dummy.position.set(f.c.x + Math.sin(a) * f.rx, track.water + 0.05 + Math.sin(time + f.phase) * 0.08, f.c.z + Math.cos(a) * f.rz);
        dummy.rotation.set(Math.sin(time * 0.9 + f.phase) * 0.04, Math.atan2(Math.cos(a) * f.rx, -Math.sin(a) * f.rz), Math.sin(time * 0.7 + f.phase) * 0.09);
        dummy.scale.setScalar(1.5);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    place(0);
    track.group.add(mesh);
    track.animations.push((time) => place(time));
  }
  if (want.lighthouse) {
    const { x, z } = onMap(want.lighthouse), y = ground(x, z) - 0.5, at = v(x, y, z);
    S.lathe(solid, [[6, 0], [5.4, 1.2], [3.6, 1.8]], '#a89c90', { sides: 9, at });
    S.lathe(solid, [[2.8, 1.5], [2.5, 5], [2.2, 9], [1.9, 13], [1.7, 16]], (i) => (i % 2 ? '#d66a60' : '#f7efdf'), { sides: 14, at });
    S.lathe(solid, [[2.4, 16], [2.5, 16.5], [1.2, 16.6]], '#55505a', { sides: 14, at });
    S.lathe(lit, [[1.1, 16.6], [1.1, 18.4]], bright('#ffe6a0', 1.6), { sides: 10, at });
    S.lathe(solid, [[1.7, 18.4], [1.0, 19.4], [0.1, 20.2]], '#d66a60', { sides: 12, at });
    track.addPost(x, z, 4);
    taken.push({ x, z, r: 7 });
  }
  if (want.jetty) {
    const [right, up, turn = 0, long = 16] = want.jetty, c = onMap([right, up]), y = track.water + 0.75, dx = Math.sin(turn), dz = Math.cos(turn);
    for (let k = 0; k < long / 0.6; k++) boxAt(build, c.x + dx * k * 0.6, y, c.z + dz * k * 0.6, 2.2, 0.12, 0.52, k % 2 ? '#b58d68' : '#a57d59', turn);
    for (let k = 0; k <= long; k += 4) for (const s of [-1, 1]) prism(build, c.x + dx * k + dz * s, y - 3, c.z + dz * k - dx * s, 0.14, y + 0.8, 0.12, 6, '#8f6748');
  }
  if (want.deadTrees) for (const p of places(want.deadTrees, 5, 34, 1)) { // bare and crooked
    const h = 4 + random() * 4, bark = pick(['#4d4550', '#5a5058', '#443d49']), turn = random() * TURN;
    const trunk = [[p.x, p.y - 0.3, p.z, 0.4], [p.x + Math.sin(turn) * 0.4, p.y + h * 0.45, p.z + Math.cos(turn) * 0.4, 0.26], [p.x - Math.sin(turn) * 0.3, p.y + h, p.z - Math.cos(turn) * 0.3, 0.07]];
    S.tube(build, trunk, bark, 6);
    for (let k = 0; k < 5; k++) {
      const a = turn + k * 1.9, t = 0.4 + k * 0.12, out = (1.7 - k * 0.2) * (0.8 + random() * 0.5), y = p.y + h * t;
      S.tube(build, [[p.x, y, p.z, 0.15], [p.x + Math.sin(a) * out * 0.6, y + 0.5, p.z + Math.cos(a) * out * 0.6, 0.09], [p.x + Math.sin(a + 0.3) * out, y + 1.4, p.z + Math.cos(a + 0.3) * out, 0.03]], bark, 4);
      S.tube(build, [[p.x + Math.sin(a) * out * 0.6, y + 0.5, p.z + Math.cos(a) * out * 0.6, 0.06], [p.x + Math.sin(a - 0.6) * out * 1.1, y + 0.8, p.z + Math.cos(a - 0.6) * out * 1.1, 0.02]], bark, 3);
    }
    track.addPost(p.x, p.z, 0.35, p.y + h);
  }
  if (want.mausoleums) for (const p of places(want.mausoleums, 9, 26, 5)) {
    const near = main.sample(main.nearest(p)), turn = Math.atan2(near.x - p.x, near.z - p.z), sin = Math.sin(turn), cos = Math.cos(turn);
    const part = (b, a, d, y, w, h, deep, color) => boxAt(b, p.x + a * cos + d * sin, p.y + y, p.z - a * sin + d * cos, w, h, deep, color, turn);
    part(solid, 0, 0, -0.8, 6.6, 1.2, 7.4, '#7d7a8c'); part(solid, 0, -0.4, 0.4, 5.2, 3.6, 5.6, '#9a97a8');
    for (const a of [-2.3, -0.95, 0.95, 2.3]) S.lathe(solid, [[0.32, 0.4], [0.24, 0.7], [0.22, 3.6], [0.34, 4]], '#b5b2c2', { sides: 8, at: v(p.x + a * cos + 2.9 * sin, p.y, p.z - a * sin + 2.9 * cos) });
    part(solid, 0, 0.1, 4, 6.2, 0.45, 7, '#8a8799');
    const g = (a, d, y) => v(p.x + a * cos + d * sin, p.y + y, p.z - a * sin + d * cos); // the pointed roof
    solid.quad(g(-3.2, 3.6, 4.45), g(-3.2, -3.4, 4.45), g(0, -3.4, 6.3), g(0, 3.6, 6.3), '#6c6980', v(-cos, 1, sin)); solid.quad(g(3.2, 3.6, 4.45), g(3.2, -3.4, 4.45), g(0, -3.4, 6.3), g(0, 3.6, 6.3), '#605d74', v(cos, 1, -sin));
    S.tri(solid, g(-3.2, 3.55, 4.45), g(3.2, 3.55, 4.45), g(0, 3.55, 6.3), '#a5a2b3', v(sin, 0, cos));
    lit.quad(g(-0.7, 2.43, 0.4), g(0.7, 2.43, 0.4), g(0.7, 2.43, 2.8), g(-0.7, 2.43, 2.8), bright('#8fe0b8', 0.9), v(sin, 0, cos)); // a green glow inside
    for (const a of [-0.35, 0, 0.35]) part(build, a, 2.5, 0.4, 0.06, 2.4, 0.06, '#2f2836');
    track.addPost(p.x, p.z, 3.4, p.y + 6);
  }
  if (want.irongates) for (const share of want.irongates) { // a wrought iron arch over the road
    const s = share * main.length, ends = poles(s, 2.8, 5.4, '#33303f');
    if (!ends) continue;
    const mid = ends[0].clone().lerp(ends[1], 0.5), arch = (lift, r) => Array.from({ length: 13 }, (_, k) => { const t = k / 12, p = ends[0].clone().lerp(ends[1], t); return [p.x, p.y + Math.sin(t * Math.PI) * lift, p.z, r]; });
    const upper = arch(3, 0.12), lower = arch(1.9, 0.09);
    S.tube(build, upper, '#33303f', 5); S.tube(build, lower, '#33303f', 5);
    for (let k = 1; k < 12; k++) S.tube(build, [[...lower[k].slice(0, 3), 0.05], [upper[k][0], upper[k][1] + 0.7, upper[k][2], 0.02]], '#403c4e', 4);
    S.ball(lit, v(mid.x, mid.y + 1.1, mid.z), [0.4, 0.5, 0.4], bright('#ffb45e', 1.7), { sides: 7, rings: 4 });
    S.tube(build, [[mid.x, mid.y + 1.9, mid.z, 0.03], [mid.x, mid.y + 1.5, mid.z, 0.03]], '#33303f', 3);
  }
  if (want.ghosts) { // they drift about between the graves and bob up and down
    const b = new Builder();
    S.lathe(b, [[0.5, 0.1], [0.55, 0.5], [0.45, 1.1], [0.4, 1.45], [0.25, 1.75], [0.05, 1.85]], '#dfe8ff', { sides: 10 });
    for (const x of [-0.14, 0.14]) S.ball(b, v(x, 1.42, 0.36), [0.07, 0.11, 0.05], '#2f2836', { sides: 6, rings: 3 });
    S.ball(b, v(0, 1.16, 0.41), [0.08, 0.1, 0.04], '#2f2836', { sides: 6, rings: 3 });
    for (const x of [-1, 1]) S.tube(b, [[x * 0.42, 1.05, 0.05, 0.1], [x * 0.62, 1.0, 0.3, 0.07], [x * 0.6, 0.86, 0.45, 0.04]], '#dfe8ff', 5);
    const list = places(want.ghosts, 4, 20, 1), dummy = new THREE.Object3D();
    const mesh = new THREE.InstancedMesh(b.mesh(COLORED).geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, color: new THREE.Color('#bcd0ff') }), Math.max(1, list.length));
    mesh.count = list.length;
    mesh.frustumCulled = false;
    track.group.add(mesh);
    track.animations.push((time) => {
      list.forEach((p, i) => {
        const a = time * 0.3 + i * 2;
        dummy.position.set(p.x + Math.sin(a) * 2, p.y + 0.9 + Math.sin(time * 1.3 + i) * 0.4, p.z + Math.cos(a) * 2);
        dummy.rotation.set(0.12, a + Math.PI / 2, Math.sin(time + i) * 0.1);
        dummy.scale.setScalar(1.25);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
  if (want.glowshrooms) for (const p of places(want.glowshrooms, 1.5, 22, 0.6)) {
    const glow = pick(['#7de8dc', '#c79bff', '#ff9ec7']);
    for (let k = 0; k < 4; k++) {
      const x = p.x + (random() - 0.5) * 1.6, z = p.z + (random() - 0.5) * 1.6, y = ground(x, z) - 0.05, h = 0.3 + random() * 0.6;
      if (track.nearAnyRoad(x, z, 0.8)) continue;
      S.lathe(build, [[0.07, 0], [0.05, h]], '#e8dcf0', { sides: 5, at: v(x, y, z) });
      S.lathe(lit, [[h * 0.5, h - 0.02], [h * 0.42, h + h * 0.22], [h * 0.12, h + h * 0.4]], bright(glow, 1.15), { sides: 7, at: v(x, y, z) });
    }
  }
  for (const [right, up, wide, deep] of want.tulips ?? []) { // a field of tulips in coloured rows
    const c = onMap([right, up]), rows = [], colors = ['#e2435a', '#f7c94f', '#f28ab2', '#fbf6ec', '#8a6fb5', '#f08a3c'];
    for (let r = 0; r < deep / 1.3; r++) for (let k = 0; k < wide / 0.75; k++) {
      const x = c.x - wide / 2 + k * 0.75 + (random() - 0.5) * 0.25, z = c.z - deep / 2 + r * 1.3 + (random() - 0.5) * 0.2;
      if (track.nearAnyRoad(x, z, 1) || taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r * 0.7)) continue;
      rows.push({ x, z, y: ground(x, z), turn: random() * TURN, size: 1.9, color: colors[Math.floor(r / 2) % colors.length] });
    }
    sow(track, flower, rows, SWAY);
  }
  if (want.leafpiles) for (const p of places(want.leafpiles, 1.2, 14, 1)) {
    const colors = look.paint.leaf;
    S.ball(build, v(p.x, p.y, p.z), [1 + random() * 0.6, 0.4 + random() * 0.25, 1 + random() * 0.6], (i, j) => colors[(i * 3 + j) % colors.length], { sides: 9, rings: 4, shape: (q) => q.multiplyScalar(0.85 + random() * 0.25) });
  }
  for (const share of want.arches ?? []) { // a natural rock arch over the road
    const s = share * main.length;
    const reach = main.edge + 5.5, feet = [-1, 1].map((side) => main.point(s, side * reach));
    if (!flat(s) || feet.some((p) => track.nearAnyRoad(p.x, p.z, 2.6) || wet(p.x, p.z))) continue;
    const stone = look.stone, y = main.point(s).y, across = feet[1].clone().sub(feet[0]), spine = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12, p = feet[0].clone().addScaledVector(across, 0.5 - Math.cos(t * Math.PI) * 0.5);
      spine.push([p.x + (random() - 0.5) * 0.6, k === 0 || k === 12 ? Math.min(ground(p.x, p.z), y) - 1.5 : y + Math.sin(t * Math.PI) ** 0.7 * 12.5, p.z + (random() - 0.5) * 0.6, 2 + (Math.abs(t - 0.5) * 1.8) + random() * 0.5]);
    }
    S.tube(solid, spine, (i, j) => stone[(i + j) % stone.length], 9);
    for (const p of feet) { track.addPost(p.x, p.z, 2.9); taken.push({ x: p.x, z: p.z, r: 3 }); }
  }
  // ---- Japan: red gates, lanterns on strings, pagodas
  for (let k = 0; k < (want.torii ?? 0); k++) {
    const red = '#d13b2e', dark = '#2f2836';
    for (let tries = 0; tries < 20; tries++) {
      const s = ((k + 0.35) / want.torii * main.length + tries * 5) % main.length, ends = poles(s, 3.0, 8, red);
      if (!ends) continue;
      const here = main.sample(s), mid = ends[0].clone().lerp(ends[1], 0.5), across = ends[1].clone().sub(ends[0]).normalize(), half = ends[0].distanceTo(ends[1]) / 2;
      for (const p of ends) { S.lathe(build, [[0.62, -9], [0.55, -7.2], [0.42, 0.2]], red, { sides: 9, at: p }); S.lathe(build, [[0.75, -8.6], [0.72, -7.4]], dark, { sides: 9, at: p }); }
      const beam = (y, extra, tall, thick, color, lift) => { // the top beam curls up at both ends
        const n = 8, at = (t, dy, dz) => mid.clone().addScaledVector(across, (t * 2 - 1) * (half + extra)).add(v(here.tx * dz, y + dy + lift * (t * 2 - 1) ** 2, here.tz * dz));
        for (let i = 0; i < n; i++) build.box([at(i / n, 0, -thick), at((i + 1) / n, 0, -thick), at((i + 1) / n, 0, thick), at(i / n, 0, thick)], [at(i / n, tall, -thick), at((i + 1) / n, tall, -thick), at((i + 1) / n, tall, thick), at(i / n, tall, thick)], color);
      };
      beam(-1.4, 0.3, 0.6, 0.3, red, 0); beam(0.1, 2, 0.7, 0.45, red, 0.7); beam(0.8, 2.4, 0.35, 0.65, dark, 0.8);
      boxAt(build, mid.x, mid.y - 0.85, mid.z, 1.1, 1.0, 0.75, '#e8bd66', here.heading);
      break;
    }
  }
  if (want.lanterns || want.stringlights) for (let s = 52; s < main.length - 30; s += want.lanterns ? 46 : 60) {
    const ends = poles(s, 2.6, 6.6, want.lanterns ? '#5a3a34' : '#4a4754');
    if (!ends) continue;
    line(build, ...ends, 0.9);
    rope(...ends, 0.9, want.lanterns ? 8 : 18, (p, k) => {
      if (want.lanterns) {
        const color = k % 2 ? '#ff8a5c' : '#ffd9a0';
        S.lathe(lit, [[0.16, -0.95], [0.34, -0.75], [0.38, -0.5], [0.34, -0.25], [0.16, -0.08]], bright(color, look.night ? 1.25 : 1), { sides: 8, at: p });
        S.lathe(build, [[0.17, -0.09], [0.17, 0]], '#2f2836', { sides: 6, at: p }); S.lathe(build, [[0.17, -1.03], [0.17, -0.94]], '#2f2836', { sides: 6, at: p });
      } else S.ball(lit, v(p.x, p.y - 0.14, p.z), 0.11, bright(k % 3 ? '#ffe2a0' : look.night ? pick(['#ff6fa8', '#5ce1e6']) : '#ffc27a', look.night ? 1.6 : 1.1), { sides: 5, rings: 2 });
    });
  }
  for (const [right, up, big = 1] of want.pagodas ?? []) {
    const { x, z } = onMap([right, up]), y = ground(x, z) - 0.4, turn = random();
    boxAt(solid, x, y - 1, z, 11 * big, 2, 11 * big, '#a59f96', turn);
    let h = y + 1;
    for (let f = 0; f < 5; f++) {
      const w = (7.4 - f * 0.95) * big, tall = (f ? 2.3 : 3) * big;
      boxAt(solid, x, h, z, w, tall, w, '#f3e6d4', turn);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const px = (a * Math.cos(turn) + b * Math.sin(turn)) * w / 2, pz = (-a * Math.sin(turn) + b * Math.cos(turn)) * w / 2; prism(solid, x + px, h, z + pz, 0.22 * big, h + tall, 0.22 * big, 6, '#c8372f'); }
      for (let side = 0; side < 4; side++) { // glowing paper windows
        const a = turn + side * Math.PI / 2, n = v(Math.sin(a), 0, Math.cos(a)), t = v(Math.cos(a), 0, -Math.sin(a)), q = (u, yy) => v(x, h + yy, z).addScaledVector(n, w / 2 + 0.04).addScaledVector(t, u);
        for (const u of [-0.28, 0.28]) lit.quad(q((u - 0.17) * w, tall * 0.25), q((u + 0.17) * w, tall * 0.25), q((u + 0.17) * w, tall * 0.75), q((u - 0.17) * w, tall * 0.75), bright('#ffcf86', look.night ? 1.1 : 0.9), n);
      }
      h += tall;
      const roof = w * 0.5 + 1.7 * big, up1 = 1.15 * big, corner = (k, r, yy) => { const a = turn + Math.PI / 4 + k * Math.PI / 2; return v(x + Math.sin(a) * r * 1.414, yy, z + Math.cos(a) * r * 1.414); };
      for (let k = 0; k < 4; k++) { // corners turned up
        const a = corner(k, roof, h + 0.35 * big), b = corner(k + 1, roof, h + 0.35 * big), m = a.clone().lerp(b, 0.5).setY(h - 0.1 * big), c = corner(k + 1, w * 0.38, h + up1), d = corner(k, w * 0.38, h + up1), out = m.clone().sub(v(x, h, z)).setY(1);
        for (const [p, q, r] of [[a, m, d], [m, c, d], [m, b, c]]) { S.tri(solid, p, q, r, k % 2 ? '#3f4a63' : '#4a5672', out); S.tri(solid, p, q, r, '#a4473f', out.clone().negate()); }
      }
      h += up1 * 0.55;
    }
    prism(solid, x, h, z, 0.2 * big, h + 4 * big, 0.05, 6, '#e8bd66');
    track.addPost(x, z, 5.5 * big);
    taken.push({ x, z, r: 8 * big });
  }
  for (const [right, up, tall = 40] of want.cranes ?? []) { // building site cranes turning slowly
    const { x, z } = onMap([right, up]), y = ground(x, z), yellow = '#e8b23c', w = 0.9;
    for (let h = 0; h < tall; h += 2.4) for (let k = 0; k < 4; k++) {
      const q = (i, yy) => { const a = Math.PI / 4 + i * Math.PI / 2; return [x + Math.sin(a) * w, y + yy, z + Math.cos(a) * w, 0.1]; };
      S.tube(build, [q(k, h), q(k, h + 2.4)], yellow, 4); S.tube(build, [[...q(k, h).slice(0, 3), 0.06], [...q(k + 1, h + 2.4).slice(0, 3), 0.06]], yellow, 3);
    }
    boxAt(solid, x, y - 0.5, z, 4, 1.4, 4, '#a59f96');
    track.addPost(x, z, 2);
    const arm = new Builder();
    S.block(arm, -0.9, 0.9, -0.4, 1.8, -0.9, 0.9, '#d9d2c4', 0.1);
    for (const s of [-1, 1]) S.tube(arm, [[s * 0.6, 1.8, -9, 0.1], [s * 0.6, 1.8, 24, 0.1]], yellow, 4);
    S.tube(arm, [[0, 3.1, -8, 0.1], [0, 3.1, 23, 0.1]], yellow, 4);
    for (let k = -8; k < 23; k += 2.4) for (const s of [-1, 1]) S.tube(arm, [[s * 0.6, 1.8, k, 0.05], [0, 3.1, k + 1.2, 0.05], [s * 0.6, 1.8, k + 2.4, 0.05]], yellow, 3);
    S.block(arm, -1.1, 1.1, 0.4, 2, -9.4, -7, '#7d7a82', 0.1);
    S.tube(arm, [[0, 1.8, 17, 0.04], [0, -12, 17, 0.04]], '#3a3542', 3);
    S.block(arm, -1.5, 1.5, -12.6, -12, 16.6, 17.4, '#b5503f', 0.05);
    const mesh = arm.mesh(COLORED);
    mesh.position.set(x, y + tall, z);
    mesh.castShadow = true;
    track.group.add(mesh);
    const phase = random() * TURN;
    track.animations.push((time) => { mesh.rotation.y = phase + Math.sin(time * 0.05 + phase) * 1.4; });
  }
  if (want.neon) for (const { i, side, offset, height } of behind) { // a glowing line along the top of the barriers
    const s = i * main.step, colors = [look.curbs[0], look.curbs[1]];
    const p = (at, out, up) => main.point(at, side * (offset + out), height + up);
    lit.box([p(s, 0.05, 0.02), p(s, 0.4, 0.02), p(s + main.step, 0.4, 0.02), p(s + main.step, 0.05, 0.02)], [p(s, 0.05, 0.14), p(s, 0.4, 0.14), p(s + main.step, 0.4, 0.14), p(s + main.step, 0.05, 0.14)], bright(colors[(i >> 4) % 2], 1.25));
  }

  for (const [b, material, shadow] of [[paint, COLORED, false], [build, COLORED, true], [solid, COLORED, true], [lit, LIT, false]]) {
    if (!b.positions.length) continue;
    const mesh = b.mesh(material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = material === COLORED;
    track.group.add(mesh);
    if (b === solid) track.solids.push(mesh);
  }
}

// a stack of weathered rock layers: canyon walls and mesas. Wide and bulging, with a ledge between the layers
export function rockStack(b, x, y, z, wide, deep, tall, turn, colors, random, sides = 9, taper = 0.04) {
  const layers = Math.max(3, Math.round(tall / 2.6)), lumps = Array.from({ length: sides }, () => 0.84 + random() * 0.32), rings = [], tones = [];
  const ring = (r, h) => Array.from({ length: sides }, (_, k) => {
    const a = k / sides * TURN, px = Math.sin(a) * wide / 2 * r * lumps[k], pz = Math.cos(a) * deep / 2 * r * lumps[(k + 2) % sides];
    return v(x + px * Math.cos(turn) + pz * Math.sin(turn), h, z - px * Math.sin(turn) + pz * Math.cos(turn));
  });
  let r = 1.12;
  for (let k = 0; k < layers; k++) {
    const h0 = y + tall * k / layers, h1 = y + tall * (k + 1) / layers, out = r * (1 + (random() - 0.35) * 0.1);
    rings.push(ring(out, h0), ring(out * 0.98, h1 - (h1 - h0) * 0.12));
    const tone = colors[k % colors.length];
    tones.push(tone, colors[(k + 1) % colors.length]);
    r *= 0.99 - taper * (0.5 + random());
  }
  rings.push(ring(r * 0.9, y + tall));
  S.loft(b, rings, (i) => tones[i]);
}
