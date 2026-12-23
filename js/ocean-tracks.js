// The Deep Sea Cup: four maps on the bottom of the sea. Written the same way as everything in tracks.js.
// theme 'ocean' (js/themes/ocean.js) adds the light, the plants, the animals and the bubbles; what lives where is in `sea`.

const SEA = {
  music: { bpm: 96, root: 48, scale: 'lydian', chords: [0, 1, 4, 3], drums: 0.4, lead: 0.9, swing: 0.1, deep: true },
  underwater: true, caustics: 0.34, stream: '#a6f4ff', tufts: [],
  air: { kind: 'bubble', colors: ['#e9ffff', '#bdf3ff', '#d9fbff'] },
};

const CORAL_COAST = {
  id: 'coral', name: 'Coral Coast', blurb: 'Sandy bends through a reef full of life', seed: 101, cup: 'ocean', theme: 'ocean', offroad: 'sand',
  scenery: {}, sea: { corals: 260, kelp: 260, fish: 9, turtles: 4, rays: 1, starfish: 60, shafts: 16 },
  width: 17,
  hills: 2.4,
  road: [
    [-110, -50, 0], [-112, -5, 0.5], [-104, 40, 2], [-78, 66, 3.5], [-46, 58, 4], [-30, 30, 3], [-4, 20, 2.5], [20, 40, 3.5], [24, 72, 5], [52, 94, 6], [86, 86, 5.5],
    [104, 56, 4], [92, 26, 2.5], [62, 14, 1.5], [52, -14, 1], [74, -36, 1.5], [106, -44, 2], [114, -76, 2], [90, -102, 1.5], [52, -100, 1], [26, -78, 0.5], [2, -66, 0],
    [-20, -84, 0], [-48, -104, 0], [-82, -100, 0], [-104, -82, 0],
  ],
  routes: [
    { name: 'Clam Garden', style: 'reef', hard: 2, width: 9, pads: [0.24, 0.54],
      points: [[-89, 59.6], [-84.4, 71.9, 0.1], [-79.6, 84.1, 0.4], [-71.1, 93.8, 0.8], [-58.6, 97.8, 1.1], [-45.5, 98.6, 1.4], [-33.4, 94.3, 1.5], [-27.8, 82.7, 1.4], [-21.8, 71.5, 1.1], [-11.3, 63.7, 0.8], [0.5, 58.4, 0.4], [13.3, 60.5, 0.1], [22.9, 69.4]] },
    { name: 'Turtle Trail', style: 'reef', hard: 2, width: 9.5, ramps: [{at: 0.438, length: 9, height: 1.35}],
      points: [[98.1, 34.1], [97.7, 21.7, 0.2], [92.4, 10.5, 0.6], [88.6, -1.1, 1.1], [93.9, -12.1, 1.5], [104.2, -19, 1.6], [114.7, -25.7, 2.1], [123.5, -34.6, 2.4], [129.8, -45.3, 2.1], [129.3, -57.5, 1.3], [122, -67.5, 0.4], [113.8, -76.9]] },
  ],
  ramps: [{ at: [-111, -14], length: 13, height: 2.1 }, { at: [70, -101], length: 13, height: 2.1 }],
  // the warm stream: it only runs along part of the road, so it is worth steering into
  currents: [{ from: 0.705, to: 0.785, lane: [1.5, 8] }, { from: 0.33, to: 0.41, lane: [-8, -1.5] }],
  pads: [{ at: [-92, 54], side: 0 }, { at: [99, 40], side: 0 }, { at: [-30, -92], side: 0 }],
  scatter: [['rock', 60, { out: 5, scale: [0.8, 2], room: 2 }], ['shell', 26, { out: 1.2, within: 7, scale: [0.9, 1.4], room: 1.5 }]],
  look: {
    ...SEA,
    skyTop: '#2f9fd0', horizon: '#8fe0e6', fog: [45, 215],
    sun: '#fff6d8', sunPower: 2.5, ambient: [0.56, 0.86, 0.94], ambientPower: 2.3,
    backdrop: [{ kind: 'hills', color: '#4fb0c4', height: [10, 46], haze: 0.55 }, { kind: 'hills', color: '#e59a94', height: [6, 24], haze: 0.45 }],
    grass: ['#f1deb0', '#e6cd98'], sand: '#f6e8c4', water: '#56b6bd',
    road: ['#d9b98a', '#d0ae7e'], line: '#fff8e6', curbs: ['#ff8f7a', '#fff3dd'], dirt: ['#efd39c', '#dcb87f'],
    planks: ['#c99a6c', '#b08455'], pillar: ['#e0c49a', '#cbaa7c'], ramp: ['#5fc9c0', '#48b0a8'], gate: ['#ff8f7a', '#fff3dd'],
    barrier: { height: 0.95, colors: ['#ff8f7a', '#fff0d9'] }, rail: { height: 1, colors: ['#5fc9c0', '#fff0d9'] }, tunnel: ['#d9a58a', '#c79078', '#ffe9a8'],
    corals: ['#ff7f8e', '#ffb05c', '#b98cf0', '#f57fc0', '#5fd0c0', '#ffd35e'], kelp: ['#5fae7a', '#7cc48a'], fish: ['#ffb03c', '#ff6f7c', '#ffe25c', '#5f8df0', '#ffffff'],
  },
};

