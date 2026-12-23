// What a place sounds like: loops that swell as you come near (a campfire, a waterfall, planks under the wheels) and
// voices now and then (an owl, ravens, the castle bell). Made in code the first time a map that needs them is loaded.
// track.place: { sounds: { fire: [Vector3...], ... }, under(position) -> 'wood' | 'stone' | 'cobble' }
const RATE = 22050, TAU = Math.PI * 2, { sin, exp, min, max, PI } = Math;
let seed = 4242;
const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647) * 2 - 1;
const make = (seconds, at) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => at(i / RATE, i / RATE / seconds));
const soften = (samples, amount) => { let y = 0; for (let round = 0; round < 2; round++) for (let i = 0; i < samples.length; i++) { y += (samples[i] - y) * amount; if (round) samples[i] = y; } return samples; }; // twice round, so the end runs into the beginning
const knocks = (seconds, times, voice) => { const out = new Float32Array(Math.round(seconds * RATE)); for (const [at, gain, ...more] of times) for (let i = 0; i < 0.4 * RATE; i++) out[(Math.round(at * RATE) + i) % out.length] += gain * voice(i / RATE, ...more); return out; };
export const PLACE = {
  fire: () => { const low = soften(make(3, () => noise()), 0.02).map((v) => v * 2.6); let k = 7; const next = () => (k = k * 16807 % 2147483647) / 2147483647; const pops = knocks(3, Array.from({ length: 46 }, () => [next() * 3, 0.15 + next() ** 3 * 0.85, 60 + next() * 160]), (t, d) => (t < 0.12 ? noise() * exp(-t * d) : 0)); return low.map((v, i) => v * 0.5 + pops[i] * 0.6); },
  water: () => { const a = soften(make(4, () => noise()), 0.3), b = soften(make(4, () => noise()), 0.05); return a.map((v, i) => { const t = i / RATE; return v * (0.42 + 0.12 * sin(TAU * t * 0.75) + 0.08 * sin(TAU * t * 2.25)) + b[i] * 1.6; }); },
  leaves: () => { const a = soften(make(8, () => noise()), 0.16), b = soften(make(8, () => noise()), 0.02); return a.map((v, i) => { const t = i / RATE / 8; return v * (0.35 + 0.3 * sin(TAU * t) * sin(TAU * t * 3 + 1)) + b[i] * (1.3 + 0.7 * sin(TAU * t * 2)); }); },
  magic: () => make(6, (t) => { let v = 0; for (const [f, g, s] of [[146.83, 0.5, 1], [220, 0.34, 2], [293.66, 0.24, 3], [349.23, 0.2, 2], [587.33, 0.08, 5]]) v += g * sin(TAU * Math.round(f * 6) / 6 * t + 1.5 * sin(TAU * t * s / 6)) * (0.6 + 0.4 * sin(TAU * t * s / 6 + f)); return v * 0.5; }),
  wood: () => knocks(1, [[0, 1, 96], [0.125, 0.7, 118], [0.25, 0.9, 88], [0.375, 0.75, 108], [0.5, 1, 100], [0.625, 0.65, 122], [0.75, 0.85, 92], [0.875, 0.8, 112]], (t, f) => (sin(TAU * f * t) + 0.5 * sin(TAU * f * 2.7 * t) + noise() * 0.3 * exp(-t * 60)) * exp(-t * 26)),
  cobble: () => knocks(1, Array.from({ length: 22 }, (_, k) => [k / 22 + (k % 3) * 0.006, 0.55 + (k * 7 % 5) * 0.1, 150 + (k * 37 % 60)]), (t, f) => (sin(TAU * f * t) * 0.8 + noise() * 0.5) * exp(-t * 75)),
  owl: () => make(1.9, (t) => { const hoo = (at, d, f) => { const u = (t - at) / d; return u > 0 && u < 1 ? sin(TAU * (f * (t - at) - 14 * (t - at) ** 2)) * sin(PI * u) ** 0.8 : 0; }; return hoo(0, 0.24, 392) * 0.7 + hoo(0.42, 0.16, 380) * 0.6 + hoo(0.66, 0.7, 396); }),
  raven: () => make(1.1, (t) => { const caw = (at, f) => { const u = (t - at) / 0.32; if (u <= 0 || u >= 1) return 0; const w = f * (1 - 0.18 * u) * (t - at); return ((w % 1) * 2 - 1) * (0.55 + 0.45 * sin(TAU * 62 * t)) * sin(PI * u) ** 0.6 * 0.7 + noise() * 0.12 * (1 - u); }; return caw(0, 520) + caw(0.46, 480) * 0.85; }),
  toll: () => make(5, (t, u) => { let v = 0; for (const [m, g, d] of [[0.5, 0.7, 0.5], [1, 0.8, 0.8], [1.19, 0.5, 1.1], [1.5, 0.3, 1.5], [2, 0.5, 1.7], [2.74, 0.2, 3], [4.1, 0.1, 5]]) v += g * exp(-t * d) * sin(TAU * 146.8 * m * t); return v * min(1, t / 0.006) * (1 - u) ** 0.4; }),
};
// how loud, and from how far away (metres)
const LOOPS = { fire: [0.32, 26], water: [0.3, 46], leaves: [0.17, 60], magic: [0.16, 42] };
const VOICES = [['owl', 'leaves', 9, 0.16], ['raven', 'ravens', 13, 0.13], ['toll', 'castle', 21, 0.26]]; // which, near what, seconds between them, volume

