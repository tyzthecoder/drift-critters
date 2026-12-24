// Personal Time Trial rankings. Kept separate by physics revision so slower or faster
// handling changes never silently invalidate a previous best or ghost.
import { keep, readJson } from './storage.js?v=20261229-worldwide';
import { cleanMods } from './garage-economy.js?v=20261229-worldwide';
export const TRIAL_BOARD_KEY = 'drift-critters-trial-board-v6';
const LIMIT = 10;
const id = s => typeof s === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(s);
const seconds = s => Number.isFinite(s) && s > 0 && s < 3600;
function valid(run) {
  return run && seconds(run.time) && seconds(run.lap) && run.lap <= run.time &&
    id(run.driver) && id(run.vehicle) && Number.isInteger(run.rescues) && run.rescues >= 0;
}
export function normalize(run) {
  const mods = cleanMods(run.mods); // none on runs from when time trials had no upgrades
  return {time: run.time, lap: run.lap, driver: run.driver, vehicle: run.vehicle, rescues: run.rescues, ...(mods.length ? {mods} : {})};
}
export function loadTrialBoard(storage, key = TRIAL_BOARD_KEY) {
  const board = {};
  try {
    const saved = readJson(key, storage);
    for (const [track, rows] of Object.entries(saved ?? {})) {
      if (!id(track) || !Array.isArray(rows)) continue;
      board[track] = rows.filter(valid).map(normalize).sort((a,b) => a.time-b.time).slice(0,LIMIT);
    }
  } catch { /* unavailable or damaged storage */ }
  return board;
}
export function saveTrialBoard(board, storage) {
  return keep(TRIAL_BOARD_KEY, JSON.stringify(board), storage);
}
export function rankTrial(board, track, run) {
  if (!id(track) || !valid(run)) return {board, rank: null};
  const next = {...board};
  const rows = [...(board[track] ?? [])].filter(valid);
  const entry = normalize(run);
  rows.push(entry);
  rows.sort((a,b) => a.time-b.time);
  const index = rows.indexOf(entry);
  next[track] = rows.slice(0,LIMIT);
  return {board:next, rank:index < LIMIT ? index+1 : null};
}
