// Makes every sound in this folder from scratch:  node sounds/make_sounds.mjs
// Swap any .wav for a better one with the same name and the game uses it. Loops (engine, screech, music) must loop cleanly.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RATE = 22050, TAU = Math.PI * 2;
let seed = 12345;
const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647) * 2 - 1;

function save(name, samples, peak = 0.8) {
  const loudest = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
  const file = Buffer.alloc(44 + samples.length * 2);
  file.write('RIFF', 0); file.writeUInt32LE(36 + samples.length * 2, 4); file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22);
  file.writeUInt32LE(RATE, 24); file.writeUInt32LE(RATE * 2, 28); file.writeUInt16LE(2, 32); file.writeUInt16LE(16, 34);
  file.write('data', 36); file.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => file.writeInt16LE(Math.round(v / loudest * peak * 32767), 44 + i * 2));
  writeFileSync(fileURLToPath(new URL(`${name}.wav`, import.meta.url)), file);
  console.log(`${name}.wav  ${(samples.length / RATE).toFixed(2)} s  ${Math.round(file.length / 1024)} KB`);
}
const make = (seconds, at) => Float64Array.from({ length: Math.round(seconds * RATE) }, (_, i) => at(i / RATE, i / RATE / seconds));

// two-pole band-pass whose centre can move
function band(input, center, sharpness) {
  let low = 0, mid = 0;
  return input.map((v, i) => {
    const f = 2 * Math.sin(Math.PI * Math.min(center(i / input.length), RATE / 6) / RATE);
    low += f * mid;
    mid += f * (v - low - mid / sharpness);
    return mid;
  });
}
const loopable = (samples, fade) => {
  const n = samples.length - Math.round(fade * RATE), f = samples.length - n;
  return samples.slice(0, n).map((v, i) => (i < f ? v * Math.sqrt(i / f) + samples[n + i] * Math.sqrt(1 - i / f) : v));
};

// a small putt-putt engine: 60 firing pulses a second, every second pulse a little weaker
save('engine', make(1, (t) => {
  let v = 0;
  for (let n = 1; n <= 16; n++) v += Math.sin(TAU * 60 * n * t + n * n * 0.7) / n ** 1.15 * (n === 3 || n === 4 ? 1.6 : 1);
  return v * (1 + 0.35 * Math.sin(TAU * 30 * t)) + 0.35 * Math.sin(TAU * 30 * t);
}), 0.6);

const hiss = band(make(1.3, noise), () => 1900, 9), squeal = band(make(1.3, noise), () => 1250, 22);
save('screech', loopable(hiss.map((v, i) => v * 0.7 + squeal[i] * 0.9), 0.3), 0.6);

const rush = band(make(1, noise), (k) => 300 + 2600 * Math.sin(Math.PI * Math.min(1, k * 1.2)) ** 2, 2.2);
save('boost', rush.map((v, i) => {
  const t = i / RATE;
  return (v * 1.2 + 0.25 * Math.sin(TAU * (110 * t + 190 * t * t))) * Math.min(1, t / 0.04) * Math.exp(-t * 3.2);
}));
save('thud', make(0.35, (t) => Math.sin(TAU * (55 * t + 6 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 13) + noise() * 0.5 * Math.exp(-t * 60)));
const wash = band(make(0.9, noise), (k) => 1500 - 1000 * k, 1.4);
save('splash', wash.map((v, i) => v * Math.min(1, i / 300) * Math.exp(-i / RATE * 5)));
save('hop', make(0.14, (t, k) => Math.sin(TAU * (240 * t + 1300 * t * t)) * Math.sin(Math.PI * k)), 0.5);

const bell = (f, t, decay) => (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 6) + 0.12 * Math.sin(TAU * f * 4 * t) * Math.exp(-t * 14))
  * Math.min(1, t / 0.004) * Math.exp(-t * decay);