export class Ambience {
  constructor(sound) { this.sound = sound; this.loops = {}; this.count = 0; this.ground = 'cobble'; this.waits = VOICES.map(([, , every], i) => every * (0.35 + i * 0.3)); }

  // place = null: somewhere without sounds of its own
  enter(place) {
    this.place = place ?? null;
    if (!place) { this.quiet(); return; }
    if (!this.sound.ctx || !this.sound.master || this.ready) return;
    this.ready = true;
    for (const name of Object.keys(PLACE)) this.sound.keep(name, PLACE[name](), RATE);
    for (const name of [...Object.keys(LOOPS), 'wood', 'cobble']) this.loops[name] = this.sound.loop(name, 0);
  }
  quiet() { for (const loop of Object.values(this.loops)) loop?.gain.setTargetAtTime(0, this.sound.ctx.currentTime, 0.2); }

  update(car) {
    if (!this.place) return;
    if (!car) { this.quiet(); return; }
    if (!this.ready) { this.enter(this.place); if (!this.ready) return; }
    if (this.count++ % 6) return; // ten times a second is plenty
    const { ctx } = this.sound, now = ctx.currentTime, dt = min(0.5, now - (this.last ?? now)), p = car.position;
    this.last = now;
    const set = (loop, gain, rate) => { if (!loop) return; loop.gain.setTargetAtTime(gain, now, 0.12); if (rate) loop.rate.setTargetAtTime(rate, now, 0.1); };
    const near = {};
    for (const [kind, spots] of Object.entries(this.place.sounds)) { let best = Infinity; for (const q of spots) best = min(best, (q.x - p.x) ** 2 + (q.z - p.z) ** 2 + ((q.y ?? p.y) - p.y) ** 2); near[kind] = Math.sqrt(best); }
    for (const [kind, [loud, far]] of Object.entries(LOOPS)) set(this.loops[kind], loud * max(0, 1 - (near[kind] ?? Infinity) / far) ** 1.6);
    const pace = min(1.4, car.speed / 30), rolling = car.grounded && car.surface === 'road';
    if (rolling) this.ground = this.place.under(p);
    set(this.loops.wood, rolling && this.ground === 'wood' ? 0.34 * min(1, pace * 1.3) : 0, 0.55 + pace * 1.1);
    set(this.loops.cobble, rolling && this.ground !== 'wood' ? (this.ground === 'stone' ? 0.05 : 0.085) * min(1, pace * 1.2) : 0, 0.6 + pace * 1.2);
    VOICES.forEach(([name, by, every, loud], i) => {
      if ((this.waits[i] -= dt) > 0) return;
      this.waits[i] = every * (0.7 + Math.random() * 0.8);
      const share = max(0, 1 - (near[by] ?? Infinity) / 130);
      if (share > 0.1) this.sound.play(name, loud * share / 0.6, name === 'toll' ? 1 : 0.92 + Math.random() * 0.16);
    });
  }
}
