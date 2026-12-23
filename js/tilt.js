// Tilt steering: hold the phone like a steering wheel. Works however far back you hold it, flat on your lap or upright,
// because it only looks at which side of the screen is lower.
export const TILT = {
  dead: 1.6,              // degrees around the middle where nothing happens
  full: [36, 11],         // degrees for the whole wheel, at the lowest and the highest sensitivity
  curve: 1.25,            // higher = finer around the middle
  calm: 0.085, quick: 0.02, // seconds the smoothing lags behind: a shaky hand, and a real turn
  jump: 7,                // degrees of difference that count as a real turn
  wait: 2500,             // milliseconds without a sensor before touch steering takes over
  most: 45,               // degrees the neutral position may be off
};
const RAD = Math.PI / 180, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// degrees the right side of the screen is higher than the left (= turned to the left). angle: how the screen is turned, 0, 90, 180 or 270
export function lean(beta, gamma, angle = 0) {
  const b = beta * RAD, g = gamma * RAD, a = angle * RAD;
  const right = -Math.cos(b) * Math.sin(g), top = Math.sin(b); // the way up, measured along the phone's own sides
  return Math.asin(clamp(right * Math.cos(a) - top * Math.sin(a), -1, 1)) / RAD;
}
export function steerFor(degrees, sense = 50) {
  const full = TILT.full[0] + (TILT.full[1] - TILT.full[0]) * clamp(sense, 0, 100) / 100, off = Math.abs(degrees);
  return off <= TILT.dead ? 0 : Math.sign(degrees) * Math.min(1, (off - TILT.dead) / (full - TILT.dead)) ** TILT.curve;
}
export const screenAngle = (win = globalThis) => (((win.screen?.orientation?.angle ?? win.orientation ?? 0) % 360) + 360) % 360;

// state: off, asking (iPhone permission), waiting (no reading yet), on, tap (iPhone wants a tap first), denied, missing
export class Tilt {
  constructor({ win = globalThis, onChange = () => {}, neutral = 0 } = {}) {
    Object.assign(this, { win, onChange, neutral, state: 'off', raw: null, smooth: null, at: 0 });
    this.listen = (e) => this.heard(e);
  }
  get on() { return this.state === 'on'; }
  get needsPermission() { return typeof this.win.DeviceOrientationEvent?.requestPermission === 'function'; }
  set(state) { if (state === this.state) return; this.state = state; this.onChange(state); }

  // On an iPhone this has to be called straight from a tap, before anything is waited for.
  async start() {
    if (['on', 'waiting', 'asking'].includes(this.state)) return this.on;
    const Kind = this.win.DeviceOrientationEvent;
    if (!Kind) { this.set('missing'); return false; }
    if (this.needsPermission) {
      this.set('asking');
      try {
        const answer = await Kind.requestPermission();
        if (this.state !== 'asking') return false; // switched off again meanwhile
        if (answer !== 'granted') { this.set('denied'); return false; }
      } catch { if (this.state === 'asking') this.set('tap'); return false; } // not from a tap: ask again with the next one
    }
    this.raw = this.smooth = null;
    this.win.addEventListener('deviceorientation', this.listen);
    this.set('waiting');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (this.state === 'waiting') this.set('missing'); }, TILT.wait);
    return true;
  }
  stop() {
    clearTimeout(this.timer);
    this.win.removeEventListener?.('deviceorientation', this.listen);
    this.raw = this.smooth = null;
    this.set('off');
  }
  heard({ beta, gamma }) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return; // a computer without a sensor sends one empty reading
    this.raw = lean(beta, gamma, screenAngle(this.win));
    if (this.state === 'waiting' || this.state === 'missing') this.set('on'); // also when it wakes up late
  }
  // however you are holding it now is straight ahead
  calibrate() {
    if (this.raw === null) return null;
    this.neutral = clamp(Math.round((this.smooth ?? this.raw) * 10) / 10, -TILT.most, TILT.most);
    return this.neutral;
  }
  // -1 (right) to 1 (left). Smoothed here, not when a reading comes in: a phone that is held still stops sending them.
  read(sense, now = performance.now()) {
    if (this.raw === null) return 0;
    if (this.smooth === null) this.smooth = this.raw;
    const dt = clamp((now - this.at) / 1000, 0, 0.1), jump = clamp(Math.abs(this.raw - this.smooth) / TILT.jump, 0, 1);
    this.at = now;
    this.smooth += (this.raw - this.smooth) * (1 - Math.exp(-dt / (TILT.calm + (TILT.quick - TILT.calm) * jump)));
    return steerFor(this.smooth - this.neutral, sense);
  }
}
