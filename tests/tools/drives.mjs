// Real drives by the computer, recorded as the game does it: something to test the worldwide server with
const pen = new Proxy({}, { get: (_, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
const { Track } = await import('../../js/track.js'), { TRACKS } = await import('../../js/tracks.js'), { Race } = await import('../../js/race.js');
const { DRIVERS, VEHICLES, DIFFICULTIES } = await import('../../js/roster.js'), { lineUp } = await import('../../js/spectate.js');
const { fitUpgrades } = await import('../../js/garage-economy.js'), { encodeReplay } = await import('../../js/replay.js');
export { TRACKS };
export function drive(track, driver = 'cat', vehicle = 'kart', mods = []) {
  const ride = VEHICLES.find((v) => v.id === vehicle), player = { driver: DRIVERS.find((d) => d.id === driver), vehicle: ride, tunedVehicle: fitUpgrades(ride, mods), paint: {} };
  const race = new Race(new Track(TRACKS.find((t) => t.id === track)), lineUp(player, true), DIFFICULTIES[2]), you = race.player, frames = [], r = (n, k = 100) => Math.round(n * k) / k;
  you.autopilot = true;
  while (you.finished === null && race.time < 500) {
    race.step({ throttle: 0, brake: 0, steer: 0, drift: false }, 1 / 60); race.events.length = you.car.events.length = 0;
    if (race.time < 0 || (you.finished === null && race.time * 20 < frames.length)) continue;
    const { position: p, quaternion: q, steer, speed, drifting, boostLeft, slip, grounded, carryLeft, tier, boostTier } = you.car;
    frames.push([r(p.x), r(p.y), r(p.z), r(q.x, 1000), r(q.y, 1000), r(q.z, 1000), r(q.w, 1000), r(steer), r(speed, 10), Math.sign(drifting), boostLeft > 0 ? 1 : 0, r(slip || 0), grounded ? 1 : 0, carryLeft > 0 ? 1 : 0, drifting ? tier || 0 : boostLeft > 0 ? boostTier || 0 : 0]);
  }
  return { car: { track, driver, vehicle, mods }, frames, run: { time: you.finished, laps: you.laps, rescues: race.stats.rescues, replay: encodeReplay(frames, you.finished) } };
}
