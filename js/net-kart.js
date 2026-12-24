// A kart that somebody else drives. Its owner sends where it is, how fast it goes and when that was; this shows it as if it
// were driven right here:
// - While you race it is shown where it is NOW: a little ahead of the last news, along the corner it was taking. So you both
//   see the same distance between you, and bumping into each other works out the same on both screens.
// - While you only watch it is shown a moment ago (`lag`), when everything is known already: perfectly smooth.
// - News that differs from what was shown is never jumped to, but slid to.
// - On a very slow line the news is too old for that. Then it is shown as late as the news is: what its owner really did, and not
//   what a computer driver would have done from there. The place in the race still counts from where it must be by now.
// - No news for a while: the kart is driven by a computer driver here until its owner is back. Nobody ever stands frozen.
import { Quaternion, Vector3 } from 'three';
import { damp, TRICK_LIST, TUNING, wrapAngle } from './car.js?v=20261228-clubhouse';
import { chargeOf } from './net-packets.js?v=20261228-clubhouse';

export const SMOOTH = {
  keep: 16,           // last positions that are remembered
  ahead: 0.45,        // seconds a kart is predicted ahead, at most: after that the computer drives it
  turnFades: 0.3,     // a corner is expected to go on about this long
  pushFades: 0.22,    // and speeding up or braking this long
  settle: 9,          // how quickly it slides to where it should be: higher = sooner but rougher
  settleTurn: 12,
  jump: 9,            // metres too far off to slide: put it there at once
  lagLeast: 0.05, lagMost: 0.45, // seconds behind while watching: as little as the connection allows
  lagChange: 0.12,    // seconds a second, so slow that you don't see the switch
  lagRace: 3,         // on a line so slow that news is older than `ahead`: at most this far behind while you race too
  lagHurry: 0.5,      // and this quickly there, before it runs out of news
};
const { min, max, abs, hypot, sin, cos, exp, atan2, sign } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const still = (off) => { off.x = off.y = off.z = off.heading = 0; };
const UP = new Vector3(0, 1, 0), path = new Vector3(), yaw = new Quaternion(), before = { x: 0, y: 0, z: 0, heading: 0 }, after = { x: 0, y: 0, z: 0, heading: 0 };

export class NetKart {
  constructor(racer, track) {
    Object.assign(this, { racer, track, count: 0, head: -1, lag: 0, late: 0, wobble: 0, shown: false, pretend: false, latest: -Infinity });
    this.list = Array.from({ length: SMOOTH.keep }, () => ({ t: -Infinity }));
    this.off = { x: 0, y: 0, z: 0, heading: 0 }; // what is still left to slide
    this.nudge = { x: 0, z: 0, vx: 0, vz: 0, at: -Infinity }; // a bump that its owner may not have heard of yet
    this.out = { x: 0, y: 0, z: 0, heading: 0, vx: 0, vy: 0, vz: 0, ux: 0, uz: 0, grounded: true, from: null };
  }
  get last() { return this.head < 0 ? null : this.list[this.head]; }
  // seconds since the last news was measured
  age(time) { return this.head < 0 ? Infinity : time - this.last.t; }

  // read: fills in the next free place (see readKart). Anything older than what we have is thrown away.
  take(read, time) {
    const spot = this.list[(this.head + 1) % SMOOTH.keep];
    if (!read(spot)) return false;
    if (spot.t <= this.latest) { this.outdated = (this.outdated ?? 0) + 1; spot.t = -Infinity; return false; }
    // how old news is when it gets here, and how much that differs: together with the time between two packets the least `lag`
    const old = clamp(time - spot.t, 0, 5);
    this.late = this.count ? this.late + (old - this.late) * 0.08 : old;
    this.wobble = this.wobble + (abs(old - this.late) - this.wobble) * 0.08;
    if (this.count) this.every = this.every === undefined ? 1 / 30 : this.every + (clamp(spot.t - this.latest, 0, 0.3) - this.every) * 0.08;
    const last = this.last, was = this.shown && !this.pretend && last ? this.sample(time - this.lag, before) : null;
    this.learn(spot, last);
    this.head = (this.head + 1) % SMOOTH.keep; this.count++; this.latest = spot.t;
    const { off, racer: { car } } = this;
    if (this.pretend) { // its owner is back: from wherever the computer had driven it
      if (old > SMOOTH.lagRace) return true; // but not with something from long ago: every packet would start the computer driver all over
      this.pretend = false; this.lag = max(0, old - SMOOTH.ahead / 2);
      Object.assign(before, { x: car.position.x, y: car.position.y, z: car.position.z, heading: car.heading });
      still(off);
    } else if (!was) return true;
    this.sample(time - this.lag, after);
    off.x += before.x - after.x; off.y += before.y - after.y; off.z += before.z - after.z;  off.heading = wrapAngle(off.heading + before.heading - after.heading);
    if ((last && last.warps !== spot.warps) || hypot(off.x, off.y, off.z) > SMOOTH.jump + hypot(spot.vx, spot.vz) * 0.15) { still(off); this.jumped = true; }
    return true;
  }

