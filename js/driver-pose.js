import * as THREE from 'three';

const { clamp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const REST = new THREE.Quaternion();
const SIDES = [['L', 1], ['R', -1]]; // the driver's left is +X

// Where a hand goes when it lets go of the wheel, in the driver's own space (left hand; the right one mirrors it).
const REACH = { up: [.3, .98, .06], wide: [.58, .47, .02], down: [.5, .1, .04], cast: [.5, .66, .12] };

// Poses a driver's skeleton (built and weighted in blender/models.py, see JOINTS there). The torso is steered by angles;
// arms and legs are then solved so paws stay on the steering wheel and feet stay on the pedals, whatever the body does.
// All bones are kept flat, in the driver's own space (x left, y up, z forwards), so nothing has to be un-rotated.
export class DriverPose {
  constructor(model, wheel, seat) {
    this.wheel = wheel;
    this.seat = seat;
    this.bones = {};
    this.sway = { x: 0, z: 0, vx: 0, vz: 0, roll: 0, pitch: 0, fall: 0 }; // tails, ears and scarves trail behind the body
    const meshes = [];
    model.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
    if (!meshes.length || !wheel) return;
    // Geometry is shared between copies of a driver; only this little set of bones is our own.
    const bones = [], inverses = [];
    meshes[0].skeleton.bones.forEach((source, i) => {
      const bone = new THREE.Bone();
      bone.name = source.name;
      const rest = new THREE.Vector3().setFromMatrixPosition(meshes[0].skeleton.boneInverses[i].clone().invert());
      bone.position.copy(rest);
      bone.userData.rest = rest;
      bones.push(bone);
      inverses.push(new THREE.Matrix4().makeTranslation(-rest.x, -rest.y, -rest.z));
      this.bones[bone.name] = bone;
      model.add(bone);
    });
    this.skeleton = new THREE.Skeleton(bones, inverses);
    for (const mesh of meshes) {
      mesh.bind(this.skeleton, new THREE.Matrix4());
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0), 2.4); // roomy: arms, ears and tails stay inside, whatever he does
    }
    // what shines (Merlor's crystal and eyes) has a brightness of its own for every copy
    this.shine = meshes.find((mesh) => mesh.material.name?.endsWith('_glow')) ?? null;
    if (this.shine) this.shine.material = this.shine.material.clone();
    this.limbs = SIDES.flatMap(([tag, side]) => [
      this.limb(side, 'chest', `arm_${tag}`, `fore_${tag}`, `hand_${tag}`),
      this.limb(side, 'hips', `thigh_${tag}`, `shin_${tag}`, `foot_${tag}`),
    ]);
  }

  limb(side, parent, root, mid, end) {
    const [a, b, c] = [root, mid, end].map((name) => this.bones[name].userData.rest);
    const bend = b.clone().sub(a.clone().lerp(c, a.distanceTo(b) / (a.distanceTo(b) + b.distanceTo(c)))).normalize();
    return { side, arm: parent === 'chest', parent: this.bones[parent], root: this.bones[root], mid: this.bones[mid], end: this.bones[end],
      upper: a.distanceTo(b), lower: b.distanceTo(c), first: b.clone().sub(a).normalize(), second: c.clone().sub(b).normalize(), bend };
  }

  // p: angles in radians and distances in metres, everything defaults to sitting still
  //   roll, pitch, yaw: the upper body. headRoll, headPitch, headYaw: the head, on its own
  //   slide, lift, shift: the hips sideways, up and forwards. knee: +1 throws the left knee out, -1 the right
  //   kick: feet off the pedals. hands: { L: [weight, 'up'|'wide'|'down'], R: ... } takes a hand off the wheel
  //   pace 0..1, fall (vertical speed) and time drive the loose bits
  //   ragdoll: see ragdoll.js, moves the paws once they have slipped off the wheel
  update(p, dt = 0) {
    if (!this.skeleton) return;
    const { hips, chest, head } = this.bones;
    const { roll = 0, pitch = 0, yaw = 0, slide = 0, lift = 0, shift = 0, knee = 0, kick = 0, hands = {} } = p;
    hips.quaternion.setFromEuler(euler.set(pitch * .35, yaw * .35, roll * .5));
    hips.position.copy(hips.userData.rest);
    hips.position.x += slide;
    hips.position.y += lift;
    hips.position.z += shift;
    this.follow(chest, hips).setFromEuler(euler.set(pitch, yaw, roll));
    this.follow(head, chest).setFromEuler(euler.set(p.headPitch ?? pitch, p.headYaw ?? yaw, p.headRoll ?? roll));

    for (const l of this.limbs) {
      const { side, arm, parent, root, mid, end } = l;
      const parked = parent.quaternion;
      this.follow(root, parent);
      if (arm) {
        // on the wheel: go round with the rim, whichever way the body leans
        goal.copy(end.userData.rest).add(this.seat).sub(this.wheel.position)
          .applyQuaternion(this.wheel.quaternion).add(this.wheel.position).sub(this.seat);
        const [free = 0, where = 'up'] = hands[side > 0 ? 'L' : 'R'] ?? [];
        l.free = free;
        if (free > 0) {
          // An explicit head-relative target is used only by the title cinematic.
          if (Array.isArray(where)) spot.set(where[0] * side, where[1], where[2]).applyQuaternion(head.quaternion).add(head.position);
          else {
            const [x, y, z] = REACH[where];
            spot.set(x * side, y, z).sub(chest.userData.rest).applyQuaternion(chest.quaternion).add(chest.position);
          }
          goal.lerp(spot, free);
        }
        if (p.ragdoll) l.free = Math.max(free, p.ragdoll.hand(side > 0 ? 'L' : 'R', goal, root.position, (l.upper + l.lower) * .98, chest.position, dt));
      } else {
        goal.copy(end.userData.rest);
        goal.y += kick * .2;
        goal.x += side * kick * .07;
        l.free = kick;
      }
      // two bones to the goal, bending the way they do at rest; a reach that is too long stretches a little instead of letting go
      along.subVectors(goal, root.position);
      const far = Math.max(along.length(), .001), { upper, lower } = l;
      along.divideScalar(far);
      const reach = Math.min(far, upper + lower);
      const near = far >= upper + lower ? far * upper / (upper + lower) : (upper * upper - lower * lower + reach * reach) / (2 * reach);
      const out = far >= upper + lower ? 0 : Math.sqrt(Math.max(0, upper * upper - near * near));
      pole.copy(l.bend).applyQuaternion(parked);
      if (!arm) pole.addScaledVector(UP, .35);
      pole.addScaledVector(along, -pole.dot(along)).normalize();
      mid.position.copy(root.position).addScaledVector(along, near).addScaledVector(pole, out);
      if (!arm) {
        const open = Math.max(0, knee * side);
        mid.position.x += side * open * .1;
        mid.position.y += open * .05;
      }
      end.position.copy(goal);
      this.aim(root, l.first, mid.position, parked);
      this.aim(mid, l.second, end.position, arm ? parked : REST);
      if (arm) end.quaternion.copy(this.wheel.quaternion).slerp(mid.quaternion, l.free);
      else end.quaternion.setFromAxisAngle(X, -kick * .5);
    }
    this.trail(p, dt);
  }

  // carry a bone along with its parent; hands back its quaternion for the caller to set
  follow(bone, parent) {
    bone.position.subVectors(bone.userData.rest, parent.userData.rest).applyQuaternion(parent.quaternion).add(parent.position);
    return bone.quaternion.copy(parent.quaternion);
  }

  aim(bone, rest, target, base) {
    from.copy(rest).applyQuaternion(base);
    to.subVectors(target, bone.position).normalize();
    bone.quaternion.setFromUnitVectors(from, to).multiply(base);
  }

  // Loose bits lag behind the body on a soft spring and flap in the wind.
  trail({ roll = 0, pitch = 0, pace = 0, time = 0, fall = 0, slide = 0, magic = 0 }, dt) {
    const { hips, chest, head, tail_1, tail_2, tail_3, ear_L, ear_R, scarf, tuft } = this.bones, s = this.sway;
    s.z = clamp(s.z - (roll - s.roll) * 1.1, -.7, .7);
    s.x = clamp(s.x - (pitch - s.pitch) * .9 + (fall - s.fall) * .035, -.6, .6);
    Object.assign(s, { roll, pitch, fall });
    const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      s.vz += (-s.z * 130 - s.vz * 9) * h;
      s.vx += (-s.x * 130 - s.vx * 9) * h;
      s.z += s.vz * h;
      s.x += s.vx * h;
    }
    const flap = Math.sin(time * 19) * .07 * pace, wag = Math.sin(time * 2.3) * .06;
    const lifted = clamp(-fall * .03, 0, .5);  // falling: everything loose floats up
    if (tail_1) {
      let parent = hips;
      const tail = this.tail ??= [tail_1, tail_2, tail_3];
      for (let i = 0; i < 3; i++) {
        const bone = tail[i];
        this.follow(bone, parent).multiply(turn.setFromEuler(euler.set(s.x * .5 + lifted * .4 + pace * .06, (s.z * .9 + wag) * (i + 1) * .5 + flap * i * .4, s.z * .35)));
        parent = bone;
      }
    }
    for (let side = 1; side > -2; side -= 2) {
      const bone = side > 0 ? ear_L : ear_R;
      if (bone) this.follow(bone, head).multiply(turn.setFromEuler(euler.set(-s.x * .5 - pace * .16 + flap * .5, 0, s.z * .7 + side * (lifted + pace * .1 + flap * .4))));
    }
    if (scarf) this.follow(scarf, chest).multiply(turn.setFromEuler(euler.set(s.x * .8 + pace * .3 + lifted + flap * 1.6, s.z * 1.2 + flap, s.z * .4)));
    if (this.bones.beard_1) this.wizard({ roll, pace, time, slide, magic, flap, wag, lifted: clamp(lifted + magic * .55, 0, .8) });
    if (tuft) this.follow(tuft, head).multiply(turn.setFromEuler(euler.set(-s.x * .8 - pace * .3 + flap, 0, s.z)));
  }

  // Merlor: a hat tip that lags, a beard down his front and over his shoulder, long hair, a mantle, wide sleeves, a staff that
  // leans out of the way of his hat, and eyes that blink. Hanging things swing under their joint, flying ones stream behind it.
  wizard({ roll, pace, time, slide, magic, flap, wag, lifted }) {
    const b = this.bones, s = this.sway, { chest, head } = b;
    const bend = (bone, parent, x, y, z) => this.follow(bone, parent).multiply(turn.setFromEuler(euler.set(x, y, z)));
    bend(b.hat_1, head, -s.x * .5 - pace * .1 + flap * .25 - lifted * .1, 0, s.z * .45);
    bend(b.hat_2, b.hat_1, -s.x * .8 - pace * .22 + flap * .7 + lifted * .5, 0, s.z * .8 + wag * .4 * (1 - pace));
    // the front: hangs from the chin but lies on the chest, so it follows a bit of both and never swings into him
    this.follow(b.beard_1, head).slerp(chest.quaternion, .6).multiply(turn.setFromEuler(euler.set(clamp(s.x * .45 - lifted * .75, -.7, .03), 0, clamp(s.z * .5 - roll * .3, -.4, .4))));
    bend(b.beard_2, b.beard_1, clamp(s.x * .5 - lifted * .5 - Math.abs(flap) * .5, -.6, .02), 0, clamp(s.z * .5 - roll * .25, -.4, .4) + wag * .3);
    // over his shoulder and away: the faster, the straighter it flies
    const up = pace * .15 + s.x * .45 + lifted * .35;
    const { over = 0 } = this; // see behindShoulder in car.js
    bend(b.flow_1, chest, up * .7 * (1 - over) + over * .55, s.z * .35 + wag * .4, s.z * .15);
    bend(b.flow_2, b.flow_1, up * (1 - over) + over * .45 + flap * .5, s.z * .6 + wag * .7 + Math.sin(time * 11) * .05 * pace, 0);
    bend(b.flow_3, b.flow_2, up * 1.1 + flap * 1.1, s.z * .8 + wag + Math.sin(time * 11 - 1.1) * .11 * pace, 0);
    this.follow(b.mane_1, head).slerp(chest.quaternion, .5).multiply(turn.setFromEuler(euler.set(clamp(pace * .16 + s.x * .4 + lifted * .5, 0, .6), 0, clamp(s.z * .5 - roll * .2, -.35, .35))));
    bend(b.mane_2, b.mane_1, clamp(pace * .3 + s.x * .5 + lifted * .6 + flap * .8, 0, .8), 0, clamp(s.z * .6 - roll * .2, -.4, .4) + wag * .5);
    bend(b.cape, chest, clamp(pace * .16 + s.x * .4 + lifted * .7 + flap * .6, 0, .7), 0, s.z * .2);
    for (const [tag, side] of SIDES) bend(b[`sleeve_${tag}`], b[`fore_${tag}`], clamp(-s.x * .3 + pace * .12 + flap * .5 + lifted * .3, -.2, .4), 0, clamp(s.z * .3, -.2, .2) + side * lifted * .3);
    // blinks every few seconds, now and then twice
    const beat = (time + 2.4) % 9.7, shut = [4.1, 8.3, 8.62].some((at) => beat > at && beat < at + .13) ? 1 : 0;
    this.follow(b.lids, head);
    if (shut) b.lids.position.add(spot.set(0, 0, .078).applyQuaternion(head.quaternion));
    b.staff.quaternion.setFromEuler(euler.set(-Math.max(0, -s.x) * .08, 0, Math.max(0, -slide) * 1.5 + clamp(roll, 0, .5) * .4 + s.z * .05));
    if (this.shine) { // the crystal breathes, flares up every so often, and burns during a trick
      const flare = Math.max(0, Math.sin(time * .9)) ** 24;
      this.shine.material.color.setScalar(1.12 + Math.sin(time * 2.1) * .08 + flare * .75 + magic * 1.5);
    }
  }

  // Lowest point of the head (with ears, caps and snorkels) and hands after turning the kart by q round its middle (heights are above the wheels).
  lowest(q, middle) {
    if (!this.skeleton) return Infinity;
    const { head, hand_L, hand_R } = this.bones;
    spot.set(0, .2, 0).applyQuaternion(head.quaternion).add(head.position);
    let low = Infinity;
    if (this.bones.staff) { // a tall hat, a staff and a beard that may not brush the road either
      const { staff, hat_2, flow_3 } = this.bones;
      low = Math.min(this.height(hat_2.position, q, middle) - .26, this.height(flow_3.position, q, middle) - .32,
        this.height(spot.set(-.16, 1.08, -.04).applyQuaternion(staff.quaternion).add(staff.position), q, middle) - .1);
      spot.set(0, .2, 0).applyQuaternion(head.quaternion).add(head.position);
    }
    return Math.min(low, this.height(spot, q, middle) - .50, this.height(hand_L.position, q, middle) - .14, this.height(hand_R.position, q, middle) - .14);
  }
  height(point, q, middle) { return to.copy(point).add(this.seat).sub(middle).applyQuaternion(q).y + middle.y; }

  dispose() { this.skeleton?.dispose(); this.shine?.material.dispose(); }
}

const X = new THREE.Vector3(1, 0, 0);
const euler = new THREE.Euler(), turn = new THREE.Quaternion();
const goal = new THREE.Vector3(), spot = new THREE.Vector3(), along = new THREE.Vector3(), pole = new THREE.Vector3();
const from = new THREE.Vector3(), to = new THREE.Vector3();
