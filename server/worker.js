// The worldwide Time Trial list: a Cloudflare Worker with a D1 database (both free). How to look after it: server/README.md
import { checkCar, checkRun, knownTrack, TAKEN, VERSION } from './check.js';
import { MAX_REPLAY_TEXT } from '../js/replay.js';

const ALL = [VERSION, 'handling-6', 'handling-5', 'handling-4', 'handling-3', 'handling-2']; // newest first
const TICKET_LIFE = 2 * 3600e3, ROWS = 50;
const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
  'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: HEADERS });
const fail = (why, status = 400) => { throw Object.assign(Error(why), { status }); };
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const newId = () => hex(crypto.getRandomValues(new Uint8Array(16)));
const isId = (id) => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id);
const isName = (name) => typeof name === 'string' && /^[A-Za-z][A-Za-z0-9 _-]{2,15}$/.test(name) && name.trim() === name;
// only a fingerprint of the browser's secret is kept: it is all somebody needs to delete their own times
const taken = (version) => (TAKEN.includes(version) ? version : fail('This list is for another version of the driving'));
const owner = async (device) => (isId(device) ? sha(device) : fail('Invalid profile'));

async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_REPLAY_TEXT + 4000) fail('Too much data', 413);
  let body; try { body = JSON.parse(text); } catch { fail('Invalid request'); }
  return body && typeof body === 'object' && !Array.isArray(body) ? body : fail('Invalid request');
}
// everybody's best time, one row for a nickname
const best = (db, version, track) => db.prepare(`SELECT nickname, driver, vehicle, mods, time_ms, lap_ms, rescues, id AS replay_id, version, source FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY lower(nickname) ORDER BY time_ms, created) AS place FROM records WHERE version = ? AND track = ?) WHERE place = 1 ORDER BY time_ms, created LIMIT ${ROWS}`).bind(version, track);
const shown = ({ results }) => results.map((r) => ({ ...r, mods: JSON.parse(r.mods) }));

const get = {
  async '/api/records'(url, { DB }) {
    const track = url.searchParams.get('track'), asked = url.searchParams.get('version'), version = ALL.includes(asked) ? asked : VERSION;
    if (!knownTrack(track)) fail('Unknown track');
    const [rows, ...older] = (await DB.batch(ALL.slice(ALL.indexOf(version)).map((v) => best(DB, v, track)))).map(shown);
    return { track, version, rows, older: older.flat() };
  },
  async '/api/replay'(url, { DB }) {
    const id = url.searchParams.get('id');
    const row = isId(id) && await DB.prepare('SELECT track, nickname, driver, vehicle, mods, time_ms, lap_ms, rescues, version, replay FROM records WHERE id = ?').bind(id).first();
    return row ? { ...row, mods: JSON.parse(row.mods) } : fail('Replay not found', 404);
  },
};
const save = (db, r) => db.prepare(`INSERT INTO records (id, version, track, device, nickname, driver, vehicle, mods, time_ms, lap_ms, laps, rescues, replay, source, created)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (version, track, device) DO UPDATE SET id = excluded.id, nickname = excluded.nickname, driver = excluded.driver, vehicle = excluded.vehicle, mods = excluded.mods,
  time_ms = excluded.time_ms, lap_ms = excluded.lap_ms, laps = excluded.laps, rescues = excluded.rescues, replay = excluded.replay, source = excluded.source, created = excluded.created WHERE excluded.time_ms < records.time_ms`)
  .bind(r.id, r.version, r.track, r.device, r.nickname, r.driver, r.vehicle, JSON.stringify(r.mods), Math.round(r.time * 1000), Math.round(Math.min(...r.laps) * 1000), JSON.stringify(r.laps), r.rescues, r.replay, r.source, Date.now()).run();
