// The three tracks. Positions are [right, up] in metres as you look at the minimap; road points add a height.
// The first road point is the start line. Sides: 1 = left of the road when driving, -1 = right.
// Things that stand on the road (ramps, pads) snap to the closest piece of road.

const LAKESIDE = {
  id: 'lakeside', name: 'Lakeside Village', blurb: 'Sunny bends around the lake', seed: 11,
  width: 14,
  hills: 1.1,
  water: -1.6,
  road: [
    [-104, -8, 0], [-104, 34, 0], [-98, 76, 1], [-70, 106, 2.5], [-28, 116, 4], [14, 108, 5], [52, 92, 4.5], [86, 62, 2.5],
    [102, 20, 1], [106, -24, 0.6], [98, -68, 0.6], [74, -90, 0.8], [52, -74, 1], [47, -44, 1], [26, -24, 0.8], [-8, -22, 0.8],
    [-40, -32, 0.8], [-56, -60, 1], [-66, -92, 1], [-92, -96, 0.6], [-105, -70, 0.2],
  ],
  bridges: [[[24, -24], [-30, -28]]],
  lakes: [{ at: [-4, 34], size: [66, 50] }, { at: [-2, -30], size: [26, 24] }],
  shortcut: { width: 6, points: [[-44, -36], [-66, -46], [-88, -50], [-105, -62]] },
  ramps: [{ at: [104, 4], length: 11, height: 1.9 }],
  pads: [{ at: [-104, 22], side: 3 }, { at: [-20, 115.5], side: -3 }, { at: [44, -38], side: 0 }],
  rails: [[[-60, 110], [40, 98], -1]],
  houses: [[-126, 4], [-128, 24, 1.7], [-126, 46], [-84, 10], [-82, 32, 1.4], [-118, 70, 1.6], [64, -44, 1.4], [86, -40, 1.5], [128, 30], [-34, 138, 1.6], [0, 134, 1.4]],
  fences: [[[-104, -24], [-103, 52], 1], [[-104, -24], [-103, 52], -1], [[70, 78], [100, 30], 1], [[-66, 108], [-20, 116], 1]],
  lamps: [[[-105, -60], [-96, 80], 1], [[-105, -48], [-98, 72], -1], [[-30, 116], [50, 93], 1], [[106, -20], [100, -60], -1]],
  cones: [[-40, -27], [-47, -44], [95, 5], [111, 5], [95, 9], [111, 9]],
  scatter: [
    ['hay', 14, { out: 1.5, within: 7, scale: [0.9, 1.2], room: 2 }], ['crate', 12, { out: 1, within: 5, scale: [0.8, 1.1], room: 1.5 }], ['barrel', 8, { out: 1, within: 5, room: 1.5 }],
    
    ['round_tree', 120, { scale: [1, 1.7], room: 3 }], ['pine', 70, { out: 10, scale: [1.1, 1.9], room: 2.5 }],
    ['bush', 110, { out: 2.5, scale: [0.8, 1.5], room: 1.2 }], ['rock', 45, { scale: [0.7, 1.7], room: 1.6 }],
  ],
  look: {
    music: { bpm: 112, root: 48, scale: 'major', chords: [0, 4, 5, 3] },
    skyTop: '#7fb6d6', horizon: '#f0e2cb', fog: [80, 260], clouds: '#fff6ea',
    sun: '#fff1da', sunPower: 2.3, ambient: [0.62, 0.74, 0.82], ambientPower: 2.2,
    grass: ['#9cc088', '#86ad78'], sand: '#e6d3a3', water: '#6db4c4',
    road: ['#8b8791', '#837f8a'], line: '#efe6d4', curbs: ['#d66a60', '#f3e6cc'], dirt: ['#c9a878', '#b08f63'],
    planks: ['#b58d68', '#9c7757'], ramp: ['#e8bd66', '#d9a951'], gate: ['#f3e6cc', '#58aea6'],
    barrier: { height: 0.95, colors: ['#d66a60', '#f3e6cc'] },
    tufts: ['#7aa26b', '#a9ca8f', '#a9ca8f', '#f5efe0', '#f0c76a', '#e5959e'],
  },
};

