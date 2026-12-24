import * as THREE from 'three';
import { Builder, COLORED, onMap } from '../builder.js?v=20261228-clubhouse';
import * as S from '../shapes.js?v=20261228-clubhouse';

// Outback Oasis and the other desert tracks: a step pyramid full of treasure (and mummies),
// ancient towers, palms round the oasis, cacti, and sand pits that suck you in.
export const DESERT = {
  pitPull: 30,       // m/s² pulling towards the middle of a sand pit, at its edge it fades to nothing
  pitSwirl: 9,       // m/s² sideways, so it feels like a whirlpool
  pitDrag: 0.7,      // speed lost per second inside the pit (more towards the middle)
  pitCoreDrag: 3.2,  // and right in the middle
  mummyRadius: 0.8,  // metres: about as wide as they look with their arms out
  mummyKnock: 0.2,   // share of speed lost when you hit one
  mummySpeed: 0.25,  // how fast they shuffle across the road...
  mummyWait: 1.7,    // ...and how much of that they stand by the wall instead: 1 is hardly at all
};

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const { lerp } = THREE.MathUtils;

export function boxAt(build, x, y, z, w, h, d, color, turn = 0) {
  const sin = Math.sin(turn), cos = Math.cos(turn);
  const at = (a, b, yy) => v(x + a * cos + b * sin, yy, z - a * sin + b * cos);
  const ring = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  build.box(ring.map(([a, b]) => at(a, b, y)), ring.map(([a, b]) => at(a, b, y + h)), color);
}

// a little round-ish shape: n sided prism from y0 to y1, radius r0 at the bottom and r1 at the top
export function prism(build, x, y0, z, r0, y1, r1, sides, color, top = color) {
  for (let k = 0; k < sides; k++) {
    const a0 = k / sides * Math.PI * 2, a1 = (k + 1) / sides * Math.PI * 2;
    const p = (r, a, y) => v(x + Math.sin(a) * r, y, z + Math.cos(a) * r);
    build.quad(p(r0, a0, y0), p(r0, a1, y0), p(r1, a1, y1), p(r1, a0, y1), color, v(Math.sin((a0 + a1) / 2), 0, Math.cos((a0 + a1) / 2)));
    if (r1 > 0.01) build.tri(v(x, y1, z), p(r1, a0, y1), p(r1, a1, y1), top);
  }
}