const SHIPWRECK_SPEEDWAY = {
  id: 'wreck', name: 'Shipwreck Speedway', blurb: 'Flat out through sunken ships. Mind the holes!', seed: 107, cup: 'ocean', theme: 'ocean', offroad: 'sand',
  scenery: {}, sea: { corals: 70, kelp: 420, fish: 4, sharks: 3, rays: 2, shafts: 9, chests: 16, ships: [[-22, -74, 1.25, 1.35], [66, 60, 2.2, 1.1], [-126, 40, 1.4, 1.2]] },
  width: 15,
  hills: 2,
  road: [
    [-30, -104, 0], [20, -106, 0], [70, -100, 0.5], [104, -80, 1], [118, -46, 1.5], [104, -14, 2, 'tunnel'], [72, 0, 2.5, 'tunnel'], [40, 2, 3], [22, 24, 4], [32, 54, 5.5],
    [30, 86, 6.5], [4, 106, 7, 'deck'], [-28, 108, 7, 'deck'], [-46, 104, 7, 'deck gap'], [-53, 101, 6.4, 'deck'], [-76, 86, 5.5, 'deck'], [-88, 58, 4], [-80, 28, 3], [-52, 12, 2], [-36, -12, 1.5, 'tunnel'], [-50, -38, 1, 'tunnel'],
    [-84, -46, 0.5], [-112, -62, 0], [-108, -92, 0], [-74, -104, 0],
  ],
  routes: [
    { name: "Captain's Detour", style: 'wreck', hard: 2, width: 10, ramps: [{at: 0.532, length: 9, height: 1.35}],
      points: [[20, -106], [31.5, -100.5, 0.1], [38.9, -90.2, 0.4], [45.7, -79.3, 0.9], [56.7, -73, 1.3], [67.9, -67.2, 1.7], [76, -57.3, 2], [80.4, -45.4, 2], [76.7, -33.3, 2.3], [67.2, -24.8, 2.8], [54.8, -22, 3.2], [42.1, -22.3, 3.4], [29.7, -19.2, 3.2], [17.5, -15.1, 2.8], [5.8, -9.9, 2.3], [-4.5, -2.3, 1.8], [-9.3, 9.4, 1.5], [-9.4, 22.2, 1.5], [-5.9, 34.5, 1.2], [3.4, 43.1, 0.9], [14.9, 48.8, 0.5], [26.2, 54.7, 0.1], [33.1, 65.4]] },
    { name: 'Cannon Creek', style: 'wreck', hard: 3, width: 8.5,
      points: [[-53.3, 13.1], [-49, 0.6], [-55.1, -11], [-67.1, -15.6], [-77.3, -23.7], [-90, -26.6], [-101.5, -32.5], [-110.2, -42.6], [-113.9, -55], [-113.7, -68]] },
  ],
  ramps: [{ at: [36, -104.5], length: 13, height: 2.1 }, { point: 13, offset: -9, length: 9, height: 1.3 }],
  // the tide: it pushes across the road for a while, then rests
  currents: [{ from: 0.13, to: 0.2, power: 0, side: 30, pulse: [3, 3] }, { from: 0.655, to: 0.7, power: 0, side: -28, pulse: [3, 3, 2] }, { route: 1, from: 0.3, to: 0.75, power: 14 }],
  vents: [{ route: 0, share: 0.54, power: 8.5 }],
  pads: [{ at: [0, -105], side: 0 }, { at: [10, 103], side: 0 }, { at: [-100, -98], side: 0 }],
  scatter: [['rock', 70, { out: 5, scale: [0.8, 2.2], room: 2 }], ['barrel', 26, { out: 0.9, within: 6, room: 1.4 }], ['crate', 26, { out: 0.9, within: 6, scale: [0.8, 1.2], room: 1.4 }]],
  look: {
    ...SEA, caustics: 0.3, stream: '#b8f0d8',
    music: { ...SEA.music, bpm: 106, root: 50, scale: 'dorian', chords: [0, 6, 3, 4], drums: 0.7, lead: 0.8, swing: 0.24 },
    skyTop: '#1f6f86', horizon: '#6fb8a8', fog: [32, 175],
    sun: '#eaf6c8', sunPower: 2.0, ambient: [0.5, 0.78, 0.74], ambientPower: 2.1,
    backdrop: [{ kind: 'peaks', color: '#3f8a8f', height: [14, 60], haze: 0.5 }, { kind: 'hills', color: '#4a7f6a', height: [8, 24], haze: 0.42 }],
    grass: ['#b9b488', '#a5a078'], sand: '#cfc79a', water: '#3f8a8f',
    road: ['#a08a6c', '#978163'], line: '#efe3bf', curbs: ['#7a5236', '#d9c08c'], dirt: ['#c2aa78', '#a98f5f'],
    planks: ['#8f6748', '#7a5236'], pillar: ['#7a5236', '#6b4630'], ramp: ['#a87b57', '#8f6748'], gate: ['#7a5236', '#e8bd66'],
    barrier: { height: 0.95, colors: ['#7a5236', '#a87b57'] }, rail: { height: 1.05, colors: ['#8f6748', '#6b4630'] },
    tunnel: ['#7a5236', '#6b4630', '#ffd27a'], tunnelLights: ['#ffcf7a', '#ffe6a8'],
    corals: ['#d98a6a', '#c9b06a', '#8fae7a', '#b0789a'], kelp: ['#4f8a5a', '#6fa060'], fish: ['#c9d3dc', '#e8bd66', '#8fb0c0'],
  },
};