  // what it was doing: how sharply it turned and how hard it sped up, from the last two positions
  learn(s, p) {
    s.speed = hypot(s.vx, s.vz); s.way = s.speed > 1 ? atan2(s.vx, s.vz) : s.heading;
    s.turn = 0; s.push = 0; s.spin = clamp(s.yawRate, -4, 4);
    const dt = p && p.warps === s.warps ? s.t - p.t : 0;
    if (dt > 0.008 && dt < 0.25) {
      if (s.speed > 4 && p.speed > 4) s.turn = clamp(wrapAngle(s.way - p.way) / dt, -3.2, 3.2);
      s.push = clamp((s.speed - p.speed) / dt, -55, 45);
      s.spin = clamp(wrapAngle(s.heading - p.heading) / dt, -4, 4);
      // one odd packet is not a corner yet
      if (p.turn !== undefined) { s.turn += (p.turn - s.turn) * 0.35; s.push += (p.push - s.push) * 0.35; s.spin += (p.spin - s.spin) * 0.25; }
    }
    const ground = s.grounded && this.track ? this.track.raycastDown(s.x, s.y + 0.8, s.z, 2) : null;
    s.ride = ground ? clamp(s.y - ground.y, -0.3, 0.3) : 0;
  }

  // where it was, is or will be at that moment of the race
  sample(time, out = this.out) {
    const s = this.last;
    if (!s) return null;
    if (time >= s.t || this.count < 2) return this.predict(s, clamp(time - s.t, 0, SMOOTH.ahead), out);
    const { list } = this, most = min(this.count, SMOOTH.keep);
    let b = s;
    for (let k = 1; k < most; k++) {
      const a = list[(this.head - k + SMOOTH.keep) % SMOOTH.keep];
      if (!(a.t > -Infinity)) break;
      if (a.t <= time) return this.between(a, b, time, out);
      b = a;
    }
    return this.predict(b, 0, out);
  }

  between(a, b, time, out) {
    const span = b.t - a.t, u = (time - a.t) / span;
    if (a.warps !== b.warps || span > 0.6) return this.predict(a, clamp(time - a.t, 0, 0.1), out);
    // a curve that leaves and arrives with the right speed
    const u2 = u * u, u3 = u2 * u, p = 2 * u3 - 3 * u2 + 1, q = 3 * u2 - 2 * u3, m = (u3 - 2 * u2 + u) * span, n = (u3 - u2) * span;
    out.x = a.x * p + b.x * q + a.vx * m + b.vx * n;
    out.y = a.y * p + b.y * q + (a.grounded === b.grounded ? a.vy * m + b.vy * n : 0);
    out.z = a.z * p + b.z * q + a.vz * m + b.vz * n;
    out.heading = a.heading + wrapAngle(b.heading - a.heading) * u;
    out.vx = a.vx + (b.vx - a.vx) * u; out.vy = a.vy + (b.vy - a.vy) * u; out.vz = a.vz + (b.vz - a.vz) * u;
    out.ux = a.ux + (b.ux - a.ux) * u; out.uz = a.uz + (b.uz - a.uz) * u;
    out.steer = a.steer + (b.steer - a.steer) * u; out.slip = a.slip + (b.slip - a.slip) * u;
    out.progress = a.progress + (b.progress - a.progress) * u;
    out.grounded = a.grounded; out.from = a; out.age = time - a.t;
    return out;
  }

