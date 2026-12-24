import { keep, readJson } from './storage.js?v=20270102-polish';
import { DEV } from './dev.js?v=20270102-polish';
// GitHub Pages has no database, so the worldwide list has a server of its own. Its code is in server/, see server/README.md.
const ROOT = 'https://drift-critters-leaderboard.drift-critters.workers.dev';
// The driving that times are for. When it changes, times from before are kept apart: change it in server/check.js too, and publish the server first.
export const VERSION = 'handling-8';
const KEY = 'drift-critters-world-profile';
const valid = name => /^[A-Za-z][A-Za-z0-9 _-]{2,15}$/.test(name) && name.trim() === name;
let profile = {};
{ const saved = readJson(KEY); if (saved && typeof saved === 'object') profile = saved; }
const persist = () => keep(KEY, JSON.stringify(profile));
// gives up after so many milliseconds. AbortSignal.timeout doesn't exist in browsers from before 2022: there nothing worldwide worked
export function givingUp(ms) {
  if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(ms);
  const stop = new AbortController(); setTimeout(() => stop.abort(), ms);
  return stop.signal;
}
export const racingNickname = () => profile.nickname ?? '';
export const worldEnabled = () => !DEV && profile.enabled === true && valid(racingNickname());
export function setRacingNickname(name) {
  name = name.trim();
  if (!valid(name)) throw Error('Use 3–16 letters, numbers, spaces, underscores or hyphens, starting with a letter.');
  if (!/^[0-9a-f]{32}$/.test(profile.device ?? '')) profile.device = Array.from(crypto.getRandomValues(new Uint8Array(16)), x=>x.toString(16).padStart(2,'0')).join('');
  profile.nickname = name; profile.enabled=true; persist();
}
export function disableWorld() { profile.enabled=false; persist(); }
async function request(path, body) {
  if (DEV && body) throw Error('Developer mode: nothing is sent to the worldwide list.');
  const response = await fetch(ROOT+path, {method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:undefined,
    body:body?JSON.stringify({version:VERSION,device:profile.device,...body}):undefined,signal:givingUp(path.startsWith('/api/replay') || path === '/api/submit' ? 15000 : 4500)});
  const data = await response.json();
  if(!response.ok) throw Error(data.error ?? 'Leaderboard unavailable');
  return data;
}
export const fetchWorldReplay = id => request('/api/replay?id='+encodeURIComponent(id));
export async function fetchWorldTimes(track) {
  const data = await request('/api/records?track='+encodeURIComponent(track)+'&version='+VERSION);
  // a server that doesn't know this driving yet answers with the one before: those times are never ranked as if they were for this one
  return data.version === VERSION || !Array.isArray(data.rows) ? data : { ...data, version: VERSION, rows: [], older: [...data.rows, ...(Array.isArray(data.older) ? data.older : [])] };
}
export async function beginWorldTrial(track,driver,vehicle,mods) {
  if(!worldEnabled()) return null;
  const {ticket}=await request('/api/start',{track,driver,vehicle,mods,nickname:racingNickname()});
  if(typeof ticket!=='string')throw Error('Missing race ticket');
  return ticket;
}
export const submitWorldTrial = (ticket, race) => request('/api/submit',{ticket,...race});
export async function deleteWorldRecords() {
  if (profile.device) await request('/api/delete',{});
  profile={};persist();
}
