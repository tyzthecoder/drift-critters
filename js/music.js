// Little chiptune loops made in code, one per track: a bassline, chords, a bouncy arpeggio and drums.
// Each track sets look.music, e.g. { bpm: 112, root: 48, scale: 'major', chords: [0, 4, 5, 3] }.
// root is a MIDI note (48 = C3). chords are scale steps, one per bar.
const RATE = 22050, TAU = Math.PI * 2;
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], arabic: [0, 1, 4, 5, 7, 8, 10], pentatonic: [0, 2, 4, 7, 9, 12, 14],
};
export const DEFAULT_MUSIC = { bpm: 112, root: 48, scale: 'major', chords: [0, 4, 5, 3], bars: 8, drums: 1, lead: 1, swing: 0 };

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
let seed = 1;
const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647) * 2 - 1;

export function makeMusic(settings = {}) {
  const m = { ...DEFAULT_MUSIC, ...settings };
  const scale = SCALES[m.scale] ?? SCALES.major;
  const note = (step) => m.root + scale[((step % 7) + 7) % 7] + 12 * Math.floor(step / 7);
  const beat = 60 / m.bpm, bar = beat * 4, length = Math.round(bar * m.bars * RATE);
  const out = new Float32Array(length);
  const add = (start, seconds, voice) => { // voice(t, u) for one note, mixed in at `start` seconds
    const from = Math.round(start * RATE), n = Math.round(seconds * RATE);
    for (let i = 0; i < n; i++) out[(from + i) % length] += voice(i / RATE, i / n);
  };
  const square = (f, t, width = 0.5) => ((t * f) % 1 < width ? 1 : -1);
  const tri = (f, t) => 1 - 4 * Math.abs(((t * f + 0.25) % 1) - 0.5);
  for (let b = 0; b < m.bars; b++) {
    const chord = m.chords[b % m.chords.length], t0 = b * bar;
    // bass: root on the beat, fifth on the off-beat
    for (let k = 0; k < 8; k++) {
      const f = hz(note(chord + (k % 2 ? 4 : 0)) - 12), at = t0 + k * beat / 2;
      add(at, beat * 0.45, (t, u) => tri(f, t) * 0.32 * (1 - u) ** 0.6);
    }
    // soft chord: three notes held for the bar, quiet
    for (const s of [0, 2, 4]) {
      const f = hz(note(chord + s));
      add(t0, bar * 0.95, (t, u) => (tri(f, t) * 0.5 + square(f * 1.003, t, 0.3) * 0.08) * 0.07 * Math.min(1, u * 20) * (1 - u) ** 0.3);
    }
    // arpeggio lead in sixteenths, an octave up, with a little pattern that changes every other bar
    if (m.lead) {
      const pattern = b % 2 ? [0, 2, 4, 7, 4, 2, 4, 9] : [0, 4, 2, 4, 7, 4, 2, 4];
      for (let k = 0; k < 16; k++) {
        if (k % 4 === 3 && b % 4 === 3) continue;
        const f = hz(note(chord + pattern[k % 8]) + 12), at = t0 + k * beat / 4 + (k % 2 ? m.swing * beat / 4 : 0);
        add(at, beat * 0.22, (t, u) => square(f, t, 0.25) * 0.075 * m.lead * (1 - u) ** 2);
      }
    }
    // drums: kick on 1 and 3, snare on 2 and 4, hats in eighths
    if (m.drums) {
      for (let k = 0; k < 4; k++) {
        const at = t0 + k * beat;
        if (k % 2 === 0) add(at, 0.18, (t, u) => Math.sin(TAU * (120 - 80 * u) * t) * 0.5 * m.drums * (1 - u) ** 2);
        else add(at, 0.16, (t, u) => noise() * 0.22 * m.drums * (1 - u) ** 3);
        for (const h of [0, 0.5]) add(at + h * beat, 0.04, (t, u) => noise() * 0.06 * m.drums * (1 - u) ** 4);
      }
    }
  }
  const peak = out.reduce((p, v) => Math.max(p, Math.abs(v)), 1e-6);
  for (let i = 0; i < length; i++) out[i] = out[i] / peak * 0.8;
  return { samples: out, rate: RATE };
}
