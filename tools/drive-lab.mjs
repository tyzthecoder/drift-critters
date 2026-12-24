// The kart alone on an endless flat road: what the driving does, in numbers. Compare before and after changing TUNING in js/car.js.
//   node tools/drive-lab.mjs [folder of another version of the game] [driver vehicle [upgrades...]]      (needs three, see NOTES.md)
import * as THREE from 'three';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const UP = new THREE.Vector3(0, 1, 0), DT = 1 / 60, GAS = { throttle: 1, brake: 0, steer: 0, drift: false, device: 'keyboard' };
const road = (surface = 'road') => ({ pads: [], pushOut: () => null, raycastDown: (x, y, z, reach) => (y <= reach ? { y: 0, normal: UP, surface } : null) });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), deg = (a) => a * 180 / Math.PI;

export function measure({ Car, TUNING: T }, stats) {
  const flat = road(), grass = road('grass'), out = {};
  const make = (speed = 0) => { const car = new Car(stats); car.velocity.z = speed; for (let i = 0; i < 20; i++) car.step(speed ? GAS : { ...GAS, throttle: 0 }, DT, flat); return car; };
  const drive = (car, input, seconds, each = () => {}, world = flat) => { for (let i = 0; i < Math.round(seconds * 60); i++) { car.step({ ...GAS, ...input }, DT, world); if (each(i / 60 + DT, car) === false) break; } return car; };
  const travel = (car) => Math.atan2(car.velocity.x, car.velocity.z), top = make().topSpeed;
  const when = (car, input, done, most = 8) => { let at = null; drive(car, input, most, (t) => { if (done(car)) { at = t; return false; } }); return at ?? NaN; };

  for (const share of [0.3, 0.6, 0.9]) out[`0 to ${share * 100}% of top speed, s`] = when(make(), {}, (c) => c.speed > top * share);
  out['60 to 90%, s'] = out['0 to 90% of top speed, s'] - out['0 to 60% of top speed, s'];
  out['metres in the first 2 s'] = drive(make(), {}, 2).position.z;
  out['top speed, m/s'] = drive(make(), {}, 12).speed;
  { const car = make(top), z = car.position.z; when(car, { throttle: 0, brake: 1 }, (c) => c.speed < 0.5); out['braking distance from top speed, m'] = car.position.z - z; }

  for (const [name, speed] of [['12 m/s', 12], ['top speed', top]]) {
    const steady = drive(make(speed), { steer: 1, throttle: 0.6 }, 0.6).yawRate;
    out[`steering: s to 80% of the turn at ${name}`] = when(make(speed), { steer: 1, throttle: 0.6 }, (c) => c.yawRate > steady * 0.8);
  }
  { const car = drive(make(top), { steer: 1 }, 0.6), rate = car.yawRate; out['let go: s until the turn is 10%'] = when(car, {}, (c) => c.yawRate < rate * 0.1); }
  { const car = drive(make(top), { steer: 1 }, 0.6), rate = car.yawRate; out['left to right: s until 80% the other way'] = when(car, { steer: -1 }, (c) => c.yawRate < -rate * 0.8); }
  { const car = make(top); drive(car, { steer: 1 }, 4 * DT); drive(car, {}, 0.4); out['a 4-frame tap turns, degrees'] = deg(car.heading); }
  for (const steer of [0.3, 1]) { const car = drive(make(top), { steer }, 1.5); out[`speed kept in a turn, steer ${steer}`] = car.speed / top; if (steer === 1) out['turn radius at that speed, m'] = car.speed / car.yawRate; }

  for (const [name, speed] of [['18 m/s', 18], ['top speed', top]]) for (const [way, steer] of [['wide', -1], ['middle', 0], ['tight', 1]]) {
    const car = make(speed);
    let entry = NaN, jerk = 0, last = 0, turned = 0, from = travel(car);
    drive(car, { steer: 1, drift: true }, 0.4, (t) => { if (car.drifting && car.slip > 0.35 && !(entry > 0)) entry = t; jerk = Math.max(jerk, Math.abs(car.yawRate - last)); last = car.yawRate; });
    drive(car, { steer, drift: true }, 0.6);
    from = travel(car); const speed0 = car.speed;
    drive(car, { steer, drift: true }, 1, () => { turned += wrap(travel(car) - from); from = travel(car); });
    if (way === 'wide') { out[`drift from ${name}: s until 20 degrees`] = entry; out[`drift from ${name}: biggest yaw jump, rad/s in a frame`] = jerk; }
    out[`drift from ${name}, ${way}: path degrees a second`] = deg(turned);
    out[`drift from ${name}, ${way}: slide degrees`] = deg(car.slip);
    if (way === 'middle') out[`drift from ${name}: speed after 2 s`] = car.speed / top;
  }
  { // steering from one end to the other in a drift
    const car = make(top); drive(car, { steer: 1, drift: true }, 1); const a = car.slip; drive(car, { steer: -1, drift: true }, 1.2); const b = car.slip; drive(car, { steer: 1, drift: true }, 1);
    out['countersteer: s until half the change of angle'] = when(car, { steer: -1, drift: true }, (c) => c.slip < (a + b) / 2);
  }
  { // letting go
    const car = make(top); drive(car, { steer: 1, drift: true }, 1.2); const way = travel(car), head = car.heading; let side = 0, before = way, hook = 0;
    out['drift exit: s until the slide is under 5 degrees'] = when(car, {}, (c) => { hook = Math.max(hook, wrap(travel(c) - before) / DT); before = travel(c); side += Math.abs(c.velocity.x * Math.cos(c.heading) - c.velocity.z * Math.sin(c.heading)) * DT; return Math.abs(c.slip) < 0.087; });
    drive(car, {}, 0.5);
    out['drift exit: path still turns, degrees'] = deg(wrap(travel(car) - way)); out['drift exit: the nose turns, degrees'] = deg(wrap(car.heading - head));
    out['drift exit: quickest the path turns, degrees a second'] = deg(hook); out['drift exit: metres sideways'] = side; out['drift exit: speed 0.5 s later'] = car.speed / top;
  }
  { // one drift straight into the next
    const car = make(top); drive(car, { steer: 1, drift: true }, 1.2); drive(car, { steer: -1 }, 3 * DT);
    out['next drift the other way: s until 20 degrees'] = when(car, { steer: -1, drift: true }, (c) => c.drifting < 0 && c.slip < -0.35); out['next drift: speed'] = drive(car, { steer: -1, drift: true }, 0.5).speed / top;
  }
  for (const [tier, need] of T.boostCharge.entries()) { const car = make(top); let at = NaN; drive(car, { steer: 1, drift: true }, 6, (t) => { if (car.tier > tier && !(at > 0)) at = t; }); out[`tight drift: s until boost ${tier + 1}`] = at; }
  { const car = make(top); car.boost(14, 1.8, 3); let most = 0, z = car.position.z; drive(car, {}, 3, () => { most = Math.max(most, car.speed); }); out['purple boost: fastest'] = most / top; out['purple boost: metres won in 3 s'] = car.position.z - z - 3 * top; }
  { const car = make(top); drive(car, {}, 0.25, undefined, grass); drive(car, {}, 0.5); out['speed after 0.25 s on the grass and 0.5 s back'] = car.speed / top; }
  { const car = make(top); drive(car, {}, 1.5, undefined, grass); out['speed after 1.5 s on the grass'] = car.speed / top; }
  return out;
}
if (process.argv[1]?.endsWith('drive-lab.mjs')) {
  const args = process.argv.slice(2), other = args.length && existsSync(args[0]) ? args.shift() : null;
  const { DRIVERS, VEHICLES, combine } = await import('../js/roster.js'), { fitUpgrades } = await import('../js/garage-economy.js');
  const stats = args.length ? combine(DRIVERS.find((d) => d.id === args[0]), fitUpgrades(VEHICLES.find((v) => v.id === args[1]), args.slice(2))) : undefined;
  const now = measure(await import('../js/car.js'), stats), then = other && measure(await import(pathToFileURL(`${other}/js/car.js`).href), stats);
  for (const [name, value] of Object.entries(now)) console.log(name.padEnd(58), then ? then[name].toFixed(3).padStart(9) : '', value.toFixed(3).padStart(9));
}
