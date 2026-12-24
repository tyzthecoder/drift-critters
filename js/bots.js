import { MathUtils, Vector3 } from 'three';
import { lineAt, racingLine, routeGain } from './racing-line.js?v=20270104-records';
import { TUNING, wrapAngle } from './car.js?v=20270104-records';

const { clamp } = MathUtils, spot = new Vector3();

// How bots drive. They press the same pedals as the player, on the same car.
export const BOTS = {
  lookAhead: 7.5,          // aims this many metres ahead, plus lookSpeed * speed
  lookSpeed: 0.39,
  steerGain: 3.5,        // how hard they turn towards that point
  cornerCut: 0.55,       // how far they move to the inside of a corner, 1 = onto the curb
  driftFrom: 1 / 44,     // corners tighter than this radius get drifted
  cornering: 1.8,       // metres a second they take a corner at for each metre of its radius
  brakeMargin: 1.05,     // lower = brakes earlier for tight corners
  overtake: 15,          // metres behind somebody slower where they start to move out
  stayOnLine: 0.7,       // how much they dislike leaving their line
  passRoom: 2.85,         // metres sideways they aim to pass at
  catchUpDistance: 120,  // metres of gap for the full effect
  openCare: 0.5,         // on roads with no barriers: brake for corners this much earlier, and keep to the middle
  openDare: 14.5,          // plus this much for somebody who knows the racing line well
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
  dodgeRoom: 1.6,        // metres they leave between their kart and them
  boostLift: 9,          // m/s too fast for a corner coming up before a bot gives up its boost to brake: a boost ignores the brakes
  rest: 0.5,             // seconds between two drifts
  worthIt: 0.3,          // radians the road has to turn in the next second and a half before a clever one bothers to drift
  slideAim: 0.28,         // in a drift: how far it lets the back hang out before steering against it
  driftLook: -2,         // metres ahead where the corner starts when they throw it in
  slideDare: 1.4,        // a drift takes a corner this much faster
  boostWits: 0,          // clever ones notice this much sooner
  // which way at a fork, see choose()
  forkFrom: 78,          // metres before a fork they make up their mind...
  forkTo: 9,             // ...and closer than this it is too late
  mouthLane: 0.62,       // how far they move over to the side a route leaves on
  planksDrop: 0.8,       // a route in the air that starts this much lower than the big road beside it: you fly onto it, so...
  planksFrom: 14,        // ...no drifting from this many metres before it...
  planksFor: 40,         // ...until this many metres along it
  crowd: 0.42,           // seconds they think every kart that just went the same way costs them
  crowdFor: 5,           // for so many seconds after it went there
  taste: 0.55,           // seconds that somebody's own likes and dislikes are worth, different for every bot and every fork
  risk: 0.16,            // seconds a harder route puts off somebody in front, and tempts somebody at the back
  mergeFrom: 42,         // metres before two roads meet they look who is coming from the other one
  mergeBeside: 11,       // metres ahead or behind that counts as arriving together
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
    this.mistakeAt = 6 + random() * 14; // seconds until the next one, see `mistakes` in roster.js
    this.plan(true);
  }

  // a new lap: every fork has to be decided again
  plan(first) {
    this.first = first;
    this.decided = new Set();
    this.cut = undefined; this.useShortcut = false;
    if (this.force) { this.cut = this.force; this.useShortcut = true; } // tests and tools/route-lab.mjs pick the way themselves
  }

  // Takes the wheel of a kart that somebody else drove until now, wherever it is: also halfway along another route
  takeWheel(s) {
    const { track, car } = this, spot = track.locate?.(car.position.x, car.position.z, s), { x, z } = car.position, { length } = track;
    let way = spot?.ok && !spot.main && !spot.progressOnly ? spot.ribbon : null;
    this.plan(false);
    if (!way && car.speed > 5) for (const cut of track.cuts ?? []) { // just at a fork: whichever road it was turning into
      const past = track.gap(cut.from, s), at = (road, k) => { const p = road.sample(k); return Math.hypot(x + car.velocity.x * 0.6 - p.x, z + car.velocity.z * 0.6 - p.z); };
      if (past < -BOTS.forkTo || past > 30 || cut.progressOnly || !this.onRibbon(cut, Math.max(0, past), car.position)) continue;
      const near = (road, from) => Math.min(...[0, 0.3, 0.6, 0.9, 1.2].map((t) => at(road, from + car.speed * t)));
      if (near(cut, Math.max(0, past)) < near(track.main, ((s % length) + length) % length)) way = cut;
    }
    if (way && (track.cuts ?? []).includes(way)) { this.cut = way; this.useShortcut = this.mayCut = true; this.inCut = track.gap(way.from, s) > 0; this.decided.add(way); }
    else this.inCut = this.mayCut = false;
    Object.assign(this, { driftSide: 0, reverseLeft: 0, pushing: 0, wantsRescue: false, tries: [] });
  }

  // Coming up to a fork: which way? Nobody has a favourite shortcut that is always right. Each way is worth the seconds it saves
  // this kart (its own top speed, grip and pull, and how fast it is going now), then the traffic on it, how hard it is, whether
  // this driver is in front or has something to win, and what he happens to like.
  choose(s) {
    const { track, car, level } = this, B = BOTS, cuts = track.cuts ?? [];
    if (this.force !== undefined || this.inCut) return;
    for (const cut of cuts) {
      const ahead = track.gap(s, cut.from);
      if (ahead > B.forkFrom || ahead < B.forkTo || this.decided.has(cut)) continue;
      const together = cuts.filter((c) => Math.abs(track.gap(cut.from, c.from)) < 26 && !this.decided.has(c)); // forks right behind each other are one choice
      for (const c of together) this.decided.add(c);
      const wits = level.wits ?? 0.5, now = track.hazardTime ?? 0, place = this.place ?? 4, of = Math.max(2, this.field ?? 8), behind = (place - 1) / (of - 1);
      const ways = [null, ...together].map((way) => {
        const hard = way ? way.plan.hard ?? 2 : 1, flow = (way ?? cut)[way ? 'flow' : 'flowMain'] ??= [];
        while (flow.length && (now - flow[0] > B.crowdFor || now < flow[0])) flow.shift();
        let worth = way ? routeGain(track, way, car.stats, car.speed) * (0.35 + 0.65 * wits) : 0;
        worth -= flow.length * B.crowd * (0.5 + 0.5 * wits);
        worth += (behind - 0.45) * (hard - 1) * B.risk * 2 * wits;
        worth += (this.random() - 0.5) * 2 * B.taste * (1.35 - 0.6 * wits);
        // a beginner stays on the big road, or takes a wide, easy one
        if (way) worth -= Math.max(0, hard - 1 - wits * 3) * 1.1 + (1 - Math.min(1, level.shortcut * 1.6)) * (hard > 1 ? 1.5 : 0.55);
        return { way, worth, flow };
      }).sort((x, y) => y.worth - x.worth);
      ways[0].flow.push(now);
      this.cut = ways[0].way ?? undefined;
      this.useShortcut = !!this.cut;
      return;
    }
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

  // is there enough corner ahead to earn a boost by drifting through it?
  turnsEnough(s, side) {
    const far = Math.max(24, this.car.speed * 1.5);
    let turned = 0;
    for (let k = 2; k < far; k += 4) turned += Math.max(-0.02, this.curve(s + k) * side) * 4;
    return turned > BOTS.worthIt * (this.level.wits ?? 0.5);
  }

  curve(s) {
    const { ribbon, at } = this.road(s);
    return ribbon.sample(at).curve;
  }

  // Looks at a dozen places across the road and takes the best one: close to where I want to be, but not where an animal
  // is going to be when I get there, and with room to get past whoever is in front or beside me.
  findRoom(s, wanted, ribbon, room, others, tidy) {
    const { car, track } = this, B = BOTS, wits = this.level.wits ?? 0.5, now = track.hazardTime ?? 0, risks = this.risks ??= [];
    let n = 0;
    const risk = (d, need, weight) => { const o = risks[n] ??= {}; n++; o.d = d; o.need = need; o.weight = weight; };
    const p = ribbon === track.main ? ribbon.sample(s) : null, me = p ? (car.position.x - p.x) * p.lx + (car.position.z - p.z) * p.lz : wanted * room;
    for (const w of track.walkers ?? []) {
      if ((w.on ?? track.main) !== ribbon) continue;
      const ahead = track.gap(s, w.s);
      if (ahead > B.dodgeAhead + 14 || ahead < (w.past ?? -1)) continue;
      const here = ribbon.sample(w.at0 ?? w.s), d = (w.at.x - here.x) * here.lx + (w.at.z - here.z) * here.lz; // where it is across the road
      if (w.seenAt === undefined || now < w.seenAt) { w.seenAt = now; w.seenD = d; w.walks = 0; }
      else if (now - w.seenAt > 0.12) { w.walks = (d - w.seenD) / (now - w.seenAt); w.seenAt = now; w.seenD = d; } // which way it walks
      const then = d + clamp((w.walks ?? 0) * Math.max(0, ahead) / Math.max(12, car.speed), -7, 7) * Math.min(1, wits + 0.2);
      if (Math.abs(then) < ribbon.half + w.radius) risk(then, w.radius + B.dodgeRoom, 5 * clamp(1.25 - ahead / (B.dodgeAhead + 14), 0.2, 1));
    }
    const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
    for (const other of others) {
      if (other === car) continue;
      const dx = other.position.x - car.position.x, dz = other.position.z - car.position.z, front = dx * sin + dz * cos;
      if (front < -B.besideLong || front > B.overtake) continue;
      const side = dx * cos - dz * sin;
      if (Math.abs(side) > 9) continue;
      if (front < B.besideLong) risk(me + side, B.beside, 2.2);
      else if (other.speed < car.speed + 1) risk(me + side, B.passRoom, (0.5 + tidy) * 1.6 * clamp(1.3 - front / B.overtake, 0.2, 1));
    }
    if (!n) return wanted;
    let best = wanted, least = Infinity;
    for (let k = -1; k < 13; k++) { // where I want to be first, then across the road from right to left
      const lane = k < 0 ? wanted : k / 6 - 1, d = lane * room;
      let cost = Math.abs(lane - wanted) * B.stayOnLine + Math.abs(d - me) * 0.05;
      for (let i = 0; i < n; i++) {
        const o = risks[i], gap = Math.abs(d - o.d);
        if (gap < o.need) cost += o.weight * (1 - 0.6 * gap / o.need);
        else if ((d - o.d) * (me - o.d) < 0 && Math.abs(me - o.d) < o.need) cost += o.weight * 0.35; // I'd have to cross right in front of it
      }
      if (cost < least) { least = cost; best = lane; }
    }
    return best;
  }

  // Two roads become one: karts that arrive together each keep to the side they come from, until they are past each other
  mergeLane(s, lane, ribbon, at) {
    const { track } = this, B = BOTS;
    for (const cut of track.cuts ?? []) {
      const left = track.gap(s, cut.to);
      if (left < -14 || left > B.mergeFrom || !cut.traffic) continue;
      const mine = ribbon === cut, coming = cut.traffic.some((t) => t.bot !== this && t.inside !== mine && Math.abs(track.gap(s, t.s)) < B.mergeBeside);
      if (coming) lane += ((mine && left > 12 ? 0 : cut.mergeSide * (mine ? 0.55 : -0.5)) - lane) * 0.75;
    }
    return lane;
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
    // help: up to `behind` faster when the player is far ahead, up to `ahead` slower when far behind. Small, and never more
    const far = clamp(gapToPlayer / B.catchUpDistance, -1, 1);
    car.pace = level.pace * this.skill * (1 + (far > 0 ? (level.behind ?? 0) : (level.ahead ?? 0)) * far);
    // a mistake now and then: runs wide and lifts off for a moment
    if (level.mistakes && this.time > this.mistakeAt) { this.mistakeAt = this.time + level.mistakes * (0.6 + this.random() * 0.8); this.wrongUntil = this.time + 0.9; this.wrongSide = this.random() < 0.5 ? 1 : -1; }
    const wrong = this.time < (this.wrongUntil ?? 0);

    // a shortcut can only be joined at its mouth (not halfway along it, after a put-back or at the start of a lap)
    this.choose(s);
    const { length } = this.track, shortcut = this.cut;
    if (shortcut) { const past = ((s % length) + length - shortcut.from) % length; this.mayCut = this.inCut || past < 20 || past > length - 80; } // coming up to it, or just in
    // a route up in the air that leaves where the big road climbs: boosting off that slope you fly well into its first corner, and a
    // kart that is drifting can't be steered in the air: no drift there
    let flying = false;
    if (shortcut && this.useShortcut) {
      const past = this.track.gap(shortcut.from, s), drop = shortcut.drop ??= shortcut.sample(18).deck ? this.track.main.sample(shortcut.from + 18).y - shortcut.sample(18).y : 0;
      flying = drop > B.planksDrop && past > -B.planksFrom && past < B.planksFor;
    }
    // missed the way into the shortcut: forget about it
    const here = this.road(s);
    if (here.ribbon === this.cut && !this.onRibbon(here.ribbon, here.at, car.position)) this.useShortcut = false;
    this.inCut = this.useShortcut && here.ribbon === this.cut;
    this.way = this.inCut ? this.cut : null; // read by the others, see mergeLane()

    // where to aim: own lane, moved to the inside of the corner, drifting about a little
    const ahead = s + B.lookAhead + car.speed * B.lookSpeed;
    const { ribbon, at, room } = this.road(ahead);
    let bend = 0;
    for (let k = 0; k < 4; k++) bend += this.curve(ahead + k * 6) / 4;
    // a road without barriers coming up: stay near the middle and slow down more for its corners
    let open = false;
    for (let k = 0; k < 6 && !open; k++) open = this.road(s + k * 8).ribbon.sample(this.road(s + k * 8).at).open;
    // a good driver follows the racing line and only strays from it to pass or to stay out of somebody's way
    const line = racingLine(ribbon), tidy = level.line ?? 0.6;
    const loose = this.lane * B.spread + clamp(bend * 45, -1, 1) * B.cornerCut;
    let lane = (lineAt(line, at) / Math.max(0.5, room) + this.lane * 0.16) * tidy + loose * (1 - tidy) + Math.sin(this.time * 0.5 + this.phase) * 0.16 * level.wobble;
    if (wrong) lane = this.wrongSide * 0.9;
    if (open) lane *= tidy > 0.8 ? 0.55 : 0.3;
    if (ribbon === this.track.shortcut) { // keep to the far side of push panels
      for (const p of this.track.pushers ?? []) if (at > p.s0 - 25 && at < p.s1) lane = -p.side * 0.65;
    }
    for (const pit of this.track.pits ?? []) { // steer round sand pits: aim for the side of the road away from the middle
      const p = ribbon.point(at, 0, 0, spot), off = (pit.x - p.x) * ribbon.sample(at).lx + (pit.z - p.z) * ribbon.sample(at).lz;
      if (Math.hypot(pit.x - p.x, pit.z - p.z) < pit.radius + 4) lane = clamp(Math.abs(off) < room ? -Math.sign(off || 1) : lane, -1, 1) * Math.min(1, (pit.core + B.pitRoom) / Math.max(1, room));
    }
    // the way into a route: move over to its side in time. And the way back: leave room for whoever comes from the other road
    if (this.useShortcut && ribbon === this.track.main && this.cut) { const left = this.track.gap(s, this.cut.from); if (left > 0 && left < 60) lane += (this.cut.side * B.mouthLane - lane) * Math.min(1, (60 - left) / 35); }
    lane = this.mergeLane(s, lane, here.ribbon, here.at);
    for (const c of this.track.streams ?? []) if (c.on === ribbon && c.power > 0 && at > c.s0 - 20 && at < c.s1 - 10 && c.lane[1] - c.lane[0] < ribbon.half * 1.6) lane += ((c.lane[0] + c.lane[1]) / 2 / room - lane) * (0.3 + 0.6 * (level.wits ?? 0.5)); // into a stream that pushes
    for (const pad of this.track.pads) {
      if (pad.cut && pad.cut === ribbon) { if (pad.at - at > 0 && pad.at - at < 30) lane = pad.side / room; continue; }
      const left = this.track.gap(s, pad.s);
      if (left > 0 && left < 45 && ribbon === this.track.main && Math.abs(lane * room - pad.side) < 2 + tidy * 2 && !open) lane = pad.side / room;
    }
    lane = this.findRoom(s, clamp(lane, -1, 1), ribbon, room, others, tidy);
    const aim = ribbon.point(at, clamp(lane, -1, 1) * room, 0, spot);
    const wanted = Math.atan2(aim.x - car.position.x, aim.z - car.position.z);

    // drift long corners
    let sharp = 0;
    for (let k = 0; k < 5; k++) sharp += this.curve(s + B.driftLook + k * 5) / 5;
    const side = Math.sign(sharp);
    if (!this.driftSide && !open && !flying && this.time > this.restUntil && car.grounded && car.speed > T.driftMinSpeed + 5 && Math.abs(sharp) > B.driftFrom
        && car.rough < 0.5 && this.turnsEnough(s, side)) {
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
      // clever drivers hold on for the next colour when it is nearly there, and let go of a full one to start the next
      const wits = level.wits ?? 0.5, next = T.boostCharge[car.tier] ?? Infinity, nearly = wits > 0.6 && car.drifting && next - car.charge < 0.22 && off > -0.15;
      const full = wits > 0.8 && car.tier === 3 && car.charge > T.boostCharge[2] + 0.1;
      if (lost || full || (bendSoon < 1 / 110 && !nearly) || off < -0.3 || car.rough > 0.5) {
        this.driftSide = 0;
        this.restUntil = this.time + (full ? 0.12 : B.rest);
      }
    }

    const travel = car.speed > 3 ? Math.atan2(car.velocity.x, car.velocity.z) : car.heading;
    if (this.driftSide) {
      // while drifting, steering only makes the curve tighter or wider: compare with the turn that is needed
      const off = wrapAngle(wanted - travel) * this.driftSide;
      const starting = this.time - this.driftStart < 0.12;
      input.steer = this.driftSide * (starting ? 1 : clamp((off - B.slideAim) * 4.5, -1, 1));
    } else {
      input.steer = clamp(wrapAngle(wanted - car.heading) * B.steerGain, -1, 1);
    }
    input.drift = this.driftSide !== 0;

    // off a jump: now and then a trick, the better ones more often
    input.front = 0; input.special = false;
    if (car.grounded || car.hopTime > 0) this.show = undefined;
    else if (!this.driftSide && car.airTime > 0.25 && car.airTime < 0.7) {
      this.show ??= this.random() < (level.tricks ?? level.drift * 0.7) ? 1 + Math.floor(this.random() * 4) : 0;
      const again = car.trick === 1 && car.trickLeft < 0.05 && (level.wits ?? 0) > 0.8; // the best ones link a second one
      if (this.show && (!car.trick || again)) {
        if (again) this.show = 1 + this.show % 4;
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
      const safe = sharpest > 1 / 90 ? B.openSpeed + Math.max(0, tidy - 0.4) * B.openDare : Infinity;
      if (car.speed > safe + 2) { input.brake = 0.7; input.throttle = 0; } // that ends a boost too
      else if (car.speed > safe) input.throttle = 0;
    }
    // how fast the line can be driven here and further on. Loose drivers don't trust themselves with all of it
    const nerve = level.nerve ?? 0.95, sliding = this.driftSide ? B.slideDare : 1, dirt = ribbon === this.cut;
    for (let k = 1; k <= 9; k++) {
      const way = k * 5, on = this.road(s + way), mine = lineAt(racingLine(on.ribbon), on.at, 'v'), radius = 1 / Math.max(1e-4, Math.abs(on.ribbon.sample(on.at).curve));
      const middle = Math.max(11, radius * B.cornering * B.brakeMargin), limit = Math.max(11, (middle + (Math.max(mine, middle) - middle) * tidy) * nerve * sliding * (open ? B.openCare + (tidy > 0.8 ? 0.2 : 0) : 1));
      const most = Math.sqrt(limit * limit + 2 * 18 * way);
      if (car.speed > most) {
        // a narrow shortcut, or far too fast for what's coming: brake a boost away rather than fly off the road. Otherwise keep it: half the brake
        const shed = open || (dirt && car.speed > most + 3) || car.speed > most + B.boostLift - (level.wits ?? 0.5) * B.boostWits;
        input.brake = shed || car.boostLeft <= 0 ? 0.8 : 0.5; input.throttle = 0;
        break;
      }
      if (way < 12 && car.speed > limit + 1) input.throttle = 0;
    }
    if (wrong) { input.throttle = 0.35; this.driftSide = 0; input.drift = false; }
    return input;
  }
}
