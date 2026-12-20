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
    ['round_tree', 120, { scale: [1, 1.7], room: 3 }], ['pine', 70, { out: 10, scale: [1.1, 1.9], room: 2.5 }],
    ['bush', 110, { out: 2.5, scale: [0.8, 1.5], room: 1.2 }], ['rock', 45, { scale: [0.7, 1.7], room: 1.6 }],
  ],
  look: {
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
    ['round_tree', 210, { scale: [1, 1.9], room: 2.6 }], ['pine', 130, { scale: [1, 2], room: 2.2 }],
    ['bush', 110, { out: 2.5, scale: [0.8, 1.5], room: 1.1 }], ['rock', 60, { scale: [0.8, 2], room: 1.6 }], ['pumpkin', 26, { out: 2.5, within: 20, scale: [1, 1.8], room: 1 }],
  ],
  look: {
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
    ['pine', 190, { scale: [1.1, 2.1], room: 2.4 }], ['rock', 70, { scale: [0.8, 1.8], room: 1.6 }],
    ['pumpkin', 70, { out: 2, within: 26, scale: [1, 2], room: 1 }], ['bush', 60, { out: 2.5, scale: [0.8, 1.4], room: 1.2 }],
  ],
  look: {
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
