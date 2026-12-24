// Earnable-only workshop economy. Purchased chassis keep their distinct base stats.
import { VEHICLES, DRIVERS, STAT_NAMES } from './roster.js?v=20270104-records';
import { keep, readJson, setAside } from './storage.js?v=20270104-records';
import { DEV } from './dev.js?v=20270104-records';
export const GARAGE_KEY = 'drift-critters-garage-v1';
export const MAX_UPGRADES = 3;
export const UPGRADE_PRICES = [60,90,120];
export const UPGRADE_BOOST = {topSpeed:.02, acceleration:.04, grip:.04, drift:.06, weight:.08};
const MAX_COINS = 1000000000;
const byId = id => VEHICLES.find(v => v.id === id);
const driverById = id => DRIVERS.find(d => d.id === id);
const integer = n => Number.isSafeInteger(n) && n >= 0 && n <= MAX_COINS;
const object = v => v && typeof v === 'object' && !Array.isArray(v);
export const freshGarage = () => ({earned:0, owned:[], drivers:[], mods:{}});
export const upgrades = (g,id) => g.mods[id] ?? [];
export const ownsRide = (g,id) => !!byId(id) && (!byId(id).price || g.owned.includes(id));
export const ownsDriver = (g,id) => !!driverById(id) && (!driverById(id).price || g.drivers.includes(id));
// upgrades as they come in from a friend, a file or the worldwide list: only ones that exist, never more than fit on a car
export const cleanMods = list => Array.isArray(list) ? list.filter(k=>typeof k==='string'&&Object.hasOwn(UPGRADE_BOOST,k)).slice(0,MAX_UPGRADES) : [];
export const upgradeCost = n => UPGRADE_PRICES[n] ?? null;
export const tuneSpend = (g,id) => upgrades(g,id).reduce((sum,_,i) => sum+UPGRADE_PRICES[i],0);
export const totalSpend = g => g.owned.reduce((sum,id)=>sum+(byId(id)?.price??0),0) + g.drivers.reduce((sum,id)=>sum+(driverById(id)?.price??0),0) + Object.keys(g.mods).reduce((sum,id)=>sum+tuneSpend(g,id),0);
export const coins = g => Math.max(0,g.earned-totalSpend(g));
export function validateGarage(value) {
  if (!object(value) || !integer(value.earned) || !Array.isArray(value.owned) || !object(value.mods)) throw Error('Invalid garage save');
  const g=freshGarage();g.earned=value.earned;
  for(const id of value.owned) {
    if(typeof id!=='string'||!byId(id)?.price||g.owned.includes(id))throw Error('Invalid unlocked ride');
    g.owned.push(id);
  }
  if(value.drivers!==undefined&&!Array.isArray(value.drivers))throw Error('Invalid garage save'); // saves from before drivers cost coins have none
  for(const id of value.drivers??[]) {
    if(typeof id!=='string'||!driverById(id)?.price||g.drivers.includes(id))throw Error('Invalid unlocked driver');
    g.drivers.push(id);
  }
  for(const [id,list] of Object.entries(value.mods)){
    if(!ownsRide(g,id)||!Array.isArray(list)||list.length>MAX_UPGRADES||list.some(k=>typeof k!=='string'||!Object.hasOwn(STAT_NAMES,k)))throw Error('Invalid workshop upgrades');
    if(list.length)g.mods[id]=[...list];
  }
  if(totalSpend(g)>g.earned)throw Error('Invalid coin balance');
  return g;
}
// One thing in a save that this version doesn't know (a ride from a newer one, another price) must never cost you all the rest:
// keep every coin you earned and everything that still makes sense. What was bought but is unknown here counts as coins again.
export function salvageGarage(value) {
  const g=freshGarage();
  if(!object(value))return g;
  g.earned=Number.isFinite(value.earned)?Math.max(0,Math.min(MAX_COINS,Math.floor(value.earned))):0;
  const list=v=>Array.isArray(v)?[...new Set(v)]:[];
  g.owned=list(value.owned).filter(id=>typeof id==='string'&&byId(id)?.price);
  g.drivers=list(value.drivers).filter(id=>typeof id==='string'&&driverById(id)?.price);
  if(object(value.mods))for(const [id,mods] of Object.entries(value.mods)){
    if(!ownsRide(g,id))continue;
    const good=cleanMods(mods);
    if(good.length)g.mods[id]=good;
  }
  g.earned=Math.min(MAX_COINS,Math.max(g.earned,totalSpend(g))); // you keep what you bought
  return g;
}
// everything unlocked and all the coins there can be, see dev.js
export const devGarage = saved => ({...salvageGarage({...saved,owned:VEHICLES.filter(v=>v.price).map(v=>v.id)}),earned:MAX_COINS,drivers:DRIVERS.filter(d=>d.price).map(d=>d.id)});
export function loadGarage(storage){
  const saved=readJson(GARAGE_KEY,storage);
  if(DEV&&!storage)return devGarage(saved);
  if(saved===null)return freshGarage();
  try{return validateGarage(saved);}catch{setAside(GARAGE_KEY,storage);return salvageGarage(saved);}
}
export function saveGarage(g,storage){try{return keep(GARAGE_KEY,JSON.stringify(validateGarage(g)),storage);}catch{return false;}}
const copy=g=>validateGarage(g);
export function earn(g, amount){
  const next=copy(g);
  if(!integer(amount))throw Error('Invalid coin reward');
  next.earned=Math.min(MAX_COINS,next.earned+amount);
  return next;
}
export const raceReward = place => Number.isInteger(place)&&place>=1&&place<=8 ? 60+(8-place)*20 : 0;
// Drift Challenge pays for the points you banked, not for your place.
export const DRIFT_POINTS_PER_COIN = 100;
export const driftReward = points => Number.isFinite(points)&&points>0 ? Math.floor(points/DRIFT_POINTS_PER_COIN) : 0;
// Rewards belong to a completed local race instance, not a network packet,
// the results screen or spectator state. Each new race gets its own claim.
const rewardedRaces = new WeakSet();
export function claimRaceReward(race, mode, place = race?.player?.place) {
  const player = race?.player;
  if (!['single','gp','online','drift','sprint'].includes(mode) || !player ||
      !Number.isFinite(player.finished) || player.finished <= 0 ||
      player.laps?.length !== race.lapLimit || rewardedRaces.has(race)) return 0;
  if (mode === 'drift' && !race.driftScore) return 0;
  const amount = race.driftScore ? driftReward(race.driftScore.score) // online drift battles too
    : mode === 'sprint' ? Math.round(raceReward(place)/3) : raceReward(place); // one lap instead of three
  if (amount) rewardedRaces.add(race);
  return amount;
}
// The bonus at the end of a Grand Prix, for the place in the final table. Tougher opponents pay more, a short custom one less.
export const CUP_BONUS = [420, 330, 260, 200, 180, 160, 140, 120];
export const CUP_LEVEL = { easy: 1, normal: 1.25, hard: 1.5, online: 1.25 };
export const cupReward = (place, level = 'easy', races = 4) => Number.isInteger(place)&&place>=1&&place<=8 ? Math.round(CUP_BONUS[place-1]*(CUP_LEVEL[level]??1)*Math.min(1,races/4)/5)*5 : 0;
export function buyRide(g,id){
  const next=copy(g),ride=byId(id);
  if(!ride?.price || ownsRide(next,id) || coins(next)<ride.price)return null;
  next.owned.push(id);return next;
}
export function buyDriver(g,id){
  const next=copy(g),driver=driverById(id);
  if(!driver?.price || ownsDriver(next,id) || coins(next)<driver.price)return null;
  next.drivers.push(id);return next;
}
export function buyUpgrade(g,id,stat){
  const next=copy(g),list=upgrades(next,id),cost=upgradeCost(list.length);
  if(!ownsRide(next,id)||typeof stat!=='string'||!Object.hasOwn(UPGRADE_BOOST,stat)||cost===null||coins(next)<cost)return null;
  next.mods[id]=[...list,stat];return next;
}
export function resetUpgrades(g,id){
  const next=copy(g);delete next.mods[id];return next; // refund all installed slots
}
export const tunedRide = (ride,g) => ownsRide(g,ride.id) ? fitUpgrades(ride,upgrades(g,ride.id)) : ride;
export function fitUpgrades(ride,list){
  if(!list.length)return ride;
  const stats={...ride.stats};
  for(const key of Object.keys(UPGRADE_BOOST)) stats[key]*=1+UPGRADE_BOOST[key]*list.filter(k=>k===key).length;
  return {...ride,stats};
}
// Keep both sets of purchases. Never add balances from duplicate exports; preserve
// the larger lifetime earnings and the fuller tune, with the current tune winning ties.
export function mergeGarage(a,b){
  const g=freshGarage();g.owned=[...new Set([...a.owned,...b.owned])];g.drivers=[...new Set([...a.drivers,...b.drivers])];
  for(const v of VEHICLES){const x=upgrades(a,v.id),y=upgrades(b,v.id);if(x.length||y.length)g.mods[v.id]=[...(y.length>x.length?y:x)];}
  g.earned=Math.max(a.earned,b.earned,totalSpend(g));return validateGarage(g);
}