const post = {
  // a ticket for one race, asked for before it starts: which driver, car and upgrades it is for can't be changed any more
  async '/api/start'(body, { DB }) {
    const version = taken(body.version);
    if (!isName(body.nickname)) fail('Invalid nickname');
    const device = await owner(body.device), { track, driver, vehicle, mods } = checkCar(body), ticket = newId(), now = Date.now();
    await DB.batch([DB.prepare('DELETE FROM tickets WHERE created < ?').bind(now - TICKET_LIFE),
      DB.prepare('INSERT INTO tickets (id, version, device, nickname, track, driver, vehicle, mods, created) VALUES (?,?,?,?,?,?,?,?,?)').bind(ticket, version, device, body.nickname, track, driver, vehicle, JSON.stringify(mods), now)]);
    return { ticket };
  },
  async '/api/submit'(body, { DB }) {
    const version = taken(body.version);
    const device = await owner(body.device), now = Date.now();
    // taken out of the database in the same step: a ticket never counts twice, also not for a run that is refused below
    const ticket = isId(body.ticket) && await DB.prepare('DELETE FROM tickets WHERE id = ? AND version = ? AND device = ? AND created >= ? RETURNING *').bind(body.ticket, version, device, now - TICKET_LIFE).first();
    if (!ticket) fail('This race ticket is not valid', 403);
    const { time, laps, rescues, replay } = body, car = checkCar({ ...ticket, mods: JSON.parse(ticket.mods) });
    if (!(time * 1000 <= now - ticket.created)) fail('Faster than the clock', 403);
    checkRun(car, { time, laps, rescues, replay });
    const { meta } = await save(DB, { ...car, version, id: newId(), device, nickname: ticket.nickname, time, laps, rescues, replay, source: 'race' });
    const [mine, name] = await DB.batch([DB.prepare('SELECT time_ms, nickname FROM records WHERE version = ? AND track = ? AND device = ?').bind(version, car.track, device),
      DB.prepare('SELECT MIN(time_ms) AS time_ms FROM records WHERE version = ?1 AND track = ?2 AND lower(nickname) = (SELECT lower(nickname) FROM records WHERE version = ?1 AND track = ?2 AND device = ?3)').bind(version, car.track, device)]);
    const top = name.results[0].time_ms, { ahead } = await DB.prepare('SELECT COUNT(DISTINCT lower(nickname)) AS ahead FROM records WHERE version = ? AND track = ? AND time_ms < ?').bind(version, car.track, top).first();
    return { rank: ahead + 1, improved: meta.changes > 0, replaySaved: meta.changes > 0, best_ms: mine.results[0].time_ms, nickname_best_ms: top };
  },
  async '/api/delete'(body, { DB }) {
    const device = await owner(body.device);
    await DB.batch([DB.prepare('DELETE FROM records WHERE device = ?').bind(device), DB.prepare('DELETE FROM tickets WHERE device = ?').bind(device)]);
    return { deleted: true };
  },
  // only for whoever has the secret: a run from before the list worked. It had no ticket, everything else is checked just the same
  async '/api/import'(body, { DB, IMPORT_KEY }, request) {
    const key = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '');
    if (!IMPORT_KEY || await sha(key) !== await sha(IMPORT_KEY)) fail('Not allowed', 403);
    const version = taken(body.version);
    if (!isName(body.nickname)) fail('Invalid nickname');
    const car = checkCar(body), { time, laps, rescues, replay } = body; checkRun(car, { time, laps, rescues, replay });
    const id = (await sha(`${body.nickname} ${replay}`)).slice(0, 32); // the same run twice is one record
    const { meta } = await save(DB, { ...car, version, id, device: `import ${id}`, nickname: body.nickname, time, laps, rescues, replay, source: 'import' });
    return { id, imported: meta.changes > 0 };
  },
};
export default {
  async fetch(request, env) {
    const url = new URL(request.url), { method } = request;
    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });
    try {
      if (method === 'GET' && url.pathname === '/') return new Response('Drift Critters · Time Trial leaderboard service\nUse the in-game Time Trial Records menu to compete.\n');
      const routes = method === 'GET' ? get : method === 'POST' ? post : {};
      if (!Object.hasOwn(routes, url.pathname)) fail('Not found', 404);
      if (method === 'GET') return json(await get[url.pathname](url, env));
      if (env.LIMIT && !(await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') ?? '' })).success) fail('Too many requests, try again in a minute', 429);
      return json(await post[url.pathname](await readBody(request), env, request));
    } catch (error) {
      if (!error.status) console.error(error);
      return json({ error: error.status ? error.message : 'Leaderboard unavailable' }, error.status ?? 500);
    }
  },
};
