// Original soft console-lounge soundtrack. No sampled or borrowed melodies.
// A rounded electric piano, stereo glass mallets, warm pads and brushed rhythm.
import { makeMoonlight } from './moonlight-music.js?v=20261228-clubhouse';
const RATE = 22050, TAU = Math.PI * 2;
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], arabic: [0, 2, 3, 5, 7, 8, 10], pentatonic: [0, 2, 4, 5, 7, 9, 11],
};
export const DEFAULT_MUSIC = { bpm: 96, root: 48, scale: 'major', chords: [0, 4, 5, 3], bars: 8, drums: .66, lead: 1, swing: .12 };
export const MENU_MUSIC = { bpm: 84, root: 50, scale: 'lydian', chords: [0, 2, 1, 4, 0, 5, 3, 4], bars: 8, drums: .38, lead: .75, swing: .14 };
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const sin = Math.sin;
const envelope = (t, d, attack, release) => Math.min(1, t / attack, (d - t) / release);
export function makeMusic(settings = {}) {
  if (settings.tune === 'moonlight') return makeMoonlight(); // a track with a whole piece of its own
  const m = { ...DEFAULT_MUSIC, ...settings };
  // Keep the track moods, but soften the fast arcade arrangements.
  const bpm = Math.max(72, Math.min(106, m.bpm)), beat = 60 / bpm, bar = beat * 4;
  const bars = Math.max(4, Math.min(16, m.bars)), length = Math.round(bar * bars * RATE);
  const samples = new Float32Array(length), right = new Float32Array(length);
  const scale = SCALES[m.scale] ?? SCALES.major;
  const note = step => m.root + scale[((step % 7) + 7) % 7] + 12 * Math.floor(step / 7);
  const chords = m.chords?.length ? m.chords : DEFAULT_MUSIC.chords;
  let seed = 3819;
  const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647) * 2 - 1;
  const add = (at, d, pan, voice) => {
    const start = Math.round(at * RATE), n = Math.round(d * RATE);
    const l = Math.sqrt((1 - pan) / 2), r = Math.sqrt((1 + pan) / 2);
    for (let i = 0; i < n; i++) {
      const k = (start + i) % length, v = voice(i / RATE, d);
      samples[k] += v * l; right[k] += v * r;
    }
  };
  const piano = (at, step, d, gain, pan) => {
    const w = TAU * hz(note(step));
    add(at, d, pan, (t, dur) => gain * envelope(t, dur, .013, .18) * Math.exp(-t * 1.7) *
      (sin(w*t + .95*Math.exp(-t*6)*sin(w*2*t)) + .18*sin(w*2.001*t)*Math.exp(-t*3)));
  };
  const glass = (at, step, gain, pan) => {
    const w = TAU * hz(note(step) + 12), d = beat * 1.65;
    const voice = (t, dur) => gain * envelope(t, dur, .012, .28) * Math.exp(-t*2.8) * (sin(w*t) + .24*sin(w*2.01*t)*Math.exp(-t*6));
    add(at, d, pan, voice);
    add(at + beat*.75, d, -pan, (t,dur) => voice(t,dur)*.20);
  };
  const melody = [
    [[.5,4],[1.75,6],[3,2]], [[.75,3],[2,1],[3.5,4]],
    [[0,2],[1.5,4],[2.75,6]], [[1,1],[2.5,0]],
    [[.5,6],[1.75,4],[3,2]], [[.75,4],[2,2]],
    [[0,1],[1.5,3],[2.75,4]], [[1,2],[2.5,0]],
  ];
  for (let b = 0; b < bars; b++) {
    const chord = chords[b % chords.length], t0 = b * bar;
    // Seventh/ninth harmony, voiced above a restrained bass.
    for (const [i,s] of [2,4,6,9].entries()) {
      const w = TAU * hz(note(chord+s)), pan = (i-1.5)*.32;
      add(t0, bar*1.09, pan, (t,d) => .036*envelope(t,d,.36,.55) *
        (sin(w*t)+.32*sin(w*1.003*t+.4)));
      piano(t0 + beat*.12 + i*.021, chord+s, beat*2.4, .063, pan);
      piano(t0 + beat*(2.3 + i*.035), chord+s, beat*1.7, .040, pan);
    }
    for (const [at,s,d] of [[0,0,1.7],[2,0,1],[3.25,4,.7]]) {
      const w = TAU * hz(note(chord+s)-12);
      add(t0+at*beat, beat*d, 0, (t,dur) => .22*envelope(t,dur,.035,.17)*(sin(w*t)+.16*sin(w*2*t)));
    }
    for (const [at,s] of melody[b%melody.length]) glass(t0 + beat*at, chord+s, .105*m.lead, b%2 ? .38 : -.36);
    const drums = Math.min(.82, m.drums);
    if (drums > 0) {
      for (const k of [0,2.5]) add(t0+k*beat,.19,0,(t,d) => .22*drums*envelope(t,d,.007,.04)*Math.exp(-t*21)*sin(TAU*(48*t+4*(1-Math.exp(-t*26)))));
      for (const k of [1,3]) add(t0+k*beat,.13,.16,(t,d) => drums*.10*envelope(t,d,.008,.09)*(noise()*.65+sin(TAU*180*t)*.2));
      for (let k=0;k<8;k++) {
        let prev=0;
        add(t0+beat*(k*.5+(k%2 ? Math.min(.15,m.swing) : 0)),.061,k%2 ? .3 : -.25,(t,d) => {
          const n=noise(), v=n-prev; prev=n;
          return v*.024*drums*envelope(t,d,.006,.05);
        });
      }
    }
  }
  if (m.deep) { // under water: a harp running up and down the chord, and a long echo over everything
    for (let b = 0; b < bars; b++) {
      const chord = chords[b % chords.length], run = [0, 2, 4, 7, 9, 11, 9, 7, 4, 2];
      for (let k = 0; k < 8; k++) { const w = TAU * hz(note(chord + run[(k + b * 3) % run.length]) + 12); add(b * bar + k * beat * .5, beat * 1.4, Math.sin(k * .9 + b) * .6, (t, d) => .05 * envelope(t, d, .006, .3) * Math.exp(-t * 3.6) * (sin(w * t) + .35 * sin(w * 2 * t) * Math.exp(-t * 7))); }
      if (b % 2 === 0) { const w = TAU * hz(note(chord) + 24); add(b * bar + beat * 2.6, beat * 3, .5, (t, d) => .028 * envelope(t, d, .5, .8) * sin(w * t + 1.6 * sin(TAU * .32 * t))); } // something singing far away
    }
    const late = Math.round(beat * .75 * RATE);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < length; i++) { const from = (i - late + length) % length, l = samples[from], r = right[from]; samples[i] += r * .26; right[i] += l * .26; }
  }
  let peak = .001;
  for (let i=0;i<length;i++) peak = Math.max(peak,Math.abs(samples[i]),Math.abs(right[i]));
  const gain = .68 / peak;
  for (let i=0;i<length;i++) { samples[i]*=gain; right[i]*=gain; }
  return { samples, right, rate: RATE };
}
