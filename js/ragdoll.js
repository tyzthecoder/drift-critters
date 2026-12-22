import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils;

// Physics for the drivers' bodies. Spine and neck are two sprung pendulums that get thrown about by what the kart really
// does (corners, braking, bumps, landings, crashes); the hands are loose weights on the end of the arms.
// Normally the muscles win and it is just a natural lean and wobble. After a crash or in a spin the driver goes limp:
// the muscles switch off, the paws fly off the wheel, and then he pulls himself together again.
export const RAGDOLL = {
  feel: 14,           // how quickly a body notices a change of speed (1/s)
  most: 45,           // m/s2, the hardest it can be thrown
  spine: 90, spineDamp: 10, spinePush: 0.4,     // muscles, how fast wobbles die out, how much a push does
  neck: 75, neckDamp: 8, neckPush: 0.55,
  limpMuscle: 0.13,   // share of the muscles left when completely limp
  limpPush: 2.4,      // and how much more a push does then
  hold: 0.35,         // seconds completely limp after a crash
  recover: 1.5,       // how fast the muscles come back (1/s)
  letGo: [0.3, 0.6],  // how limp before the paws slip off the wheel
  gravity: 28,
};

export class Ragdoll {
  constructor(floppy = 1) {
    this.floppy = floppy; // per driver, see roster.js: more = noodlier
    this.limp = 0;
    this.holdLeft = 0;
    this.slump = 1;
    this.slow = new THREE.Vector3();
    this.force = new THREE.Vector3(); // what the body feels in the kart's own space (x left, y up, z forwards), gravity not included
    this.spine = { roll: 0, pitch: 0, vr: 0, vp: 0 };
    this.neck = { roll: 0, pitch: 0, yaw: 0, vr: 0, vp: 0, vy: 0 };
    this.lift = 0;
    this.liftSpeed = 0;
    this.hands = { L: new Hand(), R: new Hand() };
    this.fresh = true;
  }

  // a crash: power is the speed of the hit in m/s
  knock(power) {
    const limp = clamp((power - 4) / 12, 0, 1);
    if (limp <= this.limp) return;
    this.limp = limp;
    this.holdLeft = RAGDOLL.hold * limp;
    this.slump = Math.random() < 0.5 ? -1 : 1;
  }

  get loose() { return smoothstep(this.limp, ...RAGDOLL.letGo); }