const AUTUMN = {
  id: 'autumn', name: 'Maple Ridge', blurb: 'Up and over the autumn hills', seed: 29,
  width: 13,
  hills: 2.2,
  road: [
    [-34, -104, 0], [4, -106, 0], [48, -100, 0.5], [90, -76, 3], [108, -34, 7], [100, 12, 11], [78, 46, 13], [98, 88, 14],
    [68, 122, 14.5], [24, 118, 14], [-20, 104, 11], [-62, 92, 8], [-96, 66, 5.5], [-102, 24, 4], [-78, -6, 4], [-42, -2, 5.5],
    [-12, 22, 8], [16, 34, 9], [36, 16, 8.5], [26, -10, 7], [-8, -26, 5], [-50, -40, 2.5], [-84, -50, 1], [-100, -78, 0], [-76, -102, 0],
  ],
  shortcut: { width: 5.5, points: [[82, 40], [72, 62, 0.8], [66, 88, 0.6], [58, 121]] },
  ramps: [{ at: [8, 114], length: 12, height: 2 }],
  pads: [{ at: [14, -106], side: -3 }, { at: [-99, 46], side: 0 }, { at: [-24, -32], side: 3 }],
  rails: [[[-12, 107], [-84, 78], -1]],
  houses: [[-52, -126, 1.6], [-14, -128], [60, -124, 1.5], [-60, 24, 1.7], [54, 58, 1.4], [-4, 60, 1.6], [132, 6, 1.6]],
  fences: [[[-70, -103], [40, -102], -1], [[-60, -103], [36, -103], 1], [[-100, 60], [-100, 12], 1], [[-40, -37], [-86, -51], 1]],
  lamps: [[[-72, -102], [60, -96], -1], [[70, 122], [30, 119], -1]],
  cones: [[0, 105], [-3, 119], [78, 41], [88, 46]],
  scatter: [
    ['hay', 18, { out: 1.5, within: 7, scale: [0.9, 1.2], room: 2 }], ['crate', 8, { out: 1, within: 5, room: 1.5 }],
    
    ['round_tree', 210, { scale: [1, 1.9], room: 2.6 }], ['pine', 130, { scale: [1, 2], room: 2.2 }],
    ['bush', 110, { out: 2.5, scale: [0.8, 1.5], room: 1.1 }], ['rock', 60, { scale: [0.8, 2], room: 1.6 }], ['pumpkin', 26, { out: 2.5, within: 20, scale: [1, 1.8], room: 1 }],
  ],
  look: {
    music: { bpm: 100, root: 53, scale: 'major', chords: [3, 0, 1, 4], swing: 0.3 },
    skyTop: '#8fb0c9', horizon: '#f4d3a6', fog: [70, 240], clouds: '#fbe8d0',
    sun: '#ffdcae', sunPower: 2.6, ambient: [0.8, 0.74, 0.74], ambientPower: 2.0,
    grass: ['#bcae68', '#a3985a'],
    road: ['#8d8279', '#857a72'], line: '#f1e2c4', curbs: ['#c4583f', '#f1dfc0'], dirt: ['#a8764f', '#8f6142'],
    planks: ['#a87b57', '#8f6748'], ramp: ['#e0a24e', '#c98a3d'], gate: ['#8f6748', '#c4583f'],
    barrier: { height: 0.95, colors: ['#8f6b52', '#a87f5f'] },
    tufts: ['#8d8a4c', '#c9b46a', '#d68a43', '#c4583f', '#e8bd66'],
    paint: { leaf: ['#e08a3c', '#d9a441', '#c9563c'], leaf_dark: ['#c26a33', '#bd8733', '#a84236'], pine: ['#7d8f4e'], pine_dark: ['#677a45'] },
  },
};

