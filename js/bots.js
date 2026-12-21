import { MathUtils } from 'three';
import { TUNING, wrapAngle } from './car.js';

const { clamp } = MathUtils;

// How bots drive. They press the same pedals as the player, on the same car.
export const BOTS = {
  lookAhead: 6,          // aims this many metres ahead, plus lookSpeed * speed
  lookSpeed: 0.42,
  steerGain: 2.6,        // how hard they turn towards that point
  cornerCut: 0.55,       // how far they move to the inside of a corner, 1 = onto the curb
  driftFrom: 1 / 46,     // corners tighter than this radius get drifted
  brakeMargin: 0.92,     // lower = brakes earlier for tight corners
  catchUp: 0.1,          // rubber band: up to 10% faster far behind the player, 10% slower far ahead
  catchUpDistance: 120,  // metres of gap for the full effect
  openCare: 0.5,         // on roads with no barriers: brake for corners this much earlier, and keep to the middle
  openSpeed: 21,         // and never go faster than this into a bend there (m/s)
};

export class Bot {
  constructor(car, track, level, lane, random = Math.random) {
    Object.assign(this, { car, track, level, random });
    this.lane = lane;                       // favourite place on the road, -1..1
    this.skill = 1 + (random() - 0.5) * 0.04; // no two bots are exactly equal
    this.phase = random() * 10;
    this.time = 0;
    this.input = { throttle: 1, brake: 0, steer: 0, drift: false };
    this.driftSide = 0;
    this.restUntil = 0;
    this.plan(false);
  }

  // decided once per lap
  plan(first) {
    // a split path: any lap, about half the time. A shortcut: not on the first lap, more often for better bots
    this.useShortcut = this.track.plan.split ? this.random() < 0.5 : !first && this.random() < this.level.shortcut;
  }

  // the road this bot is on right now: curvature and points, with the shortcut swapped in
  road(s) {
    const { shortcut, main, length } = this.track;
    const lap = ((s % length) + length) % length;
    if (this.useShortcut && shortcut && lap > shortcut.from && lap < shortcut.to) {
      return { ribbon: shortcut, at: (lap - shortcut.from) / (shortcut.to - shortcut.from) * shortcut.length, room: shortcut.half - 1.2 };
    }
    return { ribbon: main, at: lap, room: main.half - 1.6 };
  }

  curve(s) {
    const { ribbon, at } = this.road(s);
    return ribbon.sample(at).curve;
  }

