import * as THREE from 'three';
import { Builder, COLORED } from '../builder.js?v=20270104-records';

// Things every track gets, drawn from its own layout:
//   chevron signs and tyre stacks on the outside of the big drift corners, so you can see them coming,
//   flags, painted arrows and a sign at every shortcut's way in, and a grandstand full of fans at the start.
// Numbers you might want to change:
export const DECOR = {
  cornerCurve: 1 / 34,  // corners tighter than this radius (1 / metres)...
  cornerTurn: 55,       // ...that turn at least this many degrees get chevron signs
  signGap: 9,           // metres between chevrons along a corner
  signOut: 3.6,         // metres past the road's edge (the barrier stands at 1.6)
  tyresAt: 0.5,         // tyre stacks at the apex: share of the way through the corner
  arrows: [3, 8, 13],   // metres into a shortcut where an arrow is painted on it
  flagOut: 1.4,         // metres past a shortcut's edge where its flags stand
  stand: { length: 22, rows: 4, out: 6, room: 4 }, // the grandstand: metres long, rows of fans, metres from the edge, clear metres around it
  fans: ['#d66a60', '#58aea6', '#e8bd66', '#8573a8', '#7fb2cc', '#f7efdf', '#e5959e', '#5d9b4f'],
};

const v = (x, y, z) => new THREE.Vector3(x, y, z);

// a flat-shaded box standing on a quad of corners
function slab(build, at, along, out, up, a0, a1, b0, b1, y0, y1, color) {
  const p = (a, b, y) => at.clone().addScaledVector(along, a).addScaledVector(out, b).setY(at.y + y);
  build.box([p(a0, b0, y0), p(a1, b0, y0), p(a1, b1, y0), p(a0, b1, y0)], [p(a0, b0, y1), p(a1, b0, y1), p(a1, b1, y1), p(a0, b1, y1)], color);
}

