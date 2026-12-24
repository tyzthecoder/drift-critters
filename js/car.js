import { DriverPose } from './driver-pose.js?v=20270104-records';
import { Arcane } from './arcane.js?v=20270104-records';
import { Ragdoll } from './ragdoll.js?v=20270104-records';
import * as THREE from 'three';

// Every driving number lives here. Units are metres, seconds and radians.
// Vehicle and driver stats only multiply these. In the browser console you can change them live:
//   game.TUNING.driftGrip = 3
export const TUNING = {
  // engine
  topSpeed: 34,          // flat-out speed (34 = about 122 km/h on the speedometer)
  acceleration: 36,      // push when starting off: higher = punchier launch
  accelerationCurve: 2.6, // how the push fades near top speed: higher = stays strong for longer
  launch: 0.3,           // and this much more from a standstill, gone at half speed
  stride: 0.06,          // hitting your stride: clean driving at speed adds up to this share of top speed. Boosts don't add to it
  strideFrom: 0.88,      // it builds from this share of top speed...
  strideTime: 3.2,       // ...in so many seconds, longer for heavy karts. Corners taken without a drift hold it, a hit takes it away
  strideLoss: 1.2,       // seconds until it is gone off the road, off the gas or on the brake
  recover: 1.45,         // the engine pushes this much harder for a moment after a crash or a spin...
  recoverTime: 1.4,      // ...this many seconds
  glance: 0.5,           // hitting an animal or a bus: this share of the speed you'd lose throws you round it instead
  brake: 48,
  coast: 6.5,              // slowing down with no pedals pressed
  reverseSpeed: 9,
  reverseAcceleration: 20,
  overspeedDrag: 5,      // how fast boost speed bleeds away afterwards...
  overspeedEase: 0.75,   // ...plus this share of the extra speed a second, so it settles instead of stopping dead. Less for heavy karts: they carry it on

  // steering
  steerSlow: 3.3,        // turn rate at low speed
  steerFast: 1.85,       // turn rate at top speed: lower = calmer at speed
  steerFullAt: 5,        // below this speed steering fades out, so you can't spin on the spot
  steerIn: 10,           // keys: whole wheels a second turning in. Even steps, so a short tap is a small correction and a hold is all of it
  steerOut: 24,          // and how quickly it is straight again when you let go
  steerStick: 32,        // both of them for a controller's stick, which is already as smooth as your thumb
  yawResponse: 30,       // how quickly the kart follows the wheel: lower = heavier
  yawRelease: 46,        // and how quickly it stops turning

  // grip
  grip: 13,              // how fast sideways sliding is killed: lower = more like ice
  cornerKeep: 0.62,      // share of the speed lost to tyres scrubbing in an ordinary corner that you get back
  airGrip: 0.3,
  slideGrip: 80,         // the most the tyres can pull a slide straight, m/s a second: lower = longer, softer way out of a drift
  selfAlign: 3.2,        // the nose swings back to where you're going by itself in a big slide...
  alignFrom: 0.16,       // ...from this slide angle

  // drifting
  driftMinSpeed: 9,      // must be going this fast to start a drift
  driftGrip: 2.35,       // grip while drifting: higher = tighter drifts
  driftWide: 0.45,       // grip multiplier when steering out of the drift
  driftStat: 0.4,        // a good Drift stat adds this share of its lead to the next one: tighter slides when you ask for them
  driftTight: 1.2,       // grip multiplier when steering into it
  driftAngleMin: 0.44,   // slide angle steering out (0.44 = 25 degrees)
  driftAngleMax: 0.78,   // slide angle steering in (0.78 = 45 degrees)
  driftSwing: 13,        // how quickly the body swings to that angle: it has weight, so it gathers pace first instead of snapping
  driftSpeedKeep: 0.92,  // share of the speed lost to sliding that you get back
  driftExit: 0.45,       // seconds after a drift where speed is still kept while straightening up
  hop: 3.2,              // little jump when you press drift
  hopGrip: 1.6,          // the slide already bites during it, so the kart turns when you ask and not when you land
  driftChargeOut: 0.67,  // charge speed when steering out of the drift...
  driftChargeIn: 1.68,   // ...and when steering hard into it, so tight lines are rewarded

  // boost: one number per tier (blue, orange, purple)
  boostCharge: [0.7, 1.6, 2.8], // seconds of drifting needed
  boostSpeed: [7, 10, 14],       // extra speed on top of topSpeed
  boostTime: [0.7, 1.1, 1.8],   // seconds
  boostAcceleration: 60,
  boostBrake: 0.1,       // seconds of hard braking, gas off, that end a boost
  boostBrakeAir: 0.4,    // when you were already holding it as you landed: a backflip leans on the same button

  // tricks, starts and slipstream
  trickAir: 0.3,         // a jump must last this long (seconds) to count as a trick
  trickEarly: 0.05,      // but you can press drift for it this soon after take-off
  trickShort: 0.28,      // seconds a trick takes at least...
  trickLong: 0.42,       // ...and at most, so a big jump has room for the next one
  trickLink: 0.16,       // press again this close to the end of a trick and the next one follows on perfectly
  trickSpeed: 8,         // boost when you land one trick
  trickTime: 0.8,
  trickMore: 2.2,        // extra boost speed for each step of the combo multiplier above x1
  trickMost: 14,         // but never more than this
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
  airSteer: 1.15,        // turn rate in the air: enough to line up a landing
  landKeep: 0.45,        // seconds after a landing where speed isn't lost while the wheels straighten up
  launchKeep: 1,         // share of the ramp's own climb you take off with
  maxRise: 11.5,           // fastest upward speed, so nothing can launch you into the sky

  // off the road and boost pads
  // off the road: a slip costs little, but the longer you stay on it the deeper the wheels sink, so a straight line over
  // the grass is never faster than the road
  sinkFrom: 0.3,         // seconds off the road before that starts
  sinkFor: 1.1,          // and seconds until it is as bad as it gets: time to steer back. Try changes with tools/grass-lab.mjs
  sunk: { grass: 0.4, sand: 0.32, snow: 0.34, pavement: 0.36 }, // share of top speed left by then
  roughBoost: 0.15,      // share of a boost that is left out there
  grassSpeed: 0.5,       // share of top speed left on the grass
  dirtSpeed: 0.94,       // and on dirt routes: they are balanced by their shape, not by slow ground
  sandSpeed: 0.55,       // deep sand off the desert roads
  snowSpeed: 0.6,
  pavementSpeed: 0.72,
  grassDrag: 19,         // how hard the grass slows you down to that
  boostDrag: 48,         // the same with a boost burning: it must not carry you across a corner
  padSpeed: 10,          // extra speed from a boost pad
  padTime: 0.9,
  cutPadSpeed: 13,       // on shortcuts they are stronger: that is what makes a narrow, bendy one worth the risk
  cutPadTime: 1.2,

  // bumping into other cars
  bumpRadius: 0.7,
  bumpBounce: 0.5,       // higher = bouncier, the lighter car always moves more

  // walls
  wallRadius: 0.8,       // size of the car when touching walls
  wallBounce: 0.25,
  wallScrape: 0.24,      // share of speed lost in a full-on hit
  wallKnock: 6,          // speed into the wall that costs a drift one colour...
  wallCrash: 13,         // ...and that ends it: about a third of top speed, straight in
  wallAgain: 0.7,        // seconds before scraping along the same wall can cost another colour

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
const SMOOTH = new Set(['gamepad', 'touch', 'tilt']); // steering that comes in smoothly by itself, see steerStick
const SPINNING = { throttle: 0, brake: 0, steer: 0, drift: false };
const GEARS = [0.24, 0.44, 0.64, 0.84, 1.18]; // share of top speed where each gear ends
const CORNERS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const RAY_UP = 0.8;
const NO_COMBO = Object.freeze({ names: Object.freeze([]), links: 0, multiplier: 0 });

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
    this.ease = null; // Driving Assist, set every step by assist.js
    this.pace = 1;    // bots go a little slower or faster with this
    this.events = []; // { type: 'land' | 'hit' | 'boost' | 'hop', power }, emptied by whoever draws the car
    this.placeAt(this.position, 0);
  }

  placeAt(position, heading) {
    this.position.copy(position);
    this.velocity.set(0, 0, 0);
    this.warps = ((this.warps ?? 0) + 1) & 3; // friends online then put it there at once instead of sliding it across the map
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
    this.stride = 0;        // 0..1, see TUNING.stride
    this.slideRate = 0;
    this.powerPedal = 0;
    this.gear = 1;
    this.rpm = 0.22;
    this.shiftLeft = 0;
    this.slip = 0;          // angle between where the car points and where it travels
    this.grounded = true;
    this.rough = 0;         // 0 on the road, 1 with all wheels on grass
    this.surfaceSpeed = 1;
    this.offShare = 0;
    this.surface = 'road';  // what most wheels stand on, for dust and sounds
    this.surfaces ??= {};
    this.hopTime = 0;
    this.hopped = false;    // in the air because of a drift hop, not a jump
    this.driftHeld = false;
    this.wantsDrift = false;
    this.drifting = 0;      // 0, or the side: 1 left, -1 right
    this.slide = 0;         // the slide angle being held during a drift
    this.charge = 0;
    this.knockLeft = 0;     // see wallAgain
    this.keepTime = 0;
    this.boostLeft = 0;
    this.boostExtra = 0;
    this.boostTier = 0;
    this.airTime = 0;
    this.trick = 0;         // tricks done in this jump
    this.trickLeft = 0;     // seconds until the running trick is finished
    this.trickQueued = null; // pressed again before it was
    this.trickName = null;  // the one going on, for ghosts and friends online
    this.trickSide = 1;
    this.combo = NO_COMBO;
    this.offFor = 0;        // seconds off the road, sinks in
    this.lastRise = 0;      // how fast the ground was climbing under the wheels
    this.recoverLeft = 0;
    this.spinLeft = 0;
    this.hazardCooldown = 0;
    this.padCooldown = 0;
    this.braking = 0;       // seconds of hard braking
    this.draft = 0;
    this.carryLeft = 0;
    this.updateQuaternion();
    this.previousPosition.copy(this.position);
    this.previousQuaternion.copy(this.quaternion);
  }

  get speed() { return Math.hypot(this.velocity.x, this.velocity.z); }
  get topSpeed() { return TUNING.topSpeed * this.stats.topSpeed * this.pace; }
  get tier() { const { boostCharge } = TUNING; let n = 0; while (n < boostCharge.length && this.charge >= boostCharge[n]) n++; return n; } // 0 to 3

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
    this.knockLeft = Math.max(0, this.knockLeft - dt);
    this.padCooldown = Math.max(0, this.padCooldown - dt);
    if (this.spinLeft > 0) {
      this.spinLeft = Math.max(0, this.spinLeft - dt);
      input = SPINNING;
      this.heading = wrapAngle(this.heading + (this.spinDirection ?? 1) * dt * 13 * Math.max(0, this.spinLeft / T.spinTime));
    }
    if (SMOOTH.has(input.device)) this.steer = damp(this.steer, input.steer, T.steerStick, dt);
    else this.steer = approach(this.steer, input.steer, (Math.abs(input.steer) > Math.abs(this.steer) && input.steer * this.steer >= 0 ? T.steerIn : T.steerOut) * dt);
    this.recoverLeft = Math.max(0, this.recoverLeft - dt);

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
    this.hopTime -= dt;
    const hopping = this.hopTime > 0; // the wheels let go of the road, but a ramp in front still lifts you: you'd go right through it
    const reach = RAY_UP + (hopping ? 0 : this.grounded ? T.groundReach : Math.max(0.05, -v.y * dt + 0.05));
    let hits = 0, height = 0, rough = 0, speed = 0, grip = 0;
    const counts = this.surfaces;
    for (const key in counts) counts[key] = 0;
    this.normal.set(0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const cx = CORNERS[i][0], cz = CORNERS[i][1];
      const x = cx * T.wheelX * cos + cz * T.wheelZ * sin;
      const z = -cx * T.wheelX * sin + cz * T.wheelZ * cos;
      const hit = world.raycastDown(p.x + x, p.y + RAY_UP, p.z + z, reach);
      if (!hopping) this.wheelTravel[i] = damp(this.wheelTravel[i], hit ? clamp(hit.y - p.y + (hit.normal.x * x + hit.normal.z * z) / hit.normal.y, -0.14, 0.14) : -0.1, hit && !this.grounded ? 1000 : 16, dt); // drooping wheels meet the road at once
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
    if (hopping && hits) {
      const climb = -(this.normal.x * v.x + this.normal.z * v.z) / this.normal.y;
      if (height / hits > p.y && climb > v.y) this.hopTime = 0; // the ramp comes up faster than the hop
      else { hits = 0; for (const key in counts) counts[key] = 0; this.normal.set(0, 0, 0); }
    }
    const wasGrounded = this.grounded;
    this.grounded = hits > 0;
    if (!this.grounded) {
      // off the end of a ramp: leave with all of its climb, whatever the springs were doing just then
      if (wasGrounded && this.hopTime <= -dt && this.lastRise > 1.5) v.y = Math.min(T.maxRise, Math.max(v.y, this.lastRise * T.launchKeep));
      this.airTime += dt;
      for (let i = 0; i < 4; i++) this.wheelTravel[i] = damp(this.wheelTravel[i], -0.09, 10, dt);
      v.y = Math.min(v.y - T.gravity * dt, T.maxRise);
      return;
    }
    // A held aerial trick doubles as a drift request on touchdown. The normal
    // drift check below handles release, steering and speed without another hop.
    if (!wasGrounded && this.driftHeld) this.wantsDrift = true;
    if (this.airTime > 0.2) this.keepTime = Math.max(this.keepTime, T.landKeep);
    this.airTime = 0;
    this.hopped = false;
    if (this.trick) this.landTricks();
    this.rough = rough / hits;
    this.surfaceSpeed = speed / hits;
    let off = 0, deep = 0;
    for (const key in counts) if (T.sunk[key]) { off += counts[key]; deep += counts[key] * T.sunk[key]; }
    this.offShare = off / hits;
    this.offFor = off >= hits / 2 ? this.offFor + dt : Math.max(0, this.offFor - dt * 2.5);
    if (off) this.surfaceSpeed = lerp(this.surfaceSpeed, this.surfaceSpeed * (1 - this.offShare) + deep / hits, clamp((this.offFor - T.sinkFrom) / T.sinkFor, 0, 1));
    this.surfaceGrip = grip / hits;
    let most = -1;
    for (const key in counts) if (counts[key] > most) { most = counts[key]; this.surface = key; }
    this.normal.normalize();
    const gap = height / hits - p.y;
    const slopeRise = -(this.normal.x * v.x + this.normal.z * v.z) / this.normal.y;
    this.lastRise = slopeRise;
    if (!wasGrounded) {
      const impact = slopeRise - v.y;
      if (impact > 2.5) this.events.push({ type: 'land', power: impact });
      v.y = slopeRise; // land flat, the squash does the rest
    }
    // the spring may push up hard but only pull down gently, so crests and ramps let you fly
    const pull = gap * T.springStrength - (v.y - slopeRise) * T.springDamping;
    v.y = Math.min(v.y + Math.max(pull, -T.gravity * 1.5) * dt, Math.max(T.maxRise, slopeRise));
    if (gap > 0.2) p.y += gap - 0.2; // never sink far into the ground
  }

  touchPads(world) {
    if (!this.grounded || this.spinLeft > 0 || this.padCooldown > 0) return;
    for (const { x, y, z, sin, cos, cut } of world.pads) {
      const dx = this.position.x - x, dz = this.position.z - z;
      if (Math.abs(dx * cos - dz * sin) < 1.9 && Math.abs(dx * sin + dz * cos) < 1.7 && Math.abs(this.position.y - y) < 1) {
        this.boost(cut ? TUNING.cutPadSpeed : TUNING.padSpeed, cut ? TUNING.cutPadTime : TUNING.padTime);
        this.padCooldown = 0.6;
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
    const wasLeft = this.trickLeft;
    this.trickLeft = this.grounded ? 0 : Math.max(0, wasLeft - dt);
    if (wasLeft && !this.trickLeft) { this.trickName = null; this.trickEnded = this.airTime; }
    const special = !!input.special && !this.specialHeld;
    this.specialHeld = !!input.special;
    if (!this.grounded && this.hopTime <= 0 && (pressed || special) && this.airTime > T.trickEarly) {
      const wish = { steer: input.wish ?? input.steer, front: input.front ?? 0, special };
      if (this.trickLeft) this.trickQueued = { ...wish, link: this.trickLeft < T.trickLink * 1.5 }; // pressed a bit early: it follows on
      else this.startTrick(wish, this.trick > 0 && this.airTime - this.trickEnded < T.trickLink, world);
    } else if (this.trickQueued && !this.trickLeft && !this.grounded) this.startTrick(this.trickQueued, this.trickQueued.link, world);
    if (pressed && this.grounded) {
      this.wantsDrift = true;
      this.velocity.y += T.hop;
      this.events.push({ type: 'hop', power: T.hop });
      this.hopTime = 0.09;
      this.hopped = true;
      this.grounded = false;
    }
    if (!input.drift) this.wantsDrift = false;

    const { ease } = this; // Driving Assist, nothing when it's off (assist.js)
    if (!this.drifting && this.wantsDrift && Math.abs(input.steer) > (ease ? ease.driftSteer : 0.3) && this.speed > T.driftMinSpeed * (ease ? ease.driftSpeed : 1)
        && Math.abs(this.slip) < 1.5) {
      this.drifting = Math.sign(input.steer);
      this.slide = this.slip;
      this.slideRate = this.yawRate; // goes on from the turn it was already in
      this.events.push({ type: 'driftentry', power: this.speed });
      this.charge = 0;
    }
    if (!this.drifting) return;
    if (!input.drift) this.endDrift(true);
    else if (this.speed < T.driftMinSpeed * 0.6) this.endDrift(false);
    else if (this.grounded) this.charge += dt * this.stats.drift * lerp(T.driftChargeOut, T.driftChargeIn, this.driftTightness);
  }

  // Only starts when it is certain to be over before the wheels touch down, so a trick can never end in a crash.
  startTrick(wish, link, world) {
    const T = TUNING, air = this.airLeft(world);
    this.trickQueued = null;
    if (this.trick ? air < T.trickShort + 0.03 : this.airTime + air <= T.trickAir) return false;
    const names = this.trick ? this.combo.names : [], name = pickTrick({ ...wish, air, signature: this.signature }, names);
    this.trick++;
    this.trickLeft = trickTime(air);
    this.trickName = name;
    this.trickSide = Math.sign(wish.steer) || (this.trick % 2 ? 1 : -1);
    // another one is worth half again, something new a bit more, and a perfectly timed one a bit more than that
    const last = names.length ? this.combo.multiplier : 0, fresh = !names.includes(name);
    const multiplier = names.length ? last + (fresh ? 0.5 : 0.2) + (link ? 0.25 : 0) : 1;
    this.combo = { names: [...names, name], links: (names.length ? this.combo.links : 0) + (link ? 1 : 0), multiplier };
    this.events.push({ type: 'trick', power: 1, name, side: this.trickSide, length: this.trickLeft, combo: this.trick, link: !!link && names.length > 0, multiplier });
    return true;
  }

  landTricks() {
    const T = TUNING, { multiplier, names } = this.combo;
    this.trick = 0;
    this.trickName = this.trickQueued = null;
    this.trickLeft = 0;
    const power = Math.min(T.trickMost, T.trickSpeed + T.trickMore * (multiplier - 1));
    this.boost(power, T.trickTime + 0.2 * Math.min(3, multiplier - 1));
    this.events.push({ type: 'trickland', power, names, multiplier, count: names.length });
  }

  // 0 = steering out of the drift, 1 = steering into it
  get driftTightness() { return clamp((this.steer * this.drifting + 1) / 2, 0, 1); }

  endDrift(withBoost) {
    const tier = this.tier;
    this.drifting = 0;
    this.wantsDrift = false;
    this.charge = 0;
    this.keepTime = TUNING.driftExit;
    if (withBoost && tier) {
      this.boost(TUNING.boostSpeed[tier - 1], TUNING.boostTime[tier - 1], tier);
      this.events.push({ type: 'driftboost', tier, power: TUNING.boostSpeed[tier - 1] });
    }
  }

  // Lightweight automatic transmission: speed-based gears with hysteresis, a brief torque dip
  // and revs that respond to throttle, wheel slip and shifts instead of monotonically following speed.
  updateEngine(input, dt) {
    const pace = this.speed / this.topSpeed;
    const limits = GEARS;
    this.shiftLeft = Math.max(0, this.shiftLeft - dt);
    if (this.grounded && !this.shiftLeft) {
      const before = this.gear;
      if (this.gear < limits.length && pace > limits[this.gear - 1]) this.gear++;
      else if (this.gear > 1 && pace < limits[this.gear - 2] - 0.09) this.gear--;
      if (before !== this.gear) {
        this.shiftLeft = 0.1;
        if (this.speed > 5) this.events.push({ type: 'shift', power: this.gear });
      }
    }
    const lower = this.gear === 1 ? 0 : limits[this.gear - 2] - 0.14;
    const rev = clamp((pace - lower) / (limits[this.gear - 1] - lower), 0, 1);
    const target = clamp(0.22 + rev * 0.67 + input.throttle * 0.14 + (this.drifting ? 0.10 : 0) + (!this.grounded ? input.throttle * 0.20 : 0), 0.18, 1.15);
    this.rpm = damp(this.rpm, target, this.shiftLeft ? 22 : 12, dt);
  }

  // Separate contact resolution from damage so overlapping hazards cannot stun-lock a kart.
  // vx, vz: how fast it moves itself. ox, oz: from its middle to you, so you go round it on your own side.
  hitHazard(dx, dz, radius, slow, spin = false, { vx = 0, vz = 0, ox = dx, oz = dz } = {}) {
    const d = Math.hypot(dx, dz), { velocity: v } = this;
    if (d > radius) return;
    const nx = d > 1e-5 ? dx / d : -Math.sin(this.heading);
    const nz = d > 1e-5 ? dz / d : -Math.cos(this.heading);
    this.position.x += nx * (radius - d + 0.01);
    this.position.z += nz * (radius - d + 0.01);
    // never any further into it, also just after a hit: or you'd be running on the spot against it
    const rx = v.x - vx, rz = v.z - vz, impact = Math.max(0, -(rx * nx + rz * nz)), before = this.speed;
    v.x += nx * impact;
    v.z += nz * impact;
    if (this.hazardCooldown > 0 || Math.max(before, impact) < 3) return;
    this.hazardCooldown = 1.1;
    this.recoverLeft = TUNING.recoverTime;
    this.stride = 0;
    const along = rx * nz - rz * nx, way = Math.sign(along + 3 * (ox * nz - oz * nx)) || 1;
    const past = way * Math.min(Math.hypot(rx, rz), Math.abs(along) + impact * TUNING.glance) * (1 - slow);
    v.x = vx + nz * past;
    v.z = vz - nx * past;
    if (spin && impact > 2) this.spinOut(Math.sign(Math.sin(this.heading) * nz - Math.cos(this.heading) * nx) || 1);
    this.events.push({ type: 'hit', power: Math.max(4, impact) });
  }

  spinOut(direction = 1) {
    if (this.drifting) this.endDrift(false);
    this.spinLeft = TUNING.spinTime * (this.ease ? this.ease.spin : 1);
    this.recoverLeft = this.spinLeft + TUNING.recoverTime;
    this.spinDirection = direction;
    this.wantsDrift = false;
    this.keepTime = 0;
    this.stride = 0;
    this.yawRate = 0;
    this.draft = 0;
    this.boostLeft = 0;
    this.boostTier = 0;
    this.events.push({ type: 'spin', power: 1 });
  }

  boost(extraSpeed, seconds, tier = 0) {
    if (this.boostLeft <= 0 || extraSpeed >= this.boostExtra) this.boostTier = tier;
    this.boostExtra = this.boostLeft > 0 ? Math.max(this.boostExtra, extraSpeed) : extraSpeed;
    this.boostLeft = Math.max(this.boostLeft, seconds);
    this.events.push({ type: 'boost', power: extraSpeed, tier });
  }

  turn(dt) {
    const T = TUNING;
    const { velocity: v } = this;
    const nimble = clamp(1 / Math.sqrt(this.stats.weight), 0.89, 1.12);
    const travel = Math.atan2(v.x, v.z);
    if (this.drifting) {
      // the body hangs at an angle to the direction of travel, steering only changes that angle
      const target = this.drifting * lerp(T.driftAngleMin, T.driftAngleMax, this.driftTightness);
      const swing = T.driftSwing * nimble;
      this.slideRate += ((target - this.slide) * swing * swing - 2 * swing * this.slideRate) * dt;
      this.slide += this.slideRate * dt;
      const targetHeading = travel + this.slide;
      this.yawRate = clamp(wrapAngle(targetHeading - this.heading) / dt, -9, 9);
      this.heading += this.yawRate * dt;
    } else {
      const forward = v.x * Math.sin(this.heading) + v.z * Math.cos(this.heading);
      const rate = lerp(T.steerSlow, T.steerFast, clamp(Math.abs(forward) / this.topSpeed, 0, 1));
      const bite = clamp(forward / T.steerFullAt, -1, 1);
      const agility = nimble * Math.sqrt(Math.max(1, this.stats.grip)); // good Handling turns in quicker, poor Handling is no slower than ever
      let desired = this.steer * (this.grounded ? rate * bite * agility * lerp(0.7, 1, this.surfaceGrip) : T.airSteer * bite);
      if (this.grounded && this.spinLeft <= 0) desired -= Math.sign(this.slip) * Math.max(0, Math.abs(this.slip) - T.alignFrom) * T.selfAlign;
      this.yawRate = damp(this.yawRate, desired, Math.abs(desired) < Math.abs(this.yawRate) ? T.yawRelease : T.yawResponse, dt);
      this.heading += this.yawRate * dt;
    }
    if (!this.grounded && this.spinLeft <= 0 && this.speed > 3 && !this.drifting) {
      const steer = this.steer * T.airSteer * dt * 0.8;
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

    const speed = Math.hypot(forward, sideways), heft = Math.sqrt(stats.weight);
    if (this.grounded) {
      const clean = input.throttle > 0.5 && input.brake <= 0 && !this.offShare && forward > 0;
      if (!clean) this.stride = Math.max(0, this.stride - dt / T.strideLoss);
      else if (speed > this.topSpeed * T.strideFrom && (this.drifting || Math.abs(this.steer) < 0.6)) this.stride = Math.min(1, this.stride + dt / (T.strideTime * heft));
    }
    const top = this.topSpeed * (this.grounded ? this.surfaceSpeed : 1) * (1 + T.stride * this.stride);
    if (input.brake <= 0.5 || input.throttle > 0) this.braking = 0;
    else if (!this.grounded) this.braking = T.boostBrake - T.boostBrakeAir;
    else if ((this.braking += dt) > T.boostBrake) this.boostLeft = 0;
    // a boost waits for you while you fly, or a jump would eat it. A hop is no jump: hopping along would make it last for ever
    if (this.grounded || (this.hopped && this.airTime < 0.25)) this.boostLeft = Math.max(0, this.boostLeft - dt);
    if (!this.boostLeft) this.boostTier = 0;
    if (this.boostLeft > 0 && this.grounded && this.offShare > 0.5) { // boosting over the grass: a push, not a motorway
      const most = top + this.boostExtra * T.roughBoost;
      forward = forward > most ? Math.max(most, forward - T.boostDrag * dt) : approach(forward, most, T.boostAcceleration * 0.5 * dt);
    } else if (this.boostLeft > 0) {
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
        const push = T.acceleration * stats.acceleration * (1 - (speed / top) ** T.accelerationCurve) * (1 + T.launch * Math.max(0, 1 - 2 * speed / top));
        forward += push * this.powerPedal * (this.shiftLeft > 0 ? 0.8 : 1) * (this.recoverLeft > 0 ? T.recover : 1) * dt;
      } else if (input.throttle === 0) {
        forward = approach(forward, 0, T.coast * dt);
      }
      if (speed > top) forward = Math.max(forward - lerp(T.overspeedDrag + (speed - top) * T.overspeedEase / heft, T.grassDrag, this.rough) * dt, Math.min(forward, top));
    }

    const hopSlide = !this.grounded && this.drifting && this.hopped && this.airTime < 0.25;
    let grip = hopSlide ? T.hopGrip * lerp(T.driftWide, T.driftTight, this.driftTightness) : T.airGrip;
    if (this.grounded) {
      grip = this.spinLeft > 0 ? 0.8 : this.drifting
        ? T.driftGrip * lerp(T.driftWide, T.driftTight * (1 + T.driftStat * Math.max(0, stats.drift - 1)), this.driftTightness)
        : T.grip * stats.grip;
    }
    if (this.grounded) {
      grip *= this.surfaceGrip;
      grip = Math.min(grip, T.slideGrip * this.surfaceGrip / Math.max(1, Math.abs(sideways))); // sliding tyres only pull so hard
    }
    const before = Math.hypot(forward, sideways);
    sideways *= Math.exp(-grip * dt);
    if ((this.grounded || hopSlide) && forward > 0 && this.spinLeft <= 0) {
      const sliding = this.drifting || this.keepTime > 0;
      forward += (before - Math.hypot(forward, sideways)) * (sliding ? T.driftSpeedKeep : T.cornerKeep);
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
    if (into > 4) { this.recoverLeft = T.recoverTime; this.stride = 0; }
    if (into > 1.5) this.events.push({ type: 'hit', power: into });
    if (this.drifting && into > T.wallCrash) this.endDrift(false);
    else if (this.drifting && into > T.wallKnock && !this.knockLeft) { // a slip: one colour down, and the drift goes on
      this.charge = this.tier > 1 ? T.boostCharge[this.tier - 2] : 0;
      this.knockLeft = T.wallAgain;
    }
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

// How long a trick takes with this much air left: always over before the wheels touch down, and a big jump keeps room for more.
const trickTime = (air) => clamp(air - 0.05, TUNING.trickShort, TUNING.trickLong);

// Every trick: turn(p, side) is how the whole kart moves (x, y, z angles; p goes 0..1 with a small wind-up below 0),
// body(w, side, u) what the driver does meanwhile (w fades in and out, see DriverPose.update for the names).
// air: seconds of jump it needs. by: only this driver does it, with the special button or without a direction.
const TAU = Math.PI * 2, swing = (p) => Math.sin(p * Math.PI);
const arm = (side) => (side > 0 ? 'L' : 'R');
export const TRICKS = {
  frontflip: { name: 'Front Flip', air: 0.4, turn: (p) => [TAU * p, 0, 0], // tucked in like a ball
    body: (w) => ({ pitch: 0.55 * w, headPitch: 0.45 * w, lift: -0.03 * w }) },
  backflip: { name: 'Backflip', air: 0.4, turn: (p) => [-TAU * p, 0, 0], // thrown back, feet up, one paw in the air
    body: (w, side) => ({ pitch: -0.5 * w, headPitch: -0.75 * w, kick: w, lift: 0.05 * w, hands: { [arm(side)]: [w, 'up'] } }) },
  barrel: { name: 'Barrel Roll', air: 0.36, turn: (p, side) => [0, 0, -side * TAU * p], // tucked in tight
    body: (w, side) => ({ pitch: 0.5 * w, lift: -0.02 * w, headYaw: side * 0.5 * w, headPitch: 0.15 * w, knee: side * w }) },
  spin: { name: '360 Spin', air: 0.34, turn: (p, side) => [0.16 * swing(p), side * TAU * p, side * 0.3 * swing(p)], // arms out like a plane
    body: (w, side) => ({ pitch: -0.12 * w, roll: -side * 0.25 * w, lift: 0.09 * w, headPitch: 0, hands: { L: [w, 'wide'], R: [w, 'wide'] } }) },
  corkscrew: { name: 'Corkscrew', air: 0.46, turn: (p, side) => [-0.45 * swing(p), side * 0.6 * Math.sin(TAU * p), -side * TAU * p], // standing, one arm out
    body: (w, side) => ({ pitch: 0.2 * w, roll: -side * 0.3 * w, lift: 0.14 * w, headYaw: side * 0.6 * w, hands: { [arm(side)]: [w, 'wide'] } }) },
  tailwhip: { name: 'Tail Whip', air: 0, turn: (p, side) => [0.1 * swing(p), side * 1.15 * swing(p), side * 0.5 * swing(p)], // kart kicked out sideways, paw reaching for the road
    body: (w, side) => ({ roll: -side * 0.55 * w, slide: side * 0.06 * w, lift: 0.08 * w, headRoll: -side * 0.15 * w, headYaw: -side * 0.7 * w, knee: side * w, hands: { [arm(side)]: [w, 'down'] } }) },
  showoff: { name: 'Show-Off', air: 0, turn: (p, side) => [-0.42 * swing(p), 0, side * 0.12 * swing(p)], // standing up, both fists in the air
    body: (w) => ({ pitch: -0.22 * w, headPitch: -0.4 * w, lift: 0.17 * w, shift: 0.04 * w, hands: { L: [w, 'up'], R: [w, 'up'] } }) },
  // ---- everybody's own
  pounce: { name: 'Biscuit Pounce', by: 'cat', air: 0, turn: (p, side) => [0.55 * Math.sin(TAU * p), side * 0.35 * swing(p), 0], // down, up and at them with both paws
    body: (w, side, u) => ({ pitch: 0.4 * w, headPitch: -0.45 * w, lift: 0.13 * w, shift: 0.06 * w * u, hands: { L: [w, 'wide'], R: [w, 'up'] } }) },
  flop: { name: 'Belly Flop', by: 'dog', air: 0.3, turn: (p, side) => [0.35 * swing(p), 0, side * 0.7 * Math.sin(TAU * p)], // everything out to the side, ears last
    body: (w, side) => ({ pitch: 0.3 * w, roll: side * 0.35 * w, headRoll: -side * 0.5 * w, lift: 0.12 * w, hands: { L: [w, 'wide'], R: [w, 'wide'] } }) },
  rattle: { name: 'Bone Rattler', by: 'skeleton', air: 0.34, turn: (p, side) => [0.12 * Math.sin(TAU * 3 * p), side * TAU * p, 0.16 * Math.sin(TAU * 4 * p) * swing(p)], // shakes all the way round
    body: (w, side, u) => ({ roll: 0.3 * w * Math.sin(u * 40), headYaw: 0.7 * w * Math.sin(u * 30), headRoll: 0.4 * w * Math.sin(u * 36), hands: { L: [w, 'up'], R: [w, 'down'] } }) },
  wrench: { name: 'Wrench Turn', by: 'elf', air: 0.44, turn: (p, side) => [-TAU * p, side * 0.9 * swing(p), 0], // a backflip tightened a quarter turn
    body: (w, side) => ({ pitch: -0.3 * w, headPitch: -0.4 * w, roll: -side * 0.35 * w, lift: 0.1 * w, hands: { [arm(side)]: [w, 'wide'] } }) },
  kickflip: { name: 'Kickflip', by: 'toucan', air: 0.36, turn: (p, side) => [-0.25 * swing(p), side * 0.4 * swing(p), side * TAU * p], // the board trick, with a kart
    body: (w, side) => ({ pitch: 0.15 * w, lift: 0.17 * w, roll: side * 0.2 * w, headPitch: 0.35 * w, knee: -side * w, hands: { L: [w, 'wide'], R: [w, 'wide'] } }) },
  snooze: { name: 'Power Nap', by: 'sloth', air: 0, turn: (p, side) => [-0.6 * swing(p), 0, side * 0.35 * swing(p)], // lies right back with his feet up
    body: (w, side) => ({ pitch: -0.62 * w, headPitch: -0.5 * w, headRoll: side * 0.4 * w, kick: w, lift: 0.03 * w, hands: { [arm(side)]: [w, 'down'] } }) },
  flex: { name: 'Chad Flex', by: 'frog', air: 0.34, turn: (p, side) => [-0.2 * swing(p), side * TAU * p, 0], // once round so that everybody sees it
    body: (w) => ({ pitch: -0.28 * w, headPitch: -0.2 * w, lift: 0.19 * w, shift: 0.05 * w, hands: { L: [w, 'up'], R: [w, 'up'] } }) },
  saucer: { name: 'Flying Saucer', by: 'otter', air: 0.4, turn: (p, side) => [0.3 * Math.sin(TAU * p), side * TAU * p, 0.3 * (Math.cos(TAU * p) - 1) * 0.5], // round, wobbling like a plate
    body: (w) => ({ pitch: -0.1 * w, lift: 0.12 * w, headPitch: -0.3 * w, hands: { L: [w, 'wide'], R: [w, 'wide'] } }) },
  tornado: { name: 'Tabby Tornado', by: 'starsky', air: 0.42, turn: (p, side) => [-0.3 * swing(p), side * 1.1 * swing(p), -side * TAU * p], // rolls with his tail thrown right round
    body: (w, side) => ({ pitch: 0.45 * w, headYaw: side * 0.6 * w, lift: 0.04 * w, knee: side * w, hands: { [arm(-side)]: [w, 'wide'] } }) },
  arcane: { name: 'Arcane Ascension', by: 'merlor', air: 0.36, turn: (p, side) => [-0.2 * swing(p), side * TAU * p, side * 0.14 * Math.sin(TAU * p)], // hangs in a ring of runes and turns once, see arcane.js
    body: (w, side) => ({ pitch: -0.2 * w, headPitch: -0.32 * w, lift: 0.17 * w, magic: w, hands: { L: [w, 'cast'], R: [w, 'cast'] } }) },
};
export const TRICK_LIST = Object.keys(TRICKS); // their numbers in recordings and online: only ever add at the end
export const signatureOf = (driver) => TRICK_LIST.find((name) => TRICKS[name].by === driver) ?? null;

// Sideways: a roll that way. Forward or back: a flip. Both at once: something fancier. No direction, or the special
// button: the driver's own trick. When the jump is too short for it, or it was just done, the next best thing.
export function pickTrick({ air = 0.6, steer = 0, front = 0, special = false, signature = null } = {}, before = []) {
  const sideways = Math.abs(steer) > 0.4, wishes = [];
  if (special && signature) wishes.push(signature);
  if (sideways && front < -0.4) wishes.push('spin', 'corkscrew');
  else if (sideways) wishes.push('barrel', 'corkscrew', 'spin');
  else if (front > 0.4) wishes.push('frontflip');
  else if (front < -0.4) wishes.push('backflip');
  if (signature) wishes.push(signature);
  wishes.push('spin', 'backflip', 'barrel', 'frontflip', 'corkscrew', 'tailwhip', 'showoff');
  const last = before.at?.(-1), fits = wishes.filter((name) => TRICKS[name].air <= air);
  // the first wish may come round again if that's what was asked for, but never by itself
  const asked = special || sideways || Math.abs(front) > 0.4;
  if (asked && fits[0] === wishes[0]) return fits[0];
  return fits.find((name) => name !== last && !before.includes(name)) ?? fits.find((name) => name !== last) ?? 'showoff';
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
    if (this.pose.bones.flow_1) this.pose.over = behindShoulder(this.chassis.getObjectByName('body'), this.driverSeat);
    this.ragdoll = new Ragdoll(floppy);
    this.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const box = new THREE.Box3();
    for (const part of [...this.wheels.map((w) => w.part), ...this.chassis.children]) if (part !== this.driver) box.expandByObject(part);
    const shell = this.chassis.getObjectByName('body'); // thin aerials and flags may brush the road in a trick, the rest may not
    if (shell?.geometry) box.max.y = Math.max(0.5, shell.position.y + solidTop(shell.geometry));
    if (box.isEmpty()) box.set(new THREE.Vector3(-0.6, 0, -1), new THREE.Vector3(0.6, 0.7, 1));
    this.corners = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [0, box.max.y]) for (const z of [box.min.z, box.max.z]) this.corners.push(new THREE.Vector3(x, y, z));
    this.middle = new THREE.Vector3(0, box.max.y * 0.62, 0); // what a trick turns around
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
    const name = TRICKS[event.name] ? event.name : pickTrick(event);
    this.move = { name, side: event.side || Math.sign(event.steer) || 1, time: 0, length: event.length ?? trickTime(event.air ?? 0.6) };
    this.squashSpeed = 0.7;
  }
  cheer() { this.cheerLeft = 0.6; }
  flinch() { this.flinchLeft = 0.4; }

  land(power) { this.ragdoll.knock(power * 0.6); this.squashSpeed = -Math.min(power * 0.16, 2.3); } // down on its springs, and up again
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
    // Heavy ones sway further and slower, light and well planted ones stay flat and quick.
    const heft = Math.sqrt(clamp(car.stats?.weight ?? 1, 0.6, 2.2)), sway = heft / clamp(car.stats?.grip ?? 1, 0.85, 1.5), settle = 12 / heft;
    const roll = clamp((car.sideLoad ?? 0) * 0.13 * sway + (travel[0] + travel[2] - travel[1] - travel[3]) * 0.18, -0.19, 0.19);
    this.bodyRoll = damp(this.bodyRoll, grounded ? roll : 0, settle, dt);
    this.chassis.rotation.z = this.bodyRoll;
    this.pitch = damp(this.pitch, clamp((car.longLoad ?? 0) * -0.07 * sway + (travel[2] + travel[3] - travel[0] - travel[1]) * 0.18, -0.12, 0.12), settle, dt);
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
      for (const [key, value] of Object.entries(act(w, move.side, u))) body[key] = key === 'hands' ? value : value + (body[key] ?? 0) * (1 - w);
      share = 1 - w * 0.7;
      if (u === 1) this.move = null;
    }
    this.ragdoll.apply(body, share);
    this.magic = body.magic ?? 0;
    if (this.magic > 0 || this.arcane?.level > 0) (this.arcane ??= new Arcane(this.root)).update(this.magic, dt);
    // karts far away move their arms and legs a little less often; nobody can tell, and it saves a lot on slow computers
    this.poseOwed = (this.poseOwed ?? 0) + dt;
    const posed = !this.unseen && (!this.poseEvery || (this.poseTurn = ((this.poseTurn ?? 0) + 1) % this.poseEvery) === 0);
    if (posed) { this.pose.update(body, Math.min(0.1, this.poseOwed)); this.poseOwed = 0; }

    // Everything turns around the middle of the kart and is then held up so nothing ever goes below the wheels.
    this.rig.quaternion.setFromEuler(spun.set(twist[0] + this.nose, twist[1], twist[2] + this.tilt));
    let low = !posed && !this.move && !this.air ? 0 : this.pose.lowest(this.rig.quaternion, this.middle);
    if (!this.unseen) for (const corner of this.corners) low = Math.min(low, point.subVectors(corner, this.middle).applyQuaternion(this.rig.quaternion).y + this.middle.y);
    this.rig.position.copy(this.middle).sub(point.copy(this.middle).applyQuaternion(this.rig.quaternion));
    this.rig.position.y += Math.max(0, -low);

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
// how steeply something must fly over the driver's left shoulder to clear the seat, the boot and the wing behind it
function behindShoulder(shell, seat) {
  if (!shell?.geometry) return 0;
  const at = shell.geometry.attributes.position;
  let steep = 0;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i) + shell.position.x - seat.x, y = at.getY(i) + shell.position.y - seat.y, z = seat.z - at.getZ(i) - shell.position.z;
    if (x > 0.08 && x < 0.38 && z > 0.18 && z < 0.95 && y > 0.4 && y < 0.6) steep = Math.max(steep, Math.atan2(y + 0.09 - 0.45, z) + 0.15);
  }
  return Math.min(0.5, steep);
}
function solidTop(geometry) {
  return geometry.userData.solidTop ??= (() => {
    const at = geometry.attributes.position, heights = Array.from({ length: at.count }, (_, i) => at.getY(i)).sort((a, b) => a - b);
    return heights[Math.floor((heights.length - 1) * 0.985)];
  })();
}
const spun = new THREE.Euler(0, 0, 0, 'YXZ'), point = new THREE.Vector3();