export function palm(build, x, y, z, height, lean, random, look) {
  let px = x, pz = z, py = y;
  const dir = random() * Math.PI * 2, pieces = 6;
  for (let k = 0; k < pieces; k++) { // a curved trunk of rings
    const nx = px + Math.sin(dir) * lean / pieces * (k + 1) * 0.4, nz = pz + Math.cos(dir) * lean / pieces * (k + 1) * 0.4, ny = py + height / pieces;
    for (let s = 0; s < 5; s++) {
      const a0 = s / 5 * Math.PI * 2, a1 = (s + 1) / 5 * Math.PI * 2, r0 = 0.32 - k * 0.025, r1 = r0 - 0.03;
      build.quad(v(px + Math.sin(a0) * r0, py, pz + Math.cos(a0) * r0), v(px + Math.sin(a1) * r0, py, pz + Math.cos(a1) * r0),
        v(nx + Math.sin(a1) * r1, ny, nz + Math.cos(a1) * r1), v(nx + Math.sin(a0) * r1, ny, nz + Math.cos(a0) * r1), look.trunk[k % 2], v(Math.sin(a0), 0, Math.cos(a0)));
    }
    [px, py, pz] = [nx, ny, nz];
  }
  for (let f = 0; f < 7; f++) { // drooping fronds
    const a = f / 7 * Math.PI * 2 + random() * 0.4, len = 2.6 + random() * 0.8;
    const side = v(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(0.45);
    const mid = v(px + Math.sin(a) * len * 0.55, py + 0.5, pz + Math.cos(a) * len * 0.55);
    const tip = v(px + Math.sin(a) * len, py - 1.1, pz + Math.cos(a) * len);
    const base = v(px, py + 0.1, pz);
    build.tri(base, mid.clone().add(side), mid.clone().sub(side), look.frond[f % 2], v(0, 1, 0));
    build.tri(mid.clone().add(side), tip, mid.clone().sub(side), look.frond[(f + 1) % 2], v(0, 1, 0));
  }
  boxAt(build, px, py - 0.5, pz, 0.5, 0.5, 0.5, look.trunk[0]); // coconuts
}

// ribbed, round on top, with arms that bend upwards and here and there a flower
function cactus(build, x, y, z, size, random, look) {
  const c = look.cactus, turn = random() * 6.3, sin = Math.sin(turn), cos = Math.cos(turn), rib = (i, j) => c[j % 2];
  const limb = (points) => S.tube(build, points.map(([out, up, r]) => [x + sin * out * size, y + up * size, z + cos * out * size, r * size]), rib, 10);
  limb([[0, -0.3, 0.36], [0, 0.4, 0.4], [0, 2.2, 0.38], [0, 2.9, 0.33], [0, 3.2, 0.2], [0, 3.28, 0.05]]);
  if (random() < 0.4) S.ball(build, v(x, y + 3.32 * size, z), [0.2 * size, 0.12 * size, 0.2 * size], '#e88aa0', { sides: 7, rings: 3 });
  for (const side of [-1, 1]) {
    if (random() < 0.25) continue;
    const h = 1.1 + random() * 0.8, up = 0.8 + random() * 0.6;
    limb([[side * 0.2, h, 0.2], [side * 0.68, h + 0.02, 0.23], [side * 0.9, h + 0.2, 0.24], [side * 0.95, h + 0.55, 0.25], [side * 0.95, h + up, 0.22], [side * 0.95, h + up + 0.2, 0.05]]);
  }
}

// a cute mummy, about 1.7 m tall, facing +Z: wound in ridged bandages, arms out, one bandage come loose
export function mummyGeometry() {
  const b = new Builder();
  const wraps = ['#efe4c8', '#d9cba8', '#e6d9bb'], gap = '#b8a888', ink = '#2f2836', loose = '#cbbd99';
  const band = (i) => (i % 2 ? gap : wraps[(i >> 1) % 3]);  // a raised strip, then the dark seam under the next one
  const ridged = (from, to, r0, r1, n) => {                // a profile that bulges for each strip of bandage
    const out = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n, y = from + (to - from) * t, r = r0 + (r1 - r0) * Math.sin(t * Math.PI * 0.9 + 0.15);
      out.push([r * 0.94, y], [r, y + (to - from) / n * 0.45]);
    }
    return out;
  };
  for (const s of [-1, 1]) {                                                                   // two stiff legs
    S.lathe(b, ridged(0.02, 0.62, 0.11, 0.13, 4), band, { sides: 7, at: v(s * 0.13, 0, 0) });
    S.block(b, s * 0.13 - 0.11, s * 0.13 + 0.11, 0, 0.1, -0.1, 0.17, wraps[1], 0.04);          // feet
  }
  S.lathe(b, [[0.2, 0.55], ...ridged(0.6, 1.12, 0.27, 0.33, 6), [0.2, 1.2]], band, { sides: 9, squash: 0.78 }); // body, a bit hunched
  S.ball(b, v(0, 1.4, 0.05), [0.29, 0.28, 0.27], (i) => band(i + 1), { sides: 9, rings: 7 });  // head, wrapped in strips
  S.ball(b, v(0, 1.4, 0.09), [0.25, 0.06, 0.25], ink, { sides: 9, rings: 3 });                 // a dark gap across the face...
  for (const s of [-1, 1]) {
    S.ball(b, v(s * 0.09, 1.405, 0.335), [0.05, 0.035, 0.02], '#ffe29a', { sides: 6, rings: 3 }); // ...and two glowing eyes in it
    const arm = [[s * 0.28, 1.02, 0.0, 0.095], [s * 0.33, 0.98, 0.28, 0.085], [s * 0.3, 0.98, 0.56, 0.075]];
    S.tube(b, arm, (i) => band(i + (s > 0 ? 1 : 0)), 6);                                        // arms reaching out
    S.ball(b, v(s * 0.29, 0.97, 0.63), [0.08, 0.07, 0.09], wraps[0], { sides: 6, rings: 3 });  // hands
  }
  S.tube(b, [[0.12, 1.62, 0.12, 0.03], [0.3, 1.5, -0.08, 0.03], [0.36, 1.2, -0.24, 0.025], [0.34, 0.85, -0.32, 0.02]], loose, 4); // a bandage come loose behind
  S.tube(b, [[-0.3, 0.92, 0.5, 0.022], [-0.36, 0.76, 0.46, 0.02], [-0.38, 0.6, 0.5, 0.015]], loose, 4); // and one dangling off an arm
  return b.mesh(COLORED).geometry;
}