export function buildDecor(track) {
  if (track.plan.ownLook) return; // the theme has its own signs
  const { main, look, random } = track;
  const build = new Builder();
  const curbs = look.curbs, white = '#f7efdf', dark = '#2f2836';
  const ground = (x, z) => (track.plan.floating ? null : track.groundHeight(x, z));
  const surface = (x, z, y) => track.raycastDown(x, y + 3, z, 12)?.y ?? y; // whatever is drawn there: ground or a road's grass edge
  const clear = (x, z, room) => !track.nearAnyRoad(x, z, room) && (track.water === -Infinity || ground(x, z) > track.water + 0.3);
  const flat = (s) => { const p = main.sample(s); return !p.deck && !p.bridge && !p.tunnel && !p.gap && !p.stairs && !p.open; };

  // ---- chevrons and tyres round the outside of the big corners
  const n = main.segments;
  for (let i = 0; i < n;) {
    if (Math.abs(main.samples[i].curve) < DECOR.cornerCurve) { i++; continue; }
    const side = Math.sign(main.samples[i].curve);
    let j = i;
    while (j < i + n && Math.abs(main.samples[j % n].curve) >= DECOR.cornerCurve * 0.6 && Math.sign(main.samples[j % n].curve) === side) j++;
    const turn = Math.abs(main.samples.slice(i, j).reduce((a, p) => a + p.curve * main.step, 0)) * 180 / Math.PI;
    if (turn >= DECOR.cornerTurn && !track.plan.floating) {
      const s0 = i * main.step, s1 = j * main.step, outside = -side; // the outside of a left turn is on the right
      for (let s = s0 - 6; s < (s0 + s1) / 2 + 4; s += DECOR.signGap) {
        if (!flat(s) || track.barrierGap(s, outside)) continue;
        const at = main.point(s, outside * (main.edge + DECOR.signOut));
        if (!clear(at.x, at.z, DECOR.signOut - 0.6)) continue;
        const here = main.sample(s);
        // faces the traffic coming towards it; the arrows point round the corner, towards the road
        track.put(side > 0 ? 'chevron_l' : 'chevron_r', at.x, surface(at.x, at.z, main.point(s).y) - 0.05, at.z, Math.atan2(-here.tx, -here.tz));
      }
      // tyre stacks at the apex
      const apex = s0 + (s1 - s0) * DECOR.tyresAt;
      for (const k of [-4, 0, 4]) {
        if (!flat(apex + k)) continue;
        const at = main.point(apex + k, outside * (main.edge + 2.6));
        if (!clear(at.x, at.z, 1.6)) continue;
        track.put('tyres', at.x, surface(at.x, at.z, main.point(apex + k).y) - 0.05, at.z, random() * 6.3);
      }
    }
    i = Math.max(j, i + 1);
  }

  // ---- the way into every shortcut: two flags, arrows painted on it and a sign beside the main road
  for (const cut of track.cuts) {
    // Both choices are marked before the turn, while there is still time to steer.
    if (track.routesOpen) {
      const arrow = (road, s, lane, turn, color) => {
        // in short pieces, so it lies on the road over a crest or in a dip
        const paint = (a, b, c, d) => { for (let k = 0; k < 4; k++) { const at = (p, q, u) => { const z = p[1] + (q[1] - p[1]) * u; return road.point(s + z, lane + p[0] + (q[0] - p[0]) * u + turn * z, .035); }; build.quad(at(a, b, k / 4), at(a, b, (k + 1) / 4), at(d, c, (k + 1) / 4), at(d, c, k / 4), color); } };
        for (const side of [-1, 1]) paint([0, 3.6], [1.6 * side, .3], [.88 * side, .3], [0, 2]);
        paint([-.4, -3], [-.4, 2.3], [.4, 2.3], [.4, -3]);
      };
      for (const back of [39, 17]) {
        const s = cut.from - back;
        if (main.sample(s).gap || main.ramps.some(r => s >= r.from - 4 && s <= r.to + 4)) continue;
        arrow(main, s, -cut.side * main.half * .43, 0, white);
        arrow(main, s, cut.side * main.half * .43, cut.side * .43, '#ffcc46');
      }
      arrow(cut, cut.length - 24, 0, 0, '#ffcc46');
    }
    if (track.plan.split && cut === track.shortcut) continue;
    const flag = (s, d) => {
      const at = cut.point(s, d), y = at.y - 0.3, here = cut.sample(s);
      slab(build, at.setY(y), v(here.tx, 0, here.tz), v(here.lx, 0, here.lz), null, -0.07, 0.07, -0.07, 0.07, 0, 3.6, white);
      const top = at.clone().setY(y + 3.5), dir = v(here.lx, 0, here.lz).multiplyScalar(-Math.sign(d) * 1.3);
      build.tri(top, top.clone().setY(y + 2.7), top.clone().add(dir).setY(y + 3.1), curbs[0]);
      build.tri(top, top.clone().add(dir).setY(y + 3.1), top.clone().setY(y + 2.7), curbs[0]);
    };
    // the flags go where both of them are clear of the main road, the arrows from there on
    const onMain = (p) => { for (let i = 0; i < main.segments; i++) if (main.inside(i, p.x, p.z) && Math.abs(main.hit.d) < main.edge + 0.8) return true; return false; };
    let gate = 2;
    while (gate < 40 && [-1, 1].some((sgn) => onMain(cut.point(gate, sgn * (cut.half + DECOR.flagOut))))) gate++;
    if (cut.plan.flags !== false) for (const sgn of [-1, 1]) flag(gate, sgn * (cut.half + DECOR.flagOut));
    if (track.routesOpen) for (const s of DECOR.arrows.map((a) => a + gate - 3)) { // a fat chevron pointing along it
      const at = (d, k) => cut.point(s + k, d, 0.035);
      const w = cut.half * 0.7;
      build.quad(at(-w, 0), at(-w * 0.55, 0), at(0, 1.6), at(0, 1.1), white);
      build.quad(at(w * 0.55, 0), at(w, 0), at(0, 1.1), at(0, 1.6), white);
    }
    // a sign before the way in, on its side of the main road, with an arrow pointing to it
    const mouth = cut.samples[Math.min(cut.samples.length - 1, 6)], from = main.sample(cut.from);
    const side = Math.sign((mouth.x - from.x) * from.lx + (mouth.z - from.z) * from.lz) || 1;
    if (track.routesOpen) for (const back of [26, 14]) {
      const s = cut.from - back;
      if (!flat(s)) continue;
      const at = main.point(s, side * (main.edge + 3.2));
      if (!clear(at.x, at.z, 2.4)) continue;
      const here = main.sample(s);
      // pointing towards the shortcut: to the left of the driver if it leaves on the left (side 1 = left of the road)
      track.put(side > 0 ? 'arrow_l' : 'arrow_r', at.x, surface(at.x, at.z, main.point(s).y) - 0.05, at.z, Math.atan2(-here.tx, -here.tz));
    }
  }

  // ---- a grandstand of fans beside the start, on whichever side has room
  const { length, rows, out, room } = DECOR.stand;
  if (!track.plan.floating) {
    for (const side of [1, -1]) {
      const spots = [-length / 2 - 8, -8, length / 2 - 8].map((s) => main.point(s, side * (main.edge + out + rows * 1.2)));
      const ok = [-length / 2 - 8, -8, length / 2 - 8].every((s) => flat(s)) && spots.every((p) => clear(p.x, p.z, out + rows * 1.2 - room)
        && !Object.values(track.spots).some((list) => list.some((q) => q !== undefined && Math.hypot(q.x - p.x, q.z - p.z) < room + rows)));
      if (!ok) continue;
      const here = main.sample(-8), road = main.point(-8).y, along = v(here.tx, 0, here.tz), across = v(here.lx, 0, here.lz).multiplyScalar(side);
      const at = main.point(-8, side * (main.edge + out));
      at.y = Math.min(ground(at.x, at.z) ?? road, road) - 0.2;
      const base = road - at.y;
      for (let r = 0; r < rows; r++) { // rising steps of seats, fans on each
        slab(build, at, along, across, null, -length / 2, length / 2, r * 1.2, r * 1.2 + 1.2, -0.2, base + 0.6 + r * 0.7, r % 2 ? '#a59f96' : '#c9c1b4');
        for (let k = 0; k < length / 0.9 - 1; k++) {
          if (random() < 0.18) continue;
          const a = -length / 2 + 0.6 + k * 0.9 + (random() - 0.5) * 0.2, y = base + 0.6 + r * 0.7;
          const shirt = DECOR.fans[Math.floor(random() * DECOR.fans.length)];
          slab(build, at, along, across, null, a - 0.25, a + 0.25, r * 1.2 + 0.35, r * 1.2 + 0.75, y, y + 0.55, shirt);
          slab(build, at, along, across, null, a - 0.17, a + 0.17, r * 1.2 + 0.42, r * 1.2 + 0.68, y + 0.55, y + 0.85, '#e8c4a0');
          if (random() < 0.3) slab(build, at, along, across, null, a - 0.04, a + 0.04, r * 1.2 + 0.5, r * 1.2 + 0.58, y + 0.6, y + 1.3, shirt); // waving
        }
      }
      // a striped roof on posts over the back rows
      const top = base + 0.6 + rows * 0.7 + 2.2;
      for (const a of [-length / 2, 0, length / 2]) slab(build, at, along, across, null, a - 0.15, a + 0.15, rows * 1.2 - 0.3, rows * 1.2, base, top, dark);
      for (let k = 0; k < 8; k++) slab(build, at, along, across, null, -length / 2 - 0.5 + k * (length + 1) / 8, -length / 2 - 0.5 + (k + 1) * (length + 1) / 8, 0.6, rows * 1.2 + 0.3, top, top + 0.25, k % 2 ? white : curbs[0]);
      const a = at.clone().addScaledVector(along, -length / 2).addScaledVector(across, -0.2), b = at.clone().addScaledVector(along, length / 2).addScaledVector(across, -0.2);
      track.addWall(a.x, a.z, b.x, b.z, road + top, road + top);
      break;
    }
  }

  const mesh = build.mesh(COLORED);
  mesh.castShadow = true;
  track.group.add(mesh);
}