  update(car, quaternion, dt) {
    const R = RAGDOLL, spinning = Math.max(0, car.spinLeft ?? 0);
    if (this.fresh || !car.velocity || car.carryLeft > 0) { // just put on the road: don't feel the jump there
      this.slow.copy(car.velocity ?? ZERO);
      this.fresh = false;
    }
    if (car.velocity) {
      this.force.subVectors(this.slow, car.velocity).multiplyScalar(R.feel).applyQuaternion(back.copy(quaternion).invert());
      this.force.clampLength(0, R.most);
      this.slow.lerp(car.velocity, 1 - Math.exp(-R.feel * dt));
    } else this.force.set(0, 0, 0);
    this.whirl = Math.min(10, spinning * 14);
    if (spinning > 0) this.limp = Math.max(this.limp, Math.min(0.9, spinning * 2.5));
    else if (this.holdLeft > 0) this.holdLeft -= dt;
    else this.limp = Math.max(0, this.limp - dt * R.recover);

    const muscle = lerp(1, R.limpMuscle, this.limp) / this.floppy, push = lerp(1, R.limpPush, this.limp), damping = lerp(1, 0.45, this.limp);
    const { spine, neck, force: f } = this;
    const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const sr = -f.x * R.spinePush * push + (this.slump * this.limp * 0.25 - spine.roll) * R.spine * muscle - spine.vr * R.spineDamp * damping;
      const sp = f.z * R.spinePush * push + (this.limp * 0.3 - spine.pitch) * R.spine * muscle - spine.vp * R.spineDamp * damping;
      spine.vr += sr * h; spine.vp += sp * h;
      spine.roll += spine.vr * h; spine.pitch += spine.vp * h;
      stop(spine, 'roll', 'vr', 0.75); stop(spine, 'pitch', 'vp', 0.6);
      // the head hangs on the end of the spine, so it is late and overshoots; a hard landing nods it
      neck.vr += (-f.x * R.neckPush * push - sr * 0.25 + (this.slump * this.limp * 0.4 - neck.roll) * R.neck * muscle - neck.vr * R.neckDamp * damping) * h;
      neck.vp += (f.z * R.neckPush * push - f.y * 0.35 - sp * 0.25 + (this.limp * 0.45 - neck.pitch) * R.neck * muscle - neck.vp * R.neckDamp * damping) * h;
      neck.vy += (this.slump * this.whirl * 5 - neck.yaw * R.neck * muscle - neck.vy * R.neckDamp * damping) * h;
      neck.roll += neck.vr * h; neck.pitch += neck.vp * h; neck.yaw += neck.vy * h;
      stop(neck, 'roll', 'vr', 0.6); stop(neck, 'pitch', 'vp', 0.55); stop(neck, 'yaw', 'vy', 0.8);
      // bounces in the seat
      this.liftSpeed += (f.y * 0.22 - this.lift * 160 - this.liftSpeed * 14) * h;
      this.lift = clamp(this.lift + this.liftSpeed * h, -0.05, 0.08);
    }
  }

  // adds the physics to a pose (see DriverPose.update); share < 1 while a trick is in charge of the body
  apply(body, share = 1) {
    const { spine, neck } = this;
    body.roll += spine.roll * share;
    body.pitch += spine.pitch * share;
    body.headRoll += (spine.roll + neck.roll) * share;
    body.headPitch += (spine.pitch + neck.pitch) * share;
    body.headYaw += neck.yaw * share;
    body.lift += this.lift * share;
    body.kick = Math.max(body.kick ?? 0, smoothstep(this.limp, 0.55, 0.95) * 0.8);
    body.ragdoll = this;
  }

  // where a paw is: goal is where it wants to be, shoulder and reach are what it is tied to. Moves goal.
  hand(side, goal, shoulder, reach, chest, dt) {
    const hand = this.hands[side], loose = this.loose;
    if (loose <= 0) { hand.at.copy(goal); hand.speed.set(0, 0, 0); return 0; }
    const R = RAGDOLL, steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps, out = side === 'L' ? 1 : -1;
    for (let i = 0; i < steps; i++) {
      hand.speed.addScaledVector(this.force, h);
      hand.speed.y -= R.gravity * h;
      // thrown outwards in a spin
      hand.speed.x += (hand.at.x * this.whirl * this.whirl + out * this.whirl * 3) * h;
      hand.speed.z += hand.at.z * this.whirl * this.whirl * h;
      hand.speed.multiplyScalar(Math.exp(-2.5 * h));
      hand.at.addScaledVector(hand.speed, h);
      // not through the body...
      away.subVectors(hand.at, chest).setY(0);
      const near = away.length();
      if (near < 0.24 && hand.at.y < chest.y + 0.18) hand.push(away.divideScalar(near || 1), 0.24 - near);
      if (hand.at.y < 0.06) hand.push(UP, 0.06 - hand.at.y); // ...or the seat
      // ...and never further than the arm is long
      away.subVectors(shoulder, hand.at);
      const far = away.length();
      if (far > reach) hand.push(away.divideScalar(far), far - reach);
    }
    goal.lerp(hand.at, loose);
    return loose;
  }
}

class Hand {
  constructor() { this.at = new THREE.Vector3(); this.speed = new THREE.Vector3(); }
  push(normal, by) {
    this.at.addScaledVector(normal, by);
    const into = this.speed.dot(normal);
    if (into < 0) this.speed.addScaledVector(normal, -into * 1.25);
  }
}

// joints have a limit, and bounce a little off it
function stop(joint, angle, speed, most) {
  if (Math.abs(joint[angle]) <= most) return;
  joint[angle] = clamp(joint[angle], -most, most);
  if (joint[speed] * joint[angle] > 0) joint[speed] *= -0.3;
}

const UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3(), away = new THREE.Vector3(), back = new THREE.Quaternion();