const GRAVEYARD = {
  id: 'graveyard', name: 'Gloomy Graveyard', blurb: 'A midnight race between the tombs', seed: 47,
  width: 13,
  hills: 1.3,
  road: [
    [46, -90, 0], [4, -92, 0], [-44, -90, 0], [-84, -70, 1], [-96, -32, 2.5], [-78, 2, 4], [-74, 38, 5], [-92, 70, 6],
    [-76, 102, 7], [-36, 104, 7.5], [-6, 80, 6.5], [14, 54, 5], [46, 44, 4], [70, 62, 4], [82, 94, 4.5], [110, 100, 4.5],
    [124, 72, 4], [116, 34, 3], [90, 10, 2], [52, 6, 1.5], [32, -18, 1], [52, -42, 0.5], [92, -46, 0.3], [116, -64, 0], [98, -86, 0],
  ],
  shortcut: { width: 5.5, points: [[58, 50], [80, 46, 0.6], [100, 52, 0.8], [123, 62]] },
  ramps: [{ at: [14, -92], length: 11, height: 1.9 }],
  pads: [{ at: [34, -90], side: 0 }, { at: [-58, 106], side: 3 }, { at: [30, 47], side: -3 }],
  rails: [[[-88, -66], [-82, 6], 1]],
  houses: [[-118, 12, 1.7], [30, 82, 1.5], [0, -58, 1.5], [136, 8, 1.5]],
  fences: [[[110, -78], [-40, -90], 1], [[96, -86], [-40, -90], -1], [[-74, 20], [-84, 56], 1], [[88, 9], [56, 7], 1]],
  lamps: [[[98, -86], [-60, -84], -1], [[-60, -84], [-90, 72], 1], [[-70, 104], [10, 58], -1], [[46, 44], [124, 72], -1], [[120, 46], [40, -4], -1], [[60, -44], [116, -60], 1]],
  graves: [{ at: [-30, -62], size: [9, 5] }, { at: [34, -66], size: [8, 4] }, { at: [-44, -8], size: [8, 9] }, { at: [4, 8], size: [8, 8] }, { at: [-40, 64], size: [8, 7] }, { at: [88, -16], size: [8, 5] }, { at: [96, 76], size: [4, 3] }, { at: [-120, -20], size: [5, 8] }],
  cones: [[58, 45], [54, 56]],
  scatter: [
    ['barrel', 10, { out: 1, within: 5, room: 1.5 }], ['crate', 8, { out: 1, within: 5, room: 1.5 }],
    
    ['pine', 190, { scale: [1.1, 2.1], room: 2.4 }], ['rock', 70, { scale: [0.8, 1.8], room: 1.6 }],
    ['pumpkin', 70, { out: 2, within: 26, scale: [1, 2], room: 1 }], ['bush', 60, { out: 2.5, scale: [0.8, 1.4], room: 1.2 }],
  ],
  look: {
    music: { bpm: 92, root: 50, scale: 'minor', chords: [0, 5, 2, 6], lead: 0.8 },
    skyTop: '#1d1b3a', horizon: '#57508a', fog: [40, 190], stars: true, night: true,
    sun: '#b4c2ff', sunPower: 1.7, ambient: [0.5, 0.5, 0.82], ambientPower: 1.7,
    grass: ['#6f8a78', '#5b7569'],
    road: ['#77738a', '#6e6a82'], line: '#cfc9dd', curbs: ['#8573a8', '#ddd5e6'], dirt: ['#85705f', '#6f5c4f'],
    planks: ['#7d6455', '#6a5347'], ramp: ['#e88b4e', '#cf7338'], gate: ['#4f5063', '#8573a8'],
    barrier: { height: 1.15, colors: ['#8d8a99', '#7f7c8c'] },
    tufts: ['#4f685c', '#829c88', '#8573a8'],
    paint: { leaf: ['#5f7a66'], leaf_dark: ['#4e6858'], pine: ['#4a6a66', '#57606f'], pine_dark: ['#3d5958', '#49505f'], glow: ['#ffd980'] },
  },
};

export const TRACKS = [LAKESIDE, AUTUMN, GRAVEYARD];

// ---------------------------------------------------------------- City Cup

