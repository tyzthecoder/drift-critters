// What a driver does in the clubhouse while you look at them. Everybody has a way of sitting, a few habits that come round at
// uneven moments, and one greeting for when you pick them. All of it ends up as angles for DriverPose, nothing is baked.
//   pose: roll, pitch, yaw (upper body), headRoll, headPitch, headYaw, slide, lift, shift, knee, kick, magic: see driver-pose.js
//   L, R: [how far the hand is off the wheel 0..1, where to]. ear: [left, right]. tail: [sideways, up]. shut: eyes 0..1. wink: one eye
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hold = (u, a = .2, b = .75) => smooth(0, a, u) * (1 - smooth(b, 1, u)); // in, stay, out
const { sin, cos, abs, max, min, PI } = Math;
const drift = (t, seed) => sin(t * .41 + seed) * .55 + sin(t * .93 + seed * 2.3) * .3 + sin(t * 1.71 + seed * 5.1) * .15; // never quite repeats

const CHEEK = [.055, .015, .238], BROW = [.1, .13, .25], CHIN = [.03, -.2, .27]; // beside the head, in the head's own space

// look: how much they care about you. quick: how fast the body follows (sloth 2, skeleton 15). breath: [how often, how deep]
// blink: seconds between two blinks. rest: seconds between two habits
export const PARTS = {
  cat: { look: .85, quick: 8, breath: [1.9, 1], blink: 3.4, rest: [1.6, 3.6],
    idle: (t) => ({ headRoll: .1 * drift(t, 1), tail: [.8 * sin(t * 1.1), .5 + .15 * sin(t * .7)] }),
    hello: [1.5, (u, t) => { const w = hold(u, .16, .7); return { lift: .05 * w, pitch: -.1 * w, headRoll: -.24 * w, headPitch: -.1 * w, R: [w, 'up'], roll: .07 * w * sin(t * 13), ear: [.12 * w, .12 * w], tail: [sin(t * 9) * w, .35 * w] }; }],
    habits: [
      [2.6, (u, t) => { const w = hold(u, .22, .8); return { headRoll: -.16 * w, headPitch: .1 * w, L: [w, [CHEEK[0], CHEEK[1] + .03 * sin(t * 17) * w, CHEEK[2]]], shut: smooth(.3, .4, u) * (1 - smooth(.7, .8, u)) }; }], // washes his cheek
      [2.2, (u) => { const w = hold(u); return { headYaw: .5 * w * sin(u * 11), headPitch: -.22 * w + .12 * w * sin(u * 17), headRoll: .1 * w * cos(u * 9), ear: [.1 * w, -.1 * w] }; }], // there is a fly
      [1.6, (u) => { const w = hold(u, .3, .6); return { headRoll: .34 * w, headYaw: -.05 * w, ear: [0, .2 * w] }; }]] }, // sorry, what?
  dog: { look: .7, quick: 5, breath: [1.2, 1.9], blink: 2.6, rest: [1, 2.4],
    idle: (t) => ({ headPitch: .1, pitch: .05, headRoll: .06 * drift(t, 4), tail: [.25 * sin(t * 1.6), 0], shut: .25 }),
    hello: [1.7, (u, t) => { const w = hold(u, .1, .75); return { headPitch: -.26 * w, pitch: -.12 * w, lift: .035 * w, headRoll: .1 * w * sin(t * 7), tail: [1.1 * sin(t * 17) * w, .3 * w], ear: [.16 * w, .16 * w], shut: -.25 * w }; }],
    habits: [
      [4.2, (u) => { const down = smooth(0, .68, u) * (1 - smooth(.7, .76, u)), up = hold(max(0, (u - .7) / .3), .15, .5); return { headPitch: .42 * down - .24 * up, pitch: .13 * down - .1 * up, headRoll: .16 * down, shut: .75 * smooth(.1, .5, u) * (1 - smooth(.69, .73, u)), ear: [.25 * up, .25 * up] }; }], // nods off, wakes up
      [2.4, (u, t) => { const w = hold(u); return { tail: [.9 * sin(t * 13) * w, .2 * w], headRoll: -.2 * w, headPitch: -.1 * w }; }],
      [1.1, (u, t) => { const w = hold(u, .2, .7); return { headRoll: .3 * w * sin(t * 27), ear: [.2 * w, .2 * w], shut: .7 * w }; }]] }, // shakes his ears out
  skeleton: { look: 1, quick: 15, breath: [0, 0], blink: 0, rest: [1.3, 3],
    idle: (t) => ({ roll: .012 * sin(t * 31) * max(0, sin(t * .9)), headRoll: .05 * drift(t, 7) }),
    hello: [1.5, (u, t) => { const w = hold(u, .1, .8); return { headYaw: PI * 2 * smooth(.12, .62, u), lift: .06 * w, L: [w, 'wide'], R: [w, 'wide'], roll: .06 * w * sin(t * 34) }; }], // once right round
    habits: [
      [3, (u) => { const w = smooth(.05, .6, u) * (1 - smooth(.86, .9, u)); return { headYaw: -1.5 * w, headRoll: .1 * w }; }], // turns further than a neck should, snaps back
      [1.3, (u, t) => { const w = hold(u); return { roll: .06 * w * sin(t * 41), headRoll: .13 * w * sin(t * 37), headPitch: .05 * w * cos(t * 33) }; }], // rattles
      [2, (u) => { const w = hold(u, .25, .7); return { headRoll: .45 * w, headPitch: .1 * w, L: [w * .9, 'up'] }; }]] },
  elf: { look: .6, quick: 8, breath: [1.7, 1], blink: 3.1, rest: [1.4, 3],
    idle: (t) => ({ headPitch: .07 + .04 * drift(t, 2), yaw: .04 * drift(t, 9) }),
    hello: [1.5, (u) => { const w = hold(u, .18, .7); return { R: [w, BROW], headPitch: -.08 * w + .12 * hold(u, .5, .6), pitch: -.06 * w, headRoll: -.06 * w }; }], // touches his cap
    habits: [
      [3.4, (u, t) => { const w = hold(u, .24, .78); return { roll: -.38 * w, slide: .07 * w, headPitch: .34 * w, headYaw: -.1 * w + .16 * w * sin(t * 2.4), yaw: .12 * w, L: [w, 'down'] }; }], // leans out to listen to a wheel
      [1.9, (u, t) => { const w = hold(u, .25, .75); return { R: [w, [BROW[0] - .1 * u, BROW[1], BROW[2]]], headPitch: -.1 * w, shut: w * .8 }; }], // wipes his forehead
      [1.4, (u) => { const w = hold(u); return { headPitch: .1 * w + .1 * w * sin(u * 19) }; }]] }, // yes, that will hold
  toucan: { look: .12, quick: 6, breath: [1.5, .8], blink: 3.8, rest: [1.8, 4],
    idle: (t) => ({ pitch: -.07, headPitch: .06 + .035 * sin(t * 5.2), headYaw: -.16 + .1 * drift(t, 3), roll: .03 * sin(t * 2.6) }), // there is music on
    hello: [1.6, (u) => { const w = hold(u, .25, .6); return { headYaw: .62 * w, headPitch: -.2 * hold(u, .4, .55), headRoll: .06 * w }; }], // a nod. That's all you get
    habits: [
      [2.1, (u) => { const w = hold(u, .24, .7); return { R: [w, BROW], headPitch: .12 * w, headYaw: .1 * w }; }], // cap down
      [2.6, (u) => { const w = hold(u, .3, .7); return { headYaw: .6 * w, headPitch: -.03 * w }; }], // a look out of the corner of his eye
      [2.4, (u) => { const w = hold(u); return { pitch: -.12 * w, headPitch: -.26 * w, shut: w }; }]] },
  sloth: { look: .75, quick: 2, breath: [.8, 2], blink: 5, rest: [2, 4], slow: true,
    idle: (t) => ({ pitch: -.1, headRoll: .12 * sin(t * .5), headPitch: .04 }),
    hello: [4.2, (u, t) => { const w = hold(u, .4, .7); return { R: [w, 'up'], headRoll: .14 * w, roll: .1 * w * sin(t * 2.2) }; }], // the wave gets there in the end
    habits: [
      [5, (u) => { const w = hold(u, .35, .75); return { pitch: -.3 * w, headPitch: -.3 * w, shut: w, R: [w, 'down'] }; }],
      [4.4, (u) => { const w = hold(u, .4, .7); return { headYaw: -.55 * w, headRoll: -.1 * w }; }],
      [4.6, (u) => { const w = hold(u, .4, .65); return { L: [w, CHEEK], headRoll: -.16 * w }; }]] },
  frog: { look: 1, quick: 10, breath: [1.4, 1.5], blink: 4.2, rest: [1.2, 2.6],
    idle: (t) => ({ pitch: -.09, headPitch: -.07, lift: .012, headRoll: .04 * drift(t, 5) }),
    hello: [1.7, (u, t) => { const w = hold(u, .14, .78); return { L: [w, 'up'], R: [w, 'up'], pitch: -.16 * w, headPitch: -.06 * w, lift: .07 * w + .012 * w * sin(t * 15), headYaw: .1 * w * sin(t * 4) }; }],
    habits: [
      [1.7, (u) => { const w = hold(u, .25, .7); return { headRoll: -.17 * w, headPitch: .02 * w, wink: u > .34 && u < .6 ? 1 : 0 }; }],
      [2.5, (u, t) => { const w = hold(u); return { R: [w, 'up'], headYaw: -.75 * w, headPitch: .1 * w, roll: .05 * w * sin(t * 9) }; }], // admires his own arm
      [2, (u) => { const w = hold(u); return { L: [w, BROW], headPitch: -.12 * w, headYaw: .08 * w }; }]] }, // the hair
  otter: { look: .8, quick: 3.4, breath: [1, 1.2], blink: 6, rest: [1.4, 3],
    idle: (t) => ({ lift: .022 + .016 * sin(t * 1.3), headRoll: .17 * sin(t * .62), roll: .035 * sin(t * .8), headPitch: -.03 }), // not quite sitting
    hello: [2.4, (u, t) => { const w = hold(u, .3, .7); return { lift: .16 * w, L: [w, 'wide'], R: [w, 'wide'], kick: .5 * w, headRoll: .1 * w * sin(t * 3), headPitch: -.12 * w }; }], // floats up
    habits: [
      [2.8, (u) => { const w = hold(u, .3, .7); return { headRoll: .5 * w }; }],
      [3, (u) => { const w = hold(u, .3, .75); return { headPitch: -.36 * w, headYaw: -.3 * w }; }], // looks for home
      [2.4, (u) => { const w = hold(u, .3, .65); return { pitch: .15 * w, headPitch: .06 * w, R: [w, CHIN] }; }]] },
  starsky: { look: .95, quick: 7, breath: [1.6, 1.1], blink: 5.2, rest: [2.2, 4.4],
    idle: (t) => ({ headPitch: .07, pitch: .03, headRoll: .03 * drift(t, 6), tail: [flick(t), .5] }),
    hello: [1.6, (u, t) => { const w = hold(u, .14, .72); return { pitch: .16 * w, headPitch: .04 * w, headRoll: -.09 * w, rev: w, ear: [-.16 * w, -.16 * w], roll: .012 * w * sin(t * 40) }; }], // leans in and revs
    habits: [
      [2.4, (u, t) => { const w = hold(u, .22, .78); return { headRoll: -.13 * w, headPitch: -.06 * w, L: [w, [CHEEK[0], CHEEK[1] + .027 * sin(t * 23) * w, CHEEK[2]]] }; }],
      [2.6, (u) => ({ shut: hold(u, .35, .6) })], // a slow blink. That's affection
      [2.2, (u) => { const w = hold(u, .2, .75); return { headYaw: -.62 * w, headPitch: .04 * w, ear: [.22 * hold(u, .3, .4), 0] }; }]] },
  merlor: { look: .6, quick: 4, breath: [1.1, 1.3], blink: 0, rest: [1.8, 3.6],
    idle: (t) => ({ headPitch: .05 + .03 * drift(t, 8), headRoll: .05 * drift(t, 11) }),
    hello: [2.4, (u, t) => { const w = hold(u, .25, .72); return { L: [w, 'cast'], pitch: -.12 * w, headPitch: -.16 * w, lift: .05 * w, magic: w * (.7 + .3 * sin(t * 9)) }; }],
    habits: [
      [3.2, (u, t) => { const w = hold(u, .25, .75); return { R: [w, [CHIN[0], CHIN[1] - .05 * sin(t * 2.6), CHIN[2]]], headPitch: .06 * w, headRoll: .06 * w }; }], // strokes his beard
      [2.8, (u) => { const w = hold(u, .3, .6); return { pitch: .12 * w, headPitch: .06 * w, headYaw: .1 * w, headRoll: -.07 * w }; }], // now who are you again
      [3, (u) => { const w = hold(u, .3, .7); return { headPitch: -.2 * w, headYaw: -.36 * w, magic: .35 * w }; }]] },
};
// Starsky's tail: a second still on one side, then briskly across
function flick(t) { const at = t % 2.9; return at < 1.45 ? -1 + 2 * smooth(1.2, 1.45, at) : 1 - 2 * smooth(2.65, 2.9, at); }

