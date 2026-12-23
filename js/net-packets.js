// What travels between the computers of an online race many times a second, as few bytes as possible.
// One kart is 42 bytes (45 in a Drift Challenge). As text it used to be about 170.
// Every kart carries the race clock of the moment it was measured, so it doesn't matter how long it was under way,
// through how many computers it went, or whether packets overtake each other.
import { TRICK_LIST, TUNING } from './car.js?v=20261225-moonlight';

export const PING = 1, PONG = 2, KARTS = 3;
export const KART_BYTES = 45, HEAD_BYTES = 5;
const SURFACES = ['road', 'grass', 'dirt', 'sand', 'snow', 'pavement', 'stairs'];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v); // NaN stays NaN: it becomes 0 in the packet
const LATE = 10; // seconds: the clock starts before 0, at the countdown

// a DataView without 24-bit numbers of its own
const put24 = (view, at, v) => { v = clamp(Math.round(v), -8388608, 8388607) || 0; view.setInt16(at, v >> 8); view.setUint8(at + 2, v & 255); };
const get24 = (view, at) => (view.getInt16(at) << 8) | view.getUint8(at + 2);
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Writes one kart at `at`, returns how many bytes it took.
export function writeKart(view, at, index, racer, time, scoring = false) {
  const { car } = racer, p = car.position, v = car.velocity;
  view.setUint8(at, (index & 15) | ((car.warps ?? 0) & 3) << 4 | (scoring ? 64 : 0));
  view.setUint32(at + 1, Math.max(0, Math.round((time + LATE) * 1000)));
  view.setUint16(at + 5, (car.drifting + 1) | (car.grounded ? 4 : 0) | car.tier << 3 | (car.boostLeft > 0 ? car.boostTier ?? 0 : 0) << 5 | (racer.finished !== null ? 128 : 0)
    | (Math.max(0, SURFACES.indexOf(car.surface)) << 8) | ((car.spinDirection ?? 1) > 0 ? 2048 : 0));
  put24(view, at + 7, p.x * 1000); put24(view, at + 10, p.y * 1000); put24(view, at + 13, p.z * 1000); // millimetres, up to 8 km from the middle
  view.setInt16(at + 16, angle(car.heading) * 10000);
  view.setInt8(at + 18, clamp(car.up.x, -1, 1) * 127); view.setInt8(at + 19, clamp(car.up.z, -1, 1) * 127);
  view.setInt16(at + 20, clamp(v.x * 200, -32000, 32000)); view.setInt16(at + 22, clamp(v.y * 200, -32000, 32000)); view.setInt16(at + 24, clamp(v.z * 200, -32000, 32000));
  view.setInt8(at + 26, clamp(car.yawRate * 14, -127, 127));
  view.setInt8(at + 27, clamp(car.steer, -1, 1) * 127);
  view.setInt8(at + 28, clamp(car.slip, -Math.PI, Math.PI) * 40);
  view.setInt8(at + 29, clamp(car.sideLoad, -1.5, 1.5) * 84); view.setInt8(at + 30, clamp(car.longLoad, -1.5, 1.5) * 84);
  view.setUint8(at + 31, clamp(Math.ceil(car.boostLeft * 50), 0, 255)); view.setUint8(at + 32, clamp(car.boostExtra * 8, 0, 255));
  view.setInt8(at + 33, car.trickName ? (TRICK_LIST.indexOf(car.trickName) + 1) * car.trickSide : 0);
  view.setUint8(at + 34, (Math.min(15, car.trick) << 4) | Math.round(clamp(car.rough, 0, 1) * 15));
  view.setUint8(at + 35, clamp(Math.ceil(car.spinLeft * 100), 0, 255)); view.setUint8(at + 36, clamp(Math.ceil(car.carryLeft * 100), 0, 255));
  view.setUint8(at + 37, clamp(car.draft * 100, 0, 255));
  view.setInt32(at + 38, clamp(Math.round(racer.progress * 100), -2147483648, 2147483647) || 0);
  if (!scoring) return 42;
  put24(view, at + 42, Math.min(8000000, Math.floor(racer.driftScore?.score ?? racer.netDrift ?? 0)));
  return 45;
}
export const kartBytes = (view, at) => (view.getUint8(at) & 64 ? 45 : 42);
export const kartIndex = (view, at) => view.getUint8(at) & 15;
export const kartTime = (view, at) => view.getUint32(at + 1) / 1000 - LATE;