// a spiral: from angle a0 to a1 (degrees, 0 = top of the circle on the map, clockwise), climbing from h0 to h1
const spiral = ([right, up], radius, a0, a1, h0, h1, step, tag) => {
  const points = [];
  for (let a = a0; a <= a1 + 0.01; a += step) {
    const t = (a - a0) / (a1 - a0), r = a * Math.PI / 180;
    points.push([right + Math.sin(r) * radius, up + Math.cos(r) * radius, h0 + (h1 - h0) * t, tag]);
  }
  return points;
};

// Road point tags (4th value) describe the stretch up to the next point:
//   deck = raised on pillars, roof = across the tops of buildings, gap = a hole to jump, stairs = big steps down,
//   tunnel = walls and a roof, open = no barriers. On flat tracks anything higher than 2 m becomes a deck by itself.
const PARK = [90, -82], PARK_TOP = 12.6;
const CITY_SCRAMBLE = {
  id: 'city', name: 'City Scramble', blurb: 'Car park spiral, rooftops and a big staircase', seed: 5, cup: 'city',
  theme: 'city', flat: true, ring: 0, hills: 0, offroad: 'pavement',
  width: 14,
  road: [
    [-85, 40, 0], [-85, 10, 0], [-85, -15, 0], [-81.4, -28.5, 0], [-71.5, -38.4, 0], [-58, -42, 0],        // START, BEND 1 round the roundabout
    [-30, -42, 0], [0, -42, 0], [12, -42, 0, 'tunnel'], [34, -42, 0, 'tunnel'], [55, -42, 0], [72, -48, 0.2], // TUNNEL into the car park
    ...spiral(PARK, 30, 0, 630, 0.6, PARK_TOP, 30),                                                          // HILL TURN: spiral to the top floor
    [60, -62, PARK_TOP], [60, -40, PARK_TOP], [60, -22, PARK_TOP, 'roof'], [60, -1, PARK_TOP, 'roof'],         // OVER BUILDINGS
    [60, 8, PARK_TOP, 'gap'], [60, 14, PARK_TOP - 0.6, 'roof'], [60, 30, PARK_TOP - 0.6, 'roof'], [60, 45, PARK_TOP - 0.6],
    [64, 57, PARK_TOP - 0.6], [76, 63, PARK_TOP - 0.6], [94, 63, PARK_TOP - 0.6], [103, 74, PARK_TOP - 0.6], [101, 91, PARK_TOP - 0.6],
    [87, 100, PARK_TOP - 0.6, 'stairs'], [56, 101, 6, 'stairs'], [28, 100, 0.2],                                // HILL TURN 2: down a huge staircase
    [12, 94, 0], [1, 76, 0], [-4, 52, 0], [-20, 34, 0], [-36, 50, 0], [-38, 76, 0], [-58, 90, 0], [-80, 72, 0], // BACK IN THE CITY
  ],
  shortcut: { width: 6, points: [[1, 80], [-14, 83], [-28, 82], [-37, 72]] }, // an alley through the market
  ramps: [{ point: 38, offset: -9, length: 9, height: 1.3 }],                        // up and over the gap between two roofs
  pads: [{ at: [-85, 25], side: 3 }, { at: [-12, -42], side: -3 }, { point: 36, offset: 4 }, { at: [40, 100], side: 0 }],
  carparks: [{ at: PARK, radius: 30, top: PARK_TOP }],
  roundabouts: [{ at: [-58, -15], radius: 13 }],
  parks: [[-14, 66, 14]],
  billboards: [{ at: [-30, -42], side: 1 }, { at: [-85, 0], side: -1 }, { point: 37, offset: 2, side: -1 }, { at: [-4, 58], side: -1 }],
  lamps: [[[-85, 38], [-85, -10], 1], [[-85, 38], [-85, -10], -1], [[-50, -42], [0, -42], 1], [[-50, -42], [0, -42], -1], [[12, 94], [-58, 90], -1]],
  cones: [[-12, 80], [-20, 85], [-26, 79], [1, 86], [6, 89]],
  props: [['crate', -6, 84.5], ['crate', -6.8, 85.6, 0.8], ['barrel', -9, 80], ['crate', -17, 79.5], ['barrel', -18.5, 79.8], ['crate', -23, 85.5, 1.1],
    ['crate', -23.6, 85.2, 0.7], ['barrel', -31, 76], ['bin', 3, 79], ['bin', -33, 79]],
  scatter: [
    ['bin', 30, { out: 0.8, within: 4, room: 3 }], ['crate', 16, { out: 0.8, within: 5, room: 1.4 }], ['barrel', 10, { out: 0.8, within: 5, room: 1.4 }],
    ['round_tree', 16, { out: 2.5, within: 12, scale: [0.7, 1.1], room: 7 }], ['bush', 20, { out: 2, within: 8, scale: [0.6, 1], room: 4 }]],
  look: {
    music: { bpm: 126, root: 45, scale: 'dorian', chords: [0, 3, 0, 3, 5, 4, 0, 3], swing: 0.2 },
    skyTop: '#86b9dd', horizon: '#f6e1c6', fog: [90, 300], clouds: '#fff4e6',
    sun: '#fff0d6', sunPower: 2.4, ambient: [0.66, 0.72, 0.82], ambientPower: 2.2,
    grass: ['#cfc8bc', '#c3bcaf'], water: '#7fc3cf',
    road: ['#76727c', '#706c76'], line: '#f2e2b8', curbs: ['#ece6da', '#a59f96'], dirt: ['#b3a593', '#9e917f'],
    planks: ['#b9ab98', '#a39582'], pillar: ['#c9c1b4', '#aaa295'], ramp: ['#e8bd66', '#d9a951'], gate: ['#f3e6cc', '#d66a60'],
    barrier: { height: 0.95, colors: ['#ece6da', '#d66a60'] }, rail: { height: 1.05, colors: ['#e8bd66', '#4f5f7d'] },
    tunnel: ['#b7aea2', '#a2998d', '#ffe2a0'],
    buildings: ['#f0d9b5', '#e9b9a0', '#c9dcc4', '#d6c7e3', '#f3e6cc', '#e5a88f', '#b9d3da', '#efc77f'],
    trim: ['#8f6748', '#5e6f8d', '#d66a60', '#7a8a6c'], window: '#56667f', windowLit: '#ffe3a1', shopWindow: '#7fb2cc',
    awnings: [['#d66a60', '#f7efdf'], ['#58aea6', '#f7efdf'], ['#e8bd66', '#f7efdf'], ['#8573a8', '#f7efdf']],
    ads: [['#f7efdf', '#d66a60', '#e8bd66'], ['#2f2836', '#58aea6', '#f7efdf'], ['#f7efdf', '#7fb2cc', '#e5959e']],
    lawn: ['#9cc088', '#8db37a'], tufts: [],
  },
};

