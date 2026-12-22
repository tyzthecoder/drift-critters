import { DriverPose } from './driver-pose.js';
import { Ragdoll } from './ragdoll.js';
import * as THREE from 'three';

// Every driving number lives here. Units are metres, seconds and radians.
// Vehicle and driver stats only multiply these. In the browser console you can change them live:
//   game.TUNING.driftGrip = 3
export const TUNING = {
  // engine
  topSpeed: 30,          // flat-out speed (30 = about 108 km/h on the speedometer)
  acceleration: 34,      // push when starting off: higher = punchier launch
  accelerationCurve: 1.6, // how the push fades near top speed: higher = stays strong for longer
  brake: 42,
  coast: 6.5,              // slowing down with no pedals pressed
  reverseSpeed: 8,
  reverseAcceleration: 16,
  overspeedDrag: 9,      // how fast boost speed bleeds away afterwards

  // steering
  steerSlow: 3.2,        // turn rate at low speed
  steerFast: 1.6,        // turn rate at top speed: lower = calmer at speed
  steerFullAt: 5,        // below this speed steering fades out, so you can't spin on the spot
  steerIn: 10,           // how quickly the wheel turns in (higher = snappier)
  steerOut: 12,
  yawResponse: 15,      // steering develops a little angular momentum instead of rotating instantly
  yawRelease: 19,          // how quickly it centres again

  // grip
  grip: 10,               // how fast sideways sliding is killed: lower = more like ice
  airGrip: 0.3,
  gripRecovery: 0.20,   // tyres progressively regain their bite on drift release

  // drifting
  driftMinSpeed: 9,      // must be going this fast to start a drift
  driftGrip: 2.1,        // grip while drifting: higher = tighter drifts
  driftWide: 0.45,       // grip multiplier when steering out of the drift
  driftTight: 1.2,       // grip multiplier when steering into it
  driftAngleMin: 0.44,   // slide angle steering out (0.44 = 25 degrees)
  driftAngleMax: 0.78,   // slide angle steering in (0.78 = 45 degrees)
  driftSnap: 7,          // how quickly the body swings to that angle
  driftSpeedKeep: 0.92,  // share of the speed lost to sliding that you get back
  driftExit: 0.45,       // seconds after a drift where speed is still kept while straightening up
  hop: 3.2,              // little jump when you press drift
  driftChargeOut: 0.6,   // charge speed when steering out of the drift...
  driftChargeIn: 1.5,    // ...and when steering hard into it, so tight lines are rewarded

  // boost: one number per tier (blue, orange, purple)
  boostCharge: [0.7, 1.6, 2.8], // seconds of drifting needed
  boostSpeed: [7, 10, 14],       // extra speed on top of topSpeed
  boostTime: [0.7, 1.1, 1.8],   // seconds
  boostAcceleration: 60,

  // tricks, starts and slipstream
  trickAir: 0.3,         // a jump must last this long (seconds) to count as a trick
  trickEarly: 0.08,      // but you can press drift for it this soon after take-off
  trickSpeed: 8,         // boost when you land a trick
  trickTime: 0.8,
  rocketSpeed: 11,       // boost for a perfect rocket start
  rocketTime: 1.2,
  spinTime: 0.9,         // seconds spinning out after a botched start
  draftTime: 1.5,        // seconds right behind someone before the slipstream boost
  draftSpeed: 6,
  draftBoostTime: 1.0,
  draftReach: 14,        // metres behind a car where the slipstream works

  // ground and air
  gravity: 28,
  springStrength: 240,   // holds the car at ride height over bumps
  springDamping: 27,
  groundReach: 0.35,     // how far below the wheels still counts as touching the ground
  alignSpeed: 11,        // how quickly the car tilts to match the slope
  airSteer: 0.8,         // slight air control
  maxRise: 14,           // fastest upward speed, so nothing can launch you into the sky

  // off the road and boost pads
  grassSpeed: 0.5,       // share of top speed left on the grass (boosting ignores this)
  dirtSpeed: 0.84,       // and on dirt shortcuts
  sandSpeed: 0.55,       // deep sand off the desert roads
  snowSpeed: 0.6,
  pavementSpeed: 0.72,
  grassDrag: 30,         // how hard the grass slows you down to that
  padSpeed: 10,          // extra speed from a boost pad
  padTime: 0.9,

  // bumping into other cars
  bumpRadius: 0.85,
  bumpBounce: 0.5,       // higher = bouncier, the lighter car always moves more

  // walls
  wallRadius: 0.8,       // size of the car when touching walls
  wallBounce: 0.3,
  wallScrape: 0.35,      // share of speed lost in a full-on hit

  wheelX: 0.5,           // where the four ground rays are
  wheelZ: 0.6,
};

// What each kind of ground does: share of top speed left, and how rough it is (rough ground bumps the camera
// and stops bots drifting). Tracks report one of these names from raycastDown.
export const SURFACES = {
  road: { grip: 1, speed: () => 1, rough: 0 },
  grass: { grip: 0.8, speed: () => TUNING.grassSpeed, rough: 1 },
  dirt: { grip: 0.88, speed: () => TUNING.dirtSpeed, rough: 0 },
  sand: { grip: 0.74, speed: () => TUNING.sandSpeed, rough: 1 },
  snow: { grip: 0.65, speed: () => TUNING.snowSpeed, rough: 1 },
  pavement: { grip: 0.93, speed: () => TUNING.pavementSpeed, rough: 0.4 }, // city footpaths: slower than the road, faster than grass
  stairs: { grip: 0.92, speed: () => 1, rough: 0.6 },                         // bumpy but not slow
};

const UP = new THREE.Vector3(0, 1, 0);
const SPINNING = { throttle: 0, brake: 0, steer: 0, drift: false };
const CORNERS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const RAY_UP = 0.8;

export const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const { clamp, lerp } = THREE.MathUtils;
const approach = (from, to, step) => from + clamp(to - from, -step, step);