const KEYS = ['roll', 'pitch', 'yaw', 'headRoll', 'headPitch', 'headYaw', 'slide', 'lift', 'shift', 'knee', 'kick', 'magic', 'rev'];
export class Acting {
  constructor(id, random = Math.random) {
    this.part = PARTS[id] ?? PARTS.cat; this.random = random;
    this.time = random() * 20; this.wait = 1.5; this.running = []; this.lastHabit = -1;
    this.blinkIn = 1 + random() * 2; this.blinkAt = -1;
    this.now = { ...Object.fromEntries(KEYS.map((k) => [k, 0])), ear: [0, 0], tail: [0, 0], hands: {}, shut: 0, wink: 0 };
    this.free = { L: 0, R: 0 }; this.where = { L: 'up', R: 'up' };
  }
  start([length, play]) { for (const r of this.running) r.ending = true; this.running.push({ length, play, at: 0, gain: 1 }); }
  hello() { this.start(this.part.hello); this.wait = this.part.rest[0] + 1; }

  // gaze: which way the camera is, seen from the driver's seat (radians). still: reduced motion, only breathing and blinking
  update(dt, gaze = 0, still = false) {
    const { part, now, random } = this;
    this.time += dt;
    const t = this.time, body = Object.fromEntries(KEYS.map((k) => [k, 0])), ear = [0, 0], tail = [0, 0], hand = { L: 0, R: 0 };
    let shut = 0, wink = 0;
    const add = (p, w = 1) => {
      for (const k of KEYS) body[k] += (p[k] ?? 0) * w;
      for (const i of [0, 1]) { ear[i] += (p.ear?.[i] ?? 0) * w; tail[i] += (p.tail?.[i] ?? 0) * w; }
      for (const side of ['L', 'R']) if (p[side]) { hand[side] = max(hand[side], p[side][0] * w); this.where[side] = p[side][1]; }
      shut += (p.shut ?? 0) * w; wink = max(wink, p.wink ?? 0);
    };
    body.headYaw = max(-.8, min(.8, gaze)) * part.look;
    body.yaw = body.headYaw * .22;
    const lungs = sin(t * part.breath[0]) * part.breath[1];
    body.lift += .004 * lungs; body.pitch += .01 * lungs; body.headPitch -= .008 * lungs;
    if (still) this.running.length = 0;
    else {
      add(part.idle(t));
      if (!this.running.length && (this.wait -= dt) <= 0) {
        let next = Math.floor(random() * part.habits.length);
        if (next === this.lastHabit) next = (next + 1) % part.habits.length;
        this.lastHabit = next; this.start(part.habits[next]);
        this.wait = part.rest[0] + random() * (part.rest[1] - part.rest[0]);
      }
    }
    for (const r of this.running) {
      r.at += dt; if (r.ending) r.gain -= dt * 5; // something else started: let go of this one quickly
      add(r.play(min(1, r.at / r.length), t), max(0, r.gain));
    }
    this.running = this.running.filter((r) => r.at < r.length && r.gain > 0);

    // The body follows what it's asked for at its own pace. That is what makes one of them snappy and another one sleepy.
    const k = 1 - Math.exp(-part.quick * 1.6 * dt), snap = 1 - Math.exp(-22 * dt);
    if (abs(body.headYaw) > PI) now.headYaw = body.headYaw; else if (abs(now.headYaw) > PI + .5) now.headYaw -= PI * 2 * Math.sign(now.headYaw); // been right round
    for (const key of KEYS) now[key] += (body[key] - now[key]) * (key === 'headYaw' && part === PARTS.skeleton ? snap : k);
    for (const i of [0, 1]) { now.ear[i] += (ear[i] - now.ear[i]) * snap; now.tail[i] += (tail[i] - now.tail[i]) * snap; }
    now.hands = {};
    for (const side of ['L', 'R']) { this.free[side] += (hand[side] - this.free[side]) * max(k, .5 * snap * (part.slow ? .3 : 1)); if (this.free[side] > .004) now.hands[side] = [this.free[side], this.where[side]]; }
    if (part.blink) {
      if (this.blinkAt < 0 && (this.blinkIn -= dt) <= 0) this.blinkAt = 0;
      if (this.blinkAt >= 0) {
        this.blinkAt += dt; const long = part.slow ? .5 : .16;
        shut = max(shut, sin(min(1, this.blinkAt / long) * PI) * 1.3);
        if (this.blinkAt > long) { this.blinkAt = -1; this.blinkIn = random() < .16 ? .12 : part.blink * (.5 + random()); }
      }
    }
    now.shut = max(0, shut); now.wink = wink;
    return now;
  }
}