TRACKS.push(CITY_SCRAMBLE);

// ---------------------------------------------------------------- Sand Desert Cup

const SAND_LOOK = {
    music: { bpm: 104, root: 52, scale: 'arabic', chords: [0, 1, 0, 6] },
  skyTop: '#a98bb8', horizon: '#ffc58c', fog: [90, 300], clouds: '#ffe0c0',
  sun: '#ffcf9a', sunPower: 2.6, ambient: [0.86, 0.72, 0.66], ambientPower: 2.0,
  grass: ['#ecc98c', '#ddb677'], sand: '#f3dcaa', water: '#56b6bd',
  road: ['#dca85e', '#d39e54'], line: '#fff1d4', curbs: ['#c9654a', '#f6e6c6'], dirt: ['#c99a62', '#b58654'],
  planks: ['#b98a5a', '#a07448'], pillar: ['#d8b27a', '#c49a63'], ramp: ['#c9654a', '#b25640'], gate: ['#f6e6c6', '#c9654a'],
  barrier: { height: 0.95, colors: ['#d8b27a', '#c49a63'] }, rail: { height: 1.0, colors: ['#d8b27a', '#c49a63'] },
  tunnel: ['#b8935c', '#a6834f', '#ffcf70'],
  stone: ['#e2be82', '#d3ad72', '#c49a63'], gold: ['#ffd65a', '#f0b93a'], jewels: ['#e2435a', '#4fb3e8', '#5fd17a', '#b56bff'],
  chest: ['#9c6a3c', '#7d5230'], trunk: ['#a7804f', '#8f6b40'], frond: ['#6aa84f', '#558f3e'], cactus: ['#6f9a58', '#5d8549'],
  pit: ['#c99a5c', '#e5c084', '#a77a45'],
  tufts: ['#c9b06a', '#b59a55', '#d9c27f'], haze: 1,
  paint: { leaf: ['#9a9a55'], leaf_dark: ['#7f8248'] },
};

