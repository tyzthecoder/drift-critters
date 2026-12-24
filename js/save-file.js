// Portable local progress. Never copy the worldwide profile secret, online nickname or arbitrary keys.
import { TRACKS, CUPS, RETIRED, nowCalled } from './tracks.js?v=20270104-records';
import { DRIVERS, VEHICLES, DIFFICULTIES } from './roster.js?v=20270104-records';
import { freshCareer, loadCareer } from './career.js?v=20270104-records';
import { freshGarage, validateGarage, loadGarage, mergeGarage } from './garage-economy.js?v=20270104-records';
import { CUSTOM, cleanTracks, loadHistory, mergeHistory, validateHistory } from './championship.js?v=20270104-records';
import { keep, readJson } from './storage.js?v=20270104-records';
import { loadTrialBoard, normalize, rankTrial } from './trial-board.js?v=20270104-records';

const PREFIX = 'drift-critters-';
const tracks = [...TRACKS.map(t => t.id), ...Object.keys(RETIRED)], cups = [...CUPS.map(c => c.id), CUSTOM];
const drivers = DRIVERS.map(d => d.id), rides = VEHICLES.map(v => v.id);
const levels = DIFFICULTIES.map(d => d.id);
const timing = ['best-laps','best-races','best-sprints','best-laps-v2','best-races-v2','best-sprints-v2','best-trials','best-trials-v2','best-trials-v3','best-trials-v4','best-trials-v5','best-trials-v6','best-trials-v7','best-trials-v8'];
const keys = [...timing, 'best-drifts', 'trophies', 'career-v1', 'garage-v1', 'cups-v1', 'trial-board-v2', 'trial-board-v3', 'trial-board-v4', 'trial-board-v5', 'trial-board-v6', 'trial-board-v7', 'trial-board-v8', 'settings'];
const isBoard = k => k.startsWith('trial-board-'); // v2 = before the faster driving, v3 = when you could still cut across the grass, v4 = before the new routes, v5 = before boosts that wait in the air, v6 = before the stride and softer drifts, v7 = never released, before the softer grass and walls
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
const parse = (storage, key) => { const v = readJson(PREFIX + key, storage); return object(v) ? v : {}; }; // damaged here: as if it was empty, and the damaged text is put aside
export const MAX_SAVE_BYTES = 1024 * 1024;
const fail = () => { throw Error('Invalid or unsupported Drift Critters save file. No progress changed.'); };
const preference = {
  shortcuts: v => typeof v === 'boolean',
  assist: v => ['off','light','full'].includes(v), newcomer: v => typeof v === 'boolean', assistNews: v => typeof v === 'boolean', told: v => object(v) && Object.entries(v).every(([k, n]) => ['start','trick'].includes(k) && Number.isInteger(n) && num(n,0,99)),
  graphics: v => ['auto','lowest','low','medium','high'].includes(v),
  shadowQuality: v => ['high','low','off'].includes(v),
  pixels: v => typeof v === 'boolean', fancy: v => typeof v === 'boolean', look: v => v === 2, pixelSize: v => Number.isInteger(v) && num(v,0,2),
  sound: v => typeof v === 'boolean', music: v => typeof v === 'boolean', mph: v => typeof v === 'boolean',
  steering: v => ['touch','tilt'].includes(v), autoGas: v => typeof v === 'boolean', haptics: v => typeof v === 'boolean',
  autoFullscreen: v => typeof v === 'boolean', saver: v => typeof v === 'boolean',
  touchSize: v => num(v,50,200), touchOpacity: v => num(v,10,100), touchSense: v => num(v,0,100), tiltSense: v => num(v,0,100),
  reducedMotion: v => typeof v === 'boolean', volume: v => num(v,0,100), musicVolume: v => num(v,0,100),
  driver: v => drivers.includes(v), vehicle: v => rides.includes(v), track: v => tracks.includes(v),
  customCup: v => Array.isArray(v) && v.length <= 8 && cleanTracks(v).length === v.length, onlineCup: v => v === 'vote' || cups.includes(v),
  cup: v => cups.includes(v), level: v => levels.includes(v),
  mode: v => ['gp','single','trial','drift','sprint','practice'].includes(v),
  cameraView: v => ['chase','close','bumper'].includes(v),
  paint: v => typeof v === 'string' && /^[a-z-]{1,20}$/.test(v),
};
// strict: anything wrong refuses the whole file, for importing. Otherwise only that one thing is left out: one odd record on this device
// (from a map that was renamed, or a newer version) must not make it impossible to back up all the rest.
function validate(data, strict = true) {
  if (!object(data) || data.format !== 'drift-critters-save' || data.version !== 1 || !object(data.progress)) fail();
  const result = {}, wrong = () => { if (strict) fail(); };
  for (const k of keys) {
    const v = data.progress[k]; if (v === undefined) continue;
    if (!object(v)) { wrong(); continue; }
    const out = result[k] = {};
    if (k === 'garage-v1') { result[k] = validateGarage(v); }
    else if (k === 'cups-v1') { result[k] = validateHistory(v, strict); }
    else if (k === 'settings') {
      for (const [name, check] of Object.entries(preference)) if (Object.hasOwn(v,name)) {
        if (check(v[name])) out[name] = name === 'track' ? nowCalled(v[name]) : name === 'customCup' ? cleanTracks(v[name]) : v[name]; else wrong();
      }
    } else if (k === 'career-v1') {
      const profile = freshCareer();
      for (const field of Object.keys(profile)) {
        if (!Object.hasOwn(v,field)) continue;
        if (field === 'tracks' || field === 'cups') {
          if (!object(v[field])) { wrong(); continue; }
          out[field] = {};
          for (const [id, value] of Object.entries(v[field])) {
            if (!(field === 'tracks' ? tracks : cups).includes(id) || !object(value)) { wrong(); continue; }
            const fields = field === 'tracks' ? ['finishes','wins','clean','medal'] : ['gold'];
            out[field][id] = {};
            for (const f of fields) if (Object.hasOwn(value,f)) {
              if (num(value[f],0,f==='medal'?3:f==='gold'?1:1e9)) out[field][id][f] = value[f]; else wrong();
            }
          }
        } else if (num(v[field],0,1e9)) out[field] = v[field]; else wrong();
      }
    } else if (isBoard(k)) {
      for (const [id, rows] of Object.entries(v)) {
        if (!tracks.includes(id) || !Array.isArray(rows) || rows.length > 10) { wrong(); continue; }
        out[id] = [];
        for (const r of rows) {
          if (!object(r) || !num(r.time,0.001,3599.999) || !num(r.lap,0.001,r.time) ||
              !drivers.includes(r.driver) || !rides.includes(r.vehicle) || !Number.isInteger(r.rescues) || !num(r.rescues,0,1e6)) { wrong(); continue; }
          out[id].push(normalize(r));
        }
      }
    } else for (const [id, value] of Object.entries(v)) {
      const validId = k === 'trophies' ? cups.some(c => levels.some(l => id === c+'-'+l)) : tracks.includes(id);
      if (!validId || !num(value,k==='best-drifts'?0:0.001,k==='best-drifts'?1e9:k==='trophies'?8:3600)) { wrong(); continue; }
      out[id] = value;
    }
  }
  return result;
}
export function exportSave(storage = localStorage) {
  const progress = {};
  for (const k of keys) progress[k] = k==='garage-v1' ? loadGarage(storage) : parse(storage,k);
  return JSON.stringify({format:'drift-critters-save',version:1,progress:validate({format:'drift-critters-save',version:1,progress},false)},null,2);
}
export const inspectSave = raw => {
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > MAX_SAVE_BYTES) fail();
  try { return validate(JSON.parse(raw)); } catch { return fail(); }
};
function maxMerge(a,b) {
  const out = {...a};
  for (const [k,v] of Object.entries(b)) out[k] = object(v) ? maxMerge(object(a[k])?a[k]:{},v) : Math.max(a[k]??0,v);
  return out;
}
export function importSave(raw, storage = localStorage) {
  const incoming = inspectSave(raw), writes = new Map(), backup = new Map();
  for (const [k,v] of Object.entries(incoming)) {
    let old = parse(storage,k), next;
    if (k === 'settings') next = {...old,...v};
    else if (k === 'garage-v1') next = mergeGarage(loadGarage(storage),v);
    else if (k === 'cups-v1') next = mergeHistory(loadHistory(storage),v);
    else if (k === 'career-v1') next = maxMerge(loadCareer(storage),v);
    else if (isBoard(k)) {
      next = loadTrialBoard(storage, PREFIX+k);
      for (const [track,rows] of Object.entries(v)) for (const row of rows) {
        if (!(next[track]??[]).some(r=>JSON.stringify(r)===JSON.stringify(row))) next = rankTrial(next,track,row).board;
      }
    } else {
      next = {...old};
      for (const [id,value] of Object.entries(v)) next[id] = old[id] === undefined ? value : k==='best-drifts'?Math.max(old[id],value):Math.min(old[id],value);
    }
    const key = PREFIX+k; backup.set(key,storage.getItem(key)); writes.set(key,JSON.stringify(next));
  }
  // Validate everything before writing; restore any completed writes if quota/storage fails.
  const done = [];
  try { for (const [key,value] of writes) { if (!keep(key,value,storage)) throw Error('full'); done.push(key); } }
  catch (e) {
    for (const key of done.reverse()) { const v=backup.get(key); if(v===null)storage.removeItem(key);else storage.setItem(key,v); }
    throw Error('Could not import: browser storage is full or unavailable.');
  }
}