const LOST_ATLANTIS = {
  id: 'atlantis', name: 'Lost Atlantis', blurb: 'Over the great bridge, through the halls of a drowned city', seed: 109, cup: 'ocean', theme: 'ocean', offroad: 'pavement',
  scenery: {}, sea: { corals: 90, kelp: 120, fish: 6, turtles: 2, rays: 3, shafts: 14, columns: 90, temples: [[74, 14, 1.5], [-58, -14, 1.35], [-44, 84, 1.7], [118, -92, 1.4]], domes: 9 },
  width: 17, flat: true, hills: 0, ring: 10,
  road: [
    [-100, -52, 0], [-101, -18, 0], [-94, 22, 0], [-68, 46, 0.6], [-34, 38, 2.8], [-6, 14, 5.8], [22, -14, 6.4], [54, -38, 6.4], [90, -36, 5.6], [112, -6, 4],
    [106, 36, 2.2], [78, 64, 0.8], [42, 72, 0, 'tunnel'], [10, 66, 0, 'tunnel'], [-2, 44, 0], [14, 18, 0], [16, -14, 0], [12, -46, 0], [32, -78, 0], [20, -106, 0], [-14, -104, 0],
    [-32, -76, 0], [-56, -72, 0], [-68, -96, 0], [-90, -106, 0], [-105, -88, 0],
  ],
  routes: [
    { name: 'Processional Way', style: 'atlantis', hard: 1, width: 11, paved: true,
      points: [[-3, -107.8], [-15.5, -109.9], [-26.1, -116.9], [-34.8, -126.2], [-45.5, -133], [-58, -134], [-70.2, -130.2], [-82.7, -127.8], [-92.9, -120.5], [-97.9, -108.8], [-101.1, -96.4]] },
    { name: "Oracle's Garden", style: 'atlantis', hard: 3, width: 8.5,
      points: [[16.3, -3.9], [10.7, -14.8], [-0.2, -20.5], [-10.8, -26.4], [-15.7, -37.8], [-13.8, -49.7], [-5.4, -58.9], [2.9, -68.1], [4.1, -80.1], [-3.7, -89.5], [-15.9, -90.3], [-26.2, -83.5]] },
  ],
  ramps: [{ at: [-99, -30], length: 13, height: 2.1 }],
  // the old aqueduct still flows: over the bridge along its left side, and against you on its right
  currents: [{ from: 0.185, to: 0.3, lane: [2, 8.2] }, { from: 0.185, to: 0.3, lane: [-8.2, -3.5], power: -13 }, { route: 0, from: 0.35, to: 0.65, power: 14 }],
  pads: [{ at: [-98, 4], side: 0 }, { at: [109, 14], side: 0 }, { at: [14, 0], side: 0 }],
  scatter: [['urn', 34, { out: 0.9, within: 6, scale: [0.9, 1.3], room: 1.6 }], ['rock', 30, { out: 6, scale: [0.7, 1.5], room: 2 }]],
  look: {
    ...SEA, caustics: 0.32, stream: '#ffe9a0',
    music: { ...SEA.music, bpm: 88, root: 45, scale: 'mixolydian', chords: [0, 6, 3, 0, 4, 6], drums: 0.3, lead: 1 },
    skyTop: '#1f5fae', horizon: '#74c8d8', fog: [45, 230],
    sun: '#fff2c0', sunPower: 2.4, ambient: [0.56, 0.78, 0.96], ambientPower: 2.1,
    backdrop: [{ kind: 'mesas', color: '#4f8fb8', height: [12, 58], haze: 0.5 }, { kind: 'hills', color: '#5fa8a8', height: [6, 18], haze: 0.5 }],
    grass: ['#bcd0c0', '#aac2b4'], sand: '#dfe0c4', water: '#3f8aae',
    road: ['#b7c4c0', '#acbab6'], line: '#f3dc92', curbs: ['#e6c25a', '#f3f1e0'], dirt: ['#a9c4b8', '#8faea4'],
    planks: ['#c4d2c8', '#afc0b6'], pillar: ['#d6e4dc', '#b9cfca'], ramp: ['#e6c25a', '#cfa93f'], gate: ['#d6e4dc', '#e6c25a'],
    barrier: { height: 1, colors: ['#d6e4dc', '#b9cfca'] }, rail: { height: 1.05, colors: ['#d6e4dc', '#e6c25a'] },
    tunnel: ['#9fbcb8', '#8aa9a8', '#ffe08a'], tunnelLights: ['#7ff5e6', '#ffe9a8'],
    corals: ['#5fd0c0', '#8fb0ff', '#ffb0a0', '#e6c25a'], kelp: ['#4fa08a', '#6fc0a0'], fish: ['#ffd35e', '#7fb8ff', '#ffffff'],
  },
};

