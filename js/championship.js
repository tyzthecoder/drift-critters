// Grand Prix rules, without any screens: which maps, the points table between races, trophies, and what you have won so far.
// Used by the single player championship (main.js) and by the online one (online-modes.js).
import { CUPS, TRACKS, nowCalled } from './tracks.js?v=20261228-clubhouse';
import { keep, readJson } from './storage.js?v=20261228-clubhouse';
import { combine } from './roster.js?v=20261228-clubhouse';

export const POINTS = [15, 12, 10, 8, 6, 4, 2, 1]; // per finishing place
export const CUSTOM = 'custom';
export const CUSTOM_RACES = { least: 2, most: 8, usual: 4 };
export const TROPHIES = [
  { id: 'gold', name: 'Gold trophy', color: '#f2c94c', deep: '#b98420' },
  { id: 'silver', name: 'Silver trophy', color: '#d5dee6', deep: '#8fa0ad' },
  { id: 'bronze', name: 'Bronze trophy', color: '#d9935a', deep: '#98592f' },
];
export const trophyOf = (place) => TROPHIES[place - 1] ?? null;

const known = (id) => TRACKS.some((t) => t.id === id);
export const cleanTracks = (ids) => (Array.isArray(ids) ? [...new Set(ids.map(nowCalled).filter(known))].slice(0, CUSTOM_RACES.most) : []);
// the player's own cup looks like any other one
export function customCup(ids) {
  const tracks = cleanTracks(ids);
  return { id: CUSTOM, name: 'Custom Grand Prix', about: 'Your maps, your order', color: '#58aea6', deep: '#1f4f50', light: '#d8f7ee', tracks };
}
export const cupById = (id, custom = []) => (id === CUSTOM ? customCup(custom) : CUPS.find((c) => c.id === id) ?? CUPS[0]);
export const playable = (cup) => cup.tracks.length >= CUSTOM_RACES.least;

// ---- the table. A championship is { totals: Map(who -> points), places: Map(who -> [place of every race]) }, who = any key
export const freshTable = () => ({ totals: new Map(), places: new Map() });
// adds a finished race. order: who came first, second...
export function addRace(table, order) {
  order.forEach((who, i) => {
    table.totals.set(who, (table.totals.get(who) ?? 0) + (POINTS[i] ?? 0));
    table.places.set(who, [...(table.places.get(who) ?? []), i + 1]);
  });
  return table;
}
// Most points first. The same number: more wins, then more second places and so on, then whoever did better in the last race.
export function compare(table, a, b) {
  const points = (table.totals.get(b) ?? 0) - (table.totals.get(a) ?? 0);
  if (points) return points;
  const x = table.places.get(a) ?? [], y = table.places.get(b) ?? [];
  for (let place = 1; place <= POINTS.length; place++) {
    const more = y.filter((p) => p === place).length - x.filter((p) => p === place).length;
    if (more) return more;
  }
  return (x.at(-1) ?? 99) - (y.at(-1) ?? 99);
}
const upTo = (table, races) => { // the table as it was after so many races
  const old = freshTable();
  for (const [who, places] of table.places) { const list = places.slice(0, races); old.places.set(who, list); old.totals.set(who, list.reduce((sum, p) => sum + (POINTS[p - 1] ?? 0), 0)); }
  return old;
};
// rows for the screen between two races: { who, place, points, gained, moved: places won (+) or lost (-) since the last race, last }
export function standings(table) {
  const races = Math.max(0, ...[...table.places.values()].map((p) => p.length)), now = [...table.places.keys()].sort((a, b) => compare(table, a, b));
  const before = upTo(table, races - 1), old = [...table.places.keys()].sort((a, b) => compare(before, a, b));
  return now.map((who, i) => {
    const last = table.places.get(who).at(-1);
    return { who, place: i + 1, points: table.totals.get(who), last, gained: POINTS[last - 1] ?? 0, moved: races > 1 ? old.indexOf(who) - i : 0, wins: table.places.get(who).filter((p) => p === 1).length };
  });
}
export const mostPoints = (races) => races * POINTS[0];