// The arcade controller. It knows nothing about models or the screen, so bots can use it too.
// heading 0 looks down +Z; positive steering turns left.
export class Car {
  constructor(stats = {}) {
    this.stats = { topSpeed: 1, acceleration: 1, grip: 1, drift: 1, weight: 1, ...stats };
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.quaternion = new THREE.Quaternion();
    this.previousPosition = new THREE.Vector3();
    this.previousQuaternion = new THREE.Quaternion();
    this.normal = new THREE.Vector3(0, 1, 0);
    this.pace = 1;    // bots go a little slower or faster with this
    this.events = []; // { type: 'land' | 'hit' | 'boost' | 'hop', power }, emptied by whoever draws the car
    this.placeAt(this.position, 0);
  }

  placeAt(position, heading) {
    this.position.copy(position);
    this.velocity.set(0, 0, 0);
    this.up.copy(UP);
    this.heading = heading;
    this.steer = 0;
    this.yawRate = 0;
    this.longLoad = 0;
    this.sideLoad = 0;
    this.tyreSlip = 0;
    this.surfaceGrip = 1;
    this.wheelTravel = [0, 0, 0, 0];
    this.forwardSpeed = 0;
    this.gripLeft = 0;
    this.powerPedal = 0;
    this.gear = 1;
    this.rpm = 0.22;
    this.shiftLeft = 0;
    this.slip = 0;          // angle between where the car points and where it travels
    this.grounded = true;
    this.rough = 0;         // 0 on the road, 1 with all wheels on grass
    this.surfaceSpeed = 1;
    this.surface = 'road';  // what most wheels stand on, for dust and sounds
    this.surfaces ??= {};
    this.hopTime = 0;
    this.driftHeld = false;
    this.wantsDrift = false;
    this.drifting = 0;      // 0, or the side: 1 left, -1 right
    this.slide = 0;         // the slide angle being held during a drift
    this.charge = 0;
    this.keepTime = 0;
    this.boostLeft = 0;
    this.boostExtra = 0;
    this.airTime = 0;
    this.trick = 0;         // tricks done in this jump
    this.trickLeft = 0;     // seconds until the running trick is finished
    this.spinLeft = 0;
    this.hazardCooldown = 0;
    this.padCooldown = 0;
    this.draft = 0;
    this.carryLeft = 0;
    this.updateQuaternion();
    this.previousPosition.copy(this.position);
    this.previousQuaternion.copy(this.quaternion);
  }

  get speed() { return Math.hypot(this.velocity.x, this.velocity.z); }
  get topSpeed() { return TUNING.topSpeed * this.stats.topSpeed * this.pace; }
  get tier() { return TUNING.boostCharge.filter((t) => this.charge >= t).length; } // 0 to 3

  // after falling off: hang under a rescue balloon for a moment, lowered onto the road
  carry(seconds, lift) {
    this.carryLeft = this.carryTime = seconds;
    this.carryLift = lift;
    this.carryBase = this.position.y;
  }

  // input: { throttle 0..1, brake 0..1, steer -1..1, drift true/false }
  step(input, dt, world) {
    const T = TUNING;
    this.previousPosition.copy(this.position);
    this.previousQuaternion.copy(this.quaternion);
    if (this.carryLeft > 0) {
      this.carryLeft = Math.max(0, this.carryLeft - dt);
      this.velocity.set(0, 0, 0);
      this.position.y = this.carryBase + this.carryLift * (this.carryLeft / this.carryTime) ** 1.5;
      return;
    }

    this.hazardCooldown = Math.max(0, this.hazardCooldown - dt);
    this.padCooldown = Math.max(0, this.padCooldown - dt);
    if (this.spinLeft > 0) {
      this.spinLeft = Math.max(0, this.spinLeft - dt);
      input = SPINNING;
      this.heading = wrapAngle(this.heading + (this.spinDirection ?? 1) * dt * 13 * Math.max(0, this.spinLeft / T.spinTime));
    }
    const turningIn = Math.abs(input.steer) > Math.abs(this.steer) || input.steer * this.steer < 0;
    this.steer = damp(this.steer, input.steer, turningIn ? T.steerIn : T.steerOut, dt);

    const oldVx = this.velocity.x, oldVz = this.velocity.z;
    this.powerPedal = damp(this.powerPedal, input.throttle, input.throttle > this.powerPedal ? 20 : 14, dt);
    this.touchGround(dt, world);
    this.touchPads(world);
    world.affect?.(this, dt); // track gimmicks: sand pits pulling, side panels pushing...
    if (this.spinLeft > 0) input = SPINNING;
    this.updateDriftState(input, dt, world);
    this.updateEngine(input, dt);
    this.turn(dt);
    this.drive(input, dt);

    this.position.addScaledVector(this.velocity, dt);
    this.hitWalls(world);
    // Actual acceleration (not just steering input) drives the body, tyre noise and camera.
    const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    const ax = (this.velocity.x - oldVx) / dt, az = (this.velocity.z - oldVz) / dt;
    this.longLoad = damp(this.longLoad, this.grounded ? clamp((ax * sin + az * cos) / 25, -1.5, 1.5) : 0, 11, dt);
    this.sideLoad = damp(this.sideLoad, this.grounded ? clamp((ax * cos - az * sin) / 25, -1.5, 1.5) : 0, 11, dt);

    this.up.lerp(this.grounded ? this.normal : UP, 1 - Math.exp(-(this.grounded ? T.alignSpeed : 1.5) * dt)).normalize();
    this.updateQuaternion();
  }

