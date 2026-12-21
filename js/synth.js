// Sounds made in code with Web Audio, so the game is never silent when a .wav file is missing.
// Each recipe fills an array of samples between -1 and 1. Tweak freely: they are all tiny.
const RATE = 22050, TAU = Math.PI * 2;
let seed = 777;
const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647) * 2 - 1;
const make = (seconds, at) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => at(i / RATE, i / RATE / seconds));
const env = (u, attack = 0.02, power = 2) => Math.min(1, u / attack) * (1 - u) ** power;

// one-pole low-pass, so noise turns into a rumble or a hiss
function lowPass(samples, amount) {
  let y = 0;
  return samples.map((v) => (y += (v - y) * amount));
}

export const RECIPES = {
  // a bright little bell for each mini-turbo tier
  ting: () => make(0.45, (t, u) => (Math.sin(TAU * 1568 * t) + 0.5 * Math.sin(TAU * 2352 * t) + 0.25 * Math.sin(TAU * 3136 * t)) * env(u, 0.005, 3)),
  // air rushing past: filtered noise that swells and falls
  whoosh: () => lowPass(make(0.6, (t, u) => noise() * Math.sin(Math.PI * u) ** 1.5), 0.18),
  // a soft thump for landing a jump
  land: () => make(0.3, (t, u) => (Math.sin(TAU * (90 - 50 * u) * t) * 0.9 + noise() * 0.25 * (1 - u) ** 6) * env(u, 0.004, 3)),
  // a crunchy knock for hitting a wall
  wall: () => lowPass(make(0.35, (t, u) => (noise() * (1 - u) ** 4 + Math.sin(TAU * 70 * t) * (1 - u) ** 2) * env(u, 0.002, 1)), 0.35),
  // a springy rising "boing" for a trick
  trick: () => make(0.45, (t, u) => Math.sin(TAU * (330 + 500 * u * u) * t + 2 * Math.sin(TAU * 9 * t)) * env(u, 0.01, 1.5)),
  // a crunchy clatter for smashing a cone, crate or fence
  smash: () => lowPass(make(0.4, (t, u) => (noise() * (1 - u) ** 3 + Math.sign(Math.sin(TAU * (180 - 120 * u) * t)) * 0.4 * (1 - u) ** 5) * Math.min(1, u / 0.003)), 0.55),
  // a long rolling rumble after the lightning
  thunder: () => lowPass(make(2.6, (t, u) => noise() * (Math.min(1, u / 0.03) * (1 - u) ** 1.5) * (0.6 + 0.4 * Math.sin(TAU * 3 * t) ** 2)), 0.05),
  // Seamless, short synthesized loops add low mechanical harmonics and tyre-surface texture.
  motor: () => make(1, t => 0.55 * Math.sin(TAU * 48 * t) + 0.24 * Math.sin(TAU * 96 * t) + 0.13 * Math.sin(TAU * 144 * t + 0.8 * Math.sin(TAU * 24 * t)) + 0.08 * Math.sin(TAU * 240 * t)),
  gravel: () => lowPass(make(1, (t) => noise() * (0.55 + 0.45 * Math.sin(TAU * 47 * t) ** 4)), 0.42),
  roadroll: () => lowPass(make(1, t => noise() * 0.5 + Math.sin(TAU * 67 * t) * 0.18), 0.13),
  wind: () => lowPass(make(4, t => noise() * (0.55 + 0.25 * Math.sin(TAU * 0.5 * t) + 0.15 * Math.sin(TAU * 1.25 * t))), 0.025),
  gear: () => make(0.12, (t, u) => (noise() * 0.35 + Math.sin(TAU * (145 - 85 * u) * t) * 0.65) * env(u, 0.01, 3)),
  // fallbacks for the files in /sounds
  beep: () => make(0.25, (t, u) => Math.sign(Math.sin(TAU * 660 * t)) * 0.4 * env(u, 0.005, 1)),
  go: () => make(0.6, (t, u) => Math.sign(Math.sin(TAU * 990 * t)) * 0.4 * env(u, 0.005, 1)),
  click: () => make(0.05, (t, u) => noise() * (1 - u) ** 3),
  hop: () => make(0.18, (t, u) => Math.sin(TAU * (200 + 400 * u) * t) * env(u, 0.01, 2)),
  thud: () => make(0.25, (t, u) => Math.sin(TAU * (120 - 60 * u) * t) * env(u, 0.004, 3)),
  charge: () => RECIPES.ting(),
  boost: () => lowPass(make(0.9, (t, u) => noise() * env(u, 0.03, 1.2) + Math.sin(TAU * (120 + 200 * u) * t) * 0.3 * (1 - u)), 0.3),
  splash: () => lowPass(make(0.8, (t, u) => noise() * env(u, 0.01, 2)), 0.5),
  lap: () => make(0.8, (t, u) => [523, 659, 784].reduce((s, f, k) => s + (u > k * 0.15 ? Math.sin(TAU * f * t) : 0), 0) * env(u, 0.01, 1.5) * 0.4),
  finish: () => make(1.6, (t, u) => [523, 659, 784, 1047].reduce((s, f, k) => s + (u > k * 0.12 ? Math.sin(TAU * f * t) : 0), 0) * env(u, 0.01, 1.2) * 0.3),
  engine: () => make(1, (t) => Math.sign(Math.sin(TAU * 55 * t)) * 0.3 + Math.sin(TAU * 110 * t) * 0.3), // loops cleanly: whole cycles
  screech: () => lowPass(make(1, () => noise()), 0.6),
  music: () => make(0.01, () => 0),
};

// AudioBuffer for a recipe, or null when there is none
export function synthesize(ctx, name) {
  const recipe = RECIPES[name];
  if (!recipe) return null;
  const samples = recipe();
  const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
  const buffer = ctx.createBuffer(1, samples.length, RATE);
  buffer.getChannelData(0).set(samples.map((v) => v / peak * 0.8));
  return buffer;
}

