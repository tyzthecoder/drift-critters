import * as THREE from 'three';

// Driving Assist: a hand on the wheel for people who find the driving hard. It only nudges what the player asks for, and
// never drives by itself: let go of everything and you still miss the corner. Off means none of this runs at all.
// It works on the player's input, so stats, garage parts, boosts and surfaces all keep doing what they do.
export const ASSIST = {
  off: null,
  light: {
    steer: 0.2,        // the most it adds to or takes from your steering (1 = the whole wheel)
    idle: 0,           // the same once you've let go of the wheel for a second
    slide: 0.3,        // and during a drift
    save: 0.45,        // and when you're about to leave the road
    counter: 0.5,      // how much it catches the tail when it steps out
    stick: 0.45,       // calmer controller stick at top speed: 0 = as it is, 1 = much finer around the middle
    driftSteer: 0.18, driftSpeed: 0.9, // a drift starts with this much steering, and at this share of the usual speed
    spin: 0.75,        // spinning out lasts this share of the usual time
    brake: 0,
  },
  full: {
    steer: 0.42, idle: 0.04, slide: 0.55, save: 0.9, counter: 1, stick: 0.7, driftSteer: 0.1, driftSpeed: 0.8, spin: 0.45,
    brake: 0.6,        // the hardest it brakes by itself before a sharp corner
  },
  thumbs: {            // on a phone: no wheel to feel, so it holds the lane a bit more once you let go, and helps more in a slide
    idle: { light: 0.06, full: 0.14 }, slide: 1.2,
  },
  bend: 1.55,          // metres a second a corner can take for each metre of its radius (good drivers take a bit more)
  mouth: 42,           // metres before a shortcut where it lets go of the wheel, so it never argues about which way to take
};
export const ASSIST_LEVELS = ['off', 'light', 'full'];
export const defaultAssist = (device) => (device === 'keyboard' ? 'light' : 'full'); // for new players: controllers and touch get the most help

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// the road a car is on, and where it goes from there. Works on shortcuts and the second routes too
function road(track, spot, ahead) {
  let { ribbon, along } = spot;
  if (ribbon !== track.main && along + ahead > ribbon.length) { along = ribbon.to + along - ribbon.length; ribbon = track.main; } // back on the main road by then
  return { ribbon, at: along + ahead };
}

export class Assist {
  constructor(level = 'off') { this.set(level); this.out = { throttle: 0, brake: 0, steer: 0, drift: false }; this.aim = new THREE.Vector3(); this.hands = 0; }

  set(level) {
    this.level = ASSIST_LEVELS.includes(level) ? level : 'off';
    this.how = ASSIST[this.level];
  }

