import { bump, Car } from './car.js';
import { Bot } from './bots.js';

export const LAPS = 3;
const COUNTDOWN = 3;        // seconds of 3, 2, 1
const LOST_TIME = 2;        // seconds off the map (or on the wrong piece of road) before you are put back
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false };

// One race: cars, bots, laps, checkpoints and positions. Draws nothing, so it can also run in a test.
// entries: [{ name, stats, player: true/false, ... }]
export class Race {
  constructor(track, entries, level, random = Math.random) {
    Object.assign(this, { track, level });
    this.time = -COUNTDOWN;
    this.events = []; // { type: 'count' | 'go' | 'lap' | 'finish' | 'respawn' | 'splash', racer, ... }
    this.racers = entries.map((entry, i) => {
      const grid = track.gridSpot(i);
      const car = new Car(entry.stats);
      car.placeAt(grid.position, grid.heading);
      const racer = { ...entry, car, progress: grid.s, checkpoint: 0, lapStart: 0, laps: [], finished: null, lostFor: 0, stuckFor: 0, wrongFor: 0, place: i + 1 };
      racer.bot = new Bot(car, track, level, [-0.7, 0.7, 0, 0.4, -0.4, 0.1][i % 6], random);
      racer.autopilot = !entry.player;
      return racer;
    });
    this.player = this.racers.find((r) => r.player);
    this.cars = this.racers.map((r) => r.car);
  }

  step(playerInput, dt) {
    const before = this.time;
    this.time += dt;
    if (before < 0) {
      if (Math.ceil(-before) !== Math.ceil(-this.time) || before === -COUNTDOWN) {
        this.events.push(this.time < 0 ? { type: 'count', number: Math.ceil(-this.time) } : { type: 'go' });
      }
    }
    const racing = this.time >= 0;
    for (const racer of this.racers) {
      let input = IDLE;
      if (racing) {
        const gap = this.player && racer !== this.player ? this.player.progress - racer.progress : 0;
        input = racer.autopilot ? racer.bot.think(racer.progress, dt, this.cars, gap) : playerInput;
      }
      racer.car.step(input, dt, this.track);
    }
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) bump(this.cars[i], this.cars[j]);
    }
    if (racing) for (const racer of this.racers) this.follow(racer, dt);
    this.rank();
  }

  // Progress is metres driven since the start line. It only moves along with the road, so skipping a piece doesn't count.
  follow(racer, dt) {
    const { track } = this, { car } = racer, { x, y, z } = car.position;
    if (y < track.water - 0.5) {
      this.events.push({ type: 'splash', racer, x, y: track.water, z });
      this.respawn(racer);
      return;
    }
    const spot = track.locate(x, z, racer.progress);
    if (spot?.ok) {
      racer.progress += track.gap(racer.progress, spot.s);
      racer.lostFor = 0;
    } else if ((racer.lostFor += dt) > LOST_TIME) {
      this.respawn(racer);
      return;
    }

    const step = track.length / track.checkpoints;
    while (racer.progress >= (racer.checkpoint + 1) * step) {
      racer.checkpoint++;
      if (racer.checkpoint % track.checkpoints === 0) this.finishLap(racer);
    }

    const road = track.main.sample(racer.progress);
    const along = car.velocity.x * road.tx + car.velocity.z * road.tz;
    racer.wrongFor = along < -3 ? racer.wrongFor + dt : 0;
    racer.stuckFor = racer.autopilot && car.speed < 2 ? racer.stuckFor + dt : 0;
    if (racer.stuckFor > 1.5) this.respawn(racer);
  }

  finishLap(racer) {
    const time = this.time - racer.lapStart;
    racer.lapStart = this.time;
    if (racer.finished !== null) return;
    racer.laps.push(time);
    racer.bot.plan(false);
    if (racer.laps.length === LAPS) {
      racer.finished = this.time;
      racer.autopilot = true; // the player's car drives a lap of honour by itself
    }
    this.events.push({ type: racer.finished === null ? 'lap' : 'finish', racer, time });
  }

  // back to the last checkpoint
  respawn(racer) {
    const { track } = this, step = track.length / track.checkpoints;
    const back = Math.min(racer.progress, racer.checkpoint * step);
    const s = Math.max(back, racer.checkpoint * step - step);
    // next to the middle when somebody is already standing there
    const spots = [0, 2.2, -2.2, 4.4, -4.4].map((d) => track.main.point(s, d, 0.4));
    const free = spots.find((p) => this.cars.every((c) => c === racer.car || Math.hypot(c.position.x - p.x, c.position.z - p.z) > 2)) ?? spots[0];
    racer.car.placeAt(free, track.main.sample(s + 0.01).heading);
    Object.assign(racer, { progress: s, lostFor: 0, stuckFor: 0, wrongFor: 0 });
    racer.bot.driftSide = 0;
    this.events.push({ type: 'respawn', racer });
  }

  rank() {
    this.order = [...this.racers].sort((a, b) => (a.finished ?? Infinity) - (b.finished ?? Infinity) || b.progress - a.progress);
    this.order.forEach((racer, i) => { racer.place = i + 1; });
  }

  lapOf(racer) { return Math.min(LAPS, racer.laps.length + 1); }
}