// ---- what you have won, kept on this device: the best result per cup and difficulty, and the last championships
export const HISTORY_KEY = 'drift-critters-cups-v1';
export const HISTORY_LENGTH = 30;
const LEVELS = ['easy', 'normal', 'hard', 'online'];
const whole = (n, low, high) => Number.isInteger(n) && n >= low && n <= high;
const cupIds = () => [...CUPS.map((c) => c.id), CUSTOM];
export const freshHistory = () => ({ best: {}, log: [], done: 0 });
const entryOk = (e) => e && typeof e === 'object' && cupIds().includes(e.cup) && LEVELS.includes(e.level) && whole(e.place, 1, 8) && whole(e.points, 0, 8 * POINTS[0]) && whole(e.races, 1, CUSTOM_RACES.most) && whole(e.when, 0, 1e14) && typeof e.driver === 'string' && /^[a-z]{1,20}$/.test(e.driver);
const tidy = ({ cup, level, place, points, races, when, driver }) => ({ cup, level, place, points, races, when, driver });
const bestOk = (b) => b && typeof b === 'object' && whole(b.place, 1, 8) && whole(b.points, 0, 8 * POINTS[0]) && whole(b.wins, 0, 1e6) && whole(b.runs, 1, 1e6);
// strict: throws when something is wrong (importing a save file). Otherwise leaves it out.
export function validateHistory(value, strict = false) {
  const out = freshHistory(), wrong = () => { if (strict) throw Error('Invalid championship history'); };
  if (!value || typeof value !== 'object' || Array.isArray(value)) { wrong(); return out; }
  for (const [key, b] of Object.entries(value.best ?? {})) {
    const [cup, level] = key.split('-');
    if (!cupIds().includes(cup) || !LEVELS.includes(level) || !bestOk(b)) { wrong(); continue; }
    out.best[key] = { place: b.place, points: b.points, wins: b.wins, runs: b.runs };
  }
  if (value.log !== undefined && !Array.isArray(value.log)) wrong();
  for (const e of Array.isArray(value.log) ? value.log.slice(0, HISTORY_LENGTH) : []) { if (entryOk(e)) out.log.push(tidy(e)); else wrong(); }
  out.done = whole(value.done, 0, 1e6) ? Math.max(value.done, out.log.length) : out.log.length;
  return out;
}
export function loadHistory(storage) { try { return validateHistory(readJson(HISTORY_KEY, storage) ?? {}); } catch { return freshHistory(); } }
export function saveHistory(history, storage) { return keep(HISTORY_KEY, JSON.stringify(history), storage); }
// a finished championship: gives { history, better: true when it is a new best result }
export function recordResult(history, result) {
  if (!entryOk(result)) return { history, better: false };
  const key = `${result.cup}-${result.level}`, old = history.best[key];
  const better = !old || result.place < old.place || (result.place === old.place && result.points > old.points);
  const best = { place: Math.min(old?.place ?? 8, result.place), points: Math.max(old?.points ?? 0, result.points), wins: (old?.wins ?? 0) + (result.place === 1 ? 1 : 0), runs: (old?.runs ?? 0) + 1 };
  return { better, history: { best: { ...history.best, [key]: best }, log: [tidy(result), ...history.log].slice(0, HISTORY_LENGTH), done: history.done + 1 } };
}
// two devices: the best of both, no championship twice
export function mergeHistory(a, b) {
  const out = freshHistory();
  for (const key of new Set([...Object.keys(a.best), ...Object.keys(b.best)])) {
    const x = a.best[key], y = b.best[key];
    out.best[key] = !x ? y : !y ? x : { place: Math.min(x.place, y.place), points: Math.max(x.points, y.points), wins: Math.max(x.wins, y.wins), runs: Math.max(x.runs, y.runs) };
  }
  const seen = new Set();
  out.log = [...a.log, ...b.log].sort((x, y) => y.when - x.when).filter((e) => { const k = JSON.stringify(e); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, HISTORY_LENGTH);
  out.done = Math.max(a.done, b.done, out.log.length);
  return out;
}

// ---- a championship you can leave and carry on with later, kept between two races
export const GOING_KEY = 'drift-critters-cup-going';
export function packCup({ cup, index, level, entries, table }) {
  return JSON.stringify({ cup: cup.id, tracks: cup.tracks, index, level: level.id, entries: entries.map(({ driver, vehicle, paint, player, stats, name, ride }) => ({ driver: driver.id, vehicle: vehicle.id, paint, player: !!player, stats, name, ride })),
    places: [...table.places] });
}
// tuned: your own ride with its upgrades. Everybody's stats are worked out again: those in the save could be anybody's.
export function unpackCup(text, { drivers, vehicles, levels, tuned = (ride) => ride }) {
  try {
    const v = JSON.parse(text), level = levels.find((l) => l.id === v.level), cup = v.cup === CUSTOM ? customCup(v.tracks) : CUPS.find((c) => c.id === v.cup);
    if (!cup || !level || !Array.isArray(v.entries) || v.entries.length < 2 || v.entries.length > 8 || !whole(v.index, 1, cup.tracks.length - 1)) return null;
    if (!Array.isArray(v.tracks) || JSON.stringify(cup.tracks) !== JSON.stringify(v.tracks.map(nowCalled))) return null; // the cup has other maps now
    const entries = v.entries.map((e) => ({ name: String(e.name).slice(0, 20), ride: String(e.ride).slice(0, 30), driver: drivers.find((d) => d.id === e.driver), vehicle: vehicles.find((x) => x.id === e.vehicle), paint: e.paint ?? {}, player: e.player || undefined, stats: e.stats }));
    if (entries.some((e) => !e.driver || !e.vehicle || !e.stats || Object.values(e.stats).some((n) => !(n > 0.3 && n < 4))) || entries.filter((e) => e.player).length !== 1) return null;
    for (const e of entries) e.stats = combine(e.driver, e.player ? tuned(e.vehicle) : e.vehicle);
    const table = freshTable();
    for (let race = 0; race < v.index; race++) {
      const order = v.places.map(([who, places]) => [who, places[race]]).sort((a, b) => a[1] - b[1]);
      if (order.length !== entries.length || order.some(([who, place], i) => place !== i + 1 || !entries.some((e) => e.driver.id === who))) return null;
      addRace(table, order.map(([who]) => who));
    }
    return { cup, index: v.index, level, entries, table };
  } catch { return null; }
}