// a skeleton that shuffles about with the mummies, about 1.7 m tall, facing +Z
export function skeletonGeometry() {
  const b = new Builder();
  const bone = '#eee7d3', shade = '#c9bda4', ink = '#2f2836', glow = '#ffe29a';
  S.ball(b, v(0, 1.45, 0.02), [0.25, 0.24, 0.24], bone, { sides: 9, rings: 6 });                // skull
  S.ball(b, v(0, 1.3, 0.1), [0.17, 0.1, 0.15], shade, { sides: 8, rings: 3 });                  // jaw
  for (const s of [-1, 1]) {
    S.ball(b, v(s * 0.1, 1.47, 0.2), [0.075, 0.075, 0.05], ink, { sides: 7, rings: 3 });       // deep eye sockets...
    S.ball(b, v(s * 0.1, 1.47, 0.245), [0.03, 0.03, 0.015], glow, { sides: 5, rings: 3 });     // ...with a glint in each
  }
  S.tri(b, v(-0.03, 1.37, 0.255), v(0.03, 1.37, 0.255), v(0, 1.42, 0.255), ink, v(0, 0, 1));     // nose hole
  for (let k = -2; k <= 2; k++) S.block(b, k * 0.045 - 0.016, k * 0.045 + 0.016, 1.3, 1.36, 0.2, 0.25, '#fbf6ec', 0.01); // teeth
  S.tube(b, [[0, 1.3, -0.03, 0.04], [0, 1.1, -0.06, 0.045], [0, 0.85, -0.05, 0.045], [0, 0.62, 0, 0.045]], (i) => (i % 2 ? shade : bone), 5); // spine
  for (const [y, w] of [[1.12, 0.22], [1.02, 0.21], [0.92, 0.19], [0.82, 0.16]]) {              // ribs round the front
    S.tube(b, [[-w * 0.6, y + 0.03, -0.06, 0.022], [-w, y, 0.04, 0.025], [-w * 0.7, y - 0.03, 0.15, 0.025], [0, y - 0.04, 0.19, 0.022],
      [w * 0.7, y - 0.03, 0.15, 0.025], [w, y, 0.04, 0.025], [w * 0.6, y + 0.03, -0.06, 0.022]], bone, 4);
  }
  S.tube(b, [[0, 1.15, 0.17, 0.03], [0, 0.88, 0.2, 0.025]], bone, 4);                           // breastbone
  S.ball(b, v(0, 0.62, 0.0), [0.2, 0.1, 0.13], bone, { sides: 8, rings: 3 });                   // pelvis
  S.tube(b, [[-0.26, 1.18, -0.02, 0.03], [0.26, 1.18, -0.02, 0.03]], bone, 4);                  // collarbones
  for (const s of [-1, 1]) {
    S.tube(b, [[s * 0.28, 1.17, -0.02, 0.035], [s * 0.32, 0.97, 0.2, 0.03], [s * 0.3, 0.98, 0.48, 0.026]], bone, 5); // arms reaching out
    S.ball(b, v(s * 0.32, 0.97, 0.2), 0.045, shade, { sides: 5, rings: 3 });                     // elbows
    S.ball(b, v(s * 0.3, 0.97, 0.53), [0.06, 0.035, 0.07], bone, { sides: 6, rings: 3 });        // hands...
    for (const f of [-1, 0, 1]) S.tube(b, [[s * 0.3 + f * 0.03, 0.97, 0.58, 0.012], [s * 0.3 + f * 0.035, 0.94, 0.66, 0.01]], bone, 4); // ...with bony fingers
    S.tube(b, [[s * 0.12, 0.6, 0, 0.04], [s * 0.13, 0.32, 0.03, 0.035], [s * 0.13, 0.06, 0, 0.03]], bone, 5); // legs
    S.ball(b, v(s * 0.13, 0.32, 0.03), 0.05, shade, { sides: 5, rings: 3 });                     // knees
    S.block(b, s * 0.13 - 0.07, s * 0.13 + 0.07, 0, 0.06, -0.06, 0.16, bone, 0.02);             // feet
  }
  return b.mesh(COLORED).geometry;
}

