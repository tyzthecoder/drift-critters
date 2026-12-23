// The three tracks. Positions are [right, up] in metres as you look at the minimap; road points add a height.
// The first road point is the start line. Sides: 1 = left of the road when driving, -1 = right.
// Things that stand on the road (ramps, pads) snap to the closest piece of road.

const LAKESIDE = {
  id: 'lakeside', name: 'Lakeside Village', blurb: 'Sunny bends around the lake', seed: 11,
  scenery: { beach: { palms: 0, umbrellas: 10 }, boats: 3, balloons: 4 },
  width: 15,
  hills: 1.1,
  water: -1.6,
  road: [
    [-104, -8, 0], [-104, 34, 0], [-98, 76, 1], [-70, 106, 2.5], [-28, 116, 4], [14, 108, 5], [52, 92, 4.5], [86, 62, 2.5],
    [102, 20, 1], [106, -24, 0.6], [98, -68, 0.6], [74, -90, 0.8], [52, -74, 1], [47, -44, 1], [26, -24, 0.8], [-8, -22, 0.8],
    [-40, -32, 0.8], [-56, -60, 1], [-66, -92, 1], [-92, -96, 0.6], [-105, -70, 0.2],
  ],
  bridges: [[[24, -24], [-30, -28]]],
  lakes: [{ at: [-4, 34], size: [66, 50] }, { at: [-2, -30], size: [26, 24] }],
  shortcut: { width: 6, flags: false, points: [[-44, -36], [-62, -46], [-80, -52], [-96, -54], [-104, -46]] }, // a dirt track along the lake shore
  routes: [{ width: 6, points: [[105, -35], [101, -46], [92, -54], [80, -59], [67, -59], [55, -54], [47, -44]] }], // the farm track behind the houses
  // The grassy finish approach is an alternate checkpoint corridor, not a paved road.
  // It joins before the start line, so the real line still has to be crossed.
  progressRoutes: [{
    from: { point: 16 }, to: { point: 0, offset: -6 }, width: 50,
    points: [[-59, -26], [-79, -23], [-94, -22]],
  }],
  ramps: [{ at: [104, 4], length: 13, height: 2.1 }, { at: [0, 112], length: 13, height: 2.1 }],
  pads: [{ at: [-104, 22], side: 3 }, { at: [-20, 115.5], side: -3 }, { at: [44, -38], side: 0 }],
  rails: [[[-60, 110], [40, 98], -1]],
  // Shorten the dry outside barrier at the left bend before the bridge.
  barrierGaps: [{ from: { point: 13, offset: -21 }, to: { point: 13, offset: -4 }, side: -1 }],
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
    backdrop: [{ kind: 'peaks', color: '#8fa9c4', height: [22, 74], snow: 57, haze: 0.34 }, { kind: 'hills', color: '#7fa58c', height: [12, 30], haze: 0.36 }],
    air: { kind: 'pollen', colors: ['#fffbe6', '#ffffff'] },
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
  scenery: { herd: 6, leafpiles: 60, balloons: 5 },
  width: 16,
  hills: 2.2,
  road: [
    [-34, -104, 0], [4, -106, 0], [48, -100, 0.5], [90, -76, 3], [108, -34, 7], [100, 12, 11], [78, 46, 13], [98, 88, 14],
    [68, 122, 14.5], [24, 118, 14], [-20, 104, 11], [-62, 92, 8], [-96, 66, 5.5], [-102, 24, 4], [-78, -6, 4], [-42, -2, 5.5],
    [-12, 22, 8], [16, 34, 9], [36, 16, 8.5], [26, -10, 7], [-8, -26, 5], [-50, -40, 2.5], [-84, -50, 1], [-100, -78, 0], [-76, -102, 0],
  ],
  shortcut: { pads: [0.1, 0.38, 0.7], width: 5.5, points: [[82, 40], [72, 62, 0.8], [66, 88, 0.6], [58, 121]] },
  routes: [{ width: 6, points: [[106, -46], [100, -20], [75, 13], [38, 45], [-3, 73], [-41, 89], [-68, 89]] }], // over the ridge, between the two valleys
  ramps: [{ at: [8, 114], length: 14, height: 2.2 }, { at: [-36, 1], length: 13, height: 2.1 }],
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
    backdrop: [{ kind: 'peaks', color: '#b08fa0', height: [20, 62], haze: 0.45 }, { kind: 'hills', color: '#c98a52', height: [14, 34], haze: 0.34 }],
    air: { kind: 'leaf', colors: ['#e08a3c', '#d9a441', '#c9563c', '#b5452f'] },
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
  scenery: { ghosts: 14, mausoleums: 5, deadTrees: 34, irongates: [0.045, 0.52] },
  width: 16,
  hills: 1.3,
  road: [
    [46, -90, 0], [4, -92, 0], [-44, -90, 0], [-84, -70, 1], [-96, -32, 2.5], [-78, 2, 4], [-74, 38, 5], [-92, 70, 6],
    [-76, 102, 7], [-36, 104, 7.5], [-6, 80, 6.5], [14, 54, 5], [46, 44, 4], [70, 62, 4], [82, 94, 4.5], [110, 100, 4.5],
    [124, 72, 4], [116, 34, 3], [90, 10, 2], [52, 6, 1.5], [32, -18, 1], [52, -42, 0.5], [92, -46, 0.3], [116, -64, 0], [98, -86, 0],
  ],
  shortcut: { pads: [0.1, 0.6], width: 5.5, points: [[44, 44], [62, 44, 0.4], [80, 46, 0.6], [98, 51, 0.8], [113, 54, 0.6], [121, 49]] }, // through the crypt garden
  routes: [{ width: 6, points: [[-12, -92], [-35, -76], [-48, -36], [-53, 14], [-49, 62], [-38, 93], [-20, 94]] }], // straight through the old graves
  ramps: [{ at: [14, -92], length: 13, height: 2.1 }],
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
    backdrop: [{ kind: 'peaks', color: '#3a3763', height: [24, 78], haze: 0.35 }, { kind: 'hills', color: '#2f3a52', height: [14, 30], haze: 0.25 }],
    air: { kind: 'firefly', colors: ['#9dffc8', '#c8ffe0'], count: 45 },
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
  scenery: { stringlights: true },
  theme: 'city', flat: true, ring: 0, hills: 0, offroad: 'pavement',
  width: 17,
  road: [
    [-85, 40, 0], [-85, 10, 0], [-85, -15, 0], [-81.4, -28.5, 0], [-71.5, -38.4, 0], [-58, -42, 0],        // START, BEND 1 round the roundabout
    [-30, -42, 0], [0, -42, 0], [12, -42, 0, 'tunnel'], [34, -42, 0, 'tunnel'], [55, -42, 0], [72, -48, 0.2], // TUNNEL into the car park
    ...spiral(PARK, 30, 0, 630, 0.6, PARK_TOP, 30),                                                          // HILL TURN: spiral to the top floor
    [60, -62, PARK_TOP], [60, -40, PARK_TOP], [60, -22, PARK_TOP, 'roof'], [60, -1, PARK_TOP, 'roof'],         // OVER BUILDINGS
    [60, 8, PARK_TOP, 'gap'], [60, 14, PARK_TOP - 0.6, 'roof'], [60, 30, PARK_TOP - 0.6, 'roof'], [60, 45, PARK_TOP - 0.6],
    [64, 57, PARK_TOP - 0.6], [76, 63, PARK_TOP - 0.6], [94, 63, PARK_TOP - 0.6], [103, 74, PARK_TOP - 0.6], [101, 91, PARK_TOP - 0.6],
    [87, 100, PARK_TOP - 0.6, 'stairs'], [56, 101, 6, 'stairs'], [28, 100, 0.2],                                // HILL TURN 2: down a huge staircase
    [12, 94, 0], [1, 76, 0], [-4, 52, 0], [-10, 38, 0], [-22, 31, 0], [-33, 39, 0], [-37, 56, 0], [-38, 76, 0], [-58, 90, 0], [-80, 72, 0], // BACK IN THE CITY
  ],
  shortcut: { width: 6, points: [[20, 97], [4, 95], [-12, 95], [-28, 95], [-44, 93], [-58, 89]] }, // an alley through the market
  routes: [{ pads: [0.12, 0.42, 0.72], width: 8, paved: true, points: [[-85, 16], [-78, 4], [-60, 4], [-42, -3], [-35, -18], [-28, -34], [-8, -42]] }], // the other way round the roundabout
  ramps: [{ point: 38, offset: -9, length: 9, height: 1.05 }],                        // up and over the gap between two roofs
  pads: [{ at: [-85, 25], side: 3 }, { at: [-12, -42], side: -3 }, { point: 36, offset: 4 }, { at: [40, 100], side: 0 }],
  carparks: [{ at: PARK, radius: 30, top: PARK_TOP }],
  roundabouts: [{ at: [-58, -15], radius: 13 }],
  parks: [[-14, 66, 14]],
  billboards: [{ at: [-30, -42], side: -1 }, { at: [-85, 0], side: -1 }, { point: 37, offset: 2, side: -1 }, { at: [-4, 58], side: -1 }],
  lamps: [[[-85, 38], [-85, -10], 1], [[-85, 38], [-85, -10], -1], [[-50, -42], [0, -42], 1], [[-50, -42], [0, -42], -1], [[12, 94], [-58, 90], -1]],
  cones: [[-12, 97], [-24, 93], [-34, 97], [6, 97]],
  props: [['crate', -6, 96.5], ['crate', -6.8, 97.4, 0.8], ['barrel', -10, 93], ['crate', -18, 93.2], ['barrel', -19.5, 93.6], ['crate', -28, 97, 1.1],
    ['crate', -28.6, 96.6, 0.7], ['barrel', -40, 93], ['bin', 2, 98], ['bin', -46, 97]], // market stalls' boxes in the alley: smash through
  scatter: [
    ['bin', 30, { out: 0.8, within: 4, room: 3 }], ['crate', 16, { out: 0.8, within: 5, room: 1.4 }], ['barrel', 10, { out: 0.8, within: 5, room: 1.4 }],
    ['round_tree', 16, { out: 2.5, within: 12, scale: [0.7, 1.1], room: 7 }], ['bush', 20, { out: 2, within: 8, scale: [0.6, 1], room: 4 }]],
  look: {
    music: { bpm: 126, root: 45, scale: 'dorian', chords: [0, 3, 0, 3, 5, 4, 0, 3], swing: 0.2 },
    backdrop: [{ kind: 'skyline', color: '#a9b4cc', height: [30, 92], haze: 0.45 }, { kind: 'skyline', color: '#b7a9b8', height: [18, 58], haze: 0.35 }],
    skyTop: '#86b9dd', horizon: '#f6e1c6', fog: [90, 300], clouds: '#fff4e6',
    sun: '#fff0d6', sunPower: 2.4, ambient: [0.66, 0.72, 0.82], ambientPower: 2.2,
    grass: ['#cfc8bc', '#c3bcaf'], water: '#7fc3cf',
    road: ['#76727c', '#706c76'], line: '#f2e2b8', curbs: ['#ece6da', '#a59f96'], dirt: ['#b3a593', '#9e917f'],
    planks: ['#b9ab98', '#a39582'], pillar: ['#c9c1b4', '#aaa295'], ramp: ['#e8bd66', '#d9a951'], gate: ['#f3e6cc', '#d66a60'],
    barrier: { height: 0.95, colors: ['#ece6da', '#d66a60'] }, rail: { height: 1.05, colors: ['#e8bd66', '#4f5f7d'] },
    tunnel: ['#b7aea2', '#a2998d', '#ffe2a0'], tunnelLights: ['#ffe9b0', '#fff6dc'],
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
  backdrop: [{ kind: 'mesas', color: '#c08468', height: [8, 46], haze: 0.45 }, { kind: 'dunes', color: '#e0ac72', height: [10, 28], haze: 0.32 }],
  air: { kind: 'dust', colors: ['#fff0cf', '#f3d9a6'] },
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
  scenery: { mesas: 4, arches: [0.93] },
  theme: 'desert', offroad: 'sand',
  width: 16,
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
  shortcut: { pads: [0.12, 0.6], width: 6, points: [[104, 16], [117, 30], [121, 52], [117, 74], [104, 92]] }, // a camel track through the palm grove
  routes: [{ pads: [0.1, 0.32, 0.54, 0.76], width: 9, paved: true, points: [[62, 97], [36, 88], [14, 68], [-12, 60], [-38, 67], [-60, 87], [-88, 96]] }], // round the sand pit
  ramps: [{ at: [19, 98], length: 13, height: 2.1 }],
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
  [105, -84, -12], [125, -62, -4], [128, -42, 5], [121, -30, 12], [107, -25, 17], [98, -18, 19.5],                            // TURN 3: back up through the clouds
]);
const GAP_POINT = AVIATOR_ROAD.findIndex((p) => p[3] === 'gap');