const notes = (seconds, list, decay) => make(seconds, (t) => list.reduce((sum, [at, f]) => sum + (t >= at ? bell(f, t - at, decay) : 0), 0));
save('click', notes(0.08, [[0, 620]], 45), 0.45);
save('charge', notes(0.35, [[0, 660], [0.05, 990]], 12), 0.5);
save('beep', notes(0.35, [[0, 440]], 10), 0.6);
save('go', notes(0.9, [[0, 880], [0, 1108.7], [0, 1318.5]], 4.5), 0.6);
save('lap', notes(0.8, [[0, 659.3], [0.1, 784], [0.2, 1046.5]], 6), 0.6);
save('finish', notes(2, [[0, 523.3], [0.14, 659.3], [0.28, 784], [0.42, 1046.5], [0.7, 784], [0.84, 1046.5], [0.84, 1318.5], [0.84, 659.3]], 3), 0.7);

// ---- music: 16 bars of slow swing, wrapped round the end so it loops without a seam
const BEAT = 60 / 84, BARS = 16, length = Math.round(BARS * 4 * BEAT * RATE);
const music = new Float64Array(length);
const add = (beat, seconds, volume, at) => {
  const from = Math.round(beat * BEAT * RATE);
  for (let i = 0; i < seconds * RATE; i++) music[(from + i) % length] += volume * at(i / RATE);
};
const pitch = (midi) => 440 * 2 ** ((midi - 69) / 12);
const keys = (f) => (t) => (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 3) + 0.1 * Math.sin(TAU * f * 3 * t) * Math.exp(-t * 7))
  * Math.min(1, t / 0.008) * Math.exp(-t * 1.3) * (1 + 0.12 * Math.sin(TAU * 4.5 * t));
const bass = (f) => (t) => (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t)) * Math.min(1, t / 0.01) * Math.exp(-t * 2.4);
const pluck = (f) => (t) => (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * 3 * f * t) * Math.exp(-t * 18)) * Math.min(1, t / 0.004) * Math.exp(-t * 4.2);
const chords = [ // root of the bass, then the notes on top
  [41, [60, 64, 65, 69]], [40, [59, 62, 64, 67]], [38, [57, 60, 62, 65]], [36, [59, 60, 64, 67]],
  [41, [60, 64, 65, 69]], [43, [59, 62, 64, 67]], [45, [60, 64, 67, 69]], [36, [58, 60, 64, 67]],
];
const tune = [72, 74, 76, 79, 81, 84], swing = 0.16;
let step = 2;
for (let bar = 0; bar < BARS; bar++) {
  const [root, chord] = chords[bar % 8], b = bar * 4;
  chord.forEach((n, i) => {
    add(b + i * 0.03, 2.6, 0.17, keys(pitch(n)));
    add(b + 2.5 + swing + i * 0.02, 1.4, 0.1, keys(pitch(n)));
  });
  add(b, 1.4, 0.42, bass(pitch(root)));
  add(b + 1.5 + swing, 0.6, 0.26, bass(pitch(root + 12)));
  add(b + 2.5 + swing, 1, 0.34, bass(pitch(root + 7)));
  for (const beat of [0, 2.5 + swing]) add(b + beat, 0.3, 0.5, (t) => Math.sin(TAU * (46 * t + 5 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 11));
  for (const beat of [1, 3]) {
    const snare = band(make(0.2, noise), () => 1700, 1.2);
    add(b + beat, 0.19, 0.16, (t) => snare[Math.floor(t * RATE)] * Math.exp(-t * 20));
  }
  for (let k = 0; k < 8; k++) {
    let old = 0;
    add(b + k / 2 + (k % 2 ? swing : 0), 0.05, k % 2 ? 0.045 : 0.07, (t) => { const v = noise(), high = v - old; old = v; return high * Math.exp(-t * 90); });
  }
  // a lazy tune that wanders up and down the scale and rests every fourth bar
  if (bar % 4 === 3) continue;
  for (const beat of [0.5 + swing, 1.5 + swing, 2, 3, 3.5 + swing]) {
    if (noise() > 0.25) continue;
    step = Math.max(0, Math.min(tune.length - 1, step + Math.round(noise() * 1.9)));
    add(b + beat, 1.1, 0.15, pluck(pitch(tune[step])));
  }
}
let soft = music[length - 1];
save('music', music.map((v) => (soft += (v - soft) * 0.55)), 0.75);
