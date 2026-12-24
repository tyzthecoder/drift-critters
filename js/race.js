import { bump, Car, signatureOf, TUNING } from './car.js?v=20261228-clubhouse';
import { Bot } from './bots.js?v=20261228-clubhouse';
import { Assist } from './assist.js?v=20261228-clubhouse';
export { POINTS } from './championship.js?v=20261228-clubhouse'; // per finishing place, in a Grand Prix
import { DriftScore } from './drift-score.js?v=20261228-clubhouse';

export const LAPS = 3;
const COUNTDOWN = 3;        // seconds of 3, 2, 1
const LOST_TIME = 2;        // rescue lost bots or a player falling off the floating track
const FALL_DEPTH = 5;       // metres under the road that count as falling off it
const FALL_TIME = 0.7;      // seconds of falling before you are carried back
const RESCUE_TIME = 1.4;    // seconds hanging under the rescue balloon
const STUCK_TIME = 3.5;     // seconds a bot can sit still (after trying to back out) before it is put back
const WEDGED_TIME = 9;      // seconds a bot can go on without getting 6 metres further
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false };

// One race: cars, bots, laps, checkpoints and positions. Draws nothing, so it can also run in a test.
// entries: [{ name, stats, player: true/false, ... }]
export class Race {
  constructor(track, entries, level, random = Math.random) {
    Object.assign(this, { track, level, random });
    this.time = -COUNTDOWN;
    this.lapLimit = LAPS;
    this.assist = new Assist(); // Driving Assist for the player, off until somebody sets it
    this.events = []; // { type: 'count' | 'go' | 'lap' | 'finish' | 'respawn' | 'splash', racer, ... }
    this.racers = entries.map((entry, i) => {
      const grid = track.gridSpot(i);
      const car = new Car(entry.stats);
      car.signature = signatureOf(entry.driver?.id);
      car.placeAt(grid.position, grid.heading);
      const racer = { ...entry, car, progress: grid.s, checkpoint: 0, lapStart: 0, laps: [], finished: null, lostFor: 0, stuckFor: 0, wrongFor: 0, place: i + 1 };
      racer.bot = new Bot(car, track, level, [-0.7, 0.7, 0, 0.4, -0.4, 0.1][i % 6], random);
      racer.autopilot = !entry.player;
      return racer;
    });
    this.player = this.racers.find((r) => r.player);
    this.stats = { driftBoosts: 0, purpleBoosts: 0, tricks: 0, rocketStarts: 0, hardHits: 0, rescues: 0, distance: 0, topSpeed: 0 };

    this.cars = this.racers.map((r) => r.car);
  }

  enableSprint() { this.sprint = true; this.lapLimit = 1; }

  enablePractice() {
    this.practice = true;
    this.time = 0; // no artificial countdown, warm-up as long as you like
  }

  enableDriftChallenge() {
    if (this.player) this.player.driftScore = this.driftScore = new DriftScore(this.player.progress);
  }