const AVIATOR_DANGER = {
  id: 'aviator', name: 'Aviator Danger', blurb: 'Above the clouds, into the storm. Mind the edge!', seed: 93, cup: 'grass',
  scenery: { islands: 14, kites: 10 },
  theme: 'sky', flat: true, floating: true, groundY: -60, ring: 0, hills: 0, split: true,
  width: 15,
  road: AVIATOR_ROAD,
  // PATH 2: the wide, safe way round, with push panels on the outside
  shortcut: { pads: [0.25, 0.5, 0.78], width: 17, paved: true, points: sky([[50, 71], [40, 63], [33, 51], [24, 38], [8, 31], [-6, 24], [-17, 12], [-30, 1], [-41, -13]]) }, // branches off gently
  pushers: [{ from: 0.12, to: 0.5, side: -1 }, { from: 0.55, to: 0.85, side: 1 }],
  ramps: [{ point: GAP_POINT, offset: -9, length: 9, height: 1.1 }],
  padsAsDrawn: true,
  pads: [{ at: [95 * SKY_SCALE, 10 * SKY_SCALE], side: 0 }, { point: GAP_POINT, offset: -20 }],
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

// ---------------------------------------------------------------- Phase 7: three more tracks per cup
// Every one has drift corners, a jump, boost pads, a shortcut and its own gimmick (see js/themes/gimmicks.js).

const CITY_LOOK = CITY_SCRAMBLE.look;

const RUSH_HOUR = {
  id: 'rushhour', name: 'Rush Hour', blurb: 'Dodge the buses across town', seed: 13, cup: 'city',
  scenery: { stringlights: true },
  theme: 'city', flat: true, ring: 0, hills: 0, offroad: 'pavement',
  width: 17,
  road: [
    [-90, -40, 0], [-90, 0, 0], [-90, 40, 0], [-84, 62, 0], [-66, 72, 0], [-30, 72, 0], [10, 72, 0], [26, 96, 0], [50, 104, 0], [70, 90, 0],
    [64, 64, 0], [46, 42, 0], [44, 16, 0], [62, 2, 0], [90, 0, 0], [110, -10, 0], [116, -36, 0], [106, -62, 0], [80, -76, 0], [40, -78, 0],
    [0, -76, 0], [-12, -65, 0], [-28, -65, 0], [-40, -78, 0], [-66, -84, 0], [-86, -68, 0],
  ],
  shortcut: { pads: [0.15, 0.6], width: 6, points: [[-90, 14], [-80, 40], [-64, 58], [-46, 68], [-30, 72]] },   // through the park
  routes: [{ width: 6.5, points: [[52, 7], [76, -14], [84, -34], [76, -50], [54, -50], [34, -38], [14, -42], [0, -56], [-20, -64]] }], // the back streets, no buses
  ramps: [{ at: [65, -78], length: 12, height: 1.9 }],
  pads: [{ at: [-90, -16], side: 3 }, { at: [-10, 72], side: -3 }, { at: [113, -24], side: 0 }, { at: [20, -77], side: 3 }],
  buses: { count: 4, from: 0.16 },
  roundabouts: [{ at: [-20, -40], radius: 10 }],
  parks: [[-70, 48, 12]],
  billboards: [{ at: [-90, 20], side: -1 }, { at: [90, 0], side: 1 }, { at: [0, -76], side: -1 }],
  lamps: [[[-90, -40], [-90, 40], 1], [[-90, -40], [-90, 40], -1], [[-30, 72], [10, 72], 1], [[80, -76], [0, -76], -1]],
  cones: [[-26, -60], [-14, -66], [24, 92], [30, 99]],
  scatter: [
    ['bin', 30, { out: 0.8, within: 4, room: 3 }], ['crate', 14, { out: 0.8, within: 5, room: 1.4 }], ['barrel', 10, { out: 0.8, within: 5, room: 1.4 }],
    ['round_tree', 18, { out: 2.5, within: 12, scale: [0.7, 1.1], room: 7 }], ['bush', 20, { out: 2, within: 8, scale: [0.6, 1], room: 4 }]],
  look: { ...CITY_LOOK, music: { bpm: 132, root: 50, scale: 'mixolydian', chords: [0, 6, 3, 0], swing: 0.15 } },
};

const NEON_NIGHTS = {
  id: 'neon', name: 'Neon Nights', blurb: 'The city after dark, through two tunnels', seed: 17, cup: 'city',
  scenery: { neon: true, stringlights: true },
  theme: 'city', flat: true, ring: 0, hills: 0, offroad: 'pavement',
  width: 17,
  road: [
    [0, -100, 0], [50, -100, 0, 'tunnel'], [90, -96, 0], [110, -76, 0], [108, -46, 0], [86, -30, 0], [56, -30, 0], [30, -20, 0], [20, 4, 0],
    [30, 30, 0], [60, 40, 0], [96, 46, 0], [112, 70, 0], [104, 98, 0], [76, 108, 0], [40, 106, 0], [0, 104, 0, 'tunnel'], [-40, 104, 0],
    [-80, 100, 0], [-102, 80, 0], [-104, 40, 0], [-92, 14, 0], [-70, 4, 0], [-58, -20, 0], [-70, -46, 0], [-96, -62, 0], [-100, -86, 0],
    [-80, -102, 0], [-40, -102, 0],
  ],
  shortcut: { pads: [0.12, 0.4, 0.72], width: 6, paved: true, points: [[-96, 20], [-86, -2], [-78, -24], [-72, -42]] },  // a back alley inside the bends
  routes: [{ pads: [0.2, 0.7], width: 7, points: [[106, -82], [134, -43], [152, -11], [160, 16], [155, 41], [136, 68], [102, 100]] }], // the harbour road, right round the outside
  ramps: [{ at: [76, 107], length: 12, height: 1.9 }, { at: [82, -29], length: 12, height: 1.9 }],
  pads: [{ at: [20, -100], side: -3 }, { at: [-60, 103], side: 3 }, { at: [70, 43], side: 0 }, { at: [-104, 56], side: 0 }],
  buses: { count: 2, from: 0.3 },
  roundabouts: [{ at: [62, 70], radius: 11 }],
  billboards: [{ at: [-40, 104], side: 1 }, { at: [108, -46], side: -1 }, { at: [30, 30], side: 1 }, { at: [-104, 40], side: -1 }, { at: [0, -100], side: 1 }],
  lamps: [[[-80, -102], [0, -100], 1], [[-80, -102], [0, -100], -1], [[96, 46], [30, 30], 1], [[-102, 80], [-92, 14], 1], [[90, -96], [108, -46], -1]],
  cones: [[24, -10], [34, -24], [18, 16], [-64, -4], [-62, -34]],
  scatter: [
    ['bin', 30, { out: 0.8, within: 4, room: 3 }], ['crate', 14, { out: 0.8, within: 5, room: 1.4 }], ['barrel', 14, { out: 0.8, within: 5, room: 1.4 }]],
  look: {
    ...CITY_LOOK, night: true, stars: true,
    music: { bpm: 120, root: 45, scale: 'minor', chords: [0, 5, 3, 4], lead: 0.9 },
    backdrop: [{ kind: 'skyline', color: '#2c2754', height: [34, 104], haze: 0.22 }, { kind: 'skyline', color: '#231f45', height: [18, 62], haze: 0.1 }],
    skyTop: '#1b1840', horizon: '#6a4a8a', fog: [60, 240], clouds: '#5c5488',
    sun: '#b9b8ff', sunPower: 1.5, ambient: [0.55, 0.5, 0.85], ambientPower: 1.8,
    road: ['#55526a', '#4f4c63'], line: '#ffd97a', curbs: ['#ff6fa8', '#5ce1e6'],
    barrier: { height: 0.95, colors: ['#ff6fa8', '#2f2836'] }, rail: { height: 1.05, colors: ['#5ce1e6', '#2f2836'] },
    buildings: ['#5b5280', '#6a4f78', '#4d5f80', '#7a5a7a', '#4f4a6e', '#5f6a8a'], window: '#2f2c48', windowLit: '#ffe08a',
    ads: [['#2f2836', '#ff6fa8', '#5ce1e6'], ['#1b1840', '#ffd97a', '#ff6fa8'], ['#2f2836', '#5ce1e6', '#b56bff']],
    tunnel: ['#5b5580', '#4a4568', '#ff6fa8'], tunnelLights: ['#ff7ab4', '#6fe3ff', '#ffe9a8'],
  },
};

const SKYWAY_WORKS = {
  id: 'skyway', name: 'Skyway Works', blurb: 'An unfinished flyover with two gaps to jump', seed: 23, cup: 'city',
  scenery: { cranes: [[-34, 34, 42], [40, -20, 36], [66, 96, 46]] },
  theme: 'city', flat: true, ring: 0, hills: 0, offroad: 'pavement',
  width: 16,
  road: [
    [-100, -60, 0], [-100, -20, 0], [-100, 20, 0], [-92, 52, 0], [-72, 74, 0], [-46, 100, 0], [-16, 106, 1], [8, 90, 2.5], [18, 64, 4],     // START, the hairpin
    [40, 52, 6], [66, 58, 8], [86, 72, 9], [100, 67, 9], [107, 52, 9], [108, 34, 9], [108, 14, 9, 'gap'], [108, 8, 8.4], [108, -14, 8.4],                // up onto the flyover, GAP 1
    [104, -40, 8], [88, -64, 6.5], [60, -78, 5], [34, -80, 3.6, 'gap'], [28, -80, 3], [4, -80, 2], [-20, -72, 1],                           // GAP 2 on the way down
    [-40, -58, 0], [-60, -64, 0], [-80, -84, 0], [-98, -80, 0],
  ],
  shortcut: { width: 6, points: [[-42, -60], [-60, -58], [-80, -56], [-94, -50], [-100, -36]] }, // through the building site, mind the cones
  routes: [{ pads: [0.12, 0.6], width: 6, deck: true, points: [[34, 53], [58, 47], [72, 28], [76, 2], [84, -20], [97, -36], [101, -50]] }], // planks across the scaffolding: no rails
  ramps: [{ at: [108, 24], length: 9, height: 1.5 }, { at: [44, -79.5], length: 8, height: 1 }],
  pads: [{ at: [-100, 0], side: 3 }, { at: [108, 40], side: 0 }, { at: [96, -52], side: 0 }, { at: [-50, -60], side: 0 }],
  billboards: [{ at: [-100, -40], side: -1 }, { at: [18, 64], side: 1 }],
  parks: [[-20, 0, 26]],
  lamps: [[[-100, -60], [-100, 20], 1], [[-100, -60], [-100, 20], -1]],
  cones: [[-36, -50], [-44, -66], [-56, -56], [-62, -72], [-12, 96], [-20, 100]],
  props: [['crate', -10, 20], ['crate', -11, 21.2, 0.8], ['barrel', 6, -30], ['barrel', 7.5, -29], ['crate', -40, -20, 1.2]],
  scatter: [
    ['crate', 24, { out: 0.8, within: 6, room: 1.4 }], ['barrel', 20, { out: 0.8, within: 6, room: 1.4 }], ['bin', 16, { out: 0.8, within: 4, room: 3 }]],
  look: { ...CITY_LOOK, music: { bpm: 138, root: 47, scale: 'dorian', chords: [0, 3, 4, 3], swing: 0.1 },
    barrier: { height: 0.95, colors: ['#e8bd66', '#2f2836'] }, rail: { height: 1.05, colors: ['#e8bd66', '#2f2836'] } },
};

const DUNE_DRIFT = {
  id: 'dunes', name: 'Dune Drift', blurb: 'Big dunes, two sand pits and runaway tumbleweeds', seed: 37, cup: 'desert',
  scenery: { mesas: 5, arches: [0.2, 0.62] },
  theme: 'desert', offroad: 'sand',
  width: 17,
  hills: 3,
  road: [
    [-110, -40, 0], [-110, 10, 1], [-100, 50, 3], [-74, 80, 5], [-36, 90, 6], [0, 82, 5], [20, 58, 4], [46, 44, 3], [80, 54, 3], [103, 77, 4],
    [118, 80, 4.5], [127, 64, 5], [122, 20, 4], [104, -6, 3], [70, -14, 2], [40, -30, 1], [30, -60, 1], [50, -90, 1.5], [30, -112, 1], [-10, -108, 0.5],
    [-40, -90, 0], [-70, -96, 0], [-98, -76, 0],
  ],
  shortcut: { width: 6, points: [[70, 51], [88, 52], [104, 50], [118, 44], [124, 32]] }, // between the dunes
  routes: [{ pads: [0.3, 0.75], width: 6.5, points: [[-110, 12], [-99, 26], [-75, 35], [-43, 42], [-9, 45], [22, 46], [44, 44]] }], // low road between the big dunes, misses the first sand pit
  ramps: [{ at: [-110, -12], length: 13, height: 2.1 }, { at: [97, -9], length: 13, height: 2.1 }],
  pads: [{ at: [-108, 28], side: 0 }, { at: [55, -22], side: 0 }, { at: [42, -100], side: 0 }],
  pits: [{ at: [-18, 92], radius: 15, core: 4 }, { at: [-56, -88], radius: 14, core: 4 }],
  crossers: [{ kind: 'tumbleweed', at: [123, 40], count: 2, gap: 9 }, { kind: 'tumbleweed', at: [36, -45], count: 2, gap: 8, speed: 1.2 }],
  towers: [{ at: [-140, 20], height: 18 }, { at: [150, 0], height: 14, width: 3.4 }],
  mummies: 0,
  cacti: 90,
  scatter: [
    ['pot', 24, { out: 0.8, within: 6, scale: [0.9, 1.4], room: 1.5 }], ['crate', 8, { out: 1, within: 6, room: 1.5 }],
    ['rock', 60, { scale: [0.8, 2.2], room: 2 }], ['bush', 20, { out: 3, scale: [0.6, 1.1], room: 1.5 }]],
  look: { ...SAND_LOOK, music: { bpm: 112, root: 50, scale: 'phrygian', chords: [0, 1, 0, 4], swing: 0.2 } },
};

const CANYON_CHASE = {
  id: 'canyon', name: 'Canyon Chase', blurb: 'Through the rock tunnel, past rolling boulders', seed: 41, cup: 'desert',
  scenery: { cliffs: { gap: 7, out: 11, height: [10, 22] }, mesas: 6, arches: [0.08, 0.4] },
  theme: 'desert', offroad: 'sand',
  width: 16,
  hills: 2,
  road: [
    [100, -80, 0], [40, -84, 0], [-10, -88, 0], [-60, -80, 0], [-96, -60, 1], [-108, -20, 2], [-96, 16, 3], [-64, 24, 3], [-40, 8, 2],
    [-30, -20, 1], [-6, -40, 1], [20, -30, 1.5], [30, 0, 2], [16, 30, 3], [-10, 50, 4], [-40, 64, 5], [-60, 90, 6], [-30, 112, 6, 'tunnel'],
    [10, 110, 5, 'tunnel'], [48, 98, 4], [80, 84, 3], [100, 60, 2], [96, 30, 1.5], [110, 0, 1], [120, -40, 0.5], [116, -70, 0],
  ],
  shortcut: { pads: [0.15, 0.6], width: 5.5, points: [[-50, -82], [-72, -66], [-83, -44], [-85, -20], [-78, 2], [-60, 17], [-50, 16]] }, // a dry riverbed inside the big left loop
  routes: [{ pads: [0.5], width: 6, points: [[-17, 54], [-40, 70], [-30, 83], [1, 89], [40, 84], [76, 65], [96, 29]] }], // over the ledge instead of through the tunnel
  ramps: [{ at: [62, -82], length: 13, height: 2.1 }, { at: [110, 0], length: 13, height: 2.1 }],
  pads: [{ at: [-30, -86], side: 3 }, { at: [70, 89], side: -3 }],
  towers: [{ at: [-130, -40], height: 26, width: 5 }, { at: [-80, 40], height: 20, width: 4 }, { at: [10, 70], height: 16, width: 4 },
    { at: [60, 40], height: 22, width: 5 }, { at: [140, -20], height: 24, width: 5 }, { at: [40, -120], height: 18, width: 4 },
    { at: [-100, 120], height: 22, width: 5 }, { at: [80, 130], height: 16, width: 4 }],
  crossers: [{ kind: 'boulder', at: [-104, -40], speed: 0.9 }, { kind: 'boulder', at: [100, 50], speed: 1 }],
  mummies: 0,
  cacti: 50,
  scatter: [
    ['pot', 16, { out: 0.8, within: 6, scale: [0.9, 1.4], room: 1.5 }], ['barrel', 8, { out: 1, within: 6, room: 1.5 }],
    ['rock', 120, { scale: [1, 3], room: 2.2 }]],
  look: { ...SAND_LOOK, music: { bpm: 116, root: 45, scale: 'arabic', chords: [0, 4, 1, 0], lead: 0.9 },
    grass: ['#d9a56e', '#c9925b'], road: ['#c98d55', '#c0844c'], sand: '#e5b77e' },
};

const TOMB_RUSH = {
  id: 'tomb', name: 'Tomb Rush', blurb: 'A moonlit pyramid packed with mummies', seed: 59, cup: 'desert',
  scenery: { mesas: 4, arches: [0.55, 0.9] },
  theme: 'desert', offroad: 'sand',
  width: 16,
  hills: 1.2,
  road: [
    [-110, -60, 0], [-112, -10, 0], [-104, 40, 0], [-84, 76, 0], [-54, 90, 0, 'tunnel'], [-26, 82, 0, 'tunnel'], [0, 96, 0, 'tunnel'],
    [26, 84, 0, 'tunnel'], [54, 90, 0], [80, 82, 0], [104, 60, 0], [108, 28, 0], [90, 4, 0], [60, 0, 0], [40, -16, 0], [44, -44, 0],
    [70, -56, 0], [100, -60, 0], [110, -84, 0], [90, -108, 0], [50, -110, 0], [10, -100, 0], [-20, -84, 0], [-50, -96, 0], [-84, -100, 0],
    [-104, -86, 0],
  ],
  shortcut: { width: 6, points: [[106, 20], [94, 6], [82, -8], [80, -26], [90, -44], [101, -58]] }, // the old caravan trail
  routes: [{ pads: [0.4], width: 9, paved: true, points: [[97, 70], [138, 30], [163, 3], [172, -18], [165, -38], [140, -64], [99, -102]] }], // the wide moonlit road round the outside
  ramps: [{ at: [-111, 12], length: 13, height: 2.1 }, { at: [23, -105], length: 13, height: 2.1 }],
  pads: [{ at: [-110, -34], side: 0 }, { at: [70, 86], side: 0 }],
  pyramids: [{ at: [0, 90], size: [96, 54], steps: 6, step: 4.4 }],
  mummies: 10,
  towers: [{ at: [-140, 60], height: 16 }, { at: [140, -40], height: 20, width: 4 }],
  cacti: 50,
  scatter: [
    ['pot', 30, { out: 0.8, within: 6, scale: [0.9, 1.4], room: 1.5 }], ['crate', 8, { out: 1, within: 6, room: 1.5 }],
    ['rock', 60, { scale: [0.8, 2.2], room: 2 }]],
  look: {
    ...SAND_LOOK, night: true, stars: true, haze: 0,
    music: { bpm: 96, root: 49, scale: 'arabic', chords: [0, 1, 6, 0], lead: 0.8 },
    backdrop: [{ kind: 'mesas', color: '#3f3564', height: [8, 46], haze: 0.3 }, { kind: 'dunes', color: '#6a5a80', height: [10, 26], haze: 0.25 }],
    air: { kind: 'dust', colors: ['#cfc4ea', '#a99ccc'] },
    skyTop: '#1c1a3e', horizon: '#5d4a7a', fog: [50, 220], clouds: '#4d4570',
    sun: '#c4c2ff', sunPower: 1.6, ambient: [0.6, 0.55, 0.85], ambientPower: 1.7,
    grass: ['#9c8aa0', '#8a7a92'], road: ['#a58a7a', '#9c8172'], sand: '#b8a3a6',
  },
};

const MEADOW_LOOK = { ...LAKESIDE.look };

const WINDMILL_MEADOWS = {
  id: 'windmill', name: 'Windmill Meadows', blurb: 'Windmills, hay and wandering cows', seed: 61, cup: 'grass',
  scenery: { herd: 16, tulips: [[-72, -22, 40, 22], [10, 10, 40, 22], [-10, -84, 30, 14]], balloons: 5 },
  width: 17,
  hills: 1.4,
  water: -2,
  road: [
    [-100, -50, 0], [-104, 0, 0.5], [-96, 48, 1.5], [-70, 84, 3], [-30, 96, 4], [10, 90, 4], [36, 68, 3], [44, 40, 2], [70, 24, 2],
    [104, 30, 2.5], [118, 0, 2], [110, -36, 1.5], [84, -56, 1], [50, -50, 1], [20, -64, 0.5], [10, -92, 0.3], [-20, -108, 0], [-60, -104, 0],
    [-90, -84, 0],
  ],
  shortcut: { width: 5.5, points: [[66, 22], [84, 14], [94, -2], [96, -22], [88, -40], [70, -53]] }, // a farm track behind the windmill
  routes: [{ width: 6, points: [[-104, -10], [-95, 6], [-70, 22], [-37, 35], [-3, 44], [27, 46], [45, 39]] }], // across the cow field
  ramps: [{ at: [-103, 18], length: 13, height: 2.1 }, { at: [18, -66], length: 13, height: 2.1 }],
  pads: [{ at: [-102, -26], side: 3 }, { at: [-10, 94], side: 0 }, { at: [35, -57], side: -3 }],
  windmills: [{ at: [-124, 26], height: 15 }, { at: [70, 54], height: 14 }, { at: [-40, -80], height: 13 }, { at: [140, 10], height: 16 }],
  crossers: [{ kind: 'cow', at: [-50, 92], count: 2, gap: 5 }, { kind: 'sheep', at: [113, -20], count: 3, gap: 3 }, { kind: 'cow', at: [-40, -106] }],
  houses: [[-130, -30, 1.6], [0, 120, 1.5], [40, 110, 1.4], [60, -86, 1.5], [-130, 70]],
  fences: [[[-100, -50], [-96, 48], 1], [[-70, 84], [10, 90], -1], [[84, -56], [20, -64], 1]],
  lamps: [[[-104, 0], [-70, 84], -1]],
  cones: [[96, 33], [112, 22]],
  scatter: [
    ['hay', 30, { out: 1.5, within: 9, scale: [0.9, 1.3], room: 2 }], ['crate', 8, { out: 1, within: 5, room: 1.5 }],
    ['round_tree', 110, { scale: [1, 1.7], room: 3 }], ['bush', 90, { out: 2.5, scale: [0.8, 1.5], room: 1.2 }], ['rock', 30, { scale: [0.7, 1.5], room: 1.6 }]],
  look: { ...MEADOW_LOOK, music: { bpm: 108, root: 55, scale: 'major', chords: [0, 3, 4, 0], swing: 0.25 },
    grass: ['#a9c97f', '#97b971'], tufts: ['#86ad66', '#b5d48f', '#f5efe0', '#f0c76a', '#f0c76a'] },
};

const MUSHROOM_HOLLOW = {
  id: 'mushroom', name: 'Mushroom Hollow', blurb: 'A twilight forest with speed-boost mushrooms', seed: 67, cup: 'grass',
  scenery: { toadstools: 40, glowshrooms: 90 },
  width: 16,
  hills: 2,
  road: [
    [0, -100, 0], [50, -104, 0.5], [96, -90, 1], [116, -56, 2], [100, -24, 3], [66, -16, 3], [44, 6, 3.5], [56, 36, 4], [90, 50, 5], [110, 80, 6],
    [90, 110, 6], [50, 112, 5.5], [16, 96, 5], [-4, 66, 4.5], [-30, 50, 4], [-66, 60, 4], [-96, 80, 3.5], [-116, 50, 3], [-110, 10, 2],
    [-84, -10, 1.5], [-90, -44, 1], [-74, -80, 0.5], [-40, -98, 0],
  ],
  shortcut: { width: 5.5, points: [[-34, 46], [-58, 40], [-80, 36], [-98, 30], [-107, 18], [-110, 6]] }, // a deer path under the toadstools
  routes: [{ width: 9, paved: true, points: [[105, -81], [134, -42], [152, -10], [157, 17], [150, 43], [130, 71], [96, 105]] }], // the fast road round the edge of the woods
  ramps: [{ at: [26, -102], length: 13, height: 2.1 }],
  pads: [{ at: [-22, -99], side: 0 }, { at: [70, 111], side: 0 }, { at: [-87, -27], side: 0 }],
  mushrooms: [{ at: [72, -98] }, { at: [-113, 30], side: 3 }, { at: [100, 64], side: -2 }, { at: [-16, 58] }],
  houses: [[-20, 20, 1.4], [140, 0, 1.5]],
  lamps: [[[-110, 10], [-74, -80], 1], [[16, 96], [-30, 50], -1]],
  cones: [[46, 10], [50, 26]],
  scatter: [
    ['crate', 8, { out: 1, within: 5, room: 1.5 }], ['pumpkin', 20, { out: 2.5, within: 20, scale: [1, 1.6], room: 1 }],
    ['pine', 170, { scale: [1.1, 2.1], room: 2.4 }], ['round_tree', 120, { scale: [1, 2], room: 2.6 }],
    ['bush', 120, { out: 2.5, scale: [0.8, 1.5], room: 1.1 }], ['rock', 40, { scale: [0.8, 1.8], room: 1.6 }]],
  look: {
    ...MEADOW_LOOK,
    music: { bpm: 98, root: 52, scale: 'lydian', chords: [0, 1, 4, 3], lead: 0.9, swing: 0.2 },
    backdrop: [{ kind: 'peaks', color: '#7a5f9c', height: [24, 80], haze: 0.4 }, { kind: 'hills', color: '#4f6f78', height: [14, 36], haze: 0.3 }],
    air: { kind: 'firefly', colors: ['#ffe98a', '#9dffe0', '#ffb3e0'] },
    skyTop: '#5a4a92', horizon: '#f0a7a0', fog: [50, 210], clouds: '#f6cfe0',
    sun: '#ffc9b8', sunPower: 2.0, ambient: [0.72, 0.62, 0.86], ambientPower: 2.0,
    grass: ['#6f9a72', '#5f8a66'], road: ['#8a7f92', '#82778a'], curbs: ['#e2435a', '#f7efdf'], dirt: ['#9a7a62', '#856752'],
    barrier: { height: 0.95, colors: ['#e2435a', '#f7efdf'] },
    tufts: ['#4f7a5c', '#8fbf8f', '#e2435a', '#f7efdf', '#b56bff'],
    paint: { leaf: ['#6aa07a', '#8a6fb5'], leaf_dark: ['#55886a', '#735a9c'], pine: ['#4a7a6a'], pine_dark: ['#3d6658'] },
  },
};

const CRAB_COVE = {
  id: 'cove', name: 'Crab Cove', blurb: 'Along the beach and over the bay, mind the crabs', seed: 79, cup: 'grass',
  scenery: { beach: { palms: 26, umbrellas: 18 }, boats: 5, lighthouse: [94, 92] },
  width: 17,
  hills: 1,
  water: -1.6,
  road: [
    [-100, -60, 0], [-104, -10, 0.5], [-96, 40, 1], [-72, 76, 2], [-30, 90, 2.5], [10, 84, 2], [40, 64, 1.5], [60, 30, 1], [64, -10, 0.8],
    [80, -40, 0.6], [108, -50, 0.6], [120, -80, 0.6], [100, -108, 0.6], [60, -110, 0.6], [20, -100, 0.8], [-10, -110, 0.6], [-50, -104, 0.4],
    [-84, -90, 0.2],
  ],
  bridges: [[[36, -104], [4, -104]]],
  lakes: [{ at: [130, 30], size: [70, 80] }, { at: [20, -110], size: [22, 16] }, { at: [-10, 30], size: [36, 28] }],
  shortcut: { pads: [0.15, 0.6], width: 6, points: [[66, -20], [76, -56], [86, -84], [84, -100], [74, -109]] }, // along the sand bar
  routes: [{ pads: [0.2, 0.65], width: 9, paved: true, points: [[-103, -38], [-94, -14], [-80, 12], [-58, 37], [-28, 60], [6, 76], [32, 71]] }], // above the little lake
  ramps: [{ at: [-103, 6], length: 13, height: 2.1 }, { at: [-26, -109], length: 13, height: 2.1 }],
  pads: [{ at: [-102, -36], side: 3 }, { at: [-50, 86], side: 0 }, { at: [62, 10], side: 0 }],
  crossers: [{ kind: 'crab', at: [62, 0], count: 3, gap: 4 }, { kind: 'crab', at: [116, -70], count: 2, gap: 4 }, { kind: 'crab', at: [-10, 87], count: 2, gap: 4 }],
  rails: [[[60, 30], [64, -10], -1]],
  houses: [[-130, 10, 1.5], [-60, 116, 1.4], [-20, 118, 1.6]],
  fences: [[[-96, 40], [-72, 76], 1]],
  lamps: [[[-104, -10], [-72, 76], -1], [[100, -108], [20, -100], 1]],
  cones: [[64, -30], [70, -42]],
  scatter: [
    ['barrel', 10, { out: 1, within: 5, room: 1.5 }], ['crate', 10, { out: 1, within: 5, room: 1.5 }],
    ['round_tree', 60, { scale: [1, 1.6], room: 3 }], ['bush', 80, { out: 2.5, scale: [0.8, 1.4], room: 1.2 }], ['rock', 50, { scale: [0.7, 1.8], room: 1.6 }]],
  look: {
    ...MEADOW_LOOK,
    music: { bpm: 116, root: 52, scale: 'major', chords: [0, 5, 3, 4], swing: 0.3 },
    backdrop: [{ kind: 'hills', color: '#7fb0b8', height: [8, 40], haze: 0.45 }, { kind: 'hills', color: '#9fb87f', height: [6, 20], haze: 0.35 }],
    skyTop: '#6fc0e0', horizon: '#fbe9c9', sand: '#f3dfae', water: '#4fb8c9',
    grass: ['#c8cf8c', '#b6bf7c'], tufts: ['#a5b46a', '#e8d9a0', '#f5efe0', '#e5959e'],
  },
};

TRACKS.push(RUSH_HOUR, NEON_NIGHTS, SKYWAY_WORKS, DUNE_DRIFT, CANYON_CHASE, TOMB_RUSH, WINDMILL_MEADOWS, MUSHROOM_HOLLOW, CRAB_COVE);

// ---------------------------------------------------------------- the drift map
// Made for one thing: a very wide road that never stops turning, so one long drift can flow into the next.
// No ramps, no traffic, no shortcut and hardly any straights.
const SAKURA_SLIDE = {
  id: 'sakura', name: 'Sakura Slide', blurb: 'The drift map: wide, twisty and never straight', seed: 83, drift: true,
  scenery: { torii: 5, lanterns: true, pagodas: [[18, -76, 1.1], [30, 52, 1.2], [-164, 20, 1.6]] },
  width: 20,
  hills: 1.6,
  water: -1.6,
  road: [
    [-88, -108, 0], [-52, -107, 0], [-18, -92, 0], [18, -108, 0], [56, -90, 0.5], [94, -108, 1], [130, -98, 1.5], [144, -66, 2], [120, -40, 2.5], [84, -46, 3], [48, -26, 3.5],
    [10, -48, 4], [-28, -26, 4.5], [-62, -36, 5], [-88, -10, 5.5], [-76, 20, 6], [-42, 26, 6], [-8, 6, 6], [28, 26, 6], [64, 6, 6], [102, 16, 6], [130, 42, 6], [124, 76, 5.5], [92, 90, 5],
    [56, 70, 4.5], [20, 92, 4], [-16, 70, 3.5], [-52, 92, 3], [-90, 86, 2.5], [-118, 58, 2], [-108, 22, 1.5], [-136, -10, 1], [-112, -44, 0.5], [-134, -76, 0], [-118, -102, 0],
  ],
  lakes: [{ at: [-50, 57], size: [22, 11] }],
  pads: [], padCount: 2,
  ramps: [{ at: [116, -39], length: 13, height: 2.1 }],
  lamps: [[[-84, -104], [66, -96], 1], [[106, -42], [-34, -36], -1], [[-42, 20], [102, 18], 1], [[90, 82], [-92, 78], -1], [[-120, 54], [-116, -52], 1]],
  cones: [],
  scatter: [
    ['round_tree', 230, { scale: [1.1, 2], room: 2.8 }], ['pine', 60, { out: 12, scale: [1.2, 2.1], room: 2.6 }],
    ['bush', 110, { out: 2.5, scale: [0.8, 1.5], room: 1.2 }], ['rock', 50, { scale: [0.8, 1.9], room: 1.6 }]],
  look: {
    music: { bpm: 128, root: 50, scale: 'minor', chords: [0, 5, 3, 6], lead: 0.9 },
    backdrop: [{ kind: 'volcano', color: '#5f6aa0', height: [0, 112], haze: 0.22, at: -0.5 }, { kind: 'hills', color: '#66699c', height: [12, 40], haze: 0.34 }, { kind: 'hills', color: '#5a7c7c', height: [8, 24], haze: 0.24 }],
    air: { kind: 'petal', colors: ['#ffd3e0', '#f7b0c6', '#fff0f4'] },
    skyTop: '#3b3a78', horizon: '#f2a6b4', fog: [80, 280], clouds: '#f7c6d4', night: true, stars: true,
    sun: '#ffd0d8', sunPower: 2.0, ambient: [0.74, 0.62, 0.84], ambientPower: 2.1,
    grass: ['#7f9f7c', '#6c8d70'], sand: '#cdbba6', water: '#6f8fc4',
    road: ['#6d6880', '#666178'], line: '#fff0f2', curbs: ['#e2435a', '#fff3ee'], dirt: ['#a58a76', '#8f7563'],
    planks: ['#a4473f', '#8a3a35'], ramp: ['#e8bd66', '#d9a951'], gate: ['#c8372f', '#2f2836'],
    barrier: { height: 0.95, colors: ['#e2435a', '#fff3ee'] },
    tufts: ['#6f9a68', '#8db37a', '#f6b7c8', '#ffe3ea', '#f6b7c8'],
    paint: { leaf: ['#f4a9bf', '#f7c3d0', '#e88fae'], leaf_dark: ['#e08aa6', '#eaa5b8', '#cf7497'], pine: ['#4f7a66'], pine_dark: ['#416a58'] },
  },
};
TRACKS.push(SAKURA_SLIDE);

// Grand Prix cups: four races each, run in this order, the cup's big track last.
export const CUPS = [
  { id: 'city', name: 'City Cup', badge: '🏙', tracks: ['rushhour', 'neon', 'skyway', 'city'] },
  { id: 'desert', name: 'Sand Desert Cup', badge: '🏜', tracks: ['dunes', 'canyon', 'tomb', 'oasis'] },
  { id: 'grass', name: 'Grasslands Cup', badge: '🌿', tracks: ['windmill', 'mushroom', 'cove', 'aviator'] },
];

// the track list shows the classics first, then each cup's tracks in race order
const ORDER = ['lakeside', 'autumn', 'graveyard', 'sakura', ...CUPS.flatMap((c) => c.tracks)];
TRACKS.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