  predict(s, h, out) {
    const T = SMOOTH, turned = s.turn * T.turnFades * (1 - exp(-h / T.turnFades)), gain = s.push * T.pushFades * (1 - exp(-h / T.pushFades));
    const speed = max(0, s.speed + gain), way = s.speed * h + gain * h * 0.6, half = turned / 2, reach = max(0, way) * (abs(half) > 1e-4 ? sin(half) / half : 1);
    const free = s.speed > 1 && !(s.carryLeft > 0);
    out.x = s.x + (free ? sin(s.way + half) * reach : s.vx * h); out.z = s.z + (free ? cos(s.way + half) * reach : s.vz * h);
    out.vx = free ? sin(s.way + turned) * speed : s.vx; out.vz = free ? cos(s.way + turned) * speed : s.vz; out.vy = s.vy;
    out.heading = wrapAngle(s.heading + s.spin * T.turnFades * (1 - exp(-h / T.turnFades)));
    out.ux = s.ux; out.uz = s.uz; out.steer = s.steer; out.slip = s.slip; out.grounded = s.grounded; out.from = s; out.age = h;
    out.progress = s.progress + s.speed * h * 0.95;
    out.y = s.y;
    const { track } = this;
    if (h > 0 && track && !(s.carryLeft > 0)) {
      if (track.pushOut && reach > 0.05) { // along the barriers, never through them
        const n = Math.ceil(reach / 0.7), dx = (out.x - s.x) / n, dz = (out.z - s.z) / n;
        path.set(s.x, s.y, s.z);
        for (let i = 0; i < n; i++) { path.x += dx; path.z += dz; path.y = s.y + (s.grounded ? s.vy * h * (i + 1) / n : 0); track.pushOut(path, TUNING.wallRadius); }
        out.x = path.x; out.z = path.z;
      }
      const fall = s.y + s.vy * h - TUNING.gravity * h * h / 2;
      if (s.grounded) { // along the ground, or off the end of it
        const road = track.raycastDown(out.x, max(s.y, s.y + s.vy * h) + 0.9, out.z, 2.4), y = road ? road.y + s.ride * exp(-h * 8) : -Infinity;
        if (y >= fall - 0.15) out.y = y; else { out.y = fall; out.vy = s.vy - TUNING.gravity * h; out.grounded = false; }
      } else { // through the air, and never through the floor
        const floor = track.raycastDown(out.x, max(s.y, fall) + 0.8, out.z, 60);
        out.vy = s.vy - TUNING.gravity * h; out.y = fall;
        if (floor && fall < floor.y) { out.y = floor.y; out.vy = 0; out.grounded = true; }
      }
    }
    const { nudge } = this;
    if (nudge.at > s.t) { const k = clamp(s.t + h - nudge.at, 0, 0.3); out.x += nudge.x + nudge.vx * k; out.z += nudge.z + nudge.vz * k; }
    return out;
  }

  // you ran into it: it is pushed at once here, until its owner's own news of the bump arrives
  bumped(time, dx, dz, dvx, dvz) {
    const { nudge } = this;
    if (nudge.at > this.latest) { const k = clamp(time - nudge.at, 0, 0.3); nudge.x += nudge.vx * k + dx; nudge.z += nudge.vz * k + dz; nudge.vx += dvx; nudge.vz += dvz; } else { nudge.x = dx; nudge.z = dz; nudge.vx = dvx; nudge.vz = dvz; }
    const l = hypot(nudge.x, nudge.z), v = hypot(nudge.vx, nudge.vz);
    if (l > 1) { nudge.x /= l; nudge.z /= l; }
    if (v > 12) { nudge.vx *= 12 / v; nudge.vz *= 12 / v; }
    nudge.at = time;
  }

