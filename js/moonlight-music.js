// "The Moon Keeps the Inn": the tune of Moonlight Tavern. Our own melody, made in code like all the others: a harpsichord that never
// stops walking, a harp, viols, bells, a choir and a frame drum, in 6/8. Five parts of eight bars that go round without a seam.
const RATE = 22050, TAU = Math.PI * 2, { sin, exp, min, max, round, floor, sqrt } = Math;
const EIGHTH = 0.176, BAR = EIGHTH * 6, BARS = 40;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// chords by bar: root and its three notes above it (D minor, with the sharp seventh that makes it old)
const Dm = [50, 0, 3, 7], C = [48, 0, 4, 7], Bb = [46, 0, 4, 7], A = [45, 0, 4, 7], Gm = [43, 0, 3, 7], F = [41, 0, 4, 7], Eb = [51, 0, 4, 7];
const WALK = [Dm, Dm, C, C, Bb, Bb, A, A], TUNE = [Dm, C, Bb, A, Dm, Gm, A, Dm], BRIDGE = [F, C, Gm, Dm, Bb, F, Gm, A], DARK = [Dm, Eb, Dm, C, Bb, Gm, Eb, A];
const PARTS = [WALK, TUNE, BRIDGE, TUNE, DARK];
// melodies: [eighth, how long, note] for each bar
const REEL = [
  [[0, 2, 74], [2, 1, 76], [3, 2, 77], [5, 1, 76]], [[0, 2, 76], [2, 1, 74], [3, 3, 72]], [[0, 2, 74], [2, 1, 72], [3, 2, 70], [5, 1, 72]], [[0, 3, 69], [3, 1, 69], [4, 1, 71], [5, 1, 73]],
  [[0, 2, 74], [2, 1, 76], [3, 2, 77], [5, 1, 79]], [[0, 2, 82], [2, 1, 81], [3, 2, 79], [5, 1, 77]], [[0, 1, 76], [1, 1, 77], [2, 1, 76], [3, 2, 73], [5, 1, 76]], [[0, 4, 74], [4, 1, 69], [5, 1, 73]],
];
const HYMN = [
  [[0, 3, 81], [3, 3, 77]], [[0, 3, 79], [3, 2, 76], [5, 1, 77]], [[0, 3, 79], [3, 3, 74]], [[0, 6, 77]],
  [[0, 3, 74], [3, 3, 77]], [[0, 3, 81], [3, 2, 77], [5, 1, 76]], [[0, 2, 74], [2, 1, 76], [3, 2, 77], [5, 1, 79]], [[0, 4, 76], [4, 1, 74], [5, 1, 73]],
];
const OMEN = [ // low, slow and a half step too close
  [[0, 6, 69]], [[0, 3, 70], [3, 3, 67]], [[0, 6, 69]], [[0, 3, 67], [3, 3, 64]], [[0, 3, 65], [3, 3, 70]], [[0, 6, 67]], [[0, 3, 70], [3, 3, 67]], [[0, 3, 69], [3, 3, 73]],
];