  // Four rays, one per wheel. A spring holds the car on whatever they find.
  touchGround(dt, world) {
    const T = TUNING;
    const { position: p, velocity: v } = this;
    const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    const reach = RAY_UP + (this.grounded ? T.groundReach : Math.max(0.05, -v.y * dt + 0.05));
    let hits = 0, height = 0, rough = 0, speed = 0, grip = 0;
    const counts = this.surfaces;
    for (const key in counts) counts[key] = 0;
    this.hopTime -= dt;
    this.normal.set(0, 0, 0);
    if (this.hopTime <= 0) {
      for (const [i, [cx, cz]] of CORNERS.entries()) {
        const x = cx * T.wheelX * cos + cz * T.wheelZ * sin;
        const z = -cx * T.wheelX * sin + cz * T.wheelZ * cos;
        const hit = world.raycastDown(p.x + x, p.y + RAY_UP, p.z + z, reach);
        this.wheelTravel[i] = damp(this.wheelTravel[i], hit ? clamp(hit.y - p.y + (hit.normal.x * x + hit.normal.z * z) / hit.normal.y, -0.14, 0.14) : -0.1, hit && !this.grounded ? 1000 : 16, dt); // drooping wheels meet the road at once
        if (!hit) continue;
        hits++;
        const kind = SURFACES[hit.surface] ?? SURFACES.road;
        rough += kind.rough;
        speed += kind.speed();
        grip += kind.grip;
        counts[hit.surface] = (counts[hit.surface] ?? 0) + 1;
        this.normal.add(hit.normal);
        height += hit.y + (hit.normal.x * x + hit.normal.z * z) / hit.normal.y; // ground height under the middle
      }
    }
    const wasGrounded = this.grounded;
    this.grounded = hits > 0;
    if (!this.grounded) {
      this.airTime += dt;
      for (let i = 0; i < 4; i++) this.wheelTravel[i] = damp(this.wheelTravel[i], -0.09, 10, dt);
      v.y = Math.min(v.y - T.gravity * dt, T.maxRise);
      return;
    }
    this.airTime = 0;
    if (this.trick) {
      this.trick = 0;
      this.boost(T.trickSpeed, T.trickTime);
      this.events.push({ type: 'trickland', power: T.trickSpeed });
    }
    this.rough = rough / hits;
    this.surfaceSpeed = speed / hits;
    this.surfaceGrip = grip / hits;
    this.surface = Object.keys(counts).reduce((a, b) => (counts[a] >= counts[b] ? a : b));
    this.normal.normalize();
    const gap = height / hits - p.y;
    const slopeRise = -(this.normal.x * v.x + this.normal.z * v.z) / this.normal.y;
    if (!wasGrounded) {
      const impact = slopeRise - v.y;
      if (impact > 2.5) this.events.push({ type: 'land', power: impact });
      v.y = slopeRise; // land flat, the squash does the rest
    }
    // the spring may push up hard but only pull down gently, so crests and ramps let you fly
    const pull = gap * T.springStrength - (v.y - slopeRise) * T.springDamping;
    v.y = Math.min(v.y + Math.max(pull, -T.gravity * 1.5) * dt, T.maxRise);
    if (gap > 0.2) p.y += gap - 0.2; // never sink far into the ground
  }

  touchPads(world) {
    if (!this.grounded || this.spinLeft > 0 || this.padCooldown > 0 || this.boostLeft > TUNING.padTime * 0.7) return;
    for (const { x, y, z, sin, cos } of world.pads) {
      const dx = this.position.x - x, dz = this.position.z - z;
      if (Math.abs(dx * cos - dz * sin) < 1.9 && Math.abs(dx * sin + dz * cos) < 1.7 && Math.abs(this.position.y - y) < 1) {
        this.boost(TUNING.padSpeed, TUNING.padTime);
        this.padCooldown = TUNING.padTime;
        break;
      }
    }
  }

  // Seconds until touchdown when nothing changes: tricks are timed to finish just before it.
  airLeft(world) {
    let { x, y, z } = this.position, { x: vx, y: vy, z: vz } = this.velocity;
    const h = 0.05;
    for (let t = h; t < 3; t += h) {
      const before = y;
      vy -= TUNING.gravity * h;
      x += vx * h; y += vy * h; z += vz * h;
      if (vy < 0 && world.raycastDown(x, before + RAY_UP, z, before - y + RAY_UP)) return t;
    }
    return 3;
  }

  updateDriftState(input, dt, world) {
    const T = TUNING;
    const pressed = input.drift && !this.driftHeld;
    this.driftHeld = input.drift;
    this.keepTime -= dt;
    this.gripLeft = Math.max(0, this.gripLeft - dt);
    this.trickLeft = this.grounded ? 0 : Math.max(0, this.trickLeft - dt);
    if (pressed && !this.grounded && this.airTime > T.trickEarly && !this.trickLeft && this.hopTime <= 0) {
      const air = this.airLeft(world);
      if (this.trick ? air > 0.35 : this.airTime + air > T.trickAir) { // a long jump has room for more than one; the landing boost stays the same
        this.trick++;
        this.trickLeft = trickTime(air);
        this.events.push({ type: 'trick', power: 1, air, steer: input.steer });
      }
    }
    if (pressed && this.grounded) {
      this.wantsDrift = true;
      this.velocity.y += T.hop;
      this.events.push({ type: 'hop', power: T.hop });
      this.hopTime = 0.09;
      this.grounded = false;
    }
    if (!input.drift) this.wantsDrift = false;

    if (!this.drifting && this.wantsDrift && Math.abs(input.steer) > 0.3 && this.speed > T.driftMinSpeed
        && Math.abs(this.slip) < 1.5) {
      this.drifting = Math.sign(input.steer);
      this.slide = this.slip;
      this.events.push({ type: 'driftentry', power: this.speed });
      this.charge = 0;
    }
    if (!this.drifting) return;
    if (!input.drift) this.endDrift(true);
    else if (this.speed < T.driftMinSpeed * 0.6) this.endDrift(false);
    else if (this.grounded) this.charge += dt * this.stats.drift * lerp(T.driftChargeOut, T.driftChargeIn, this.driftTightness);
  }

  // 0 = steering out of the drift, 1 = steering into it
  get driftTightness() { return clamp((this.steer * this.drifting + 1) / 2, 0, 1); }

  endDrift(withBoost) {
    const tier = this.tier;
    this.drifting = 0;
    this.wantsDrift = false;
    this.charge = 0;
    this.keepTime = TUNING.driftExit;
    this.gripLeft = TUNING.gripRecovery;
    if (withBoost && tier) {
      this.boost(TUNING.boostSpeed[tier - 1], TUNING.boostTime[tier - 1]);
      this.events.push({ type: 'driftboost', tier, power: TUNING.boostSpeed[tier - 1] });
    }
  }