  // one physics step. watching: you aren't racing any more, so smooth is worth more than right now
  step(race, dt, watching) {
    const { racer, off, track } = this, { car } = racer, S = SMOOTH, time = race.time;
    car.previousPosition.copy(car.position);
    car.previousQuaternion.copy(car.quaternion);
    if (this.head < 0) { if (time > 0.5) this.act(race, dt); return; } // not one word yet, and the race is on
    const slow = clamp(this.late + this.wobble - S.ahead * 0.7, 0, S.lagRace);
    const goal = watching ? clamp(this.late + this.wobble * 2.5 + (this.every ?? 1 / 30) * 1.15, max(S.lagLeast, slow), max(S.lagMost, slow)) : slow;
    this.lag = max(0, this.lag + clamp((goal - this.lag) * 1.5, -S.lagChange, slow > this.lag ? S.lagHurry : S.lagChange) * dt);
    if (!watching && this.lag < 0.002) this.lag = 0;
    if (time > 0.5 && this.age(time) - this.lag > S.ahead) { this.act(race, dt); return; }
    const now = this.sample(time - this.lag), s = now.from;
    const k = exp(-S.settle * dt); off.x *= k; off.z *= k; off.y *= exp(-14 * dt); off.heading *= exp(-S.settleTurn * dt);
    const first = !this.shown;
    this.shown = true;
    car.position.set(now.x + off.x, now.y + off.y, now.z + off.z);
    if (now.age > 0 && this.lag < 0.02 && track && now.grounded) { track.pushOut(car.position, TUNING.wallRadius * 0.6); }
    if (track && now.grounded && abs(off.x) + abs(off.z) + abs(off.y) > 0.03) { const road = track.raycastDown(car.position.x, car.position.y + 0.9, car.position.z, 1.4); if (road && car.position.y < road.y - 0.04) car.position.y = road.y - 0.04; }
    car.velocity.set(now.vx, now.vy, now.vz);
    car.heading = wrapAngle(now.heading + off.heading);
    car.up.set(now.ux, Math.sqrt(max(0.01, 1 - now.ux * now.ux - now.uz * now.uz)), now.uz);
    car.quaternion.setFromUnitVectors(UP, car.up).multiply(yaw.setFromAxisAngle(UP, car.heading));
    this.dress(s, now, dt, first);
    if (first || this.jumped) { car.previousPosition.copy(car.position); car.previousQuaternion.copy(car.quaternion); this.jumped = false; }
    racer.progress = this.lag > 0 && !watching ? max(now.progress, min(now.progress + hypot(now.vx, now.vz) * this.lag, (racer.laps.length + 1) * track.length - 0.5)) : now.progress;
    if (s.score !== null && s.score !== undefined) racer.netDrift = max(racer.netDrift ?? 0, s.score);
  }

