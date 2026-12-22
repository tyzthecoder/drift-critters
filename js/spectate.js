import { DRIVERS, VEHICLES, combine } from './roster.js';

const GRID = 8;
// Every driver races independently. Keep the local player at the back of the grid.
export function lineUp(player, alone = false, random = Math.random) {
  const drivers = alone ? [player.driver] : DRIVERS.filter(d => d !== player?.driver);
  for (let i = drivers.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [drivers[i], drivers[j]] = [drivers[j], drivers[i]];
  }
  if (!alone) drivers.length = Math.min(drivers.length, player ? GRID - 1 : GRID); // more drivers than places on the grid
  if (player && !alone) drivers.push(player.driver);
  const painted = new Map(player ? [[player.vehicle, 1]] : []);
  return drivers.map(driver => {
    const you = player && driver === player.driver;
    const vehicle = you ? player.vehicle : VEHICLES[Math.floor(random() * VEHICLES.length)];
    const n = painted.get(vehicle) ?? 0;
    if (!you) painted.set(vehicle, n + 1);
    return { name: driver.name, ride: vehicle.name, stats: combine(driver, vehicle), player: you || undefined, driver, vehicle,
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
export function canReturnToLobby(race, players) {
  const connected = new Set(players.map(p => p.id));
  return race.player?.finished != null && !race.racers.some(r => connected.has(r.owner) && r.finished === null);
}
