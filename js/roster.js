// Who can race and in what. Every stat multiplies a number in TUNING (car.js), 1 = unchanged.
// drift = how fast a drift charges the boost. weight = who gets pushed in a collision.

export const DRIVERS = [
  { id: 'cat', name: 'Biscuit', about: 'Good at everything, thinks about nothing', stats: { topSpeed: 1, acceleration: 1, grip: 1, drift: 1, weight: 1 } },
  { id: 'dog', name: 'Waffles', about: 'Half asleep, hard to push around', stats: { topSpeed: 1.01, acceleration: 0.9, grip: 1.05, drift: 0.92, weight: 1.25 } },
  { id: 'frog', name: 'Lily', about: 'Springs off the line, easily startled', stats: { topSpeed: 0.99, acceleration: 1.18, grip: 1.08, drift: 1.02, weight: 0.8 } },
  { id: 'skeleton', name: 'Rattles', about: 'No muscles, all drift', stats: { topSpeed: 1.005, acceleration: 1, grip: 0.88, drift: 1.18, weight: 0.7 } },
];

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
