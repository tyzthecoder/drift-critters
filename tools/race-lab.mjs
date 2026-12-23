// Whole races of eight opponents on every map and level: does everybody finish, who gets put back where, and which way do they go?
//   node tools/race-lab.mjs [maps...]
const pen = new Proxy({}, { get: (_, k) => (/Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
const { Track } = await import('../js/track.js'), { TRACKS } = await import('../js/tracks.js'), { Race } = await import('../js/race.js');
const { DRIVERS, BOT_VEHICLES, DIFFICULTIES, combine } = await import('../js/roster.js');
const only = process.argv.slice(2);
for (const plan of TRACKS.filter((t) => !only.length || only.includes(t.id))) for (const level of DIFFICULTIES) {
  const track = new Track(plan), taken = new Map(), back = [];
  let seed = 11; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, real = Math.random; Math.random = random;
  const race = new Race(track, Array.from({ length: 8 }, (_, i) => ({ stats: combine(DRIVERS[i], BOT_VEHICLES[i % BOT_VEHICLES.length]) })), level, random), was = race.racers.map(() => null);
  while (race.time < 330 && race.racers.some((r) => r.finished === null)) {
    race.step(null, 1 / 60);
    for (const e of race.events.splice(0)) if (e.type === 'respawn') back.push(Math.round(((e.racer.progress % track.length) + track.length) % track.length));
    race.racers.forEach((r, i) => { r.car.events.length = 0; if (r.on !== was[i]) { if (r.on) taken.set(r.on, (taken.get(r.on) ?? 0) + 1); was[i] = r.on; } });
  }
  Math.random = real;
  const times = race.racers.map((r) => r.finished ?? 999).sort((a, b) => a - b);
  console.log(`${plan.id.padEnd(10)} ${level.id.padEnd(7)} ${times[0].toFixed(0)}-${times[7].toFixed(0)} s  routes ${track.cuts.map((c) => `${taken.get(c) ?? 0}/24`).join(' ')}  put back ${back.length}${back.length ? ` at ${back.join(', ')}` : ''}${times[7] === 999 ? '  NOT EVERYBODY FINISHED' : ''}`);
}
