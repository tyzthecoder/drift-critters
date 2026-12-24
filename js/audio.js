// All sound goes through here. Files live in /sounds, see sounds/make_sounds.mjs.
// Anything without a file is made in code instead (synth.js).
import { MENU_MUSIC } from './music.js?v=20270104-records';
import { cook } from './sound-worker.js?v=20270104-records';
import { Ambience } from './ambience.js?v=20270104-records';

const MADE = ['ting', 'whoosh', 'land', 'wall', 'trick', 'thunder', 'smash', 'motor', 'roadroll', 'gravel', 'gear', 'wind', 'bubbles', 'undersea', 'whale']; // always made in code
const FILES = ['engine', 'screech', 'boost', 'thud', 'splash', 'hop', 'click', 'charge', 'beep', 'go', 'lap', 'finish'];
export const VOLUME = { engine: 0.16, screech: 0.2, music: 0.34, effects: 0.6 };

// samples from the worker, or worked out right here in a browser that can't have one
let worker, asked = 0;
const waiting = new Map();
function samplesOf(job) {
  if (worker === undefined) {
    try {
      worker = new Worker(new URL('./sound-worker.js?v=20270104-records', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data: { id, made } }) => { waiting.get(id)?.done(made); waiting.delete(id); };
      worker.onerror = () => { worker = null; for (const { job, done } of waiting.values()) done(cook(job)); waiting.clear(); };
    } catch { worker = null; }
  }
  if (!worker) return Promise.resolve(cook(job));
  return new Promise((done) => { waiting.set(++asked, { job, done }); worker.postMessage({ id: asked, ...job }); });
}

