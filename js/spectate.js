import { DRIVERS, BOT_VEHICLES, combine } from './roster.js?v=20261228-clubhouse';

const GRID = 8;
// Every driver races independently. Keep the local player at the back of the grid.
export function lineUp(player, alone = false, random = Math.random) {
  const drivers = alone ? [player.driver] : DRIVERS.filter(d => d.id !== player?.driver.id);
  for (let i = drivers.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [drivers[i], drivers[j]] = [drivers[j], drivers[i]];
  }
  if (!alone) drivers.length = Math.min(drivers.length, player ? GRID - 1 : GRID); // more drivers than places on the grid
  if (player && !alone) drivers.push(player.driver);
  const painted = new Map(player ? [[player.vehicle.id, 1]] : []);
  return drivers.map(driver => {
    const you = player && driver.id === player.driver.id;
    const vehicle = you ? player.vehicle : BOT_VEHICLES[Math.floor(random() * BOT_VEHICLES.length)];
    const n = painted.get(vehicle.id) ?? 0;
    if (!you) painted.set(vehicle.id, n + 1);
    return { name: driver.name, ride: vehicle.name, stats: combine(driver, you ? player.tunedVehicle ?? vehicle : vehicle), player: you || undefined, driver, vehicle,
      paint: you ? player.paint : vehicle.paint[n % vehicle.paint.length] };
  });
}

export function spectatorCandidates(race) {
  return race.racers.filter(r => r !== race.player && r.finished === null);
}
export function chooseSpectator(race, current, delta = 0) {
  const list = spectatorCandidates(race);
  if (!list.length) return null;
  const i = list.indexOf(current);
  if (i < 0) return list.find(r => r.human) ?? list[0];
  return list[(i + delta + list.length) % list.length];
}
// Somebody who put the phone away is still connected, but isn't racing any more: nobody has to wait for that for ever.
const AWAY = 45, MOVED = 15; // seconds with fewer metres than that. Ask often: it only knows what it has seen
export function standsStill(race, racer) {
  if (racer.finished !== null) return false;
  if (!racer.seen || Math.abs(racer.progress - racer.seen.progress) > MOVED || race.time < racer.seen.time) racer.seen = { progress: racer.progress, time: Math.max(0, race.time) };
  return race.time - racer.seen.time > AWAY;
}
export function canReturnToLobby(race, players) {
  if (race.player?.finished == null) return false;
  const connected = new Set(players.map(p => p.id));
  return race.racers.filter(r => connected.has(r.owner) && r.finished === null).map(r => standsStill(race, r)).every(Boolean);
}