  // Lightweight automatic transmission: speed-based gears with hysteresis, a brief torque dip
  // and revs that respond to throttle, wheel slip and shifts instead of monotonically following speed.
  updateEngine(input, dt) {
    const pace = this.speed / this.topSpeed;
    const limits = [0.30, 0.56, 0.81, 1.15];
    this.shiftLeft = Math.max(0, this.shiftLeft - dt);
    if (this.grounded && !this.shiftLeft) {
      const before = this.gear;
      if (this.gear < 4 && pace > limits[this.gear - 1]) this.gear++;
      else if (this.gear > 1 && pace < limits[this.gear - 2] - 0.09) this.gear--;
      if (before !== this.gear) {
        this.shiftLeft = 0.13;
        if (this.speed > 5) this.events.push({ type: 'shift', power: this.gear });
      }
    }
    const lower = this.gear === 1 ? 0 : limits[this.gear - 2] - 0.14;
    const rev = clamp((pace - lower) / (limits[this.gear - 1] - lower), 0, 1);
    const target = clamp(0.22 + rev * 0.67 + input.throttle * 0.14 + (this.drifting ? 0.10 : 0) + (!this.grounded ? input.throttle * 0.20 : 0), 0.18, 1.15);
    this.rpm = damp(this.rpm, target, this.shiftLeft ? 22 : 12, dt);
  }

  // Separate contact resolution from damage so overlapping hazards cannot stun-lock a kart.
  hitHazard(dx, dz, radius, slow, spin = false) {
    const d = Math.hypot(dx, dz);
    if (d > radius) return;
    const nx = d > 1e-5 ? dx / d : -Math.sin(this.heading);
    const nz = d > 1e-5 ? dz / d : -Math.cos(this.heading);
    this.position.x += nx * (radius - d + 0.01);
    this.position.z += nz * (radius - d + 0.01);
    if (this.hazardCooldown > 0) return;
    const impact = Math.max(0, -(this.velocity.x * nx + this.velocity.z * nz));
    if (this.speed < 3) return;
    this.hazardCooldown = 1.1;
    this.velocity.x *= 1 - slow;
    this.velocity.z *= 1 - slow;
    if (spin && impact > 2) this.spinOut(Math.sign(Math.sin(this.heading) * nz - Math.cos(this.heading) * nx) || 1);
    this.events.push({ type: 'hit', power: Math.max(4, impact) });
  }

  spinOut(direction = 1) {
    if (this.drifting) this.endDrift(false);
    this.spinLeft = TUNING.spinTime;
    this.spinDirection = direction;
    this.wantsDrift = false;
    this.keepTime = 0;
    this.gripLeft = 0;
    this.yawRate = 0;
    this.draft = 0;
    this.boostLeft = 0;
    this.events.push({ type: 'spin', power: 1 });
  }

  boost(extraSpeed, seconds) {
    this.boostExtra = this.boostLeft > 0 ? Math.max(this.boostExtra, extraSpeed) : extraSpeed;
    this.boostLeft = Math.max(this.boostLeft, seconds);
    this.events.push({ type: 'boost', power: extraSpeed });
  }

  turn(dt) {
    const T = TUNING;
    const { velocity: v } = this;
    const travel = Math.atan2(v.x, v.z);
    if (this.drifting) {
      // the body hangs at an angle to the direction of travel, steering only changes that angle
      const target = this.drifting * lerp(T.driftAngleMin, T.driftAngleMax, this.driftTightness);
      this.slide = damp(this.slide, target, T.driftSnap, dt);
      const targetHeading = travel + this.slide;
      this.yawRate = clamp(wrapAngle(targetHeading - this.heading) / dt, -9, 9);
      this.heading += this.yawRate * dt;
    } else {
      const forward = v.x * Math.sin(this.heading) + v.z * Math.cos(this.heading);
      const rate = lerp(T.steerSlow, T.steerFast, clamp(Math.abs(forward) / this.topSpeed, 0, 1));
      const bite = clamp(forward / T.steerFullAt, -1, 1);
      const agility = clamp(1 / Math.sqrt(this.stats.weight), 0.89, 1.12);
      const desired = this.steer * (this.grounded ? rate * bite * agility * lerp(0.7, 1, this.surfaceGrip) : T.airSteer * bite);
      this.yawRate = damp(this.yawRate, desired, Math.abs(desired) < Math.abs(this.yawRate) ? T.yawRelease : T.yawResponse, dt);
      this.heading += this.yawRate * dt;
    }
    if (!this.grounded && this.spinLeft <= 0 && this.speed > 3 && !this.drifting) {
      const steer = this.steer * T.airSteer * dt * 0.65;
      const x = v.x, z = v.z;
      v.x = x * Math.cos(steer) + z * Math.sin(steer);
      v.z = z * Math.cos(steer) - x * Math.sin(steer);
    }
    this.heading = wrapAngle(this.heading);
  }

  // Split the velocity into forward and sideways: pedals work on forward, grip eats sideways.
  drive(input, dt) {
    const T = TUNING;
    const { velocity: v, stats } = this;
    const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    let forward = v.x * sin + v.z * cos;
    let sideways = v.x * cos - v.z * sin;

    const top = this.topSpeed * (this.grounded ? this.surfaceSpeed : 1);
    const speed = Math.hypot(forward, sideways);
    this.boostLeft = Math.max(0, this.boostLeft - dt);
    if (this.boostLeft > 0) {
      // the boost tops up the whole speed, not just the forward part: drifting sideways through the air must not add to it
      const most = Math.sqrt(Math.max(0, (this.topSpeed + this.boostExtra) ** 2 - sideways * sideways));
      if (this.grounded) forward = approach(forward, Math.max(forward, most), T.boostAcceleration * dt);
    } else if (this.grounded) {
      if (input.brake > 0) {
        if (forward > 0.3) forward = Math.max(0, forward - T.brake * input.brake * dt);
        else forward = Math.max(forward - T.reverseAcceleration * input.brake * dt, Math.min(forward, -T.reverseSpeed));
      } else if (input.throttle > 0 && forward < 0) {
        forward = Math.min(0.1, forward + T.brake * input.throttle * dt);
      } else if (input.throttle > 0 && speed < top) {
        const push = T.acceleration * stats.acceleration * (1 - (speed / top) ** T.accelerationCurve);
        forward += push * this.powerPedal * (this.shiftLeft > 0 ? 0.72 : 1) * dt;
      } else if (input.throttle === 0) {
        forward = approach(forward, 0, T.coast * dt);
      }
      if (speed > top) forward = Math.max(forward - lerp(T.overspeedDrag, T.grassDrag, this.rough) * dt, Math.min(forward, top));
    }

    let grip = T.airGrip;
    if (this.grounded) {
      grip = this.spinLeft > 0 ? 0.8 : this.drifting
        ? T.driftGrip * lerp(T.driftWide, T.driftTight, this.driftTightness)
        : T.grip * stats.grip;
    }
    if (this.grounded) {
      grip *= this.surfaceGrip;
      if (!this.drifting && this.gripLeft > 0 && this.spinLeft <= 0) {
        grip = lerp(grip, Math.min(grip, T.driftGrip * 2.2), this.gripLeft / T.gripRecovery);
      }
    }
    const before = Math.hypot(forward, sideways);
    sideways *= Math.exp(-grip * dt);
    if (this.grounded && forward > 0 && (this.drifting || this.keepTime > 0)) {
      forward += (before - Math.hypot(forward, sideways)) * T.driftSpeedKeep;
    }

    v.x = sin * forward + cos * sideways;
    v.z = cos * forward - sin * sideways;
    this.slip = this.speed > 2 && forward > 0 ? wrapAngle(this.heading - Math.atan2(v.x, v.z)) : 0;
    this.forwardSpeed = forward;
    this.tyreSlip = damp(this.tyreSlip, this.grounded && this.speed > 3 ? clamp(Math.abs(sideways) / 9 + input.brake * Math.min(0.45, this.speed / 50), 0, 1) : 0, 14, dt);
  }

