// Turns fingers (touch-input.js) and tilting (tilt.js) into driving. A button is only on or off, so a short tap steers a little and
// holding it steers all the way: small corrections stay small, and at the highest sensitivity it is the whole wheel at once.
export const WHEEL = {
  first: [0.3, 1],     // steering the moment you press, at the lowest and the highest sensitivity
  time: [0.36, 0],     // seconds until the whole wheel is turned
  drift: 0.72,         // in a drift at least this much straight away: quick hands keep the slide going
  catch: 0.36,         // tilting: pressing Drift with the phone only a little turned still starts one that way...
  catchFrom: 0.07, catchFor: 320, // ...from this much steering, for this many milliseconds
};
const mix = ([low, high], k) => low + (high - low) * k;

export class TouchDrive {
  constructor(tilt = null) {
    this.tilt = tilt;
    this.options = { steering: 'touch', autoGas: false, touchSense: 50, tiltSense: 50 };
    this.racing = false; // the lights are green and you haven't finished
    this.reset();
  }
  reset() { this.wheel = 0; this.side = 0; this.at = 0; this.driftAt = -Infinity; this.wasDrift = false; this.revving = false; this.lastSteer = 0; }
  // tilting only when there really is a sensor, otherwise the buttons are back
  get tilting() { return this.options.steering === 'tilt' && !!this.tilt?.on; }

  turn(side, drift, now) {
    const k = Math.max(0, Math.min(1, this.options.touchSense / 100)), first = Math.max(drift ? WHEEL.drift : 0, mix(WHEEL.first, k)), time = mix(WHEEL.time, k);
    const dt = Math.max(0, Math.min(0.1, (now - this.at) / 1000));
    if (!side) this.wheel = 0;
    else if (side !== this.side) this.wheel = first;
    else this.wheel = Math.min(1, Math.max(first, this.wheel + (time > 0 ? dt * (1 - mix(WHEEL.first, k)) / time : 1)));
    this.side = side;
    return side * this.wheel;
  }

  read(raw, now = performance.now()) {
    const out = { ...raw, device: this.tilting ? 'tilt' : 'touch' };
    if (out.drift && !this.wasDrift) this.driftAt = now;
    this.wasDrift = out.drift;
    if (this.tilting) {
      out.steer = this.tilt.read(this.options.tiltSense, now);
      if (out.drift && now - this.driftAt < WHEEL.catchFor && Math.abs(out.steer) > WHEEL.catchFrom) out.steer = Math.sign(out.steer) * Math.max(WHEEL.catch, Math.abs(out.steer));
    } else out.steer = this.turn(raw.steer, out.drift, now);
    this.at = now;
    this.lastSteer = out.steer; // for the little dial on screen
    if (this.options.autoGas) {
      // before the start Drift is the pedal for a rocket start, and it only drifts once you've pressed it again
      if (!this.racing) this.revving = out.drift;
      else {
        if (!out.drift) this.revving = false;
        if (!out.brake) out.throttle = 1;
      }
      if (this.revving) out.drift = false;
    }
    return out;
  }
}
