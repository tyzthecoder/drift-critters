import * as THREE from 'three';
import { rayDistance } from './ray-grid.js?v=20261230-stride';
import { damp, wrapAngle } from './car.js?v=20261230-stride';

export const CAMERA = {
  distance: 4.6,      // metres behind the car
  height: 2.05,
  lookAhead: 3,       // looks at a point this far in front of the car
  lookHeight: 0.9,
  followTurn: 10,      // how quickly it swings round behind you: lower = lazier
  followMove: 14,
  intoTurn: 0.075,    // looks a little into the corner you're steering into (radians)
  airRise: 0.5,       // metres it rises in a jump, looking down at where you land
  landDip: 0.032,     // metres it dips for every m/s you come down with
  driftSwing: 0.6,    // share of the slide angle that stays visible in a drift
  fov: 62,
  fov0: 57,           // standing still
  fovSpeed: 15,       // extra at top speed, on top of that, as far as maxWide lets it
  fovBoost: 5,        // extra during a boost, past maxWide: so there is always something left for it
  fovPunch: 0.7,      // degrees of instant kick per metre/second of boost, then it settles

  boostBack: 1.3,     // metres the camera drops back during a boost, so you feel the kick
  speedBack: 0.95,    // and a little more at top speed
  roll: 0.045,        // tilts the view into turns and drifts
  maxWide: 100,       // degrees: very wide windows get less tall view instead of stretching at the edges...
  leastFov: 2,        // ...but at least this much of fovSpeed, or speed wouldn't show there at all
  minWide: 86,        // degrees: narrow windows (phones, tablets, small windows) get a taller view so you still see this much across
  maxTall: 82,        // degrees: never taller than this, it bends the edges too much
  narrowBack: 2.2,    // metres the camera sits further back on a phone held upright, where the view can't widen enough
  shakeSpeed: 26,     // how fast the wobble goes, radians a second
  feeler: 0.7,        // metres to each side of the line of sight that it feels for walls
  pullIn: 16,         // how quickly it comes closer when something is in the way, and goes back afterwards
  letOut: 3.5,
  roughShake: 0.06,   // camera wobble on grass, sand and stairs
};

