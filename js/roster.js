// Who can race and in what. Every stat multiplies a number in TUNING (car.js), 1 = unchanged.
// drift = how fast a drift charges the boost. weight = who gets pushed in a collision.

// price = coins to unlock. floppy = how loose the body is in ragdoll.js.

// The ten independent drivers. Stats remain tied to legacy driver IDs for existing records: 1 = average.
// Models: models/drivers/<id>.glb, built by blender/models.py.
export const DRIVERS = [
  { id: 'cat', name: 'Biscuit', about: 'Good at everything, thinks about nothing', stats: { topSpeed: 1, acceleration: 1, grip: 1, drift: 1, weight: 1 } },
  { id: 'dog', name: 'Waffles', about: 'Half asleep, hard to push around', floppy: 1.2, stats: { topSpeed: 1.01, acceleration: 0.9, grip: 1.05, drift: 0.92, weight: 1.25 } },
  { id: 'skeleton', name: 'Rattles', about: 'No muscles, all drift', floppy: 1.4, stats: { topSpeed: 1.0, acceleration: 1, grip: 0.88, drift: 1.22, weight: 0.7 } },
  { id: 'elf', name: 'Rivet', about: 'Grease under his nails. Knows every corner.', stats: { topSpeed: 0.99, acceleration: 1.08, grip: 1.06, drift: 1.06, weight: 0.75 } },
  { id: 'toucan', name: 'Skate', about: 'Quiet, scruffy and always first off the line.', stats: { topSpeed: 0.98, acceleration: 1.24, grip: 0.97, drift: 1.03, weight: 0.65 } },
  { id: 'sloth', name: 'Drowsy', about: 'Takes ages to get going, then never stops', floppy: 1.35, stats: { topSpeed: 1.035, acceleration: 0.78, grip: 1.0, drift: 0.94, weight: 1.5 } },
  { id: 'frog', name: 'Chad', about: 'Never doubts himself. Quick off the line, steady in the corners.', floppy: 0.8, stats: { topSpeed: 0.99, acceleration: 1.18, grip: 1.08, drift: 1.02, weight: 0.8 } },
  // Zwip took over Pebble's id: records and the worldwide list know drivers by it
  { id: 'otter', name: 'Zwip', about: 'Green, from far away, never in a hurry. A natural at drifting and tight corners.', price: 5000, floppy: 1.5, stats: { topSpeed: 1.0, acceleration: 0.94, grip: 1.22, drift: 1.3, weight: 0.8 } },
  { id: 'starsky', name: 'Starsky', about: 'Biscuit\'s cousin. Nicked ear, white chin. Nobody corners or drifts like him.', price: 7500, floppy: 1.1, stats: { topSpeed: 1.0, acceleration: 1.0, grip: 1.38, drift: 1.6, weight: 1.45 } },
  { id: 'merlor', name: 'Merlor', about: 'Older than the moon. Forgets your name, never a corner.', price: 6000, floppy: 0.9, stats: { topSpeed: 1.005, acceleration: 1.04, grip: 1.19, drift: 1.285, weight: 0.92 } },
];