// Reads one kart into an object that is used again and again. False when it is nonsense.
export function readKart(view, at, out) {
  if (at + 42 > view.byteLength || at + kartBytes(view, at) > view.byteLength) return false;
  const flags = view.getUint16(at + 5), trick = view.getInt8(at + 33), many = view.getUint8(at + 34);
  if ((flags & 3) === 3 || Math.abs(trick) > TRICK_LIST.length) return false;
  out.index = kartIndex(view, at); out.warps = (view.getUint8(at) >> 4) & 3; out.t = kartTime(view, at);
  out.drifting = (flags & 3) - 1; out.grounded = !!(flags & 4); out.tier = (flags >> 3) & 3; out.boostTier = (flags >> 5) & 3; out.finished = !!(flags & 128);
  out.surface = SURFACES[(flags >> 8) & 7] ?? 'road'; out.spinDirection = flags & 2048 ? 1 : -1;
  out.x = get24(view, at + 7) / 1000; out.y = get24(view, at + 10) / 1000; out.z = get24(view, at + 13) / 1000;
  out.heading = view.getInt16(at + 16) / 10000;
  out.ux = view.getInt8(at + 18) / 127; out.uz = view.getInt8(at + 19) / 127;
  out.vx = view.getInt16(at + 20) / 200; out.vy = view.getInt16(at + 22) / 200; out.vz = view.getInt16(at + 24) / 200;
  out.yawRate = view.getInt8(at + 26) / 14; out.steer = view.getInt8(at + 27) / 127; out.slip = view.getInt8(at + 28) / 40;
  out.sideLoad = view.getInt8(at + 29) / 84; out.longLoad = view.getInt8(at + 30) / 84;
  out.boostLeft = view.getUint8(at + 31) / 50; out.boostExtra = view.getUint8(at + 32) / 8;
  out.trick = trick; out.tricks = many >> 4; out.rough = (many & 15) / 15;
  out.spinLeft = view.getUint8(at + 35) / 100; out.carryLeft = view.getUint8(at + 36) / 100; out.draft = view.getUint8(at + 37) / 100;
  out.progress = view.getInt32(at + 38) / 100;
  out.score = view.getUint8(at) & 64 ? Math.max(0, get24(view, at + 42)) : null;
  return true;
}
export const chargeOf = (tier) => (tier ? TUNING.boostCharge[tier - 1] : 0);
export const newer = (a, b) => ((a - b) & 0xffff) !== 0 && ((a - b) & 0xffff) < 0x8000; // packet numbers start again after 65535

// The clock of the lobby, on every computer. Asks what time it is there and allows for the time the answer takes:
// the quickest answers are the most honest ones. goal = how far that clock is ahead of the one here, in milliseconds.
export class NetClock {
  constructor() { this.goal = 0; this.samples = []; this.known = false; this.rtt = 0; this.jitter = 0; this.base = Infinity; }
  // sent, received: this computer's clock. there: the other one's in between. All in milliseconds
  add(sent, there, received) {
    const rtt = received - sent;
    if (!(rtt >= 0) || !Number.isFinite(there)) return;
    this.samples.push({ rtt, offset: there - (sent + received) / 2, at: received });
    if (this.samples.length > 20) this.samples.shift();
    this.jitter += (Math.abs(rtt - this.rtt) - this.jitter) * (this.rtt ? 0.15 : 0);
    this.rtt = this.rtt ? this.rtt + (rtt - this.rtt) * 0.2 : rtt;
    let best = this.samples[0];
    for (const s of this.samples) if (s.rtt + (received - s.at) * 0.001 < best.rtt + (received - best.at) * 0.001) best = s;
    this.base = best.rtt;
    this.goal = best.offset;
    this.known = true;
  }
}