const ABYSSAL_RUSH = {
  id: 'abyss', name: 'Abyssal Rush', blurb: 'Dive into the deep, where the only light is alive', seed: 113, cup: 'ocean', theme: 'ocean', offroad: 'sand',
  scenery: {}, sea: { corals: 0, kelp: 0, fish: 3, jellies: 46, anglers: 5, glow: 420, spires: 60, whale: true, shafts: 0 },
  width: 16,
  hills: 3.4, ring: 24,
  road: [
    [139, 30, 22], [139, -14, 22], [132, -50, 21.5], [112, -68, 21], [95, -54, 21], [94, -24, 21], [101, 10, 21], [92, 48, 19.5], [64, 72, 16], [30, 70, 11], [6, 48, 6.5], [-2, 16, 2.5], [-24, -8, 0],
    [-40, -36, -1.5], [-20, -64, -2.5], [-44, -94, -3], [-84, -88, -2.5, 'tunnel'], [-108, -54, -1.5, 'tunnel'], [-102, -16, 0.5], [-82, 16, 2.5], [-94, 52, 4.5], [-74, 84, 6.5], [-38, 98, 8.5], [2, 110, 11],
    [50, 114, 14.5], [98, 104, 18], [130, 72, 20.5],
  ],
  routes: [
    { name: "Leviathan's Drop", style: 'abyss', hard: 2, width: 10, ramps: [{at: 0.352, length: 9, height: 1.35}],
      points: [[96.9, -57.2], [88, -48.2], [76.4, -43.2], [65.7, -36.7], [60.5, -25.2], [57.7, -12.8], [55.2, -0.4], [51.5, 11.7], [48.3, 24], [51.4, 36], [57.1, 47.4], [55.7, 59.7], [47.2, 69], [35, 71.8]] },
    { name: 'Glowworm Grotto', style: 'abyss', hard: 3, width: 10, pads: [0.56],
      points: [[-23.3, -74.1], [-34.9, -80.3, 0.1], [-47.9, -78.6, 0.5], [-59.3, -72.3, 0.9], [-67.2, -61.8, 1.3], [-66.9, -48.7, 1.7], [-63.7, -35.8, 2], [-60.2, -23, 2], [-59.1, -9.8, 1.7], [-60.1, 3.4, 1.3], [-62.6, 16.4, 0.9], [-69.4, 27.4, 0.5], [-81.3, 33.2, 0.1], [-91.7, 41.2]] },
    { name: 'Lantern Shelf', style: 'abyss', hard: 1, width: 9, paved: true,
      points: [[-4.6, 108.6], [8.3, 105.1, -0.1], [18.4, 96.5, -0.4], [31, 92.8, -0.8], [44.3, 93.3, -1.1], [57.6, 92.6, -1.4], [70.9, 91.5, -1.5], [83.9, 88.5, -1.4], [94.5, 80.9, -1.1], [102.8, 70.6, -0.8], [115.4, 66.3, -0.4], [128, 62.1, -0.1], [136.4, 51.8]] },
  ],
  ramps: [{ at: [99, 26], length: 13, height: 2.2 }, { at: [24, 113], length: 13, height: 2 }],
  // hot springs: bubbles that throw you up, on and off. Good for a trick
  vents: [{ share: 0.335, side: 3, pulse: [4, 2] }, { share: 0.66, side: -3.2, pulse: [4, 2, 3] }, { route: 1, share: 0.4, power: 8.5 }],
  currents: [{ from: 0.52, to: 0.6, power: 20 }],
  pads: [{ at: [47, 72], side: 0 }, { at: [-92, 40], side: 0 }, { at: [137, 0], side: 0 }],
  scatter: [['rock', 90, { out: 5, scale: [0.9, 2.6], room: 2 }]],
  look: {
    ...SEA, caustics: 0, night: true, stream: '#7dfff0',
    music: { ...SEA.music, bpm: 92, root: 43, scale: 'minor', chords: [0, 5, 2, 6], drums: 0.55, lead: 1 },
    air: { kind: 'plankton', colors: ['#7ffcff', '#a98cff', '#8dffc0', '#ff8fe0'] },
    skyTop: '#050a24', horizon: '#123a5e', fog: [28, 165],
    sun: '#8fb8ff', sunPower: 1.5, ambient: [0.5, 0.62, 0.98], ambientPower: 2.5,
    backdrop: [{ kind: 'peaks', color: '#0f2346', height: [20, 84], haze: 0.25 }, { kind: 'peaks', color: '#16305a', height: [8, 40], haze: 0.2 }],
    grass: ['#4d5a86', '#414d76'], sand: '#5f6c9a', water: '#123a5e',
    road: ['#5a6288', '#525a80'], line: '#7ff5ff', curbs: ['#5ff2ff', '#3a2f6a'], dirt: ['#6a628f', '#575080'],
    planks: ['#4f5a80', '#434d70'], pillar: ['#3d4463', '#343a58'], ramp: ['#8f7bff', '#6f5fd8'], gate: ['#343a58', '#5ff2ff'],
    barrier: { height: 1, colors: ['#3d4463', '#4d557a'] }, rail: { height: 1, colors: ['#5ff2ff', '#3a2f6a'] },
    tunnel: ['#343a58', '#2c3150', '#5ff2ff'], tunnelLights: ['#5ff2ff', '#ff6fd0', '#7dffb0'],
    corals: ['#5ff2ff', '#8f7bff', '#ff6fd0'], kelp: ['#2f4a66', '#3a5a7a'], fish: ['#7ffcff', '#a98cff'],
  },
};

export const OCEAN_TRACKS = [CORAL_COAST, SHIPWRECK_SPEEDWAY, LOST_ATLANTIS, ABYSSAL_RUSH];