// paint: other colours for the same model, so two karts in one race don't look alike
export const VEHICLES = [
  { id: 'kart', name: 'Coral Kart', about: 'Light, lively and loves a corner', stats: { topSpeed: 1, acceleration: 1, grip: 1, drift: 1, weight: 1 },
    paint: [{}, { red: '#7fb2cc', red_dark: '#59658c' }, { red: '#8db96b', red_dark: '#6a9653' }, { red: '#e5959e', red_dark: '#b86c7a' }] },
  { id: 'car', name: 'Sunday Cruiser', about: 'Fast on the straights, lazy off the line', stats: { topSpeed: 1.02, acceleration: 0.85, grip: 1.05, drift: 0.88, weight: 1.3 },
    paint: [{}, { sky: '#e8bd66' }, { sky: '#d66a60' }, { sky: '#58aea6' }] },
  { id: 'truck', name: 'Grape Crusher', about: 'Shoves everybody out of the way', stats: { topSpeed: 0.985, acceleration: 1.12, grip: 0.95, drift: 1.06, weight: 2 },
    paint: [{}, { grape: '#6a9653', yellow: '#f3e6cc' }, { grape: '#c4674f' }, { grape: '#59658c' }] },
  { id: 'roadster', name: 'Mint Roadster', price: 300, about: 'Light drift special; less grip and speed', stats: { topSpeed: .975, acceleration: 1.08, grip: .90, drift: 1.20, weight: .80 },
    paint: [{}, { teal: '#e8bd66', teal_dark: '#a36a43' }, { teal: '#b683c4', teal_dark: '#68517f' }] },
  { id: 'rally', name: 'Sunburst Rally', price: 700, about: 'Fast and planted; slower drift charge', stats: { topSpeed: 1.035, acceleration: 1.06, grip: 1.12, drift: .84, weight: 1.18 },
    paint: [{}, { yellow: '#84b8d5', red_dark: '#4e789d' }, { yellow: '#e59aab', red_dark: '#ac657f' }] },
  { id: 'vortex', name: 'Vortex R-10', price: 10000, elite: true, about: 'Open-wheel prototype · extreme speed & launch, demanding drifts', stats: { topSpeed: 1.125, acceleration: 1.42, grip: 1.04, drift: .89, weight: 1.04 },
    paint: [{ iron: '#343d5b', yellow: '#ffce65' }, { iron: '#1e645e', yellow: '#f0efda' }, { iron: '#6a4056', yellow: '#eeb0ac' }] },
];

// The endgame chassis is exclusive to human-owned garages, never randomly assigned to AI.
export const BOT_VEHICLES = VEHICLES.filter(v => !v.elite);

// pace: share of full speed. drift: how often bots drift a corner. shortcut: how often they take one. tricks: how often off a jump.
// line: how closely they follow the racing line. nerve: how much of a corner's speed they dare to use. wits: knows which shortcut is
// worth it, holds a drift for the next colour. mistakes: seconds between them. behind / ahead: the most help when the player is far
// away, as a share of their speed.
export const DIFFICULTIES = [
  { id: 'easy', name: 'Easy', pace: 0.86, drift: 0.35, shortcut: 0.08, tricks: 0.15, wobble: 1.6, line: 0.1, nerve: 0.92, wits: 0.1, mistakes: 16, behind: 0.02, ahead: 0.1 },
  { id: 'normal', name: 'Normal', pace: 0.965, drift: 0.85, shortcut: 0.45, tricks: 0.6, wobble: 0.9, line: 0.25, nerve: 1.02, wits: 0.6, mistakes: 45, behind: 0.03, ahead: 0.05 },
  { id: 'hard', name: 'Hard', pace: 1, drift: 1, shortcut: 0.9, tricks: 0.95, wobble: 0.5, line: 0.3, nerve: 1.12, wits: 1, behind: 0.04, ahead: 0 },
];

export const STAT_NAMES = { topSpeed: 'Speed', acceleration: 'Acceleration', grip: 'Handling', drift: 'Drift', weight: 'Weight' };
const product = (driver, vehicle, key) => driver.stats[key] * vehicle.stats[key];

export const combine = (driver, vehicle) => Object.fromEntries(Object.keys(STAT_NAMES).map((key) => [key, product(driver, vehicle, key)]));

// Keep the original range stable when new elite cars enter the roster.
// Whoever is better than that range goes past the end of the bar. stock: the ride without its upgrades.
export function statBars(driver, vehicle, stock = vehicle) {
  return Object.entries(STAT_NAMES).map(([key, name]) => {
    const all = DRIVERS.filter((d) => d.id !== 'starsky').flatMap((d) => BOT_VEHICLES.map((v) => product(d, v, key)));
    const low = Math.min(...all), high = Math.max(...all);
    const raw = (ride) => Math.max(.08, .15 + .85 * (product(driver, ride, key) - low) / (high - low));
    // Compress the excess to fit the available UI (never quite 1.24), without rescaling ordinary cars.
    const length = (n) => n > 1 ? 1 + .24 * (n - 1) / (n - .5) : n;
    return { name, value: length(raw(vehicle)), base: length(raw(stock)), points: Math.round(raw(vehicle) * 100), overflow: raw(vehicle) > 1 };
  });
}
