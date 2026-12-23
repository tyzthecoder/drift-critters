// Moonlight Tavern, the dark fantasy night of the Four Seasons Cup. Written the same way as everything in tracks.js.
// Drawn by hand first: up the right side, a hairpin, the long way down across the map, round the bottom left, over the bridge and
// round the ruins, through the castle's double loop and back down to the tavern. Theme 'moonlight' (js/themes/moonlight.js) builds what you see.
//
// Three storeys where the roads cross: the undercroft (0 m), the viaduct (6 m) and Moonfall Bridge / the ramparts (12 to 14 m).

const KEEP = [40, 24]; // the middle of the Royal Citadel's double loop
// round the keep, degrees anticlockwise from the right; radius and height ease from the first to the second number
const ring = ([r0, r1], from, to, step, [h0, h1], tag) => {
  const points = [];
  for (let k = 0, n = Math.round((to - from) / step); k <= n; k++) {
    const a = (from + (to - from) * k / n) * Math.PI / 180, t = k / n, r = r0 + (r1 - r0) * t * t * (3 - 2 * t);
    points.push([KEEP[0] + Math.cos(a) * r, KEEP[1] + Math.sin(a) * r, h0 + (h1 - h0) * t, tag]);
  }
  return points;
};

export const MOONLIGHT = {
  id: 'moonlight', name: 'Moonlight Tavern', blurb: 'Past the old inn, through the citadel, under a moon that watches', seed: 61,
  theme: 'moonlight',
  ownLook: true, // the theme draws everything
  levelMouths: true, // the routes leave the leaning bends on the same plane as the road
  width: 15,
  hills: 1.6, ring: 8, water: -2.6,
  lakes: [{ at: [8, -58], size: [21, 40] }, { at: [-44, -42], size: [28, 7] }, { at: [-2, 92], size: [70, 46] }, { at: [-120, 40], size: [32, 60] }], // the valley under Moonfall Bridge, and the great lake to the north
  road: [
    // A. the tavern, then up past the castle's outer wall into B. the Whispering Woods, and round the hairpin
    [87, -39, 2], [93, -17, 2.4], [102, 4, 3], [101, 27, 3.8], [93, 48, 4.8], [97, 68, 5.4], [93, 88, 5.6], [76, 97, 5], [61, 87, 3.4],
    // the long way down, S-bends all the way: under the citadel, the viaduct and the bridge
    [60, 67, 1.4], [58, 49, 0.2, 'tunnel'], [45, 36, 0, 'tunnel'], [28, 27, 0, 'tunnel'], [16, 14, 0], [0, 4, 0], [-18, 2, 0], [-35, -6, 0], [-49, -21, 0], [-67, -26, 0], [-84, -27, 0.3],
    // round the bottom left and up through the trees
    [-101, -35, 0.8], [-107, -53, 1.4], [-96, -69, 2.2], [-77, -69, 3.2], [-59, -60, 4.9], [-40, -60, 6.6], [-22, -58, 8.4], [-11, -45, 10.4],
    // D. Moonfall Bridge
    [-12, -28, 12, 'deck'], [-16, -10, 12.4, 'deck'], [-20, 9, 12.4, 'deck'],
    // E. the Arcane Ruins: the left loop
    [-29, 27, 12, ''], [-48, 35, 11.4], [-67, 28, 10.6], [-74, 10, 9.6], [-66, -7, 8.4], [-49, -14, 7.2, 'deck'],
    // the viaduct, under the bridge and into C. the Royal Citadel
    [-30, -13, 6.4, 'deck'], [-12, -14, 6.3, 'deck'], [6, -10, 6.3, 'deck'], [23, 0, 6.4, 'deck'],
    ...ring([18.5, 18.5], -80, 226, 34, [6.4, 12.3], 'deck'),
    ...ring([19.5, 36], 260, 340, 27, [13.7, 13.8], 'deck'),
    ...ring([36, 36], 8, 182, 29, [13.8, 13.6], 'deck'),
    // F. down from the ramparts to the tavern
    [7, 5, 13.6, 'deck'], [13, -13, 13, 'deck'], [25, -29, 11.2, 'deck'], [34, -46, 8.8, 'deck'], [46, -63, 6], [62, -76, 3.4], [81, -75, 2.2], [91, -59, 2],
  ],
  routes: [
    // the castle's outer courtyard, through its gatehouse and round the well
    { name: 'Castle Courtyard', style: 'bailey', hard: 2, width: 9.5, paved: true, pads: [0.26, 0.5, 0.78],
      points: [[88.5, -33], [98, -24, 0.1], [110, -16, 0.3], [119, -5, 0.6], [119.5, 9, 0.8], [116.7, 22, 0.8], [118, 35, 0.6], [115.5, 48, 0.4], [107, 58, 0.2], [96.5, 66]] },
    // through the camp where the knights sit round their fires
    { name: "Knights' Rest", style: 'rest', hard: 2, width: 9.5, paved: true, pads: [0.5],
      points: [[-94, -70], [-81.5, -78, 0], [-68, -84, 0.1], [-54, -80, 0.2], [-41, -82, 0.1], [-28, -76, 0], [-18, -65, 0], [-12, -50]] },
  ],
  // a timber launch by the castle wall, and off the crown of Moonfall Bridge straight at the moon (wide: from wall to wall, so no kart can wedge itself in beside it)
  ramps: [{ at: [100.5, 27], length: 13, height: 2 }, { point: 27, offset: 4, length: 12, height: 2, wide: 8.5 }],
  pads: [{ at: [60, 67], side: 0 }, { at: [-35, -6], side: 2 }, { point: 27, offset: -16 }, { point: 51, offset: 0 }],
  scatter: [], scenery: {},
  look: {
    night: true, music: { tune: 'moonlight' },
    skyTop: '#1a1a6a', horizon: '#33307e', fog: [55, 290],
    sun: '#cdd6ff', sunPower: 2.5, ambient: [0.5, 0.48, 0.95], ambientPower: 2.1, water: '#1c2f7a',
    light: [9, 27, 32],                                     // where the moonlight falls from
    painted: { sky: 'models/sky/night.webp', moon: 'models/sky/moon.webp', at: [0.2, 0.40, 1] }, // js/themes/night-sky.js
    backdrop: [{ kind: 'peaks', color: '#2a2a72', height: [16, 46], haze: 0.55 }, { kind: 'peaks', color: '#191a4c', height: [6, 24], haze: 0.35 }],
    air: { kind: 'firefly', colors: ['#ffd98a', '#9fd8ff', '#c9a6ff'], count: 80 },
    rail: { height: 1, colors: ['#77738f', '#666280'] },
    grass: ['#2f6b5c', '#24524c'], road: ['#77738a', '#6e6a82'], line: '#cfc9dd', curbs: ['#6a6388', '#a7a2be'], dirt: ['#85705f', '#6f5c4f'],
    planks: ['#5d4634', '#4b382b'], pillar: ['#6c6884', '#5b5774'], ramp: ['#7a5a3c', '#5f4530'], gate: ['#4f5063', '#8573a8'],
    barrier: { height: 0.95, colors: ['#77738f', '#666280'] }, tunnel: ['#5b5774', '#4d4964', '#ffb35c'], tufts: ['#2f6b5c', '#3f8a72'],
  },
};
