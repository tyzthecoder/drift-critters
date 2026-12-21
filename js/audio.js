// All sound goes through here. Files live in /sounds, see sounds/make_sounds.mjs.
// Anything without a file is made in code instead (synth.js).
import { synthesize } from './synth.js';

const MADE = ['ting', 'whoosh', 'land', 'wall', 'trick', 'thunder', 'smash']; // always made in code
const FILES = ['engine', 'screech', 'boost', 'thud', 'splash', 'hop', 'click', 'charge', 'beep', 'go', 'lap', 'finish', 'music'];
export const VOLUME = { engine: 0.16, screech: 0.2, music: 0.34, effects: 0.6 };

export class Sound {
  constructor(on) {
    this.on = on;
    this.buffers = {};
    // browsers only allow sound after the first click or key press
    const wake = () => {
      for (const type of ['pointerdown', 'keydown']) removeEventListener(type, wake);
      this.start();
    };
    for (const type of ['pointerdown', 'keydown']) addEventListener(type, wake);
  }

  async start() {
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = this.on ? 1 : 0;
    this.master.connect(ctx.destination);
    await Promise.all(FILES.map(async (name) => {
      try {
        const response = await fetch(`sounds/${name}.wav`);
        if (!response.ok) throw new Error(`${response.status}`);
        this.buffers[name] = await ctx.decodeAudioData(await response.arrayBuffer());
      } catch (error) {
        console.warn(`Missing sound file: sounds/${name}.wav, using a made-up one`, error);
        this.buffers[name] = synthesize(ctx, name);
      }
    }));
    for (const name of MADE) this.buffers[name] = synthesize(ctx, name);
    this.engine = this.loop('engine', 0);
    this.screech = this.loop('screech', 0);
    this.music = this.loop('music', VOLUME.music);
    this.setMood(this.mood ?? 1);
  }

  loop(name, volume) {
    if (!this.buffers[name]) return null;
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    source.buffer = this.buffers[name];
    source.loop = true;
    gain.gain.value = volume;
    source.connect(gain).connect(this.master);
    source.start();
    return { rate: source.playbackRate, gain: gain.gain };
  }

  play(name, volume = 1, rate = 1) {
    if (!this.buffers[name]) return;
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    source.buffer = this.buffers[name];
    source.playbackRate.value = rate;
    gain.gain.value = volume * VOLUME.effects;
    source.connect(gain).connect(this.master);
    source.start();
  }

  // slower and lower music for the graveyard
  setMood(mood) {
    this.mood = mood;
    this.music?.rate.setTargetAtTime(mood, this.ctx.currentTime, 0.4);
  }

  setOn(on) {
    this.on = on;
    this.master?.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02);
  }

  // engine and tyres follow the car every frame; null = silence
  follow(car, throttle) {
    if (!this.engine || !this.screech) return;
    const now = this.ctx.currentTime, set = (param, value, time = 0.06) => param.setTargetAtTime(value, now, time);
    if (!car) {
      set(this.engine.gain, 0);
      set(this.screech.gain, 0);
      return;
    }
    const pace = car.speed / car.topSpeed;
    set(this.engine.rate, 0.6 + pace * 1.15 + (car.grounded ? 0 : 0.25) + throttle * 0.08);
    set(this.engine.gain, VOLUME.engine * (0.55 + 0.45 * throttle));
    const sliding = car.grounded && car.speed > 6 && car.rough < 0.5 ? Math.min(1, Math.abs(car.slip) / 0.5) : 0;
    set(this.screech.gain, car.drifting || sliding > 0.45 ? VOLUME.screech * sliding : 0, 0.04);
    set(this.screech.rate, 0.85 + pace * 0.3);
  }
}