  hitWalls(world) {
    const T = TUNING;
    const { velocity: v } = this;
    const n = world.pushOut(this.position, T.wallRadius);
    if (!n) return;
    const into = -(v.x * n.x + v.z * n.z);
    if (into <= 0) return;
    v.x += n.x * into * (1 + T.wallBounce);
    v.z += n.z * into * (1 + T.wallBounce);
    const hardness = clamp(into / this.topSpeed, 0, 1);
    v.x *= 1 - T.wallScrape * hardness;
    v.z *= 1 - T.wallScrape * hardness;
    if (into > 1.5) this.events.push({ type: 'hit', power: into });
    if (this.drifting && into > 6) this.endDrift(false);
    // glancing hits turn the nose along the wall, so you slide on instead of sticking
    if (!this.drifting && this.speed > 3 && hardness < 0.6 && this.forwardSpeed > 0) {
      this.heading += wrapAngle(Math.atan2(v.x, v.z) - this.heading) * 0.2;
    }
  }

  updateQuaternion() {
    this.quaternion.setFromUnitVectors(UP, this.up).multiply(yaw.setFromAxisAngle(UP, this.heading));
  }
}
const yaw = new THREE.Quaternion();

// Two cars touching: push them apart and swap some speed, the lighter one moves most.
export function bump(a, b) {
  if (a.carryLeft > 0 || b.carryLeft > 0) return;
  const T = TUNING;
  let dx = b.position.x - a.position.x, dz = b.position.z - a.position.z;
  const distance = Math.hypot(dx, dz), overlap = T.bumpRadius * 2 - distance;
  if (overlap <= 0 || Math.abs(a.position.y - b.position.y) > 1.4) return;
  if (distance < 1e-4) { dx = 1; dz = 0; } else { dx /= distance; dz /= distance; }
  const total = a.stats.weight + b.stats.weight, moveA = b.stats.weight / total, moveB = a.stats.weight / total;
  a.position.x -= dx * overlap * moveA;
  a.position.z -= dz * overlap * moveA;
  b.position.x += dx * overlap * moveB;
  b.position.z += dz * overlap * moveB;
  const closing = (a.velocity.x - b.velocity.x) * dx + (a.velocity.z - b.velocity.z) * dz;
  if (closing <= 0) return;
  const push = closing * (1 + T.bumpBounce);
  a.velocity.x -= dx * push * moveA;
  a.velocity.z -= dz * push * moveA;
  b.velocity.x += dx * push * moveB;
  b.velocity.z += dz * push * moveB;
  if (closing > 2) for (const car of [a, b]) car.events.push({ type: 'bump', power: closing });
}

// How long a trick takes with this much air left: always over before the wheels touch down.
const trickTime = (air) => clamp(air - 0.04, 0.28, 0.78);

// Every trick: turn(p, side) is how the whole kart moves (x, y, z angles; p goes 0..1 with a small wind-up below 0),
// body(w, side, u) what the driver does meanwhile (w fades in and out, see DriverPose.update for the names).
const TAU = Math.PI * 2, swing = (p) => Math.sin(p * Math.PI);
export const TRICKS = {
  barrel: { air: 0.42, turn: (p, side) => [0, 0, -side * TAU * p], // tucked in tight
    body: (w, side) => ({ pitch: 0.5 * w, lift: -0.02 * w, headYaw: side * 0.5 * w, headPitch: 0.15 * w, knee: side * w }) },
  backflip: { air: 0.48, turn: (p) => [-TAU * p, 0, 0], // thrown back, feet up, one paw in the air
    body: (w, side) => ({ pitch: -0.5 * w, headPitch: -0.75 * w, kick: w, lift: 0.05 * w, hands: { [side > 0 ? 'L' : 'R']: [w, 'up'] } }) },
  spin: { air: 0.36, turn: (p, side) => [0.16 * swing(p), side * TAU * p, side * 0.3 * swing(p)], // arms out like a plane
    body: (w, side) => ({ pitch: -0.12 * w, roll: -side * 0.25 * w, lift: 0.09 * w, headPitch: 0, hands: { L: [w, 'wide'], R: [w, 'wide'] } }) },
  corkscrew: { air: 0.55, turn: (p, side) => [-0.45 * swing(p), side * 0.6 * Math.sin(TAU * p), -side * TAU * p], // standing, one arm out
    body: (w, side) => ({ pitch: 0.2 * w, roll: -side * 0.3 * w, lift: 0.14 * w, headYaw: side * 0.6 * w, hands: { [side > 0 ? 'L' : 'R']: [w, 'wide'] } }) },
  tailwhip: { air: 0, turn: (p, side) => [0.1 * swing(p), side * 1.15 * swing(p), side * 0.5 * swing(p)], // kart kicked out sideways, paw reaching for the road
    body: (w, side) => ({ roll: -side * 0.55 * w, slide: side * 0.06 * w, lift: 0.08 * w, headRoll: -side * 0.15 * w, headYaw: -side * 0.7 * w, knee: side * w, hands: { [side > 0 ? 'L' : 'R']: [w, 'down'] } }) },
  showoff: { air: 0, turn: (p, side) => [-0.42 * swing(p), 0, side * 0.12 * swing(p)], // standing up, both fists in the air
    body: (w) => ({ pitch: -0.22 * w, headPitch: -0.4 * w, lift: 0.17 * w, shift: 0.04 * w, hands: { L: [w, 'up'], R: [w, 'up'] } }) },
};