const OUTBACK_OASIS = {
  id: 'oasis', name: 'Outback Oasis', blurb: 'Through the pyramid, round the oasis, past the sand pit', seed: 71, cup: 'desert',
  theme: 'desert', offroad: 'sand',
  width: 13,
  hills: 1.6,
  water: -1.4,
  road: [
    [-131, 64, 0], [-131, 22, 0], [-130, -15, 0], [-116, -41, 0], [-86, -56, 0],                     // START, TURN 1 past the towers
    [-30, -58, 0], [30, -56, 0, 'tunnel'], [45, -66, 0, 'tunnel'], [46.5, -90, 0, 'tunnel'],          // SECTION 2: into the pyramid
    [75, -97.5, 0, 'tunnel'], [116, -96, 0, 'tunnel'], [126, -75, 0, 'tunnel'], [121.5, -51, 0],
    [90, -45, 0], [64, -41, 0], [58.5, -15, 0], [64, 9, 0], [97.5, 15, 0], [127.5, 22.5, 0],
    [135, 52.5, 0], [133.5, 79, 0], [120, 95, 0], [82.5, 97.5, 0],                                    // TURN 2 past the oasis
    [22.5, 97.5, 0], [-37.5, 97.5, 0], [-97.5, 96, 0], [-124, 86, 0],                                 // SECTION 3: the sand pit
  ],
  ramps: [{ at: [-2, -57], length: 11, height: 1.9 }],
  pads: [{ at: [-131, 40], side: 3 }, { at: [59, -20], side: 0 }, { at: [70, 97], side: 3 }, { at: [-70, 97], side: 3 }],
  towers: [{ at: [-150, -48], height: 21 }, { at: [-138, -70], height: 15, width: 3.4 }, { at: [-104, -78], height: 24, width: 4.4 }, { at: [-100, -28], height: 12, width: 3 }],
  pyramids: [{ at: [86.5, -82], size: [104, 56], steps: 6, step: 4.6 }],
  lakes: [{ at: [168, 48], size: [24, 32] }],
  pits: [{ at: [-12, 91], radius: 19, core: 5 }],
  mummies: 6,
  cacti: 70,
  rails: [[[133, 70], [120, 95], 1]],
  scatter: [
    ['pot', 30, { out: 0.8, within: 6, scale: [0.9, 1.4], room: 1.5 }], ['crate', 10, { out: 1, within: 6, room: 1.5 }], ['barrel', 8, { out: 1, within: 6, room: 1.5 }],
    ['rock', 70, { scale: [0.8, 2.2], room: 2 }], ['bush', 30, { out: 3, scale: [0.6, 1.1], room: 1.5 }]],
  look: SAND_LOOK,
};

TRACKS.push(OUTBACK_OASIS);

// ---------------------------------------------------------------- Grasslands Cup finale: up in the sky