export function buildDesert(track) {
  const { main, look, random, plan } = track;
  const build = new Builder();
  const stone = new Builder(); // towers, the pyramid and its doorways: the camera won't go through these
  const groundAt = (x, z) => track.groundHeight(x, z);
  const clear = (x, z, room) => track.roadEdge(x, z).off > room;

  // ---- ancient towers: tall, crumbling, slightly leaning
  for (const { at, height = 18, width = 4 } of plan.towers ?? []) {
    const c = onMap(at), y = groundAt(c.x, c.z) - 0.5;
    let h = y, w = width;
    const tiers = Math.round(height / 3);
    for (let k = 0; k < tiers; k++) {
      const tall = 3 + random() * 0.6;
      boxAt(stone, c.x + (random() - 0.5) * 0.2, h, c.z + (random() - 0.5) * 0.2, w, tall, w, look.stone[k % 2], random() * 0.08);
      if (k % 2 === 1) boxAt(stone, c.x, h + tall - 0.4, c.z, w + 0.5, 0.4, w + 0.5, look.stone[2]); // ledge
      h += tall;
      w *= 0.94;
    }
    for (let k = 0; k < 4; k++) if (random() < 0.7) boxAt(build, c.x + (k % 2 - 0.5) * w * 0.6, h, c.z + (Math.floor(k / 2) - 0.5) * w * 0.6, w * 0.35, 0.8 + random() * 1.4, w * 0.35, look.stone[1]); // broken top
    for (let k = 0; k < 5; k++) { // fallen blocks
      const a = random() * 6.3, r = width + random() * 4, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r;
      if (clear(x, z, 2)) { boxAt(build, x, groundAt(x, z) - 0.2, z, 1.2, 0.9, 1.6, look.stone[k % 2], random() * 3); track.addPost(x, z, 0.8, groundAt(x, z) + 0.7); }
    }
    track.addPost(c.x, c.z, width * 0.6);
  }

  // ---- the step pyramid: solid terraces outside, the road runs through a torch-lit hall inside
  for (const { at, size: [width, depth], steps = 6, step = 4.5 } of plan.pyramids ?? []) {
    const c = onMap(at), y = track.groundY - 1;
    // The lower terraces need real openings, not a solid box intersecting the tunnel.
    // Cut the entire road corridor, including the approach before the tunnel tag.
    const roadNear = (x, z, padding = 0) => main.samples.some((p) =>
      (p.x - x) ** 2 + (p.z - z) ** 2 < (main.edge + 2 + padding) ** 2);
    const terrace = (w, d, base, h, color) => {
      if (base >= 6.5) { boxAt(stone, c.x, base, c.z, w, h, d, color); return; }
      const nx = Math.ceil(w / 2), nz = Math.ceil(d / 2), dx = w / nx, dz = d / nz;
      const padding = Math.hypot(dx, dz) / 2;
      // Merge each row of solid cells into one masonry block to keep the geometry cheap.
      for (let iz = 0; iz < nz; iz++) {
        const z = c.z - d / 2 + (iz + 0.5) * dz;
        let first = -1;
        for (let ix = 0; ix <= nx; ix++) {
          const x = c.x - w / 2 + (ix + 0.5) * dx;
          const solid = ix < nx && !roadNear(x, z, padding);
          if (solid && first < 0) first = ix;
          if (!solid && first >= 0) {
            boxAt(stone, c.x - w / 2 + (first + ix) * dx / 2, base, z, (ix - first) * dx, h, dz, color);
            first = -1;
          }
        }
      }
    };
    for (let k = 0; k < steps; k++) {
      const shrink = k / steps, w = width * (1 - shrink * 0.85), d = depth * (1 - shrink * 0.85);
      const base = y + k * step;
      terrace(w, d, base, step, look.stone[k % 2]);
      terrace(w + 0.6, d + 0.6, base + step - 0.35, 0.35, look.stone[2]);
    }
    boxAt(build, c.x, y + steps * step, c.z, width * 0.12, step * 0.8, depth * 0.12, look.gold[0]);
    // Keep collision walls out of the road even where a tunnel tag starts a little late.
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c.x + a * width / 2, c.z + b * depth / 2]);
    corners.forEach(([ax, az], k) => {
      const [bx, bz] = corners[(k + 1) % 4], pieces = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
      for (let i = 0; i < pieces; i++) {
        const x0 = ax + (bx - ax) * i / pieces, z0 = az + (bz - az) * i / pieces, x1 = ax + (bx - ax) * (i + 1) / pieces, z1 = az + (bz - az) * (i + 1) / pieces;
        if (!roadNear((x0 + x1) / 2, (z0 + z1) / 2, 1)) track.addWall(x0, z0, x1, z1, y + steps * step, y + steps * step);
      }
    });
  }
  // doorways, treasure and torches wherever the road is a tunnel
  const torches = [];
  let lastTunnel = false;
  for (let i = 0; i <= main.segments; i++) {
    const here = main.samples[i % main.segments], s = i * main.step;
    if (!!here.tunnel !== lastTunnel) { // a big doorway frame where the road goes in or out
      for (const side of [-1, 1]) {
        const p = main.point(s, side * (main.edge + 1.8));
        boxAt(stone, p.x, p.y - 1, p.z, 2.4, 9, 2.4, look.stone[2], here.heading);
        track.addPost(p.x, p.z, 1.3, p.y + 8);
      }
      const p = main.point(s);
      boxAt(stone, p.x, p.y + 6.4, p.z, main.edge * 2 + 6, 2.4, 2.6, look.stone[2], here.heading);
      boxAt(build, p.x, p.y + 6.0, p.z, main.edge * 2 + 3, 0.5, 2.7, look.gold[1], here.heading);
    }
    lastTunnel = !!here.tunnel;
    if (!here.tunnel || i % 3) continue;
    for (const side of [-1, 1]) {
      const p = main.point(s, side * (main.edge + 0.4));
      if (random() < 0.55) { // a pile of gold coins with a jewel on top
        const big = 0.6 + random() * 0.6;
        prism(build, p.x, p.y - 0.1, p.z, 1.1 * big, p.y + 0.7 * big, 0.25 * big, 7, look.gold[i % 2], look.gold[0]);
        const jewel = look.jewels[Math.floor(random() * look.jewels.length)];
        prism(build, p.x, p.y + 0.6 * big, p.z, 0.0, p.y + 0.95 * big, 0.28, 4, jewel, jewel);
        prism(build, p.x, p.y + 1.3 * big, p.z, 0.0, p.y + 0.95 * big, 0.28, 4, jewel, jewel);
      } else if (random() < 0.5) { // a treasure chest
        boxAt(build, p.x, p.y, p.z, 1.3, 0.7, 0.9, look.chest[0], here.heading);
        boxAt(build, p.x, p.y + 0.7, p.z, 1.35, 0.35, 0.95, look.chest[1], here.heading);
        boxAt(build, p.x, p.y + 0.95, p.z, 1.0, 0.25, 0.6, look.gold[0], here.heading);
      }
      if (i % 6 === 0) {
        const t = main.point(s, side * (main.edge - 0.05), 3.4);
        boxAt(build, t.x, t.y - 0.5, t.z, 0.25, 0.6, 0.25, look.chest[1]);
        torches.push(t.add(v(0, 0.3, 0)));
      }
    }
  }
  if (torches.length) { // painted glow, not real lights
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const pen = canvas.getContext('2d'), g = pen.createRadialGradient(16, 16, 1, 16, 16, 16);
    g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#ffffff66'); g.addColorStop(1, '#ffffff00');
    pen.fillStyle = g; pen.fillRect(0, 0, 32, 32);
    const flames = new THREE.Points(new THREE.BufferGeometry().setFromPoints(torches),
      new THREE.PointsMaterial({ map: new THREE.CanvasTexture(canvas), color: '#ffb455', size: 3.2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    track.group.add(flames);
    track.animations.push((time) => { flames.material.size = 3 + Math.sin(time * 17) * 0.3 + Math.sin(time * 7.3) * 0.25; });
  }

  // ---- the oasis: palms round the lakes
  for (const { at, size: [rx, rz] } of plan.lakes ?? []) {
    const c = onMap(at);
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2 + random() * 0.3, r = 1.05 + random() * 0.25;
      const x = c.x + Math.sin(a) * rx * r, z = c.z + Math.cos(a) * rz * r;
      if (!clear(x, z, 3)) continue;
      palm(build, x, groundAt(x, z) - 0.2, z, 6 + random() * 3, 1.5 + random() * 2, random, look);
      track.addPost(x, z, 0.4, groundAt(x, z) + 6);
    }
  }
  // ---- cacti everywhere there's room
  const { x0, z0, size, nx, nz } = track.ground;
  for (let placed = 0, tries = 0; placed < (plan.cacti ?? 60) && tries < 6000; tries++) {
    const x = x0 + random() * nx * size, z = z0 + random() * nz * size, { off } = track.roadEdge(x, z);
    if (off < 4 || off > 60 || groundAt(x, z) < track.water + 0.8) continue;
    const big = 0.8 + random() * 0.8;
    cactus(build, x, groundAt(x, z), z, big, random, look);
    if (off < 30) track.addPost(x, z, 0.4 * big, groundAt(x, z) + 3 * big);
    placed++;
  }

  // ---- sand pits: a slow whirlpool drawn as spiral arms, and the pull on every car
  const pits = (plan.pits ?? []).map(({ at, radius, core = 5 }) => {
    const c = onMap(at);
    const swirl = new Builder();
    for (let arm = 0; arm < 4; arm++) {
      for (let k = 0; k < 18; k++) {
        const a0 = arm / 4 * Math.PI * 2 + k * 0.28, a1 = a0 + 0.28, r0 = lerp(core * 0.6, radius, k / 18), r1 = lerp(core * 0.6, radius, (k + 1) / 18);
        const w0 = 0.6 + k * 0.08, w1 = 0.6 + (k + 1) * 0.08;
        const p = (r, a) => v(Math.sin(a) * r, 0, Math.cos(a) * r);
        swirl.quad(p(r0 - w0, a0), p(r1 - w1, a1), p(r1 + w1, a1), p(r0 + w0, a0), look.pit[arm % 2]);
      }
    }
    for (let k = 0; k < 12; k++) swirl.tri(v(0, 0.01, 0), v(Math.sin(k / 12 * 6.283) * core, 0.01, Math.cos(k / 12 * 6.283) * core), v(Math.sin((k + 1) / 12 * 6.283) * core, 0.01, Math.cos((k + 1) / 12 * 6.283) * core), look.pit[2]);
    const mesh = swirl.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    // it lies on whatever is there, road or sand: heights all round it, looked up again as it turns
    const turns = 48, steps = 14, far = radius + 2.2, high = track.main.sample(track.main.nearest(c)).y + 8, table = new Float32Array((turns + 1) * (steps + 1));
    for (let a = 0; a <= turns; a++) for (let r = 0; r <= steps; r++) {
      const x = c.x + Math.sin(a / turns * Math.PI * 2) * r / steps * far, z = c.z + Math.cos(a / turns * Math.PI * 2) * r / steps * far;
      table[a * (steps + 1) + r] = track.raycastDown(x, high, z, 60)?.y ?? high - 8;
    }
    const spots = mesh.geometry.attributes.position, polar = Array.from({ length: spots.count }, (_, i) => [Math.atan2(spots.getX(i), spots.getZ(i)) / (Math.PI * 2) + 1, Math.min(steps - 0.001, Math.hypot(spots.getX(i), spots.getZ(i)) / far * steps)]);
    const lay = (turned) => {
      for (let i = 0; i < polar.length; i++) {
        const a = ((polar[i][0] + turned / (Math.PI * 2)) % 1 + 1) % 1 * turns, r = polar[i][1], a0 = Math.floor(a), r0 = Math.floor(r), fa = a - a0, fr = r - r0, k = a0 * (steps + 1) + r0, n = k + steps + 1;
        spots.array[i * 3 + 1] = (table[k] * (1 - fr) + table[k + 1] * fr) * (1 - fa) + (table[n] * (1 - fr) + table[n + 1] * fr) * fa;
      }
      spots.needsUpdate = true;
    };
    lay(0);
    mesh.geometry.computeBoundingSphere();
    mesh.position.set(c.x, 0.07, c.z);
    mesh.renderOrder = 1;
    track.group.add(mesh);
    track.animations.push((time) => { mesh.rotation.y = -time * 0.9; lay(-time * 0.9); });
    return { x: c.x, z: c.z, radius, core };
  });
  if (pits.length) {
    track.pits = pits; // bots steer round them
    const hazard = track.hazard;
    track.hazard = (p) => hazard?.(p) || pits.some((pit) => Math.hypot(pit.x - p.x, pit.z - p.z) < pit.radius + 2); // never put back in one
    track.forces.push((car, dt) => {
      if (!car.grounded) return;
      for (const pit of pits) {
        const dx = pit.x - car.position.x, dz = pit.z - car.position.z, distance = Math.hypot(dx, dz);
        if (distance > pit.radius || distance < 0.01) continue;
        const k = 1 - distance / pit.radius, nx = dx / distance, nz = dz / distance;
        car.velocity.x += (nx * DESERT.pitPull * k - nz * DESERT.pitSwirl * k) * dt;
        car.velocity.z += (nz * DESERT.pitPull * k + nx * DESERT.pitSwirl * k) * dt;
        const drag = Math.exp(-(DESERT.pitDrag * k + (distance < pit.core ? DESERT.pitCoreDrag : 0)) * dt);
        car.velocity.x *= drag;
        car.velocity.z *= drag;
        car.inPit = 0.3;
      }
    });
  }

  // ---- mummies shuffling to and fro inside the pyramid
  const spots = [];
  for (let i = 0; i < main.segments; i++) if (main.samples[i].tunnel && i % 9 === 4 && !track.ramps.some((r) => track.gap(r.to, i * main.step) > 0 && track.gap(r.to, i * main.step) < 75)) spots.push(i * main.step); // never where a jump comes down
  const mummies = spots.slice(0, plan.mummies ?? 6).map((s, k) => ({ s, phase: k * 1.7 + random() * 2, at: new THREE.Vector3(), turn: 0 }));
  if (mummies.length) {
    // every third one is a skeleton instead of a mummy
    const kinds = [mummyGeometry(), skeletonGeometry()].map((geometry, kind) => {
      const list = mummies.filter((_, i) => (i % 3 === 2 ? 1 : 0) === kind);
      const crowd = new THREE.InstancedMesh(geometry, COLORED, Math.max(1, list.length));
      crowd.count = list.length;
      crowd.castShadow = true;
      crowd.frustumCulled = false;
      track.group.add(crowd);
      return { crowd, list };
    });
    const dummy = new THREE.Object3D();
    const place = (time) => {
      for (const { crowd, list } of kinds) {
        list.forEach((m, i) => {
          const swing = THREE.MathUtils.clamp(Math.sin(time * DESERT.mummySpeed + m.phase) * DESERT.mummyWait, -1, 1); // shuffle from side to side
          main.point(m.s, swing * (main.half - 1.5), 0, m.at);
          const here = main.sample(m.s);
          m.turn = here.heading + Math.PI / 2 * Math.sign(Math.cos(time * DESERT.mummySpeed + m.phase));
          dummy.position.copy(m.at);
          dummy.rotation.set(Math.sin(time * 3 + m.phase) * 0.06, m.turn, Math.sin(time * 6 + m.phase) * 0.12); // waddle and lurch
          dummy.position.y += Math.abs(Math.sin(time * 6 + m.phase)) * 0.08;
          dummy.scale.setScalar(1.25);
          dummy.updateMatrix();
          crowd.setMatrixAt(i, dummy.matrix);
        });
        crowd.instanceMatrix.needsUpdate = true;
      }
    };
    track.physicsAnimations.push(place);
    place(0);
    track.mummies = mummies;
    (track.walkers ??= []).push(...mummies.map((m) => ({ s: m.s, at: m.at, radius: DESERT.mummyRadius }))); // bots steer round these
    track.forces.push((car) => {
      for (const m of mummies) {
        const dx = car.position.x - m.at.x, dz = car.position.z - m.at.z, d = Math.hypot(dx, dz);
        if (d > DESERT.mummyRadius + 0.7 || Math.abs(car.position.y - m.at.y) > 2) continue;
        car.hitHazard(dx, dz, DESERT.mummyRadius + 0.7, DESERT.mummyKnock, true);
      }
    });
  }

  const mesh = build.mesh(COLORED);
  mesh.castShadow = true;
  track.group.add(mesh);
  if (stone.positions.length) {
    const solid = stone.mesh(COLORED);
    solid.castShadow = true;
    track.group.add(solid);
    track.solids.push(solid);
  }
}