  think(s, dt, others, gapToPlayer = 0) {
    const { car, input, level } = this, B = BOTS, T = TUNING;
    this.time += dt;
    car.pace = level.pace * this.skill * (1 + B.catchUp * clamp(gapToPlayer / B.catchUpDistance, -1, 1));

    // missed the way into the shortcut: forget about it
    const here = this.road(s);
    if (here.ribbon === this.track.shortcut) {
      const p = here.ribbon.point(here.at);
      if (Math.hypot(p.x - car.position.x, p.z - car.position.z) > 7) this.useShortcut = false;
    }

    // where to aim: own lane, moved to the inside of the corner, drifting about a little
    const ahead = s + B.lookAhead + car.speed * B.lookSpeed;
    const { ribbon, at, room } = this.road(ahead);
    let bend = 0;
    for (let k = 0; k < 4; k++) bend += this.curve(ahead + k * 6) / 4;
    // a road without barriers coming up: stay near the middle and slow down more for its corners
    let open = false;
    for (let k = 0; k < 6 && !open; k++) open = this.road(s + k * 8).ribbon.sample(this.road(s + k * 8).at).open;
    let lane = this.lane * 0.55 + Math.sin(this.time * 0.5 + this.phase) * 0.16 * level.wobble + clamp(bend * 45, -1, 1) * B.cornerCut;
    if (open) lane *= 0.25;
    if (ribbon === this.track.shortcut) { // keep to the far side of push panels
      for (const p of this.track.pushers ?? []) if (at > p.s0 - 25 && at < p.s1) lane = -p.side * 0.65;
    }
    for (const pad of this.track.pads) {
      const left = this.track.gap(s, pad.s);
      if (left > 0 && left < 45 && ribbon === this.track.main && Math.abs(this.lane * 3 - pad.side) < 4 && !open) lane = pad.side / room;
    }
    for (const other of others) { // go round whoever is right in front
      if (other === car) continue;
      const dx = other.position.x - car.position.x, dz = other.position.z - car.position.z;
      const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
      const front = dx * sin + dz * cos, side = dx * cos - dz * sin;
      if (front > 0 && front < 9 && Math.abs(side) < 1.9 && other.speed < car.speed + 1) lane -= Math.sign(side || this.lane) * 0.5;
    }
    const aim = ribbon.point(at, clamp(lane, -1, 1) * room);
    const wanted = Math.atan2(aim.x - car.position.x, aim.z - car.position.z);

    // drift long corners
    let sharp = 0;
    for (let k = 0; k < 5; k++) sharp += this.curve(s + 4 + k * 5) / 5;
    const side = Math.sign(sharp);
    if (!this.driftSide && !open && this.time > this.restUntil && car.grounded && car.speed > T.driftMinSpeed + 5 && Math.abs(sharp) > B.driftFrom
        && car.rough < 0.5) {
      if (this.random() < level.drift) {
        this.driftSide = side;
        this.driftStart = this.time;
      } else {
        this.restUntil = this.time + 2.5; // takes this corner without drifting
      }
    }
    if (this.driftSide) {
      const bendSoon = (this.curve(s + 8) + this.curve(s + 16)) / 2 * this.driftSide;
      const off = wrapAngle(wanted - Math.atan2(car.velocity.x, car.velocity.z)) * this.driftSide;
      const lost = this.time - this.driftStart > 0.35 && !car.drifting;
      if (lost || bendSoon < 1 / 110 || off < -0.3 || car.rough > 0.5) {
        this.driftSide = 0;
        this.restUntil = this.time + 0.5;
      }
    }

    const travel = car.speed > 3 ? Math.atan2(car.velocity.x, car.velocity.z) : car.heading;
    if (this.driftSide) {
      // while drifting, steering only makes the curve tighter or wider: compare with the turn that is needed
      const off = wrapAngle(wanted - travel) * this.driftSide;
      const starting = this.time - this.driftStart < 0.12;
      input.steer = this.driftSide * (starting ? 1 : clamp((off - 0.2) * 4.5, -1, 1));
    } else {
      input.steer = clamp(wrapAngle(wanted - car.heading) * B.steerGain, -1, 1);
    }
    input.drift = this.driftSide !== 0;

    // brake when a corner ahead is too tight for this speed
    input.throttle = 1;
    input.brake = 0;
    if (open) { // no barriers to lean on: take every bend at a safe speed
      let sharpest = 0;
      for (let k = 0; k < 9; k++) sharpest = Math.max(sharpest, Math.abs(this.curve(s + k * 5)));
      const safe = sharpest > 1 / 90 ? B.openSpeed : Infinity;
      if (car.speed > safe + 2) { input.brake = 0.7; input.throttle = 0; car.boostLeft = 0; } // lifts off a boost too
      else if (car.speed > safe) input.throttle = 0;
    }
    for (let k = 1; k <= 6; k++) {
      const way = k * 5, radius = 1 / Math.max(1e-4, Math.abs(this.curve(s + way)));
      const limit = Math.max(11, radius * 1.75 * B.brakeMargin * (this.driftSide ? 1.1 : 1) * (open ? B.openCare : 1));
      if (car.speed > Math.sqrt(limit * limit + 2 * 18 * way)) { input.brake = 0.8; input.throttle = 0; break; }
      if (way < 12 && car.speed > limit + 1) input.throttle = 0;
    }
    return input;
  }
}