// Steering picks a barrel roll that way; otherwise the show changes every time, as big as the jump has room for.
export function pickTrick({ air = 0.6, steer = 0 } = {}, last) {
  const fits = Object.keys(TRICKS).filter((name) => name !== last && TRICKS[name].air <= air);
  if (Math.abs(steer) > 0.4 && fits.includes('barrel')) return 'barrel';
  const big = fits.filter((name) => TRICKS[name].air > 0 && name !== 'barrel');
  const from = big.length ? big : fits;
  return from[Math.floor(Math.random() * from.length)];
}

const smooth = THREE.MathUtils.smoothstep;
const WHEEL_TILT = new THREE.Vector3(0, Math.cos(THREE.MathUtils.degToRad(48)), Math.sin(THREE.MathUtils.degToRad(48)));

// Draws a Car: places the model, spins and steers the wheels, leans, bobs and squashes.
export class CarView {
  constructor(vehicle, driver, { floppy = 1 } = {}) {
    this.root = new THREE.Group();
    this.chassis = new THREE.Group(); // everything except the wheels
    this.rig = new THREE.Group();     // the whole kart: tricks and leaning on two wheels happen here, the root stays on the physics
    this.root.add(this.rig);
    this.rig.add(this.chassis);
    this.wheels = [];
    const parts = [];
    vehicle.traverse((o) => { if (o.name && o !== vehicle) parts.push(o); });
    for (const part of parts) {
      if (part.name.startsWith('wheel_')) {
        part.rotation.order = 'YXZ';
        this.wheels.push({ part, front: part.name[6] === 'F', radius: Math.max(0.1, part.position.y), baseY: part.position.y, travel: 0, corner: (part.position.z >= 0 ? 0 : 2) + (part.position.x >= 0 ? 0 : 1) });
        this.rig.add(part);
      } else if (part.name === 'steering_wheel') {
        this.steeringWheel = part;
        this.chassis.add(part);
      } else if (part.name === 'body') {
        this.chassis.add(part);
      }
    }
    if (!this.chassis.children.length) this.chassis.add(vehicle); // missing-model placeholder
    this.driver = new THREE.Group();
    this.driver.position.copy(vehicle.getObjectByName('seat')?.position ?? new THREE.Vector3(0, 0.6, 0));
    this.driverSeat = this.driver.position.clone();
    this.driver.add(driver);
    this.chassis.add(this.driver);
    this.pose = new DriverPose(driver, this.steeringWheel, this.driverSeat);
    this.ragdoll = new Ragdoll(floppy);
    this.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const box = new THREE.Box3();
    for (const part of [...this.wheels.map((w) => w.part), ...this.chassis.children]) if (part !== this.driver) box.expandByObject(part);
    if (box.isEmpty()) box.set(new THREE.Vector3(-0.6, 0, -1), new THREE.Vector3(0.6, 0.7, 1));
    this.corners = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [0, box.max.y]) for (const z of [box.min.z, box.max.z]) this.corners.push(new THREE.Vector3(x, y, z));
    this.middle = new THREE.Vector3(0, box.max.y * 0.62, 0); // what a trick turns around
    this.shade = groundShade(box);
    if (this.shade) this.root.add(this.shade);
    this.squash = 0;
    this.squashSpeed = 0;
    this.lean = 0;
    this.pitch = 0;
    this.heave = 0;
    this.bodyRoll = 0;
    this.driverPitch = 0;
    this.driverRoll = 0;
    this.driverYaw = 0;
    this.handTurn = 0;
    this.wheelTurn = 0;
    this.recoil = 0;
    this.recoilSpeed = 0;
    this.time = 0;
    this.move = null;   // the running trick: { name, side, time, length }
    this.drift = 0;     // -1..1, eased in and out of a drift
    this.tight = 0.5;
    this.fling = 0;     // the body being thrown sideways when a drift starts or ends
    this.flingSpeed = 0;
    this.tilt = 0;
    this.air = 0;
    this.fall = 0;
    this.nose = 0;
    this.push = 0;      // pressed back into the seat by a boost
    this.headYaw = 0;
    this.cheerLeft = 0;
    this.flinchLeft = 0;
  }

  trick(event = {}) {
    const name = this.lastTrick = pickTrick(event, this.lastTrick);
    this.move = { name, side: Math.sign(event.steer) || (Math.random() < 0.5 ? 1 : -1), time: 0, length: trickTime(event.air ?? 0.6) };
    this.squashSpeed = 0.7;
  }
  cheer() { this.cheerLeft = 0.6; }
  flinch() { this.flinchLeft = 0.4; }

  land(power) { this.ragdoll.knock(power * 0.6); this.squashSpeed = -Math.min(power * 0.12, 1.8); }
  kick(power) { this.squashSpeed = Math.min(0.35 + power * 0.04, 0.9); } // a boost starting stretches the kart
  hop() { this.squashSpeed = 0.5; }
  impact(power) { this.recoilSpeed = Math.min(4, power * 0.22); this.ragdoll.knock(power); }
  driftEntry() { this.squashSpeed = -0.3; }

  // a little striped hot air balloon that holds the kart while it's carried back after a fall
  makeBalloon() {
    const group = new THREE.Group(), paint = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
    const stripes = ['#e5959e', '#f7efdf', '#7fb2cc', '#e8bd66'];
    for (let k = 0; k < 8; k++) { // the envelope in eight coloured slices
      const slice = new THREE.Mesh(new THREE.SphereGeometry(1.7, 8, 6, k / 8 * Math.PI * 2, Math.PI / 4), paint(stripes[k % 4]));
      slice.scale.y = 1.2;
      slice.position.y = 4.6;
      group.add(slice);
    }
    const ropes = paint('#7d6455');
    for (const [x, z] of [[0.9, 0.9], [-0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]]) {
      const rope = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.4, 0.06), ropes);
      rope.position.set(x * 0.7, 2.0, z * 0.7);
      rope.rotation.set(z * 0.18, 0, -x * 0.18);
      group.add(rope);
    }
    group.visible = false;
    this.root.add(group);
    return group;
  }

  // alpha blends between the last two physics steps so it is smooth at any refresh rate
  update(car, alpha, dt) {
    this.time += dt;
    if (car.carryLeft > 0 || this.balloon?.visible) {
      this.balloon ??= this.makeBalloon();
      this.balloon.visible = car.carryLeft > 0;
      this.balloon.rotation.y = this.time * 0.8;
      this.balloon.position.y = Math.sin(this.time * 3) * 0.08;
    }
    this.root.position.lerpVectors(car.previousPosition, car.position, alpha);
    this.root.quaternion.slerpQuaternions(car.previousQuaternion, car.quaternion, alpha);

    // Keep the display springs stable even when a frame takes 100 ms.
    const steps = Math.max(1, Math.ceil(dt * 120)), slice = dt / steps;
    for (let n = 0; n < steps; n++) {
      this.squashSpeed += (-this.squash * 320 - this.squashSpeed * 16) * slice;
      this.squash += this.squashSpeed * slice;
      this.recoilSpeed += (-this.recoil * 180 - this.recoilSpeed * 16) * slice;
      this.recoil += this.recoilSpeed * slice;
      this.flingSpeed += (-this.fling * 110 - this.flingSpeed * 13) * slice;
      this.fling += this.flingSpeed * slice;
    }
    // The chassis is rigid; suspension travel, not scaling the entire model,
    // absorbs bumps. A planted seat keeps the driver's paws close to the wheel.
    const effort = clamp(car.speed / 12, 0, 1);
    const travel = car.wheelTravel ?? [0, 0, 0, 0];
    const grounded = car.grounded !== false;
    const mean = (travel[0] + travel[1] + travel[2] + travel[3]) * 0.25;
    this.heave = damp(this.heave, grounded ? clamp(mean * 0.38 + this.squash, -0.075, 0.045) : 0, 15, dt);
    this.chassis.position.y = this.heave;
    // How hard are we cornering? Speed, steering and the slide angle all count.
    const pace = clamp(car.speed / 30, 0, 1), side = Math.sign(car.drifting);
    if (side !== (this.wasDrifting ?? 0)) { // weight is thrown the wrong way first, then the driver catches it
      this.flingSpeed -= (side || -this.wasDrifting) * 3.2 * effort;
      this.wasDrifting = side;
    }
    this.drift = damp(this.drift, side, side ? 7 : 5.5, dt);
    if (side) this.tight = damp(this.tight, clamp((car.steer * side + 1) / 2, 0, 1), 8, dt);
    const sliding = Math.abs(this.drift), angle = clamp(Math.abs(car.slip || 0.45) / 0.78, 0, 1);
    const hard = smooth(Math.abs(car.steer), 0.5, 1) * pace;
    const steering = car.steer * effort * (1 - sliding);
    this.lean = damp(this.lean, clamp(car.steer * Math.max(0.18, effort) + car.drifting * 0.6 * effort, -1.4, 1.4), 6.5, dt);

    // The kart rolls out of the corner and, when it really bites, lifts its inside wheels.
    const roll = clamp((car.sideLoad ?? 0) * 0.13 + (travel[0] + travel[2] - travel[1] - travel[3]) * 0.18, -0.19, 0.19);
    this.bodyRoll = damp(this.bodyRoll, grounded ? roll : 0, 12, dt);
    this.chassis.rotation.z = this.bodyRoll;
    this.pitch = damp(this.pitch, clamp((car.longLoad ?? 0) * -0.07 + (travel[2] + travel[3] - travel[0] - travel[1]) * 0.18, -0.12, 0.12), 12, dt);
    this.chassis.rotation.x = this.pitch + clamp(this.recoil, -0.09, 0.09);
    this.tilt = damp(this.tilt, grounded ? this.drift * effort * lerp(0.02, 0.15, this.tight * angle) + steering * hard * 0.05 : 0, 8, dt);

    // In the air the nose follows the jump: up on the way up, down towards the landing.
    const flying = !grounded && (car.airTime ?? 0) > 0.12;
    this.fall = damp(this.fall, flying ? clamp(car.velocity?.y ?? 0, -14, 14) : 0, flying ? 9 : 16, dt);
    this.air = damp(this.air, flying ? 1 : 0, flying ? 7 : 16, dt);
    this.nose = damp(this.nose, flying ? clamp(-this.fall * 0.016, -0.16, 0.13) : 0, flying ? 6 : 16, dt);
    this.push = damp(this.push, car.boostLeft > 0 && grounded ? 1 : 0, car.boostLeft > 0 ? 13 : 4, dt);

    this.cheerLeft = Math.max(0, this.cheerLeft - dt);
    this.flinchLeft = Math.max(0, this.flinchLeft - dt);
    const cheer = Math.sin(this.cheerLeft / 0.6 * Math.PI);
    const flinch = Math.sin(this.flinchLeft / 0.4 * Math.PI);
    this.driver.position.copy(this.driverSeat);

    this.wheelTurn = damp(this.wheelTurn, clamp(car.drifting ? car.steer * 0.35 - car.slip * 0.6 : car.steer * 0.42, -0.65, 0.65), 14, dt);
    this.handTurn = damp(this.handTurn, clamp(this.wheelTurn * 2.8, -1.38, 1.38), 11, dt);
    if (this.steeringWheel) this.steeringWheel.quaternion.setFromAxisAngle(WHEEL_TILT, this.handTurn);

    // Three ways through a corner: normal steering leans in a little; a tight corner digs the shoulder in; a drift hangs the
    // whole body off the inside of the kart, further the tighter it is, and swings back over the kart when steering out.
    const inside = steering * lerp(0.4, 0.74, hard) + this.drift * effort * (lerp(0.14, 1.02, this.tight) + angle * 0.16);
    const swung = damp(this.driverRoll, clamp(-inside - this.bodyRoll - this.tilt, -1.35, 1.35), 7.5, dt) - this.driverRoll;
    this.driverRoll += clamp(swung, -7 * dt, 7 * dt); // a body has weight: even a full change of direction is a swing, not a snap
    this.driverPitch = damp(this.driverPitch, clamp((car.longLoad ?? 0) * -0.13 + hard * 0.16 * (1 - sliding) + sliding * effort * 0.13 - this.push * 0.2
      + this.air * clamp(-this.fall * 0.022, -0.2, 0.26) - flinch * 0.3 - this.squash * 2.6, -0.42, 0.5), 11, dt);
    this.driverYaw = damp(this.driverYaw, clamp(steering * 0.26 + this.drift * effort * lerp(0.02, 0.3, this.tight), -0.4, 0.4), 7, dt);
    // eyes go where the kart is going: into the corner, or out over the front wheel in a slide
    this.headYaw = damp(this.headYaw, clamp(steering * 0.5 - (car.slip ?? 0) * sliding * 0.55, -0.6, 0.6), 8, dt);

    const idle = grounded ? 1 - effort : 0;
    const body = {
      roll: this.driverRoll + this.fling, pitch: this.driverPitch + Math.sin(this.time * 1.9) * 0.014 * idle, yaw: this.driverYaw,
      headRoll: this.driverRoll * 0.6 + this.fling * 1.5, headPitch: this.driverPitch * 0.35 + this.push * 0.05 - flinch * 0.2 - this.squash * 1.6,
      headYaw: this.headYaw + Math.sin(this.time * 0.55) * 0.13 * idle,
      slide: this.drift * effort * lerp(0, 0.17, this.tight) + steering * lerp(0.03, 0.07, hard),
      lift: this.air * 0.05 + clamp(this.squash * 0.7, -0.06, 0.03) + sliding * effort * this.tight * 0.05,
      shift: this.push * -0.02 + hard * 0.03, knee: this.drift * effort * lerp(0.25, 1, this.tight) + steering * hard * 0.45, kick: 0,
      hands: cheer > 0 && !this.move ? { R: [cheer, 'up'] } : {}, pace, fall: this.fall, time: this.time,
    };
    this.ragdoll.update(car, this.root.quaternion, dt);
    const twist = [0, 0, 0];
    let share = 1; // of the body that the physics may move: a trick needs it for itself
    if (this.move) {
      const { move } = this, { turn, body: act } = TRICKS[move.name];
      move.time += dt * (grounded ? 4 : 1); // touched down early: get it over with
      const u = Math.min(1, move.time / move.length);
      // a short wind-up the other way, then the whole move in one sweep that settles before the landing
      const p = u < 0.14 ? -0.03 * swing(u / 0.14) : smooth(u, 0.14, 1);
      turn(p, move.side).forEach((a, i) => { twist[i] = a; });
      const w = smooth(u, 0, 0.24) * (1 - smooth(u, 0.74, 1));
      for (const [key, value] of Object.entries(act(w, move.side))) body[key] = key === 'hands' ? value : value + (body[key] ?? 0) * (1 - w);
      share = 1 - w * 0.7;
      if (u === 1) this.move = null;
    }
    this.ragdoll.apply(body, share);
    this.pose.update(body, dt);

    // Everything turns around the middle of the kart and is then held up so nothing ever goes below the wheels.
    this.rig.quaternion.setFromEuler(spun.set(twist[0] + this.nose, twist[1], twist[2] + this.tilt));
    let low = this.pose.lowest(this.rig.quaternion, this.middle);
    for (const corner of this.corners) low = Math.min(low, point.subVectors(corner, this.middle).applyQuaternion(this.rig.quaternion).y + this.middle.y);
    this.rig.position.copy(this.middle).sub(point.copy(this.middle).applyQuaternion(this.rig.quaternion));
    this.rig.position.y += Math.max(0, -low);

    if (this.shade) { // fades as the kart leaves the ground
      this.air0 = grounded ? 0 : Math.min(1, (this.air0 ?? 0) + dt * 4);
      this.shade.visible = this.air0 < 0.5;
    }

    for (const wheel of this.wheels) {
      const { part, front, radius, baseY, corner } = wheel;
      const travel = car.wheelTravel?.[corner] ?? 0;
      wheel.travel = damp(wheel.travel, travel, travel > wheel.travel ? 60 : 18, dt); // pushed up fast, sinks back softly
      part.position.y = baseY + wheel.travel;
      part.rotation.x = (part.rotation.x + (car.forwardSpeed ?? 0) / radius * dt) % (Math.PI * 2);
      if (front) part.rotation.y = this.wheelTurn;
    }
  }
}
// a soft dark patch under the kart, so it sits on the road instead of floating over it
let shadeMaterial = null;
function groundShade(box) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  if (!shadeMaterial) {
    const canvas = document.createElement('canvas'), pen = canvas.getContext?.('2d');
    if (!pen?.createRadialGradient) return null;
    canvas.width = canvas.height = 64;
    const dark = pen.createRadialGradient(32, 32, 6, 32, 32, 32);
    dark.addColorStop(0, 'rgba(24,18,34,.62)');
    dark.addColorStop(0.55, 'rgba(24,18,34,.4)');
    dark.addColorStop(1, 'rgba(24,18,34,0)');
    pen.fillStyle = dark;
    pen.fillRect(0, 0, 64, 64);
    shadeMaterial = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  }
  const shade = new THREE.Mesh(new THREE.PlaneGeometry((box.max.x - box.min.x) * 1.25, (box.max.z - box.min.z) * 1.2).rotateX(-Math.PI / 2), shadeMaterial);
  shade.position.set((box.min.x + box.max.x) / 2, 0.03, (box.min.z + box.max.z) / 2);
  shade.renderOrder = 2;
  return shade;
}
const spun = new THREE.Euler(0, 0, 0, 'YXZ'), point = new THREE.Vector3();
