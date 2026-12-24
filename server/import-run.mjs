// Puts one earlier time trial on the worldwide list, for the owner only. The server checks it like any other run.
//   node server/import-run.mjs <drift-critters-trials-backup.json> <track> <nickname> [server address]
// It asks for the secret (IMPORT_KEY), so that it never ends up in a file or in the history of the terminal. --check only looks at the run.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { encodeReplay } from '../js/replay.js';
import { unpackGhost } from '../js/storage.js';
import { checkCar, checkRun, TAKEN } from './check.js';
const roads = JSON.parse(readFileSync(new URL('./roads.json', import.meta.url), 'utf8'));

// older ghosts don't say how long each lap took, but the recording shows when the start line was crossed
export function lapsOf(ghost, track, rate = 20) {
  if (ghost.laps) return ghost.laps;
  const { start: [x0, z0, tx, tz], edge } = roads.tracks[track], along = (f) => (f[0] - x0) * tx + (f[2] - z0) * tz, over = [];
  for (let i = 1; i < ghost.frames.length; i++) {
    const [a, b] = [ghost.frames[i - 1], ghost.frames[i]], from = along(a), to = along(b), t = (i - 1 - from / (to - from)) / rate;
    if (from < 0 && to >= 0 && to - from < 13 && Math.abs((b[0] - x0) * tz - (b[2] - z0) * tx) < edge + 30 && t > (over.at(-1) ?? 0) + 10 && t < ghost.time - 10) over.push(t);
  }
  if (over.length !== 2) throw Error(`The recording crosses the start line ${over.length} times, not twice`);
  return [over[0], over[1] - over[0], ghost.time - over[1]];
}
export function runFrom(backup, track) {
  const part = (key) => JSON.parse(backup[`drift-critters-${key}`] ?? 'null'), ghost = TAKEN.map((version) => ({ version, n: version.split('-')[1] })).map((v) => ({ ...unpackGhost(part(`ghost-v${v.n}-${track}`)), ...v })).find((g) => g.frames?.length); // it goes on the list of the driving it was driven with
  if (!ghost?.frames?.length) throw Error(`No recording for ${track} in this file`);
  const row = part(`trial-board-v${ghost.n}`)?.[track]?.find((r) => Math.abs(r.time - ghost.time) < 1e-6), laps = lapsOf(ghost, track);
  if (row && Math.abs(Math.min(...laps) - row.lap) > 0.1) throw Error(`The best lap of the recording (${Math.min(...laps).toFixed(3)}) isn't the one that was written down (${row.lap.toFixed(3)})`);
  const car = checkCar({ track, driver: ghost.driver, vehicle: ghost.vehicle, mods: ghost.mods ?? [] });
  const run = { time: ghost.time, laps, rescues: ghost.rescues ?? row?.rescues ?? 0, replay: encodeReplay(ghost.frames, ghost.time) };
  checkRun(car, run);
  return { ...car, ...run, version: ghost.version };
}
if (process.argv[1]?.endsWith('import-run.mjs')) {
  const [file, track, nickname, server] = process.argv.slice(2).filter((a) => a !== '--check');
  const run = runFrom(JSON.parse(readFileSync(file, 'utf8')), track);
  console.log(`${track}: ${run.time.toFixed(3)} s, laps ${run.laps.map((t) => t.toFixed(3)).join(' / ')}, ${run.driver} in ${run.vehicle}, upgrades: ${run.mods.join(', ') || 'none'}, rescues: ${run.rescues}. The recording is complete and passes every check.`);
  if (!process.argv.includes('--check')) {
    const ask = createInterface({ input: process.stdin, output: process.stdout }), key = (await ask.question('IMPORT_KEY: ')).trim(); ask.close();
    const answer = await fetch(`${server}/api/import`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ nickname, ...run }) });
    console.log(answer.status, await answer.json());
  }
}