const SKY_SCALE = 1.25; // the drawing was a bit small: everything sideways is stretched by this
const sky = (points) => points.map(([r, u, h, tag]) => [r * SKY_SCALE, u * SKY_SCALE, h, tag]);
const AVIATOR_ROAD = sky([
  [95, -10, 20], [95, 30, 20], [88, 58, 20], [65, 70, 20], [30, 72, 20],                                   // START, TURN 1 under the balloon
  [0, 74, 20, 'open'], [-22, 70, 20, 'open'], [-30, 52, 20, 'open'], [-32, 30, 20, 'open'], [-36, 8, 20, 'open'], // PATH 1: sharp, no barriers
  [-42, -12, 20], [-44, -32, 15], [-34, -50, 9], [-18, -60, 4],                                             // TURN 2: down through the clouds...
  ...spiral([5, -74], 14, 0, 450, 0, -16, 30),                                                            // ...spiralling into the storm
  [24, -90, -16], [36, -97, -16], [50, -98, -16], [58, -98, -16, 'gap'], [64, -98, -16.4], [80, -97, -16.4],
  [105, -84, -12], [125, -62, -4], [128, -40, 6], [115, -28, 14], [99, -26, 18],                            // TURN 3: back up through the clouds
]);
const GAP_POINT = AVIATOR_ROAD.findIndex((p) => p[3] === 'gap');

const AVIATOR_DANGER = {
  id: 'aviator', name: 'Aviator Danger', blurb: 'Above the clouds, into the storm. Mind the edge!', seed: 93, cup: 'grass',
  theme: 'sky', flat: true, floating: true, groundY: -60, ring: 0, hills: 0, split: true,
  width: 12,
  road: AVIATOR_ROAD,
  // PATH 2: the wide, safe way round, with push panels on the outside
  shortcut: { width: 17, paved: true, points: sky([[25, 72], [30, 50], [18, 32], [-2, 28], [-14, 12], [-30, 2], [-42, -12]]) },
  pushers: [{ from: 0.12, to: 0.5, side: -1 }, { from: 0.55, to: 0.85, side: 1 }],
  ramps: [{ point: GAP_POINT, offset: -9, length: 9, height: 1.2 }],
  pads: [{ at: [-26 * SKY_SCALE, 64 * SKY_SCALE], side: 3 }, { at: [95 * SKY_SCALE, 10 * SKY_SCALE], side: 0 }, { point: GAP_POINT, offset: -20 }],
  balloons: [{ at: [80 * SKY_SCALE, 64 * SKY_SCALE] }],
  scatter: [],
  look: {
    music: { bpm: 118, root: 55, scale: 'lydian', chords: [0, 1, 5, 4], lead: 0.9 },
    skyTop: '#7f6fb5', horizon: '#ffb3a3', fog: [140, 420], clouds: '#fff0f2',
    sun: '#ffd8c8', sunPower: 2.4, ambient: [0.86, 0.76, 0.84], ambientPower: 2.2,
    grass: ['#e6d6b6', '#dfcdab'], dirt: ['#d8c6a3', '#c4b190'],
    road: ['#e6d6b6', '#dccaa6'], line: '#fff8ee', curbs: ['#e58fa0', '#fff3e6'],
    planks: ['#c4b190', '#b09d7c'], pillar: ['#d8c6a3', '#c4b190'], ramp: ['#e58fa0', '#d27c8e'], gate: ['#fff3e6', '#e58fa0'],
    barrier: { height: 0.9, colors: ['#fff3e6', '#e58fa0'] }, rail: { height: 0.9, colors: ['#fff3e6', '#e58fa0'] },
    stormFog: '#2b2f45', stormClouds: '#4a4f68', stormFloor: '#22263a',
    balloon: ['#e5959e', '#f7efdf', '#7fb2cc', '#e8bd66'], basket: ['#a8764f', '#8f6142'], rope: '#d9c7a5', push: ['#ff9a3d', '#ffcf70', '#fff3e6'],
    tufts: [],
  },
};

TRACKS.push(AVIATOR_DANGER);

// Grand Prix cups: four races each, run in this order. Classic tracks fill the gaps until each cup has its own four.
export const CUPS = [
  { id: 'city', name: 'City Cup', badge: '🏙', tracks: ['lakeside', 'graveyard', 'autumn', 'city'] },
  { id: 'desert', name: 'Sand Desert Cup', badge: '🏜', tracks: ['autumn', 'lakeside', 'graveyard', 'oasis'] },
  { id: 'grass', name: 'Grasslands Cup', badge: '🌿', tracks: ['graveyard', 'autumn', 'lakeside', 'aviator'] },
];