export function makeMoonlight() {
  const length = round(BAR * BARS * RATE), left = new Float32Array(length), right = new Float32Array(length);
  let seed = 1348;
  const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647) * 2 - 1;
  // every note of every instrument is made once and then only added up
  const notes = new Map();
  const once = (key, build) => { let n = notes.get(key); if (!n) notes.set(key, n = build()); return n; };
  const play = (samples, at, gain, pan) => {
    const start = round(at * RATE), l = gain * sqrt((1 - pan) / 2), r = gain * sqrt((1 + pan) / 2);
    for (let i = 0, k = ((start % length) + length) % length; i < samples.length; i++) { left[k] += samples[i] * l; right[k] += samples[i] * r; if (++k === length) k = 0; }
  };
  // a plucked string: a burst of noise going round and round, a little softer every time
  const pluck = (midi, seconds, bright, hold) => once(`p${midi},${seconds},${bright}`, () => {
    const n = round(seconds * RATE), out = new Float32Array(n), period = RATE / hz(midi), size = floor(period), part = period - size, ring = new Float32Array(size + 1);
    let y = 0;
    for (let i = 0; i <= size; i++) { y += (noise() - y) * bright; ring[i] = y; }
    let at = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const a = ring[at], b = ring[(at + 1) % (size + 1)], v = a * (1 - part) + b * part;
      const soft = hold * (v * (0.5 + bright * 0.42) + last * (0.5 - bright * 0.42)); last = v;
      ring[at] = soft; at = (at + 1) % (size + 1);
      out[i] = v * min(1, i / 40) * min(1, (n - i) / (0.05 * RATE));
    }
    return out;
  });
  const harpsichord = (midi, at, gain, pan) => { play(pluck(midi, 0.85, 0.95, 0.994), at, gain, pan); play(pluck(midi + 12, 0.6, 0.98, 0.992), at + 0.004, gain * 0.5, pan); };
  const harp = (midi, at, gain, pan) => play(pluck(midi, 1.9, 0.4, 0.998), at, gain * 1.6, pan);
  // a bell cast long ago: its partials never quite agree
  const bell = (midi, at, gain, pan) => play(once(`b${midi}`, () => {
    const f = TAU * hz(midi), parts = [[0.5, 0.5, 0.9], [1, 0.8, 1.3], [1.19, 0.55, 1.9], [1.5, 0.3, 2.3], [2, 0.6, 2.4], [2.74, 0.28, 3.6], [4.07, 0.16, 6]];
    return Float32Array.from({ length: round(3.6 * RATE) }, (_, i) => { const t = i / RATE; let v = 0; for (const [m, g, d] of parts) v += g * exp(-t * d) * sin(f * m * t); return v * 0.4 * min(1, t / 0.004) * min(1, (3.6 - t) / 0.3); });
  }), at, gain, pan);
  // one cycle of a sound, read at any pitch
  const table = (weigh) => { const t = new Float32Array(1025); for (let h = 1; h <= 24; h++) { const g = weigh(h); if (g) for (let i = 0; i <= 1024; i++) t[i] += g * sin(TAU * h * i / 1024 + h * h * 0.4); } return t; };
  const viols = table((h) => (h > 16 ? 0 : 1 / h * (h % 2 ? 1 : 0.75) * (h === 3 || h === 6 ? 1.3 : 1)));
  const voices = new Map(); // a choir singing "ah": the same throat whatever the note, so the harmonics near 700, 1150 and 2600 Hz are loud
  const throat = (midi) => { if (!voices.has(midi)) { const f = hz(midi); voices.set(midi, table((h) => (h * f > 4200 ? 0 : (0.05 + 0.9 * exp(-(((h * f - 700) / 190) ** 2)) + 0.5 * exp(-(((h * f - 1150) / 200) ** 2)) + 0.16 * exp(-(((h * f - 2600) / 300) ** 2)) + (h === 1 ? 0.5 : 0)) / h ** 0.35))); } return voices.get(midi); };
  const sung = (wave, midi, seconds, { attack, release, shake, voices: many, key }) => once(`${key}${midi},${seconds}`, () => {
    const n = round((seconds + release) * RATE), out = new Float32Array(n), f = hz(midi) / RATE * 1024;
    for (let v = 0; v < many; v++) {
      const off = 1 + (v - (many - 1) / 2) * 0.0045; let phase = v * 311 % 1024;
      for (let i = 0; i < n; i++) {
        const t = i / RATE, j = phase | 0, u = phase - j;
        out[i] += (wave[j] * (1 - u) + wave[j + 1] * u) / many * min(1, t / attack) * min(1, (n - i) / RATE / release);
        phase += f * off * (1 + shake * min(1, t / 0.4) * sin(TAU * (5.1 + v * 0.35) * t + v * 2)); if (phase >= 1024) phase -= 1024;
      }
    }
    return out;
  });
  const viol = (midi, at, seconds, gain, pan) => play(sung(viols, midi, seconds, { attack: 0.05, release: 0.12, shake: 0.005, voices: 2, key: 'v' }), at, gain, pan);
  const choir = (midi, at, seconds, gain, pan) => play(sung(throat(midi), midi, seconds, { attack: 0.32, release: 0.6, shake: 0.006, voices: 3, key: 'c' }), at, gain, pan);
  const drum = (at, gain, low = 62) => play(once(`d${low}`, () => { let y = 0; return Float32Array.from({ length: round(0.42 * RATE) }, (_, i) => { const t = i / RATE; y += (noise() - y) * 0.16; return (sin(TAU * (low * t + 2.6 * (1 - exp(-t * 28)))) * exp(-t * 9) + y * 0.9 * exp(-t * 34)) * min(1, t / 0.003); }); }), at, gain, 0);
  const jingle = (at, gain, pan) => play(once('j', () => { let last = 0; return Float32Array.from({ length: round(0.11 * RATE) }, (_, i) => { const t = i / RATE, n = noise(), v = n - last; last = n; return v * exp(-t * 42) * (0.6 + 0.4 * sin(TAU * 5400 * t)); }); }), at, gain, pan);

  const WALKS = [[0, 7, 12, 15, 12, 7], [0, 12, 7, 15, 7, 12], [0, 7, 15, 12, 7, 15], [12, 7, 15, 7, 12, 19]];
  for (let bar = 0; bar < BARS; bar++) {
    const part = floor(bar / 8), k = bar % 8, chord = PARTS[part][k], [root, , third, fifth] = chord, t = bar * BAR, e = (n) => t + n * EIGHTH;
    const full = part === 3, calm = part === 2;
    // the harpsichord walks through the chord all night
    WALKS[(bar * 3 + part) % 4].forEach((step, i) => { const minor = third === 3 ? 15 : 16; harpsichord(root + (root < 45 ? 24 : 12) + (step === 15 ? minor : step), e(i) + (i % 2 ? 0.006 : 0), (i % 3 ? 0.12 : 0.17) * (calm ? 0.7 : 1), -0.32 + (i % 3) * 0.12); });
    if (k === 7 && !calm) [0, 0.5, 1, 1.5].forEach((o, i) => harpsichord(81 - i * 2 - (i > 1 ? 1 : 0), e(4) + o * EIGHTH, 0.09, 0.1)); // a little run into the next part
    // the bottom: a bass viol and a drone a fifth above it
    const low = root > 47 ? root - 12 : root;
    viol(low, t, BAR * 0.47, 0.34, 0); viol(low + (k % 2 ? 7 : 0), e(3), BAR * 0.44, 0.27, 0);
    if (part !== 0 || k > 3) for (const [n, pan] of [[root + 12, -0.5], [root + 12 + fifth, 0.5], [root + 12 + third, 0.25]]) viol(n, t, BAR * 0.98, full ? 0.085 : 0.06, pan);
    // the tune
    if (part === 1 || full) for (const [at, d, n] of REEL[k]) {
      if (full) { viol(n, e(at), d * EIGHTH * 0.94, 0.17, 0.18); harp(n + 12, e(at), 0.09, 0.45); }
      else { harp(n, e(at), 0.24, 0.3); harpsichord(n, e(at), 0.07, 0.36); if (k > 3) viol(n - 12, e(at), d * EIGHTH * 0.92, 0.1, -0.3); }
    }
    if (calm) for (const [at, d, n] of HYMN[k]) { choir(n, e(at), d * EIGHTH * 0.98, 0.17, -0.12); choir(n - 12, e(at), d * EIGHTH * 0.98, 0.11, 0.3); harp(n, e(at), 0.13, 0.4); }
    if (part === 4) for (const [at, d, n] of OMEN[k]) { viol(n, e(at), d * EIGHTH * 0.98, 0.13, -0.2); choir(n - 12, e(at), d * EIGHTH * 0.98, 0.13, 0.2); }
    if (part !== 1 && k % 2 === 0) for (const [n, pan] of [[root + 12, -0.55], [root + 12 + third, 0.1], [root + 12 + fifth, 0.55]]) choir(n, t, BAR * 1.9, part === 0 ? 0.05 : 0.075, pan);
    if (!calm) for (let i = 0; i < 6; i += part === 0 ? 3 : 2) harp(root + 24 + [0, third, fifth, 12, fifth, third][(i + bar) % 6], e(i + 1), 0.06, 0.62);
    // bells from the tower: the hour at the start of a part, answers in between
    if (k === 0) { bell(50, t, 0.3, -0.25); bell(62, t, 0.16, 0.3); } else if (k === 4) bell(57, t, 0.13, 0.4);
    if (part === 0 && k % 2) bell([74, 72, 70, 69][k >> 1], e(3), 0.055, -0.5);
    if (part === 4 && k % 2 === 0) bell(86 - k, e(1.5), 0.045, 0.6);
    // hooves on the road: soft, but they never let you slow down
    const beat = calm ? 0.55 : full ? 1 : part === 0 && k < 4 ? 0.6 : 0.85;
    drum(e(0), 0.42 * beat, 54); drum(e(3), 0.27 * beat, 66); if (!calm) { drum(e(2), 0.11 * beat, 84); drum(e(5), 0.17 * beat, 84); }
    if (k === 7) [3, 3.5, 4, 4.5, 5, 5.5].forEach((o, i) => drum(e(o), 0.1 + i * 0.035, 72 - i * 3));
    for (let i = 0; i < 6; i++) if (part || k > 3) jingle(e(i), (i % 3 === 0 ? 0.05 : i % 3 === 2 ? 0.075 : 0.035) * beat, i % 2 ? 0.45 : -0.4);
  }

  // the hall it is played in: three walls answering each other, round the seam as well
  for (const [seconds, share] of [[0.213, 0.17], [0.347, 0.13], [0.531, 0.1]]) {
    const late = round(seconds * RATE);
    for (let i = 0; i < length; i++) { const from = (i - late + length) % length, l = left[from], r = right[from]; left[i] += r * share; right[i] += l * share; }
  }
  let peak = 0.001;
  for (let i = 0; i < length; i++) peak = max(peak, Math.abs(left[i]), Math.abs(right[i]));
  // the loudest drum hits are rounded off, so the tune itself can be as loud as the other tracks'
  const drive = 1.7 / peak, top = 0.68 / Math.tanh(1.7);
  for (let i = 0; i < length; i++) { left[i] = Math.tanh(left[i] * drive) * top; right[i] = Math.tanh(right[i] * drive) * top; }
  return { samples: left, right, rate: RATE };
}
