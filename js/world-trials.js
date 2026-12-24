import { keep, readJson } from './storage.js?v=20261229-upgrades';
// A separate public API is necessary because GitHub Pages has no database or server code.
const ROOT = 'https://drift-critters-leaderboard.framedbluebird32.chatgpt.site';
// The driving got faster, so new times may not be ranked against old ones. The worldwide list says which driving it is for;
// as long as it isn't this one, nothing is sent and runs count on this device only.
export const VERSION = 'handling-6';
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
export const worldEnabled = () => profile.enabled === true && valid(racingNickname());
export function setRacingNickname(name) {
  name = name.trim();
  if (!valid(name)) throw Error('Use 3–16 letters, numbers, spaces, underscores or hyphens, starting with a letter.');
  if (!/^[0-9a-f]{32}$/.test(profile.device ?? '')) profile.device = Array.from(crypto.getRandomValues(new Uint8Array(16)), x=>x.toString(16).padStart(2,'0')).join('');
  profile.nickname = name; profile.enabled=true; persist();
}
export function disableWorld() { profile.enabled=false; persist(); }
async function request(path, body) {
  const response = await fetch(ROOT+path, {method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:undefined,
    body:body?JSON.stringify({version:VERSION,device:profile.device,...body}):undefined,signal:givingUp(path.startsWith('/api/replay') || path === '/api/submit' ? 15000 : 4500)});
  const data = await response.json();
  if(!response.ok) throw Error(data.error ?? 'Leaderboard unavailable');
  return data;
}
export const fetchWorldReplay = id => request('/api/replay?id='+encodeURIComponent(id));
export const fetchWorldTimes = track => request('/api/records?track='+encodeURIComponent(track)+'&version='+VERSION);
export async function beginWorldTrial(track,driver,vehicle,mods) {
  if(!worldEnabled()) return null;
  if((await fetchWorldTimes(track)).version!==VERSION)throw Object.assign(Error('The worldwide list is for the older driving'),{older:true});
  const {ticket}=await request('/api/start',{track,driver,vehicle,mods,nickname:racingNickname()});
  if(typeof ticket!=='string')throw Error('Missing race ticket');
  return ticket;
}
export const submitWorldTrial = (ticket, race) => request('/api/submit',{ticket,...race});
export async function deleteWorldRecords() {
  if (profile.device) await request('/api/delete',{});
  profile={};persist();
}