const clampLoad = (value) => THREE.MathUtils.clamp(value ?? 0, -1, 1);

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.position = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.eye = new THREE.Vector3();
    this.away = new THREE.Vector3();
    this.ray = new THREE.Raycaster();
    this.shakePower = 0;
    this.fresh = true;
  }

  // orbit: slowly circle round the car, for the title screen and after the finish
  shake(power) { this.shakePower = Math.min(0.5, Math.max(this.shakePower, power)); }
  land(power) { this.dipSpeed = -Math.min(14, power) * CAMERA.landDip * 12; } // dips with the springs and comes back up
  punch(power) { this.punchFov = Math.min(14, (this.punchFov ?? 0) + power * CAMERA.fovPunch); }
  reset() { this.fresh = true; }
  // Everything here is smoothed from one picture to the next, so one number that went wrong would never go away again:
  // the picture zoomed in, or stayed empty until the page was loaded again. Then we start afresh from behind the kart.
  get sane() {
    const { position: p, camera: c, eye } = this;
    return Number.isFinite(p.x + p.y + p.z + eye.x + eye.y + eye.z + this.yaw + this.look + this.back + this.kick + this.rise + this.dip + this.dipSpeed + this.tilt + this.shakePower + this.shakeTime + this.punchFov + this.smoothFov + this.orbit + this.clear + this.over)
      && c.fov > 15 && c.fov < 150 && eye.distanceToSquared(this.target) < 1e4 && Math.abs(this.dip) < 5;
  }
  update(car, carPosition, world, dt, orbit = false, options = {}) {
    if (!(this.camera.aspect > 0.05 && this.camera.aspect < 20)) { this.camera.aspect = 16 / 9; } // a window without a size
    if (!Number.isFinite(carPosition.x + carPosition.y + carPosition.z + car.heading + car.slip + car.steer + car.speed)) return; // race.js puts the kart back; until then the last picture will do
    dt = dt > 0 ? Math.min(dt, 0.1) : 0;
    this.follow(car, carPosition, world, dt, orbit, options);
    if (this.sane) return;
    this.healed = (this.healed ?? 0) + 1;
    this.fresh = true;
    this.follow(car, carPosition, world, 0, orbit, options);
  }

  follow(car, carPosition, world, dt, orbit, options) {
    const C = CAMERA;
    const cinematic = options.cinematic && !options.reducedMotion;
    this.orbit = orbit && !options.reducedMotion ? (this.orbit ?? 0) + dt * (cinematic ? 0.17 : 0.35) : 0;
    // Do not whip the camera around with a spinning kart.
    const drivingYaw = car.spinLeft > 0 && !this.fresh ? (this.drivingYaw ?? car.heading) : car.heading - car.slip * C.driftSwing;
    this.drivingYaw = drivingYaw;
    const rear = !orbit && !!options.lookBack;
    const calm = !!options.reducedMotion;
    this.look = damp(this.look ?? 0, orbit || rear || calm ? 0 : car.steer * Math.min(1, car.speed / car.topSpeed), 7, dt);
    const mode = orbit || rear ? 'chase' : options.view ?? 'chase';
    const bumper = mode === 'bumper', close = mode === 'close';
    const yaw = (bumper ? (car.spinLeft > 0 ? drivingYaw : car.heading) : drivingYaw) + this.orbit + (rear ? Math.PI : 0) + this.look * C.intoTurn;
    // narrow screens: how much of the wanted width the view still can't show, 0 on a normal widescreen
    const toWide = (wide) => THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(wide) / 2) / this.camera.aspect));
    const short = THREE.MathUtils.clamp((toWide(C.minWide) - C.maxTall) / 40, 0, 1);
    const distance = C.distance * (cinematic ? 1.35 : close ? 0.76 : 1) + (bumper ? 0 : short * C.narrowBack);
    if (mode !== this.mode) { this.fresh = true; this.mode = mode; }
    const pace = Math.min(1, car.speed / car.topSpeed);
    const first = this.fresh;
    if (this.fresh) {
      this.yaw = yaw;
      this.position.copy(carPosition);
      this.camera.fov = this.smoothFov = Math.max(C.fov, Math.min(toWide(C.minWide), C.maxTall));
      this.punchFov = 0;
      this.back = distance;
      this.kick = this.look = this.rise = this.dip = this.dipSpeed = this.tilt = this.shakePower = this.shakeTime = this.over = 0;
      this.clear = 1;
      if (!Number.isFinite(this.orbit)) this.orbit = 0;
      this.fresh = false;
    }
    if (rear !== this.rear) this.yaw = yaw;
    else this.yaw += wrapAngle(yaw - this.yaw) * (1 - Math.exp(-C.followTurn * dt));
    this.rear = rear;
    // left-right and forwards stay tight, up and down is softer so bumps don't rattle the view
    this.position.x = damp(this.position.x, carPosition.x, C.followMove * 3, dt);
    this.position.z = damp(this.position.z, carPosition.z, C.followMove * 3, dt);
    this.position.y = damp(this.position.y, carPosition.y, C.followMove * (car.grounded ? 0.75 : 0.5), dt);
    const flying = !calm && !car.grounded && car.airTime > 0.15 && !(car.carryLeft > 0);
    this.rise = damp(this.rise ?? 0, flying ? C.airRise : 0, flying ? 3 : 6, dt);
    for (let n = Math.ceil(dt * 120), slice = dt / n; n > 0; n--) { // a spring of its own
      this.dipSpeed = (this.dipSpeed ?? 0) + (-(this.dip ?? 0) * 190 - (this.dipSpeed ?? 0) * 17) * slice;
      this.dip = (this.dip ?? 0) + this.dipSpeed * slice;
    }

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);

    // stay on the car's side of low barriers: come closer and look down from higher up
    this.ray.ray.origin.set(this.position.x, this.position.y + 0.6, this.position.z);
    this.ray.ray.direction.set(-sin, 0, -cos);
    this.ray.far = distance + 0.6;
    const barrier = rayDistance(this.ray.ray, this.ray.far, world.barriers);
    this.kick = damp(this.kick ?? 0, (car.boostLeft > 0 ? C.boostBack : 0) + C.speedBack * pace * pace, car.boostLeft > 0 ? 6 : 2.5, dt);
    const load = calm ? 0 : clampLoad(car.longLoad) * 0.22;
    const back = barrier !== null ? Math.max(0.5, barrier - 0.6) : distance + (calm ? 0 : this.kick + load);
    this.back = damp(this.back, back, back < this.back ? 25 : 3, dt);
    const height = C.height * (close ? 0.82 : 1) + Math.max(0, 1 - this.back / distance) * 1.6;
    this.eye.set(this.position.x - sin * this.back, this.position.y + height + this.rise + (calm ? 0 : this.dip), this.position.z - cos * this.back);
    const ahead = C.lookAhead * this.back / distance;
    this.target.set(this.position.x + sin * ahead, this.position.y + C.lookHeight + (calm ? 0 : this.dip * 0.5), this.position.z + cos * ahead);

    if (bumper) {
      // Forward-facing low view, in front of the nose; collision checks below still apply.
      this.eye.set(carPosition.x + sin * 1.7, carPosition.y + 1.0, carPosition.z + cos * 1.7);
      this.target.set(this.eye.x + sin * 18, this.eye.y + 0.4, this.eye.z + cos * 18);
    }

    // pull in if anything taller is between the car and the camera
    const head = this.ray.ray.origin.set(this.position.x, this.position.y + 1.1, this.position.z);
    // (feelers to both sides see a wall or a pillar coming, so the camera is already on its way in when it would reach it)
    this.away.subVectors(this.eye, head);
    const reach = this.away.length();
    this.away.divideScalar(reach);
    const feel = (side, up) => {
      const d = this.ray.ray.direction.set(this.away.x * reach + cos * side, this.away.y * reach + up, this.away.z * reach - sin * side), far = d.length();
      this.ray.ray.direction.divideScalar(far); this.ray.far = far + 0.4;
      const hit = rayDistance(this.ray.ray, this.ray.far, world.solids);
      return hit === null ? 1 : Math.min(1, Math.max(0.6, hit - 0.4) / far);
    };
    const straight = feel(0, 0), wide = bumper ? straight : Math.min(straight, feel(C.feeler, 0), feel(-C.feeler, 0), feel(0, C.feeler * 0.6));
    // in quickly, back out calmly; and never further than what is really in the way
    this.clear = Math.min(straight, first ? wide : damp(this.clear, wide, wide < this.clear ? C.pullIn : C.letOut, dt));
    if (this.clear < 1) {
      this.eye.copy(head).addScaledVector(this.away, reach * this.clear);
      // close behind the kart it looks over the driver's head, as far as there is room above
      const lift = bumper ? 0 : Math.max(0, 0.75 - this.clear) * 1.5;
      if (lift > 0) { this.ray.ray.origin.copy(this.eye); this.ray.ray.direction.set(0, 1, 0); this.ray.far = lift + 0.4; const roof = rayDistance(this.ray.ray, this.ray.far, world.solids); this.over = damp(this.over ?? 0, roof === null ? lift : Math.max(0, roof - 0.4), 10, dt); if (roof !== null) this.over = Math.min(this.over, Math.max(0, roof - 0.4)); }
      else this.over = damp(this.over ?? 0, 0, 10, dt);
      this.eye.y += this.over;
    } else this.over = 0;

    // never under the ground
    // (looked for from just above the camera, so a road passing overhead doesn't count as ground)
    const from = Math.max(this.eye.y, carPosition.y + 1);
    this.ray.ray.origin.set(this.eye.x, from, this.eye.z); this.ray.ray.direction.set(0, 1, 0); this.ray.far = 1.2;
    const roof = rayDistance(this.ray.ray, 1.2, world.solids);
    const ground = world.raycastDown(this.eye.x, from + (roof === null ? 1.2 : Math.max(0.05, roof - 0.1)), this.eye.z, 60);
    if (ground) this.eye.y = Math.max(this.eye.y, ground.y + 0.7);

    // rough ground rattles the view a little
    if (car.grounded && car.rough > 0) this.shake(car.rough * C.roughShake * Math.min(1, car.speed / 20));
    this.shakePower = damp(this.shakePower, 0, 7, dt);
    // a wobble, never a jump to somewhere random every frame: that looked like the game was stuttering
    this.shakeTime = (this.shakeTime ?? 0) + dt;
    const shake = calm ? 0 : this.shakePower * 0.4, t = this.shakeTime * C.shakeSpeed;
    this.eye.x += (Math.sin(t) + Math.sin(t * 1.7 + 1) * 0.5) * shake * cos;
    this.eye.z -= (Math.sin(t) + Math.sin(t * 1.7 + 1) * 0.5) * shake * sin;
    this.eye.y += (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.1) * 0.4) * shake;

    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.target);
    this.tilt = damp(this.tilt ?? 0, (car.steer * 0.25 + car.drifting * 0.5 + (car.sideLoad ?? 0) * 0.4) * pace, 6, dt);
    this.camera.rotateZ(-this.tilt * C.roll * (orbit || calm || rear ? 0 : 1));
    const slow = calm || orbit ? C.fov : Math.min(C.fov, C.fov0 + (C.fov - C.fov0) * Math.min(1, pace * 2.5)); // opens up from the moment you pull away
    const base = Math.max(slow, Math.min(toWide(C.minWide), C.maxTall)); // taller on narrow screens, so they aren't zoomed in
    // it keeps opening all the way to top speed (and a little beyond), instead of being as wide as it gets halfway there
    const tallest = Math.max(toWide(C.maxWide), base + (calm ? 0 : C.leastFov)), open = Math.min(C.fovSpeed, tallest - base);
    const fov = Math.min(base + (bumper ? 6 : 0), tallest) + (calm ? 0 : (bumper ? Math.max(0, open - 6) : open) * Math.min(1.15, car.speed / car.topSpeed) ** 1.6 + (car.boostLeft > 0 ? C.fovBoost : 0));
    this.punchFov = damp(this.punchFov ?? 0, 0, 5, dt);
    // the smooth part follows speed and boost, the punch is a quick kick on top that settles by itself
    this.smoothFov = damp(this.smoothFov ?? this.camera.fov, fov, car.boostLeft > 0 ? 9 : 3.5, dt);
    this.camera.fov = Math.min(this.smoothFov + (calm ? 0 : this.punchFov), tallest + C.fovBoost + 6);
    this.camera.updateProjectionMatrix();
  }
}

