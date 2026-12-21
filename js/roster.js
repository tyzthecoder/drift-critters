// Who can race and in what. Every stat multiplies a number in TUNING (car.js), 1 = unchanged.
// drift = how fast a drift charges the boost. weight = who gets pushed in a collision.

// The eight drivers, in teams of two. Stats fit the animal: 1 = average.
// Models: models/drivers/<id>.glb. Elf, toucan, sloth and otter use stand-ins from standins.js until theirs exist.
export const TEAMS = [
  { id: 'pets', name: 'Pets', color: '#d66a60', badge: '🐾' },
  { id: 'holiday', name: 'Holiday', color: '#8573a8', badge: '🎃' },
  { id: 'rainforest', name: 'Rainforest', color: '#5d9b4f', badge: '🌴' },
  { id: 'riverside', name: 'Riverside', color: '#4f8fbf', badge: '🌊' },
];

export const DRIVERS = [
  { id: 'cat', team: 'pets', name: 'Biscuit', about: 'Good at everything, thinks about nothing', stats: { topSpeed: 1, acceleration: 1, grip: 1, drift: 1, weight: 1 } },
  { id: 'dog', team: 'pets', name: 'Waffles', about: 'Half asleep, hard to push around', stats: { topSpeed: 1.01, acceleration: 0.9, grip: 1.05, drift: 0.92, weight: 1.25 } },
  { id: 'skeleton', team: 'holiday', name: 'Rattles', about: 'No muscles, all drift', stats: { topSpeed: 1.0, acceleration: 1, grip: 0.88, drift: 1.22, weight: 0.7 } },
  { id: 'elf', team: 'holiday', name: 'Tinsel', about: 'Delivers presents at 100 km/h', stats: { topSpeed: 0.99, acceleration: 1.08, grip: 1.06, drift: 1.06, weight: 0.75 } },
  { id: 'toucan', team: 'rainforest', name: 'Mango', about: 'All beak, no brakes, first off the line', stats: { topSpeed: 0.98, acceleration: 1.24, grip: 0.97, drift: 1.03, weight: 0.65 } },
  { id: 'sloth', team: 'rainforest', name: 'Drowsy', about: 'Takes ages to get going, then never stops', stats: { topSpeed: 1.035, acceleration: 0.78, grip: 1.0, drift: 0.94, weight: 1.5 } },
  { id: 'frog', team: 'riverside', name: 'Lily', about: 'Springs off the line, easily startled', stats: { topSpeed: 0.99, acceleration: 1.18, grip: 1.08, drift: 1.02, weight: 0.8 } },
  { id: 'otter', team: 'riverside', name: 'Pebble', about: 'Slick in the river, glued to the road', stats: { topSpeed: 1.0, acceleration: 1.02, grip: 1.18, drift: 0.96, weight: 0.95 } },
];
export const teamOf = (driver) => TEAMS.find((t) => t.id === driver.team);
export const NEEDS_MODEL = ['elf', 'toucan', 'sloth', 'otter']; // stand-ins for now, see NOTES.md

// paint: other colours for the same model, so two karts in one race don't look alike
export const VEHICLES = [
  { id: 'kart', name: 'Coral Kart', about: 'Light, lively and loves a corner', stats: { topSpeed: 1, acceleration: 1, grip: 1, drift: 1, weight: 1 },
    paint: [{}, { red: '#7fb2cc', red_dark: '#59658c' }, { red: '#8db96b', red_dark: '#6a9653' }, { red: '#e5959e', red_dark: '#b86c7a' }] },
  { id: 'car', name: 'Sunday Cruiser', about: 'Fast on the straights, lazy off the line', stats: { topSpeed: 1.02, acceleration: 0.85, grip: 1.05, drift: 0.88, weight: 1.3 },
    paint: [{}, { sky: '#e8bd66' }, { sky: '#d66a60' }, { sky: '#58aea6' }] },
  { id: 'truck', name: 'Grape Crusher', about: 'Shoves everybody out of the way', stats: { topSpeed: 0.985, acceleration: 1.12, grip: 0.95, drift: 1.06, weight: 2 },
    paint: [{}, { grape: '#6a9653', yellow: '#f3e6cc' }, { grape: '#c4674f' }, { grape: '#59658c' }] },
];

// pace: share of full speed. drift: how often bots drift a corner. shortcut: how often they take it.
export const DIFFICULTIES = [
  { id: 'easy', name: 'Easy', pace: 0.86, drift: 0.35, shortcut: 0, wobble: 1.6 },
  { id: 'normal', name: 'Normal', pace: 0.94, drift: 0.75, shortcut: 0.25, wobble: 1.1 },
  { id: 'hard', name: 'Hard', pace: 1, drift: 1, shortcut: 0.55, wobble: 0.7 },
];

const STAT_NAMES = { topSpeed: 'Speed', acceleration: 'Acceleration', grip: 'Grip', drift: 'Drift', weight: 'Weight' };
const product = (driver, vehicle, key) => driver.stats[key] * vehicle.stats[key];

export const combine = (driver, vehicle) => Object.fromEntries(Object.keys(STAT_NAMES).map((key) => [key, product(driver, vehicle, key)]));

// [{ name, value 0.1..1 }] for the stat bars, stretched between the worst and best combination there is
export function statBars(driver, vehicle) {
  return Object.entries(STAT_NAMES).map(([key, name]) => {
    const all = DRIVERS.flatMap((d) => VEHICLES.map((v) => product(d, v, key)));
    const low = Math.min(...all), high = Math.max(...all);
    return { name, value: 0.15 + 0.85 * (product(driver, vehicle, key) - low) / (high - low) };
  });
}