  // input: what the player does. Gives back what the car gets. racer: { car, progress }
  help(input, racer, track, dt = 1 / 60) {
    const { how } = this, { car } = racer;
    car.ease = how; // a few limits in car.js: how a drift starts and how long a spin lasts
    if (!how) return input; // off: the very same input, nothing worked out
    const out = Object.assign(this.out, input, { wish: input.steer }), speed = car.speed, pace = clamp(speed / car.topSpeed, 0, 1);
    // a controller's stick gets finer round the middle the faster you go; all the way over is still all the way over
    // (tilting a phone gets the same)
    const phone = input.device === 'touch' || input.device === 'tilt';
    if ((input.device === 'gamepad' || input.device === 'tilt') && input.steer) {
      const most = Math.abs(input.steer);
      out.steer = Math.sign(input.steer) * most ** (1 + how.stick * pace * (phone ? 0.6 : 1));
    }
    this.hands += ((Math.abs(input.steer) > 0.06 ? 1 : 0) - this.hands) * Math.min(1, dt * (Math.abs(input.steer) > 0.06 ? 8 : 1.6)); // 1 = steering, sinks to 0 when you let go
    if (speed < 5 || car.spinLeft > 0 || car.carryLeft > 0 || car.forwardSpeed < 0) return out;
    const { x, z } = car.position, spot = track.locate(x, z, racer.progress);
    if (!spot?.ok || spot.progressOnly || spot.off > 14 || !spot.ribbon) return out; // exploring the grass is your own business
    const travel = Math.atan2(car.velocity.x, car.velocity.z), facing = Math.cos(travel) * spot.tz + Math.sin(travel) * spot.tx;
    if (facing < 0.35) return out; // turning round, or the wrong way on purpose

    // where the road goes, keeping to the side of it that you're on
    const look = road(track, spot, 6 + speed * (car.drifting ? 0.42 : 0.36)), room = Math.max(0, look.ribbon.half - 1.8);
    look.ribbon.point(look.at, clamp(spot.d, -room, room), 0, this.aim);
    const wanted = Math.atan2(this.aim.x - x, this.aim.z - z);
    let trust = spot.off > 3 ? 0.6 : 1;
    // near the way into a shortcut the choice is all yours
    for (const cut of track.cuts ?? []) { const to = track.gap(spot.s, cut.from); if (spot.ribbon === track.main && to < ASSIST.mouth && to > -60) { out.steer = input.steer; return out; } }
    // somebody or something in the way: you know best how to get round it
    for (const w of track.walkers ?? []) { const to = track.gap(spot.s, w.s); if (to > -4 && to < 38) trust = Math.min(trust, 0.2); }
    for (const pit of track.pits ?? []) if (Math.hypot(pit.x - x, pit.z - z) < pit.radius + 16) trust = Math.min(trust, 0.3);
    // heading for the edge? How far off the middle will you be in half a second
    const drift = (car.velocity.x * spot.tz - car.velocity.z * spot.tx) * 0.45, soon = spot.d + drift, danger = drift * soon > 0 ? smoothstep(Math.abs(soon), look.ribbon.half - 2, look.ribbon.half + 2.5) * trust : 0;
    let ideal, most;
    if (car.drifting) {
      ideal = car.drifting * clamp((wrap(wanted - travel) * car.drifting - 0.2) * 4.5, -1, 1);
      most = Math.min(1, how.slide * (phone ? ASSIST.thumbs.slide : 1)) * lerp(phone ? 0.5 : 0.3, 1, this.hands);
    } else {
      ideal = clamp(wrap(wanted - car.heading) * 2.2 - (Math.abs(car.slip) > 0.1 ? car.slip * how.counter : 0), -1, 1);
      most = lerp(phone ? ASSIST.thumbs.idle[this.level] : how.idle, how.steer, this.hands);
      if (Math.abs(car.slip) > 0.16) most = Math.max(most, how.counter * 0.45 * this.hands); // the tail is out: catch it
    }
    most = lerp(most, Math.max(most, how.save), danger * this.hands);
    // steering firmly the other way always wins, except against a slide that is already happening
    const against = out.steer * ideal < 0 && Math.abs(out.steer) > 0.3 && !car.drifting;
    if (against) most *= danger * 0.6; // then at most it slows you down on the way out
    const before = out.steer;
    out.steer = clamp(out.steer + clamp(ideal - out.steer, -most, most) * trust, -1, 1);
    // throwing the kart into a drift: never take away from that
    if (input.drift && !car.drifting && Math.abs(before) > how.driftSteer && out.steer * Math.sign(before) < Math.abs(before)) out.steer = before;

    if (how.brake && car.grounded && !car.drifting && !input.drift && car.boostLeft <= 0 && input.brake < how.brake) {
      let brake = 0;
      for (let k = 1; k <= 6; k++) {
        const way = 4 + k * 6, next = road(track, spot, way), radius = 1 / Math.max(1e-4, Math.abs(next.ribbon.sample(next.at).curve));
        const limit = Math.max(12, radius * ASSIST.bend * Math.sqrt(car.stats.grip)), allowed = Math.sqrt(limit * limit + 2 * 15 * way);
        if (speed > allowed) brake = Math.max(brake, how.brake * smoothstep(speed - allowed, 0, 5));
      }
      if (brake > 0.05) { out.brake = Math.max(input.brake, brake * trust); out.throttle = input.throttle * lerp(1, 0.3, brake / how.brake); }
    }
    return out;
  }
}