  // everything that isn't its place: what the driver, the wheels, the smoke, the flames and the sounds go by
  dress(s, now, dt, first) {
    const { racer, track } = this, { car } = racer;
    const wasUp = !car.grounded, falling = car.lastFall ?? 0, news = this.dressedAt !== s.t;
    car.steer = damp(car.steer, now.steer, 22, dt); car.slip = now.slip;
    car.sideLoad = damp(car.sideLoad, s.sideLoad, 14, dt); car.longLoad = damp(car.longLoad, s.longLoad, 14, dt); car.yawRate = s.yawRate;
    car.rough = s.rough; car.surface = s.surface; car.draft = s.draft; car.spinDirection = s.spinDirection;
    car.forwardSpeed = now.vx * sin(car.heading) + now.vz * cos(car.heading);
    car.tyreSlip = damp(car.tyreSlip, now.grounded && car.speed > 3 ? clamp(abs(sin(now.slip)) * car.speed / 9, 0, 1) : 0, 14, dt);
    const left = (v) => max(0, v - now.age);
    const boost = left(s.boostLeft), started = news && s.boostLeft > 0 && (!(this.boost > 0) || s.boostLeft > this.boost - (s.t - this.boostAt) + 0.12);
    if (news) { this.boost = s.boostLeft; this.boostAt = s.t; }
    car.boostExtra = s.boostExtra; car.boostLeft = boost; car.boostTier = boost > 0 ? s.boostTier : 0;
    if (news && s.drifting && !car.drifting && !first) car.events.push({ type: 'driftentry', power: car.speed });
    if (news) { car.drifting = s.drifting; car.charge = chargeOf(s.tier); }
    if (started && !first) {
      car.events.push({ type: 'boost', power: s.boostExtra, tier: s.boostTier });
      if (s.boostTier) car.events.push({ type: 'driftboost', tier: s.boostTier, power: s.boostExtra });
    }
    const spin = left(s.spinLeft);
    if (spin > 0 && !(car.spinLeft > 0) && !first) car.events.push({ type: 'spin', power: 1 });
    car.spinLeft = spin; car.carryLeft = left(s.carryLeft);
    // a hit: nothing else changes the speed that suddenly
    if (news && s.warps === this.dressedWarps && s.t - this.dressedAt < 0.12 && !started && !(s.carryLeft > 0)) { const hit = hypot(s.vx - this.wasX, s.vz - this.wasZ); if (hit > 5.5) car.events.push({ type: 'hit', power: min(14, hit) }); }
    if (news) { this.wasX = s.vx; this.wasZ = s.vz; }
    // up in the air and down again
    car.grounded = now.grounded;
    car.airTime = now.grounded ? 0 : car.airTime + dt;
    if (!now.grounded) car.lastFall = now.vy;
    else if (wasUp && !first && falling < -2.5) { car.events.push({ type: 'land', power: min(16, -falling) }); }
    if (now.grounded) car.lastFall = 0;
    if (news && s.trick && (s.trick !== this.trick || s.tricks !== this.tricks) && !first) car.events.push({ type: 'trick', name: TRICK_LIST[abs(s.trick) - 1], side: sign(s.trick), length: 0.42, combo: s.tricks, remote: true });
    if (news) {
      if (this.tricks > 0 && !s.tricks && s.grounded && !first) car.events.push({ type: 'trickland', power: s.boostExtra, count: this.tricks, remote: true });
      this.trick = s.trick; this.tricks = s.tricks; car.trick = s.tricks; car.trickName = s.trick ? TRICK_LIST[abs(s.trick) - 1] : null; car.trickSide = sign(s.trick) || 1;
      this.dressedAt = s.t; this.dressedWarps = s.warps;
    }
    if (track && !(s.carryLeft > 0)) {
      this.wheels(car, dt);
      if (track.breakCells && car.speed > 3 && racer.finished === null) { const { x, z } = car.velocity; track.smash(car); car.velocity.x = x; car.velocity.z = z; } // cones fly for everybody
    }
    car.updateEngine?.({ throttle: car.longLoad > -0.3 && car.speed > 1 ? 1 : 0 }, dt);
  }

  // the springs follow the ground that is really under the wheels here
  wheels(car, dt) {
    const T = TUNING, s = sin(car.heading), c = cos(car.heading), p = car.position;
    for (let i = 0; i < 4; i++) {
      const cx = i % 2 ? -1 : 1, cz = i < 2 ? 1 : -1, x = cx * T.wheelX * c + cz * T.wheelZ * s, z = -cx * T.wheelX * s + cz * T.wheelZ * c;
      const hit = car.grounded && this.near !== false ? this.track.raycastDown(p.x + x, p.y + 0.8, p.z + z, 1.15) : null;
      const goal = hit ? clamp(hit.y - p.y + (hit.normal.x * x + hit.normal.z * z) / hit.normal.y, -0.14, 0.14) : car.grounded ? 0 : -0.09;
      car.wheelTravel[i] = damp(car.wheelTravel[i], goal, hit ? 16 : 10, dt);
    }
  }

  // nobody tells us where it is: a computer driver takes the wheel, only on this screen
  act(race, dt) {
    const { racer, track } = this, { car } = racer;
    if (!this.pretend) { this.pretend = true; car.pace = 1; still(this.off); this.lag = 0; car.lastRise = 0; this.lost = 0; this.way = racer.progress; racer.bot.takeWheel(this.way); }
    const lap = Math.floor(this.way / track.length);
    car.step(racer.bot.think(this.way, dt, race.cars, 0), dt, track);
    const spot = track.locate(car.position.x, car.position.z, this.way);
    this.lost = spot?.ok && spot.y - car.position.y < 6 ? 0 : this.lost + dt;
    if (spot?.ok) this.way += track.gap(this.way, spot.s);
    if (Math.floor(this.way / track.length) > lap) racer.bot.plan(false);
    if (racer.bot.wantsRescue || this.lost > 2.5) { racer.checkpoint = Math.floor(this.way / (track.length / track.checkpoints)); racer.progress = this.way; race.respawn(racer); this.way = racer.progress; this.lost = 0; racer.bot.takeWheel(this.way); }
    racer.progress = min(this.way, (racer.laps.length + 1) * track.length - 0.5); // laps only count when its owner says so
  }
}