export class Sound {
  constructor(on) {
    this.on = on;
    this.buffers = {};
    // browsers only allow sound after the first click or key press
    // (a finger only counts once it is lifted), and a phone call, Siri or another tab can stop it again at any moment: every
    // press makes sure it is running
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) addEventListener(type, () => this.wake(), { capture: true, passive: true });
    globalThis.document?.addEventListener?.('visibilitychange', () => { if (document.hidden) this.rest(); else this.wake(false); });
  }

  // press: somebody touched something, so a browser lets us make sound. Also called for a controller, see main.js
  wake(press = true) {
    if (!this.ctx) { if (press && !this.started) { this.started = true; this.start().catch((error) => { console.warn('No sound', error); }); } return; }
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed' && !globalThis.document?.hidden) this.ctx.resume?.()?.catch?.(() => {});
  }
  rest() { if (this.ctx?.state === 'running') this.ctx.suspend?.()?.catch?.(() => {}); } // nothing keeps humming in your pocket

  async start() {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context) return; // no sound in this browser, the game goes on
    const ctx = this.ctx = new Context();
    this.master = ctx.createGain();
    this.master.gain.value = this.on ? (this.level ?? 1) : 0;
    this.master.connect(ctx.destination);
    // everything but the music goes through this: wide open in the air, muffled under water
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000; this.muffle.Q.value = 0.4;
    this.muffle.connect(this.master);
    this.setSong(this.song ?? MENU_MUSIC);
    await Promise.all(FILES.map(async (name) => {
      try {
        const response = await fetch(`sounds/${name}.wav`);
        if (!response.ok) throw new Error(`${response.status}`);
        const bytes = await response.arrayBuffer();
        this.buffers[name] = await new Promise((done, failed) => { ctx.decodeAudioData(bytes, done, failed)?.catch?.(failed); }); // older Safari only knows the callbacks
      } catch (error) {
        console.warn(`Missing sound file: sounds/${name}.wav, using a made-up one`, error);
        this.buffers[name] = await this.made(name);
      }
    }));
    await Promise.all(MADE.map(async (name) => { this.buffers[name] = await this.made(name); }));
    this.engine = this.loop('engine', 0);
    this.screech = this.loop('screech', 0);
    this.motor = this.loop('motor', 0);
    this.roadroll = this.loop('roadroll', 0);
    this.gravel = this.loop('gravel', 0);
    this.wind = this.loop('wind', 0);
    this.undersea = this.loop('undersea', 0);
    this.setWater(this.water);
    this.setMood(this.mood ?? 1);
  }

  async made(recipe) {
    const { samples, rate } = await samplesOf({ recipe }), buffer = this.ctx.createBuffer(1, samples.length, rate);
    buffer.getChannelData(0).set(samples);
    return buffer;
  }

  // sounds that only some maps need, see ambience.js
  keep(name, samples, rate) {
    let peak = 1e-9;
    for (const v of samples) peak = Math.max(peak, Math.abs(v));
    this.buffers[name] = this.ctx.createBuffer(1, samples.length, rate);
    this.buffers[name].getChannelData(0).set(samples.map((v) => v / peak * 0.8));
  }

  loop(name, volume) {
    if (!this.buffers[name]) return null;
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    source.buffer = this.buffers[name];
    source.loop = true;
    gain.gain.value = volume;
    source.connect(gain).connect(this.muffle);
    source.start();
    return { rate: source.playbackRate, gain: gain.gain };
  }

  play(name, volume = 1, rate = 1) {
    if (!this.buffers[name] || (this.ctx.state && this.ctx.state !== 'running')) return; // while it is stopped they'd pile up and all go off at once later
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    source.buffer = this.buffers[name];
    source.playbackRate.value = rate;
    gain.gain.value = volume * VOLUME.effects;
    source.connect(gain).connect(this.muffle);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
  }

  // each track has its own tune, made in code from its look.music settings (see music.js)
  async setSong(settings) {
    this.song = settings;
    if (!this.ctx) return; // made as soon as sound is allowed
    const key = JSON.stringify(settings);
    this.songs ??= new Map();
    if (!this.songs.has(key)) {
      const { samples, right, rate } = await samplesOf({ song: settings });
      const buffer = this.ctx.createBuffer(2, samples.length, rate);
      buffer.getChannelData(0).set(samples);
      buffer.getChannelData(1).set(right);
      this.songs.set(key, buffer);
      if (this.songs.size > 4) this.songs.delete(this.songs.keys().next().value);
    }
    if (this.playing === key || this.song !== settings) return; // something else was asked for while this one was being made
    this.playing = key;
    this.musicSource?.stop(this.ctx.currentTime + 0.4);
    this.musicGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    source.buffer = this.songs.get(key);
    source.loop = true;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(VOLUME.music * (this.musicVolume ?? 1), this.ctx.currentTime + 0.2, 0.3);
    source.connect(gain).connect(this.master);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.playbackRate.value = this.mood ?? 1;
    source.start(this.ctx.currentTime + 0.2);
    this.musicSource = source;
    this.musicGain = gain;
    this.music = { rate: source.playbackRate, gain: gain.gain };
  }

  setWater(under) {
    this.water = !!under;
    if (!this.muffle) return;
    const now = this.ctx.currentTime;
    this.muffle.frequency.setTargetAtTime(under ? 2300 : 20000, now, 0.3);
    this.undersea?.gain.setTargetAtTime(under ? 0.2 : 0, now, 0.6);
  }

  setEnvironment(plan, track = null) {
    (this.ambience ??= new Ambience(this)).enter(track?.place);
    this.setWater(plan.look?.underwater);
    this.exposure = plan.floating ? 0.075 : plan.offroad === "sand" ? 0.055 : 0.025;
  }

  // slower and lower, or back to normal
  setMood(mood) {
    this.mood = mood;
    this.music?.rate.setTargetAtTime(mood, this.ctx.currentTime, 0.4);
  }

  // on/off from the Music button, times the music slider (0..1)
  setMusicOn(on, level = this.musicLevel ?? 1) {
    this.musicLevel = level;
    this.musicVolume = on ? level : 0;
    this.musicGain?.gain.setTargetAtTime(VOLUME.music * this.musicVolume, this.ctx.currentTime, 0.1);
  }

  // on/off from the Sound button, times the main volume slider (0..1)
  setOn(on, level = this.level ?? 1) {
    this.on = on;
    this.level = level;
    this.master?.gain.setTargetAtTime(on ? level : 0, this.ctx.currentTime, 0.02);
  }

  // engine and tyres follow the car every frame; null = silence
  follow(car, throttle) {
    if (!this.engine || !this.screech) return;
    this.ambience?.update(car);
    const now = this.ctx.currentTime, set = (param, value, time = 0.06) => param.setTargetAtTime(value, now, time);
    if (!car) {
      set(this.engine.gain, 0);
      set(this.screech.gain, 0);
      for (const loop of [this.motor, this.roadroll, this.gravel, this.wind]) if (loop) set(loop.gain, 0);
      return;
    }
    const pace = Math.min(1.5, car.speed / car.topSpeed);
    if (this.wind) {
      const rush = Math.max(0, Math.min(1, (pace - 0.55) / 0.6)); // air past your ears, only once you're really moving
      set(this.wind.gain, (this.exposure ?? 0.035) + 0.05 * Math.min(1, pace) ** 2 + 0.085 * rush * rush + (car.grounded ? 0 : 0.045), 0.18);
      set(this.wind.rate, 0.85 + pace * 0.4 + rush * 0.35, 0.18);
    }
    const rpm = Math.max(car.rpm ?? 0.22, car.speed < 1 ? 0.22 + throttle * 0.32 : 0);
    const push = Math.max(0, Math.min(1, car.longLoad ?? 0)); // really accelerating, not just holding the pedal
    const load = 0.44 + throttle * (0.46 + 0.2 * push);
    const shift = car.shiftLeft > 0 ? 0.5 : 1;
    const weight = Math.min(2, Math.max(0.65, car.stats.weight));
    set(this.engine.rate, (0.62 + rpm * 1.05) / Math.sqrt(weight), 0.04);
    set(this.engine.gain, VOLUME.engine * load * shift * (0.85 + 0.15 * pace));
    if (this.motor) {
      set(this.motor.rate, (0.66 + rpm * 1.5) / Math.sqrt(weight), 0.035);
      set(this.motor.gain, 0.13 * load * shift * (car.boostLeft > 0 ? 1.2 : 1), 0.035);
    }
    if (this.roadroll) {
      set(this.roadroll.rate, 0.7 + pace * 0.7);
      // tyres working: louder when they push you round a corner or hold you back under braking
      const work = Math.min(1, Math.abs(car.sideLoad ?? 0) * 0.8 + Math.max(0, -(car.longLoad ?? 0)) * 0.5);
      set(this.roadroll.gain, car.grounded ? (0.11 + 0.06 * work) * pace * (1 - car.rough * 0.45) : 0, car.grounded ? 0.06 : 0.03);
    }
    const grit = car.surface === 'road' ? 0 : car.surface === 'pavement' ? 0.25 : car.surface === 'snow' ? 0.45 : 1;
    if (this.gravel) {
      set(this.gravel.rate, 0.7 + pace * 0.7);
      set(this.gravel.gain, car.grounded ? 0.15 * grit * pace : 0);
    }
    const sliding = car.grounded && car.speed > 6 && car.rough < 0.5 ? Math.min(1, Math.max(car.tyreSlip ?? 0, Math.abs(car.slip) / 0.65)) : 0;
    // loud while the back swings out, over or back, and settling down in a slide that is held: you hear what the tyres do, not one long shriek
    const swing = Math.min(1, Math.abs(car.slideRate ?? 0) / 2.5), bite = car.drifting ? 0.6 + 0.4 * swing : 1;
    set(this.screech.gain, VOLUME.screech * bite * Math.max(0, sliding - (car.drifting ? 0 : 0.18)), 0.04);
    set(this.screech.rate, 0.82 + pace * 0.22 + Math.min(0.8, Math.abs(car.slip)) * 0.2); // tighter = higher
  }
}