  step(playerInput, dt) {
    const before = this.time;
    this.time += dt;
    if (before < 0) {
      if (Math.ceil(-before) !== Math.ceil(-this.time) || before === -COUNTDOWN) {
        this.events.push(this.time < 0 ? { type: 'count', number: Math.ceil(-this.time) } : { type: 'go' });
      }
    }
    if (before < 0) this.rev(playerInput, before);
    if (before < 0 && this.time >= 0) this.launch();
    const racing = this.time >= 0;
    this.track.advanceHazards?.(Math.max(0, this.time), dt);
    if (racing) this.traffic();
    for (const racer of this.racers) {
      racer.eventStart = racer.car.events.length;
      if (!racer.remote) this.heal(racer);
      let input = IDLE;
      if (racing) {
        const gap = this.player && racer !== this.player ? this.player.progress - racer.progress : 0;
        input = racer.autopilot ? racer.bot.think(racer.progress, dt, this.cars, gap) : this.assist.help(playerInput, racer, this.track);
        if (racer.autopilot) racer.car.ease = null;
      }
      if (racer.remote) racer.remote.step(this, dt, !!this.player && this.player.finished !== null); // driven on somebody else's computer, see net-kart.js
      else racer.car.step(input, dt, this.track);
    }
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) this.bump(this.racers[i], this.racers[j]);
    }
    if (racing) {
      for (const racer of this.racers) if (!racer.remote) {
        const activePlayer = racer === this.player && racer.finished === null;
        const scoring = this.driftScore && activePlayer;
        if (activePlayer) {
          const car = racer.car;
          this.stats.topSpeed = Math.max(this.stats.topSpeed, car.speed);
          if (!car.carryLeft) this.stats.distance += car.speed * dt;
          for (const event of car.events.slice(racer.eventStart)) {
            if (event.type === 'driftboost') { this.stats.driftBoosts++; if (event.tier === 3) this.stats.purpleBoosts++; }
            if (event.type === 'trickland') this.stats.tricks++;
            if (event.type === 'spin' || ((event.type === 'hit' || event.type === 'bump') && event.power >= 7)) this.stats.hardHits++;
          }
        }
        const laps = racer.laps.length;
        if (scoring && racer.car.events.slice(racer.eventStart).some((e) => (e.type === 'hit' || e.type === 'bump') && e.power >= 7)) this.driftScore.breakChain();
        this.follow(racer, dt);
        if (scoring) {
          this.driftScore.step(racer.car, racer.progress, dt, racer.lostFor === 0 && !racer.fallFor);
          if (racer.laps.length > laps) this.driftScore.finishLap(racer.finished !== null);
        }
      }
      this.slipstream(dt);
    }
    this.rank();
  }

  // Two karts touching. One that is driven elsewhere gets its push at once as well, until its owner's own news of it comes in.
  bump(a, b) {
    if (a.remote && b.remote) return; // that's between those two
    const away = a.remote ? a : b.remote ? b : null;
    if (!away) { bump(a.car, b.car); return; }
    const { position: p, velocity: v } = away.car, { x, z } = p, { x: vx, z: vz } = v;
    bump(a.car, b.car);
    if (p.x !== x || p.z !== z) away.remote.bumped?.(this.time, p.x - x, p.z - z, v.x - vx, v.z - vz);
  }

  // who is about to come out of which route, and who passes on the main road meanwhile: opponents leave each other room there
  traffic() {
    for (const cut of this.track.cuts ?? []) {
      const list = cut.traffic ??= [];
      list.length = 0;
      for (const racer of this.racers) {
        racer.bot.place = racer.place; racer.bot.field = this.racers.length;
        const left = this.track.gap(racer.progress, cut.to);
        if (left > -20 && left < 50) list.push({ bot: racer.bot, s: racer.progress, inside: racer.on === cut });
      }
    }
  }

  // Rocket start: press the accelerator as the 2 shows. Hold it from the 3 and you spin out.
  rev(input, time) {
    const you = this.player;
    if (!you) return;
    if (input.throttle > 0 && you.revAt === undefined) you.revAt = time;
    if (input.throttle === 0 && time < -1) you.revAt = undefined; // let go early: try again
  }

  launch() {
    for (const racer of this.racers) {
      if (racer.remote) continue;
      let rocket = false, spin = false;
      if (racer.player) {
        const at = racer.revAt;
        rocket = at !== undefined && at >= -2.05 && at <= -1.35;
        spin = at !== undefined && at < -2.4;
      } else rocket = this.random() < this.level.drift * 0.45;
      if (rocket) {
        racer.car.boost(TUNING.rocketSpeed, TUNING.rocketTime);
        if (racer.player) { this.stats.rocketStarts++; this.events.push({ type: 'rocket', racer }); }
      } else if (spin) {
        racer.car.spinOut();
        if (racer.player) this.stats.hardHits++;
        this.events.push({ type: 'botched', racer });
      }
    }
  }

  // Sitting right behind somebody charges a slipstream boost.
  slipstream(dt) {
    const T = TUNING;
    for (const { car: me, remote } of this.racers) {
      if (remote) continue; // decided where it is driven
      let behind = false;
      if (me.speed > me.topSpeed * 0.55 && me.boostLeft <= 0 && me.spinLeft <= 0 && me.carryLeft <= 0) {
        const sin = Math.sin(me.heading), cos = Math.cos(me.heading);
        for (const other of this.cars) {
          if (other === me) continue;
          const dx = other.position.x - me.position.x, dz = other.position.z - me.position.z;
          const ahead = dx * sin + dz * cos, aside = Math.abs(dx * cos - dz * sin);
          if (ahead > 1.5 && ahead < T.draftReach && aside < 1.6 + ahead * 0.08 && Math.abs(other.position.y - me.position.y) < 2) { behind = true; break; }
        }
      }
      me.draft = behind ? me.draft + dt : Math.max(0, me.draft - dt * 2);
      if (me.draft >= T.draftTime) {
        me.draft = 0;
        me.boost(T.draftSpeed, T.draftBoostTime);
        me.events.push({ type: 'draft', power: T.draftSpeed });
      }
    }
  }

  // A number that went wrong spreads to everything it touches, and stays wrong: start this kart again from its last checkpoint
  heal(racer) {
    const { track } = this, { car } = racer, { position: p, velocity: v } = car;
    if (Number.isFinite(p.x + p.y + p.z + v.x + v.y + v.z + car.heading + car.steer + car.slip + car.yawRate + racer.progress)) return;
    if (!Number.isFinite(racer.progress)) racer.progress = racer.checkpoint * track.length / track.checkpoints;
    this.respawn(racer);
  }

  // Progress is metres driven since the start line. It only moves along with the road, so skipping a piece doesn't count.
  follow(racer, dt) {
    const { track } = this, { car } = racer, { x, y, z } = car.position;
    if (y < track.water - 0.5) {
      this.events.push({ type: 'splash', racer, x, y: track.water, z });
      this.respawn(racer);
      return;
    }
    let spot = track.locate(x, z, racer.progress);
    // Track the real distance travelled during a grass/sand/pavement excursion.
    // This permits tight corner cuts, but not jumps to a distant section of the map.
    const previous = racer.cutPosition;
    const moved = previous ? Math.hypot(x - previous.x, z - previous.z) : 0;
    racer.cutPosition = { x, y, z };
    const continuous = previous && moved <= car.speed * dt + 0.5;
    const gate = continuous && !car.carryLeft && track.finishCrossing(previous, car.position);
    const completed = racer.laps.length;
    const nextLap = (completed + 1) * track.length;
    const missedGate = gate && racer.finished === null && racer.progress > completed * track.length + 30;
    const nextCheckpoint = (racer.laps.length + 1) * track.checkpoints;
    // A nearby, connected approach may miss the final projection when cutting
    // through the grass. Never award a lap from a remote track jump or reversal.
    const eligible = gate && racer.finished === null &&
      racer.checkpoint >= nextCheckpoint - 2 &&
      racer.progress >= nextLap - 75 && racer.progress < nextLap;

    if (moved > car.speed * dt + 0.5 || track.plan.floating) racer.cornerCut = null;
    else if (car.grounded && (car.surface === track.offroad || spot?.off > 0)) {
      racer.cornerCut ??= { start: racer.progress, distance: 0 };
      racer.cornerCut.distance += moved;
    }
    if (!spot?.ok && racer.cornerCut) spot = track.locate(x, z, racer.progress, racer.cornerCut);
    if (spot?.ok && spot.off === 0 && car.surface !== track.offroad) racer.cornerCut = null;
    if (spot?.ok && spot.y - y > (spot.raised ? 2.8 : FALL_DEPTH) && (spot.raised ? spot.off < 30 : spot.off === 0)) { // fell off a raised road
      racer.fallFor = (racer.fallFor ?? 0) + dt;
      if (racer.fallFor > FALL_TIME) {
        this.events.push({ type: 'fall', racer });
        this.respawn(racer);
        racer.car.carry(RESCUE_TIME, 7); // a balloon lowers you back onto the road
        return;
      }
      return; // never advance checkpoints while driving on a lower level or falling
    } else racer.fallFor = 0;
    if (spot?.ok || eligible) {
      if (spot?.ok) racer.progress += track.gap(racer.progress, spot.s);
      if (eligible) racer.progress = Math.max(racer.progress, nextLap + 0.001);
      racer.lostFor = 0;
    } else {
      racer.lostFor += dt;
      // Human drivers can explore dry land indefinitely. Lost progress is frozen
      // until they rejoin a valid section, so a long track skip never earns a lap.
      const fallingOffSky = track.plan.floating && (!car.grounded || y < track.groundY + 5);
      if (racer.lostFor > LOST_TIME && (racer.autopilot || fallingOffSky)) {
        this.respawn(racer);
        return;
      }
      if (!racer.autopilot) {
        if (missedGate) this.events.push({ type: 'checkpointMissed', racer });
        racer.wrongFor = 0;
        return;
      }
    }

    const step = track.length / track.checkpoints;
    while (racer.progress >= (racer.checkpoint + 1) * step) {
      racer.checkpoint++;
      if (racer.checkpoint % track.checkpoints === 0) this.finishLap(racer);
    }

    if (missedGate && !racer.autopilot && racer.laps.length === completed) this.events.push({ type: 'checkpointMissed', racer });

    if (spot?.ok) racer.on = spot.main || spot.progressOnly ? null : spot.ribbon; // which route it is on, if any
    const road = spot?.ok ? spot : track.main.sample(racer.progress); // on a shortcut, its own direction counts
    const along = car.velocity.x * road.tx + car.velocity.z * road.tz;
    racer.wrongFor = along < -3 ? racer.wrongFor + dt : 0;
    racer.stuckFor = racer.autopilot && car.speed < 2 && !(car.carryLeft > 0) ? racer.stuckFor + dt : 0;
    // wedged somewhere, pushing and pushing: not standing still, but not getting anywhere either
    if (racer.autopilot && !(car.carryLeft > 0)) {
      if (!racer.last || Math.abs(racer.progress - racer.last.progress) > 6) racer.last = { progress: racer.progress, time: this.time };
      else if (this.time - racer.last.time > WEDGED_TIME) { racer.last = null; this.respawn(racer); return; }
    }
    if (racer.stuckFor > STUCK_TIME || (racer.autopilot && racer.bot.wantsRescue)) { racer.bot.wantsRescue = false; this.respawn(racer); }
  }

  finishLap(racer) {
    const time = this.time - racer.lapStart;
    racer.lapStart = this.time;
    if (racer.finished !== null) return;
    racer.laps.push(time);
    racer.bot.plan(false);
    if (!this.practice && racer.laps.length === this.lapLimit) {
      racer.finished = this.time;
      racer.autopilot = true; // the player's car drives a lap of honour by itself
    }
    this.events.push({ type: racer.finished === null ? 'lap' : 'finish', racer, time, lap: racer.laps.length });
  }

  // the first place at or before s that isn't a hole or a sand pit
  safeSpot(s) {
    const { track } = this, unsafe = (at) => track.main.sample(at + 0.01).gap || track.main.sample(at + 6).gap || track.hazard?.(track.main.point(at));
    for (let k = 0; k < 60 && unsafe(s); k++) s -= track.main.step;
    return s;
  }

  // back to the last checkpoint
  respawn(racer) {
    if (racer === this.player && racer.finished === null) { this.driftScore?.breakChain(); this.stats.rescues++; }
    const { track } = this, step = track.length / track.checkpoints;
    const back = Math.min(racer.progress, racer.checkpoint * step);
    let s = Math.max(back, racer.checkpoint * step - step);
    // put back twice in a row at the same place: one checkpoint further back
    if (racer.lastRespawn && this.time - racer.lastRespawn.time < 6 && Math.abs(track.gap(racer.lastRespawn.s, s)) < 5) s -= step;
    s = this.safeSpot(s);
    racer.lastRespawn = { time: this.time, s };
    // next to the middle when somebody is already standing there
    const spots = [0, 2.2, -2.2, 4.4, -4.4].map((d) => track.main.point(s, d, 0.4));
    const free = spots.find((p) => this.cars.every((c) => c === racer.car || Math.hypot(c.position.x - p.x, c.position.z - p.z) > 2)) ?? spots[0];
    racer.car.placeAt(free, track.main.sample(s + 0.01).heading);
    Object.assign(racer, { progress: s, lostFor: 0, stuckFor: 0, wrongFor: 0, fallFor: 0, cornerCut: null, cutPosition: null, on: null });
    racer.bot.driftSide = 0;
    if (!racer.bot.force) racer.bot.useShortcut = false;
    this.events.push({ type: 'respawn', racer });
  }

  rank() {
    this.order ??= [...this.racers];
    // over the line in the very same 1/60 s: with friends everybody has to see the same order, and only the place on the grid is the same everywhere
    const shared = this.sharedOrder; // set in online.js, also for when everybody else has left
    this.order.sort((a, b) => (a.finished === b.finished ? 0 : (a.finished ?? Infinity) - (b.finished ?? Infinity))
      || (shared && a.finished !== null ? this.racers.indexOf(a) - this.racers.indexOf(b) : b.progress - a.progress));
    for (let i = 0; i < this.order.length; i++) this.order[i].place = i + 1;
  }

  lapOf(racer) { return Math.min(this.lapLimit, racer.laps.length + 1); }
}


