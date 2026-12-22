import { MathUtils, Vector3 } from 'three';
import { TUNING, wrapAngle } from './car.js?v=20261222-fast';

const { clamp } = MathUtils, spot = new Vector3();

// How bots drive. They press the same pedals as the player, on the same car.
export const BOTS = {
  lookAhead: 6,          // aims this many metres ahead, plus lookSpeed * speed
  lookSpeed: 0.34,
  steerGain: 2.6,        // how hard they turn towards that point
  cornerCut: 0.55,       // how far they move to the inside of a corner, 1 = onto the curb
  driftFrom: 1 / 56,     // corners tighter than this radius get drifted
  cornering: 1.8,       // metres a second they take a corner at for each metre of its radius
  brakeMargin: 0.92,     // lower = brakes earlier for tight corners
  catchUp: 0.1,          // rubber band: up to 10% faster far behind the player, 10% slower far ahead
  catchUpDistance: 120,  // metres of gap for the full effect
  openCare: 0.5,         // on roads with no barriers: brake for corners this much earlier, and keep to the middle
  openSpeed: 23,         // and never go faster than this into a bend there (m/s)
  missedBy: 5,           // metres off the side of a shortcut before a bot gives up on it and goes back to the main road
  stuckAfter: 0.6,       // seconds pushing at a standstill before backing out...
  reverseFor: 0.9,       // ...for this long, steering the other way
  tries: 3,              // backing out this many times...
  triesWithin: 12,       // ...within this many seconds, without getting 15 m further, gets it put back on the road
  pitRoom: 3,            // metres of clearance bots keep from the middle of a sand pit
  dodgeAhead: 40,        // metres ahead that bots start steering round animals and buses on the road
  spread: 0.7,           // how much of the road's width they use between them
  beside: 3.2,           // metres: closer beside another kart than this and they move over...
  besideLong: 3,         // ...when it is no further ahead or behind than this
  makeRoom: 0.6,         // ...by up to this share of the road
  dodgeRoom: 1.6,        // metres they leave between their kart and them
  boostLift: 9,          // m/s too fast for a corner coming up before a bot gives up its boost to brake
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
    const ways = this.track.cuts ?? []; // one way a lap
    this.cut = ways[Math.floor(this.random() * ways.length)];
    this.useShortcut = this.track.plan.split && this.cut === this.track.shortcut ? this.random() < 0.5 : !first && this.random() < this.level.shortcut;
  }

  // the road this bot is on right now: curvature and points, with the shortcut swapped in
  road(s) { // the same little object every time: read it before asking again
    const out = this.found ??= { ribbon: null, at: 0, room: 0 };
    const { main, length } = this.track, shortcut = this.cut;
    const lap = ((s % length) + length) % length;
    const past = shortcut ? (lap - shortcut.from + length) % length : 0;
    // only from its mouth: halfway along it (after a put-back, or a lap that started on it) the main road it is
    if (this.useShortcut && shortcut && past > 0 && past < shortcut.span && this.mayCut) {
      out.ribbon = shortcut; out.at = this.track.cutAt(past, shortcut); out.room = shortcut.half - 1.2;
      return out;
    }
    out.ribbon = main; out.at = lap; out.room = main.half - 1.6;
    return out;
  }

  // is the car on (or just beside) this road, somewhere within 20 m of `at`?
  onRibbon(ribbon, at, { x, z }) {
    const start = ribbon.samples[0]; // just at its mouth you can still be beside its first piece
    if (at < 12 && Math.hypot(start.x - x, start.z - z) < ribbon.half + BOTS.missedBy + 12) return true;
    const first = Math.max(0, Math.floor((at - 20) / ribbon.step)), last = Math.min(ribbon.segments - 1, Math.ceil((at + 20) / ribbon.step));
    for (let i = first; i <= last; i++) if (ribbon.inside(i, x, z) && Math.abs(ribbon.hit.d) < ribbon.half + BOTS.missedBy) return true;
    return false;
  }

  curve(s) {
    const { ribbon, at } = this.road(s);
    return ribbon.sample(at).curve;
  }

  think(s, dt, others, gapToPlayer = 0) {
    const { car, input, level } = this, B = BOTS, T = TUNING;
    this.time += dt;
    // stuck against something: back out of it, steering the other way, then try again
    this.pushing = car.speed < 1.5 && car.grounded && !(car.carryLeft > 0) && !(this.reverseLeft > 0) ? (this.pushing ?? 0) + dt : 0;
    if (this.pushing > B.stuckAfter) {
      this.reverseLeft = B.reverseFor; this.pushing = 0; this.reverseSteer = -Math.sign(input.steer || 1);
      // backed out several times without getting anywhere: ask to be put back on the road
      this.tries = (this.tries ?? []).filter((t) => this.time - t.time < B.triesWithin && Math.abs(t.s - s) < 15);
      this.tries.push({ time: this.time, s });
      if (this.tries.length >= B.tries) { this.tries = []; this.wantsRescue = true; }
    }
    if (this.reverseLeft > 0) {
      this.reverseLeft -= dt;
      Object.assign(input, { throttle: 0, brake: 1, steer: this.reverseSteer, drift: false });
      this.driftSide = 0;
      return input;
    }
    car.pace = level.pace * this.skill * (1 + B.catchUp * clamp(gapToPlayer / B.catchUpDistance, -1, 1));

    // a shortcut can only be joined at its mouth (not halfway along it, after a put-back or at the start of a lap)
    const { length } = this.track, shortcut = this.cut;
    if (shortcut) { const past = ((s % length) + length - shortcut.from) % length; this.mayCut = this.inCut || past < 20 || past > length - 80; } // coming up to it, or just in
    // missed the way into the shortcut: forget about it
    const here = this.road(s);
    if (here.ribbon === this.cut && !this.onRibbon(here.ribbon, here.at, car.position)) this.useShortcut = false;
    this.inCut = this.useShortcut && here.ribbon === this.cut;

    // where to aim: own lane, moved to the inside of the corner, drifting about a little
    const ahead = s + B.lookAhead + car.speed * B.lookSpeed;
    const { ribbon, at, room } = this.road(ahead);
    let bend = 0;
    for (let k = 0; k < 4; k++) bend += this.curve(ahead + k * 6) / 4;
    // a road without barriers coming up: stay near the middle and slow down more for its corners
    let open = false;
    for (let k = 0; k < 6 && !open; k++) open = this.road(s + k * 8).ribbon.sample(this.road(s + k * 8).at).open;
    let lane = this.lane * B.spread + Math.sin(this.time * 0.5 + this.phase) * 0.16 * level.wobble + clamp(bend * 45, -1, 1) * B.cornerCut;
    if (open) lane *= 0.25;
    if (ribbon === this.track.shortcut) { // keep to the far side of push panels
      for (const p of this.track.pushers ?? []) if (at > p.s0 - 25 && at < p.s1) lane = -p.side * 0.65;
    }
    for (const pit of this.track.pits ?? []) { // steer round sand pits: aim for the side of the road away from the middle
      const p = ribbon.point(at, 0, 0, spot), off = (pit.x - p.x) * ribbon.sample(at).lx + (pit.z - p.z) * ribbon.sample(at).lz;
      if (Math.hypot(pit.x - p.x, pit.z - p.z) < pit.radius + 4) lane = clamp(Math.abs(off) < room ? -Math.sign(off || 1) : lane, -1, 1) * Math.min(1, (pit.core + B.pitRoom) / Math.max(1, room));
    }
    for (const w of this.track.walkers ?? []) { // cows, buses, crabs, mummies on the road ahead: go round them
      const ahead = this.track.gap(s, w.s);
      if (ahead < (w.past ?? 4) || ahead > B.dodgeAhead || ribbon !== this.track.main) continue;
      const here = ribbon.sample(w.s), d = (w.at.x - here.x) * here.lx + (w.at.z - here.z) * here.lz; // where it is across the road
      if (Math.abs(d) > ribbon.half + w.radius) continue;
      if (Math.abs(lane * room - d) < w.radius + B.dodgeRoom) lane = clamp((d - Math.sign(d || 1) * (w.radius + B.dodgeRoom + 1)) / room, -1, 1);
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
      else if (Math.abs(front) < B.besideLong && Math.abs(side) < B.beside) lane -= Math.sign(side || this.lane) * (1 - Math.abs(side) / B.beside) * B.makeRoom; // next to me: leave them some road
    }
    const aim = ribbon.point(at, clamp(lane, -1, 1) * room, 0, spot);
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

    // off a jump: now and then a trick, the better ones more often
    input.front = 0; input.special = false;
    if (car.grounded || car.hopTime > 0) this.show = undefined;
    else if (!this.driftSide && car.airTime > 0.25 && car.airTime < 0.7) {
      this.show ??= this.random() < level.drift * 0.7 ? 1 + Math.floor(this.random() * 4) : 0;
      if (this.show && !car.trick) {
        input.drift = !car.driftHeld;
        if (this.show === 2) input.front = 1; else if (this.show === 3) input.front = -1; else if (this.show === 4) input.special = true;
      }
    }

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
    for (let k = 1; k <= 9; k++) {
      const way = k * 5, radius = 1 / Math.max(1e-4, Math.abs(this.curve(s + way)));
      const limit = Math.max(11, radius * B.cornering * B.brakeMargin * (this.driftSide ? 1.1 : 1) * (open ? B.openCare : 1));
      if (car.speed > Math.sqrt(limit * limit + 2 * 18 * way)) {
        input.brake = 0.8; input.throttle = 0;
        // a narrow shortcut, or far too fast for what's coming: lift off a boost rather than fly off the road
        if (ribbon === this.cut || car.speed > Math.sqrt(limit * limit + 2 * 18 * way) + B.boostLift) car.boostLeft = 0;
        break;
      }
      if (way < 12 && car.speed > limit + 1) input.throttle = 0;
    }
    return input;
  }
}
