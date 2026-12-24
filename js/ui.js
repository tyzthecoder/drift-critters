import { CatmullRomCurve3, Vector3 } from 'three';
import { TUNING } from './car.js?v=20270103-board';
import { TIER_COLORS } from './effects.js?v=20270103-board';
import { LAPS, POINTS } from './race.js?v=20270103-board';
import { driftOrder,driftPoints,roundStandings } from './online-modes.js?v=20270103-board';
import { DRIFT_RULES, driftMedal, driftTargets } from './drift-score.js?v=20270103-board';
import { DIFFICULTIES, DRIVERS, statBars, VEHICLES, STAT_NAMES } from './roster.js?v=20270103-board';
import { defaultAssist } from './assist.js?v=20270103-board';
import { CUSTOM, addRace, freshTable, standings, cleanTracks, cupById, customCup, CUSTOM_RACES, loadHistory, playable, recordResult, saveHistory, trophyOf } from './championship.js?v=20270103-board';
import { ENOUGH, keysFor, teaches, trickLesson } from './lessons.js?v=20270103-board';
import { keep, keepBig, packGhost, peek, readJson, unpackGhost } from './storage.js?v=20270103-board';
import { trophyArt } from './cup-art.js?v=20270103-board';
import * as cupScreen from './cup-screen.js?v=20270103-board';
import { CUPS, TRACKS, nowCalled } from './tracks.js?v=20270103-board';
import * as worldTrials from './world-trials.js?v=20270103-board';
import { loadTrialBoard, saveTrialBoard, rankTrial } from './trial-board.js?v=20270103-board';
import { loadGarage, saveGarage, coins, ownsRide, upgrades, upgradeCost, tuneSpend, UPGRADE_BOOST, MAX_UPGRADES, CUP_BONUS, DRIFT_POINTS_PER_COIN, raceReward, buyRide, buyDriver, ownsDriver, buyUpgrade, resetUpgrades, tunedRide, cleanMods, earn, claimRaceReward, cupReward } from './garage-economy.js?v=20270103-board';
import { MILESTONES, loadCareer, saveCareer, paintFor, unlocked, newUnlocks, recordEvent, recordCup } from './career.js?v=20270103-board';

const $ = (id) => document.getElementById(id);
import { drawIcons, icon } from './icons.js?v=20270103-board';
import { fileOf, rideFile, wear } from './club-files.js?v=20270103-board';
const make = (tag, className = '', text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
export const ordinal = (n) => ['st', 'nd', 'rd'][n - 1] ?? 'th';
export const clock = (seconds, digits = 2) => {
  const whole = Math.floor(seconds * 10 ** digits + 1e-6) / 10 ** digits; // 59.999 must not become 0:60
  return `${Math.floor(whole / 60)}:${(whole % 60).toFixed(digits).padStart(3 + digits, '0')}`;
};

// ---------------------------------------------------------------- saved between visits

const read = (key, fallback) => {
  const saved = readJson(`drift-critters-${key}`);
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? { ...fallback, ...saved } : fallback;
};
const write = (key, value) => keep(`drift-critters-${key}`, JSON.stringify(value)); // false in a private window: just don't remember
const storedBefore = peek('drift-critters-settings') !== null;
export const settings = read('settings', { pixels: true, pixelSize: 2, shadowQuality: 'high', sound: true, music: true, driver: 'cat', vehicle: 'kart', track: 'lakeside', level: 'normal', mode: 'single', cup: 'city' });
// New players start with Fine pixels; explicit saved pixel preferences are retained.
if (settings.newcomer === undefined) settings.newcomer = !storedBefore && !(read('career-v1', {}).finishes > 0); // first time here?
settings.track = nowCalled(settings.track); // picked before a new map took its place
if (settings.look !== 2) Object.assign(settings, { look: 2, fancy: true });
// how many rows of pixels the game is drawn with when the pixel look is on
export const PIXEL_SIZES = [{ name: 'chunky', lines: 240 }, { name: 'medium', lines: 320 }, { name: 'fine', lines: 440 }];
if (!PIXEL_SIZES[settings.pixelSize]) settings.pixelSize = 2; // a damaged setting must not stop the game from starting
export const saveSettings = () => write('settings', settings);
if (!storedBefore) saveSettings();
let career = loadCareer(), garage = loadGarage();
let refreshWorkshopStats = () => {};
let workshopRide = settings.vehicle;
// The game open in two tabs: what one of them saves, the other one has to know, or it would write its own older coins over it.
globalThis.addEventListener?.('storage', (e) => {
  const key = e.key?.replace(/^drift-critters-/, '');
  if (e.key === null || !e.newValue) return; // cleared: what we have in memory is all there is
  if (key === 'garage-v1') { garage = loadGarage(); refreshWorkshop(); refreshWorkshopStats(); }
  else if (key === 'career-v1') { career = loadCareer(); refreshCareer(); }
  else if (key === 'cups-v1') { cupHistory = loadHistory(); refreshCareer(); }
  else if (key === 'trophies') { Object.assign(trophies, read('trophies', {})); refreshCareer(); }
  else if (key === 'trial-board-v8') trialBoard = loadTrialBoard();
  else {
    const mine = { 'best-laps-v2': records, 'best-races-v2': raceRecords, 'best-sprints-v2': sprintRecords, 'best-trials-v8': trials, 'best-drifts': driftRecords }[key];
    if (!mine) return;
    for (const [track, value] of Object.entries(read(key, {}))) mine[track] = mine[track] === undefined ? value : key === 'best-drifts' ? Math.max(mine[track], value) : Math.min(mine[track], value);
    refreshRecords();
  }
});
export const canRaceRide = () => ownsRide(garage,settings.vehicle);
export const ownedRide = id => ownsRide(garage,id);
export const ownedDriver = id => ownsDriver(garage,id);
export const tuned = ride => tunedRide(ride,garage);
export const modsOn = id => upgrades(garage,id);
// "Coral Kart +2", and which two when you point at it
export const rideName = (vehicle, mods) => vehicle.name + (mods?.length ? ` +${mods.length}` : '');
const modNames = mods => mods.map(k => STAT_NAMES[k]).join(', ');
const saveWorkshop = next => { garage=next; saveGarage(garage); refreshWorkshop(); refreshWorkshopStats(); };
export function awardRaceCoins(race, mode, place) {
  const amount=claimRaceReward(race,mode,place);
  if(amount){garage=earn(garage,amount);saveGarage(garage);refreshWorkshop();}
  return amount;
}
// ---- drivers that cost coins
const locked = (id) => !ownsDriver(garage, id);
let lastOwned = 'cat';
// The Next button on the driver screen buys a locked driver first. True when you can go on.
export function takeDriver() {
  const driver = DRIVERS.find((d) => d.id === settings.driver);
  if (!locked(driver.id)) return true;
  const next = buyDriver(garage, driver.id);
  if (next) { saveWorkshop(next); $('driver-wallet').textContent += ` · ${driver.name} is yours!`; replay($('driver-signed')); }
  return false;
}
// The same on the ride screen: every ride can be looked at, and Next unlocks it first.
let lastRide = 'kart';
export function takeRide() {
  if (canRaceRide()) return true;
  const next = buyRide(garage, settings.vehicle);
  if (next) saveWorkshop(next);
  return false;
}
function refreshRides() {
  const balance = coins(garage), ride = VEHICLES.find((v) => v.id === settings.vehicle) ?? VEHICLES[0], shut = !ownsRide(garage, ride.id), short = (ride.price ?? 0) - balance, go = $('vehicle-next');
  if (!shut) lastRide = ride.id;
  for (const id of ['vehicle-cards', 'online-vehicles']) for (const card of $(id).children) {
    const { name, price } = VEHICLES.find((v) => v.id === card.dataset.value), mine = ownsRide(garage, card.dataset.value), tag = card.querySelector('.ride-lock');
    card.classList.toggle('locked-ride', !mine);
    card.disabled = id === 'online-vehicles' && !mine; // a lobby is no shop, like with the drivers
    if (tag) tag.textContent = mine ? '' : price.toLocaleString();
    card.setAttribute('aria-label', mine ? name : `${name}, locked ride, ${price.toLocaleString()} coins`);
  }
  $('vehicle-wallet').textContent = `${balance.toLocaleString()} coins`;
  go.disabled = shut && short > 0;
  go.textContent = !shut ? 'Next' : short > 0 ? `${short.toLocaleString()} coins to go` : `Unlock for ${ride.price.toLocaleString()}`;
  $('vehicle').classList.toggle('not-yours', shut); $('vehicle-contract').hidden = !shut;
  if (shut) { $('vehicle-fee').textContent = `${ride.price.toLocaleString()} coins`; $('vehicle-saved').style.setProperty('--saved', `${Math.min(1, balance / ride.price) * 100}%`); }
}
function refreshDrivers() {
  const balance = coins(garage), driver = DRIVERS.find((d) => d.id === settings.driver);
  $('driver-wallet').textContent = `${balance.toLocaleString()} coins`;
  for (const card of $('driver-cards').children) {
    const d = DRIVERS.find((x) => x.id === card.dataset.value), shut = locked(d.id);
    card.classList.toggle('locked', shut);
    card.querySelector('.driver-price').textContent = shut ? d.price.toLocaleString() : '';
    card.setAttribute('aria-label', shut ? `${d.name}, locked driver, ${d.price.toLocaleString()} coins` : d.name);
  }
  for (const card of $('online-drivers').children) card.disabled = locked(card.dataset.value);
  if (!driver) return;
  const go = $('driver-next'), shut = locked(driver.id), short = (driver.price ?? 0) - balance;
  if (!shut) lastOwned = driver.id;
  go.disabled = shut && short > 0;
  go.textContent = !shut ? 'Choose ride' : short > 0 ? `${short.toLocaleString()} coins to go` : `Unlock for ${driver.price.toLocaleString()}`;
  $('driver').classList.toggle('not-yours', shut); $('driver-contract').hidden = !shut;
  if (shut) { $('driver-fee').textContent = `${driver.price.toLocaleString()} coins`; $('driver-saved').style.setProperty('--saved', `${Math.min(1, balance / driver.price) * 100}%`); $('driver-signed').hidden = true; }
}
export function refreshWorkshop() {
  refreshDrivers();
  const panel=$('workshop'), vehicle=VEHICLES.find(v=>v.id===workshopRide)??VEHICLES[0];
  if(!panel)return;
  showRide('garage',vehicle);
  const balance=coins(garage), owned=ownsRide(garage,vehicle.id), list=upgrades(garage,vehicle.id), cost=upgradeCost(list.length);
  $('garage-coins').textContent=$('menu-coins').textContent=balance.toLocaleString()+' coins';
  $('workshop-slots').textContent=list.length+'/3 installed';
  $('workshop-tray').replaceChildren(...Array.from({length:MAX_UPGRADES},(_,i)=>{const slot=make('i',list[i]?'full':'');if(list[i])slot.insertAdjacentHTML('beforeend',icon(list[i]));return slot;}));
  $('workshop-about').hidden=owned;$('workshop-about').replaceChildren(...logbook(vehicle));
  $('workshop-note').textContent=owned?'Upgrades count in every mode. Reset for a full refund.':'Finish races, Grand Prix, Drift Challenge or online races to earn coins.';
  const buy=$('ride-buy');buy.hidden=owned;buy.disabled=owned||balance<vehicle.price;
  buy.textContent=owned?'Owned':`Unlock for ${vehicle.price.toLocaleString()} coins`;
  $('workshop-mods').hidden=!owned;
  $('workshop-price').textContent=cost===null?'All 3 slots used':`Next upgrade: ${cost} coins`;
  const reset=$('workshop-reset');reset.disabled=!list.length;reset.textContent=list.length?`Reset · refund ${tuneSpend(garage,vehicle.id)} coins`:'Reset upgrades';
  for(const [key,label] of Object.entries(STAT_NAMES)){
    let button=$('mod-'+key);
    if(!button){
      button=make('button','mod-row');button.id='mod-'+key;button.type='button';
      button.onclick=()=>{const next=buyUpgrade(garage,workshopRide,key);if(next)saveWorkshop(next);};
      $('mod-list').append(button);
    }
    const n=list.filter(k=>k===key).length;button.dataset.n=n;button.replaceChildren(make('b','',label),make('span','',`+${Math.round(UPGRADE_BOOST[key]*100)}%`),make('small','','●'.repeat(n)+'○'.repeat(MAX_UPGRADES-n)));button.insertAdjacentHTML('afterbegin',icon(key));button.setAttribute('aria-label',`${label} +${Math.round(UPGRADE_BOOST[key]*100)}%, ${n} of 3 fitted`);
    button.disabled=!owned||cost===null||balance<cost;
  }
  for(const card of $('workshop-cards').children){
    const ride=VEHICLES.find(v=>v.id===card.dataset.value);
    if(!ride)continue;
    const lock=card.querySelector('.ride-lock');if(lock)lock.textContent=ownsRide(garage,ride.id)?'':ride.price.toLocaleString();card.setAttribute('aria-label',ownsRide(garage,ride.id)?`${ride.name}, yours`:`${ride.name}, ${ride.price.toLocaleString()} coins`);
    card.classList.toggle('locked-ride',!ownsRide(garage,ride.id));
    card.setAttribute('aria-pressed',ride.id===vehicle.id);
  }
  refreshRides();
  const n=upgrades(garage,settings.vehicle).length;
  $('race-tune-note').textContent=!canRaceRide()?'Earn coins in races, Grand Prix, drift challenges or online.':n?`Blue is your tuning: ${modNames(upgrades(garage,settings.vehicle))}`:'Not tuned yet. Upgrades and more rides are in the Garage.';
  const driver=DRIVERS.find(d=>d.id===settings.driver)??DRIVERS[0];
  updateBars('workshop-bars',driver,vehicle,versus('workshop-against',vehicle,settings.vehicle));
  $('career-coins').textContent=balance.toLocaleString()+' coins · earn more in races';
}
export function workshopAction(action){
  if(current!=='garage')return;
  const id=workshopRide;
  if(action==='buyride'){const result=buyRide(garage,id);if(result)saveWorkshop(result);}
  else if(action==='resetmods'&&upgrades(garage,id).length&&confirm('Reset all upgrades on this car for a full coin refund?'))saveWorkshop(resetUpgrades(garage,id));
}
export function awardEvent(event) {
  const next = recordEvent(career, event), earned = newUnlocks(career, next);
  career = next; saveCareer(career); refreshCareer(); return earned;
}
export function awardOnlineCup(place, races = 4) {
  const amount=cupReward(place,'online',races);
  if(amount){garage=earn(garage,amount);saveGarage(garage);refreshWorkshop();}
  return amount;
}
// the end of a Grand Prix by yourself: trophy, coins and the paint job for winning one
export function awardCup(cup, place, level) {
  const next = place === 1 ? recordCup(career, cup.id, place) : career, earned = newUnlocks(career, next);
  career = next; saveCareer(career); refreshCareer();
  const bonus=cupReward(place,level.id,cup.tracks.length);garage=earn(garage,bonus);saveGarage(garage);refreshWorkshop();
  $('podium-unlocks').textContent = [`+${bonus} coins · Grand Prix bonus`,earned.length?`Paint unlocked: ${earned.map(m => m.paint).join(', ')}`:''].filter(Boolean).join(' · ');
  return bonus;
}
export function refreshCareer() {
  const tracks = Object.values(career.tracks);
  const total = MILESTONES.filter(m => unlocked(career, m.id)).length;
  $('career-subtitle').textContent = `${total}/${MILESTONES.length} paint jobs unlocked · ${TRACKS.filter(t => career.tracks[t.id]?.finishes > 0).length}/${TRACKS.length} tracks explored`;
  const stats = [['Events', career.finishes], ['Wins', career.wins], ['Podiums', career.podiums], ['Clean finishes', career.clean],
    ['Drift boosts', career.driftBoosts], ['Tricks landed', career.tricks], ['Distance', `${(career.distance / 1000).toFixed(1)} km`], ['Drift medals', tracks.filter(t => t.medal > 0).length]];
  $('career-stats').replaceChildren(...stats.map(([label, value]) => {
    const tile = make('div', 'career-stat'); tile.append(make('b', '', value.toLocaleString()), make('small', '', label)); return tile;
  }));
  $('career-goals').replaceChildren(...MILESTONES.map(m => {
    const value = Math.min(m.target, m.value(career)), complete = value >= m.target, item = make('article', `career-goal${complete ? ' complete' : ''}`);
    const swatch = make('span', 'paint-swatch'); swatch.style.background = `linear-gradient(135deg,${m.colors[0]} 50%,${m.colors[1]} 50%)`;
    const info = make('div', 'career-goal-info'); info.append(make('b', '', m.name), make('small', '', m.goal), make('small', 'reward', `Paint: ${m.paint}`));
    const bar = make('div', 'goal-bar'); const fill = make('i'); fill.style.width = `${value / m.target * 100}%`; bar.append(fill);
    info.append(bar); item.append(swatch, info, make('span', 'goal-count', complete ? 'Unlocked' : `${value}/${m.target}`)); return item;
  }));
  $('career-tracks').replaceChildren(...TRACKS.map(plan => {
    const t = career.tracks[plan.id], item = make('article', 'mastery-track');
    item.append(make('b', '', plan.name), make('small', '', t?.finishes ? `${t.finishes} finish${t.finishes === 1 ? '' : 'es'} · ${t.wins || 0} wins` : 'Not explored yet'));
    item.append(make('span', `mastery-medal medal-${t?.medal ?? 0}`, ['No medal', 'Bronze', 'Silver', 'Gold'][Math.min(3, t?.medal ?? 0)]));
    return item;
  }));
  cupScreen.fillCabinet(allCups(), { history: cupHistory, placeOn: trophyFor });
  refreshPaints(); refreshWorkshop();
}
let paintChanged = () => {};
function refreshPaints() {
  const box = $('paint-cards');
  if (!box) return;
  const previous = settings.paint ?? 'original';
  if (!unlocked(career, previous)) settings.paint = 'original';
  const choices = [{ id: 'original', paint: 'Original', colors: ['#e8bd66', '#d66a60'] }, ...MILESTONES.filter(m => unlocked(career, m.id))];
  box.replaceChildren(...choices.map(m => {
    const b = make('button', 'paint-choice'); b.title = m.paint; b.setAttribute('aria-label', m.paint);
    const swatch = make('span', 'paint-swatch'); swatch.style.background = `linear-gradient(135deg,${m.colors[0]} 50%,${m.colors[1]} 50%)`; b.prepend(swatch);
    b.dataset.paint = m.id; b.setAttribute('aria-pressed', m.id === (settings.paint ?? 'original'));
    b.onclick = () => {
      settings.paint = m.id; saveSettings();
      for (const other of box.children) other.setAttribute('aria-pressed', other.dataset.paint === m.id);
      paintChanged();
    };
    return b;
  }));
}
// Maps with new routes (layout: 2 in tracks.js) start with fresh lap, race and sprint records: a time set over an old, straight
// shortcut could never be beaten. The old ones are kept and shown. On maps that didn't change they simply stay.
const sameRoad = new Set(TRACKS.filter((t) => !(t.layout > 1)).map((t) => t.id));
// a ghost can only be raced on the roads it was driven on: handling-5 came together with the new routes
export const sameRoads = (version, track) => sameRoad.has(track) || Number(String(version).split('-')[1]) >= 5;
export const oldRecords = {};
function recordsFor(key) {
  const old = read(key, {}), now = read(`${key}-v2`, {});
  oldRecords[key] = old;
  for (const [track, time] of Object.entries(old)) if (sameRoad.has(track)) now[track] = Math.min(now[track] ?? Infinity, time);
  return now;
}
const records = recordsFor('best-laps');
export const bestLap = (track) => records[track];
export function submitLap(track, seconds) {
  if (records[track] <= seconds) return false;
  records[track] = seconds;
  write('best-laps-v2', records);
  return true;
}
// best whole race (all laps) per track, from any mode
const sprintRecords = recordsFor('best-sprints');
export const bestSprint = (track) => sprintRecords[track];
export function submitSprint(track, seconds) {
  if (sprintRecords[track] <= seconds) return false;
  sprintRecords[track] = seconds;
  write('best-sprints-v2', sprintRecords);
  return true;
}
const raceRecords = recordsFor('best-races');
export const bestRace = (track) => raceRecords[track];
export function submitRace(track, seconds) {
  if (raceRecords[track] <= seconds) return false;
  raceRecords[track] = seconds;
  write('best-races-v2', raceRecords);
  return true;
}
// Solo time trials are a separate record from races with boosts from other racers.
// v5: since the new routes (23 December 2026). v6: since boosts wait in the air and Handling and Drift count for more (24 December 2026). v7: since the stride and softer drifts (never released). v8: since the softer grass and walls (handling-8).
// Older times are kept and shown, but never ranked against new ones.
const legacyTrials = { ...read('best-trials', {}), ...read('best-trials-v2', {}), ...read('best-trials-v3', {}), ...read('best-trials-v4', {}), ...read('best-trials-v5', {}), ...read('best-trials-v6', {}), ...read('best-trials-v7', {}) };
const trials = read('best-trials-v8', {});
let trialBoard = loadTrialBoard();
export const bestTrial = (track) => {
  const time = Math.min(trials[track] ?? Infinity, trialBoard[track]?.[0]?.time ?? Infinity);
  return Number.isFinite(time) ? time : undefined;
};
const legacyTrial = track => legacyTrials[track] ?? read(`ghost-v7-${track}`, {})?.time ?? read(`ghost-v6-${track}`, {})?.time ?? read(`ghost-v5-${track}`, {})?.time ?? read(`ghost-v4-${track}`, {})?.time ?? read(`ghost-v3-${track}`, {})?.time ?? read(`ghost-v2-${track}`, {})?.time ?? read(`ghost-${track}`, {})?.time;
export function submitTrialRun(track, run) {
  const result = rankTrial(trialBoard, track, run);
  trialBoard = result.board; saveTrialBoard(trialBoard);
  return result.rank;
}
export function submitTrial(track, seconds) {
  if (bestTrial(track) <= seconds) return false;
  trials[track] = seconds;
  write('best-trials-v8', trials);
  return true;
}
const driftRecords = read('best-drifts', {});
export const bestDrift = (track) => driftRecords[track] ?? 0;
export function submitDrift(track, points) {
  if (bestDrift(track) >= points) return false;
  driftRecords[track] = points;
  write('best-drifts', driftRecords);
  return true;
}
// the time trial ghost: one recorded drive per track, saved only when it beats the last one
// until you have a new one, your v7, v6 or v5 ghost still drives along: the roads are the same. An older one drives over roads that are no longer there
export const loadGhost = (track) => unpackGhost(read(`ghost-v8-${track}`, null) ?? read(`ghost-v7-${track}`, null) ?? read(`ghost-v6-${track}`, null) ?? read(`ghost-v5-${track}`, {}));
export const saveGhost = (track, ghost) => keepBig(`drift-critters-ghost-v8-${track}`, JSON.stringify(packGhost(ghost)));

let replayAction = null;
export const onReplayAction = action => { replayAction=action; };
export const fetchWorldReplay = worldTrials.fetchWorldReplay;
let boardTrack = null, boardScope = 'world', boardRequest = 0;
export function refreshTrialBoard(track = boardTrack ?? settings.track) {
  const plan = TRACKS.find(t => t.id === track) ?? TRACKS[0];
  boardTrack = plan.id;
  const select = $('trial-track-select');
  if (!select.options.length) for (const t of TRACKS) {
    const option = make('option','',t.name); option.value = t.id; select.append(option);
  }
  select.value = plan.id;
  $('trial-personal-best').textContent = bestTrial(plan.id) ? clock(bestTrial(plan.id)) : '—';
  $('trial-board-name').textContent = plan.name;
  if ($('trial-board-photo').dataset.map !== plan.id) { $('trial-board-photo').dataset.map = plan.id; cupScreen.bigPicture($('trial-board-photo'), plan.id, '84vw'); }
  $('trial-board-count').textContent = `${TRACKS.indexOf(plan)+1} / ${TRACKS.length} tracks`;
  const request = ++boardRequest;
  const world = boardScope === 'world';
  $('trial-board-world').setAttribute('aria-pressed', String(world));
  $('trial-board-local').setAttribute('aria-pressed', String(!world));
  $('world-name-panel').hidden = !world;
  if (!world || !worldTrials.worldEnabled()) $('world-name-panel').open = world;
  $('trial-board-description').textContent = world ? 'Worldwide · best three-lap time per player' : 'Personal · top 10 three-lap runs on this device';
  $('trial-board-name-head').hidden = !world;
  $('trial-board-replay-head').hidden = !world;
  $('trial-replay-status').textContent = '';
  $('trial-board-table').hidden = true;
  // older: times from before the driving changed. Kept and watchable, but every driving has a list and a ranking of its own
  const render = (rows, version, older = []) => {
    $('trial-board-empty').hidden = rows.length > 0;
    $('trial-board-empty').textContent = world ? 'No worldwide times yet. Set the first record!' : 'No recorded runs with the new handling yet. Set your first time!';
    $('trial-board-table').hidden = !rows.length && !older.length;
    const line = (r, i, version) => {
      const row = make('tr', i === 0 ? 'rank-first' : '');
      row.append(make('td','',String(i+1)));
      if (world) row.append(make('td','',r.nickname));
      const mods = cleanMods(r.mods), ride = make('td','',rideName(VEHICLES.find(v => v.id === r.vehicle) ?? { name: r.vehicle }, mods)); if (mods.length) ride.title = `Upgrades: ${modNames(mods)}`;
      const who = DRIVERS.find(d => d.id === r.driver), driver = make('td','driver',who?.name ?? r.driver); if (who) driver.prepend(face(who.id));
      row.append(make('td','',clock(world ? r.time_ms/1000 : r.time)), make('td','',clock(world ? r.lap_ms/1000 : r.lap)),
        driver, ride,
        make('td','',String(r.rescues)));
      if (world) {
        const cell=make('td','replay-cell');
        if (typeof r.replay_id === 'string' && /^[0-9a-f]{32}$/.test(r.replay_id)) {
          const watch=make('button','replay-watch','Watch'), ghost=make('button','replay-ghost','Ghost');
          watch.setAttribute('aria-label','Watch replay of '+r.nickname);
          ghost.setAttribute('aria-label','Race ghost of '+r.nickname);
          watch.onclick=()=>replayAction?.(r.replay_id,plan.id,'watch');
          ghost.onclick=()=>replayAction?.(r.replay_id,plan.id,'ghost');
          cell.append(watch,...(sameRoads(version,plan.id)?[ghost]:[]));
        } else cell.append(make('small','no-replay','Unavailable'));
        row.append(cell);
      }
      return row;
    };
    const before = [...new Set(older.map(r => r.version))].flatMap(v => {
      const heading = make('tr', 'older-times'), words = make('td', '', `Before the current driving · version ${String(v).replace('handling-', '')}`); words.colSpan = 9; heading.append(words);
      return [heading, ...older.filter(r => r.version === v).map((r,i) => line(r,i,v))];
    });
    $('trial-board-rows').replaceChildren(...rows.map((r,i) => line(r,i,version)), ...before);
  };
  if (world) {
    $('trial-board-empty').hidden = false; $('trial-board-empty').textContent = 'Loading worldwide records…';
    worldTrials.fetchWorldTimes(plan.id).then(data => {
      if(request!==boardRequest)return;
      if(!Array.isArray(data.rows))throw Error('Invalid leaderboard response');
      render(data.rows, data.version, Array.isArray(data.older) ? data.older : []);
    }).catch(() => { if(request===boardRequest) $('trial-board-empty').textContent = 'Worldwide records are unavailable right now. Personal records still work.'; });
  } else render(trialBoard[plan.id] ?? []);
  const legacy = legacyTrial(plan.id);
  $('trial-board-legacy').textContent = !world && legacy ? `Before the last driving update: ${clock(legacy)} (archived personal best)` : '';
}
export function stepTrialBoard(amount) {
  const at = TRACKS.findIndex(t => t.id === boardTrack);
  refreshTrialBoard(TRACKS[(at + amount + TRACKS.length) % TRACKS.length].id);
}
export function scopeTrialBoard(scope) { boardScope = scope; refreshTrialBoard(); }
export const selectedBoardTrack = () => boardTrack ?? settings.track;
export function refreshWorldProfile() {
  $('world-nickname').value = worldTrials.racingNickname();
  $('world-profile-status').textContent = worldTrials.worldEnabled() ? `Publishing enabled as ${worldTrials.racingNickname()}` : 'Publishing off · save a nickname before racing';
  $('world-disable').disabled = !worldTrials.worldEnabled();
  $('world-delete').disabled = !worldTrials.racingNickname();
}
export async function worldProfileAction(action) {
  try {
    if(action==='worldsave') worldTrials.setRacingNickname($('world-nickname').value);
    else if(action==='worlddisable') worldTrials.disableWorld();
    else if(action==='worlddelete') {
      if (!confirm('Remove all worldwide times submitted by this browser? Personal records stay saved.')) return;
      await worldTrials.deleteWorldRecords();
    }
    refreshWorldProfile(); refreshTrialBoard();
  } catch(error) { $('world-profile-status').textContent = error.message ?? 'Could not update profile'; }
}
export const worldEnabled = worldTrials.worldEnabled;
export const beginWorldTrial = worldTrials.beginWorldTrial;
export const submitWorldTrial = worldTrials.submitWorldTrial;
// best Grand Prix finish per cup and difficulty. `trophies` is where they were kept before championships had a history: still counts
const trophies = read('trophies', {});
let cupHistory = loadHistory();
export const trophyFor = (cup, level) => { const place = Math.min(trophies[`${cup}-${level}`] ?? 99, cupHistory.best[`${cup}-${level}`]?.place ?? 99); return place < 99 ? place : undefined; };
// a finished championship goes into the history. True when it beats everything before it
export function submitChampionship({ cup, level, place, points, driver }) {
  const before = trophyFor(cup.id, level), { history, better } = recordResult(cupHistory, { cup: cup.id, level, place, points, races: cup.tracks.length, when: Date.now(), driver });
  cupHistory = history; saveHistory(history);
  if (level !== 'online' && !(trophies[`${cup.id}-${level}`] <= place)) { trophies[`${cup.id}-${level}`] = place; write('trophies', trophies); }
  refreshCareer();
  return better && !(before < place);
}
export const TROPHY = ['Gold', 'Silver', 'Bronze'];

// ---- choosing a cup
export const chosenCup = () => cupById(settings.cup, settings.customCup);
const allCups = () => [...CUPS, customCup(settings.customCup)];
export function refreshCup() {
  const cup = chosenCup(), level = DIFFICULTIES.find((l) => l.id === settings.level) ?? DIFFICULTIES[1], placeOn = (id) => trophyFor(cup.id, id);
  for (const tile of $('cup-cards').children) cupScreen.refreshTile(tile, (id) => trophyFor(tile.dataset.value, id));
  const kept = cupHistory.best[`${cup.id}-${level.id}`], place = placeOn(level.id);
  cupScreen.fillCup(cup, { draw: trackPicture, level, placeOn, best: place ? { ...kept, place } : null, edit: () => showCustom() });
  $('cup-start').disabled = !playable(cup);
}
let picking = [];
export function showCustom(maps = cleanTracks(settings.customCup)) {
  picking = maps;
  cupScreen.fillCustom(picking, { draw: trackPicture, change: (next) => { const id = document.activeElement?.dataset?.id; showCustom(next); if (id) $('custom-grid').querySelector(`[data-id=${id}]`)?.focus({ preventScroll: true }); } });
  if (current !== 'custom') show('custom');
}
export function randomCustom(random = Math.random) {
  const all = TRACKS.map((t) => t.id);
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  showCustom(all.slice(0, Math.max(CUSTOM_RACES.usual, picking.length)));
}
export function keepCustom() {
  if (picking.length < CUSTOM_RACES.least) return false;
  settings.customCup = picking; settings.cup = CUSTOM; saveSettings();
  for (const card of $('cup-cards').children) card.setAttribute('aria-pressed', card.dataset.value === CUSTOM);
  refreshCup();
  return true;
}
export function offerContinue(cup) { // a championship that isn't finished yet
  $('gp-continue').hidden = !cup;
  if (cup) $('gp-continue').textContent = `Carry on: ${cup.cup.name}, race ${cup.index + 1} of ${cup.cup.tracks.length}`;
}
export function showStandings(info, { online = false, host = false } = {}) {
  cupScreen.fillStandings({ ...info, draw: trackPicture });
  $('standings-go').hidden = online; $('standings-quit').hidden = online || !info.next;
  $('standings-go').textContent = info.next ? 'Next race' : 'To the podium';
  $('standings-online').hidden = !(online && host && info.next); $('standings-back').hidden = !online;
  show('standings');
}
export const loadingNote = (text) => { $('loading-cup').textContent = text; };
export const MODES = [
  { id: 'gp', name: 'Grand Prix', ink: '#8f2113', about: 'Five cups, twenty maps, or your own championship.', facts: `4 races · 8 racers · +${CUP_BONUS[0]} coins for the cup` },
  { id: 'single', name: 'Single Race', ink: '#1f5a4c', about: 'Pick a track, beat the other seven.', facts: `${LAPS} laps · 8 racers · ${raceReward(1)} coins for a win` },
  { id: 'sprint', name: 'Sprint', ink: '#1878b4', about: 'One lap flat out. Every corner matters.', facts: `1 lap · 8 racers · ${Math.round(raceReward(1) / 3)} coins for a win` },
  { id: 'trial', name: 'Time Trial', ink: '#4b3350', about: 'Just you, the clock and your own ghost.', facts: `${LAPS} laps · alone · personal and worldwide lists` },
  { id: 'drift', name: 'Drift Challenge', ink: '#7657c2', about: 'Chain clean slides for score.', facts: `${LAPS} laps · alone · a coin for every ${DRIFT_POINTS_PER_COIN} points` },
  { id: 'practice', name: 'Free Practice', ink: '#a35a12', about: 'Take your time and get tips on the way.', facts: 'As many laps as you like · alone · no prizes' },
];

// ---------------------------------------------------------------- menus

let controls = 'keyboard'; // what the player holds, see assistFor
let current = 'loading';
export const screen = () => current;

// starts the css animation of something from the beginning
function replay(box) { box.hidden = false; box.classList.remove('play'); void box.offsetWidth; box.classList.add('play'); }
// where a screen happens. Between two places three stripes cover the cut, between two screens in the same place nothing does
const place = (name) => (['driver', 'vehicle', 'garage', 'online'].includes(name) ? 'club' : name === 'podium' ? 'podium' : !name || ['loading', 'pause', 'results', 'standings', 'spectate', 'replay'].includes(name) ? 'race' : 'title');

// shows one screen, or none during the race
const TIPS = [
  'Every fork is a real choice: the side routes take about as long as the main road, but suit different karts.',
  'Under water, light streaks on the road show a current. Drive where they flow your way.',
  'You can leave a Grand Prix after any race and carry on later.',
  'Driving Assist in Settings helps with steering, drifts and corners. You can switch it any time.',
  'Steer into a drift to charge blue, orange, then purple sparks faster.',
  'Press drift in the air for a trick. Steer for a roll, push forward or back for a flip.',
  'On a big jump, press drift again just as a trick ends: more tricks, more boost.',
  'Every driver has a trick of their own. Press E, or X on a controller, in the air.',
  'Sit right behind someone to catch their slipstream.',
  'Cones, crates and fences go flying if you hit them, but they slow you down a bit.',
  'In Aviator Danger, the sharp path is faster but has no barriers.',
  'Sand pits pull you in: steer outwards to escape.',
  'Drive over the mushrooms in Mushroom Hollow for a big speed boost.',
  'Buses, cows and crabs don\'t stop for anybody. Go round them!',
  'In Time Trial your best run comes back as a see-through ghost to race.',
];
const THUMB_TIPS = {
  'Press drift in the air for a trick. Steer for a roll, push forward or back for a flip.': 'Tap Drift in the air for a trick. Steer for a roll, tap its top or bottom edge for a flip.',
  'On a big jump, press drift again just as a trick ends: more tricks, more boost.': 'On a big jump, tap Drift again just as a trick ends: more tricks, more boost.',
  'Every driver has a trick of their own. Press E, or X on a controller, in the air.': 'Every driver has a trick of their own. Tap the middle of Drift in the air without steering.',
  'Steer into a drift to charge blue, orange, then purple sparks faster.': 'Drift holds the gas too: slide your thumb from Drift to Gas to let the boost go.',
};
const sticker = () => `models/portraits/full-${settings.driver}.webp?v=20270103-board`; // all of your driver, for the loading screen
// The old screen slides away under the new one. It is hidden for everybody but the eye: nothing can press it or wait for it
const SLIDES = new Set(['title', 'mode', 'pause', 'settings', 'career', 'trialboard', 'custom']);
function leave(section) {
  section.classList.add('leaving');
  section.onanimationend = (e) => { if (e.target === section) section.classList.remove('leaving'); };
}
let loads = 0; // the first one is only the moving picture behind the title
const thumbTip = (tip) => (controls === 'touch' ? THUMB_TIPS[tip] ?? tip : tip);
export function show(name) {
  if (name === 'loading') {
    $('loading').style.setProperty('--face', `url(${sticker()})`);
    const news = loads++ > 0 && !settings.newcomer && settings.assist === undefined && !settings.assistNews; // people who raced before it existed hear about it once
    $('tip').textContent = news ? 'New: is the driving too hard? Turn on Driving Assist in Settings.' : `Tip: ${thumbTip(TIPS[Math.floor(Math.random() * TIPS.length)])}`;
    if (news) { settings.assistNews = true; saveSettings(); }
  }
  if (current !== name && place(current) !== place(name)) replay($('wipe'));
  else if (current !== name && SLIDES.has(current)) leave($(current));
  for (const section of document.querySelectorAll('.screen')) { section.hidden = section.id !== name; if (!section.hidden) section.classList.remove('leaving'); }
  if (['track', 'cup', 'online'].includes(name)) new Image().src = sticker(); // there before the loading screen is
  if (name !== current) $('driver-signed').hidden = true;
  current = name;
  if (name !== 'driver' && locked(settings.driver)) { settings.driver = lastOwned; saveSettings(); refreshWorkshopStats(); } // only looked at him: back to one you own
  if(!canRaceRide()){settings.vehicle=ownsRide(garage,lastRide)?lastRide:'kart';saveSettings();refreshWorkshopStats();} // only looked at it: back to one you own
  document.activeElement?.blur();
  if (!name) return;
  const section = $(name);
  for (const box of section.querySelectorAll('.cards[data-key]')) { // two lists can share a setting (difficulty)
    for (const card of box.children) card.setAttribute('aria-pressed', card.dataset.value === settings[box.dataset.key]);
  }
  if (name === 'track') {
    const trial = settings.mode === 'trial', drift = settings.mode === 'drift', practice = settings.mode === 'practice';
    section.classList.toggle('trial', trial || drift || practice);
    section.querySelector('[data-do=shortcuts]').hidden = trial; // a record needs the same road for everybody
    section.querySelector('.go').textContent = practice ? 'Start practice' : drift ? 'Start drift challenge' : trial ? 'Start time trial' : settings.mode === 'sprint' ? 'Start sprint' : 'Start race';
    $('track-rules').textContent = MODES.find((m) => m.id === settings.mode)?.facts ?? '';
    refreshRecords();
  }
  if (name === 'cup') refreshCup();
  if (name === 'vehicle') {arrived=settings.vehicle;refreshPaints();refreshWorkshopStats();}
  if(name==='driver')refreshWorkshopStats();
  if(name==='garage'){workshopRide=canRaceRide()?settings.vehicle:VEHICLES[0].id;refreshWorkshop();refreshWorkshopStats();}
  if(name==='online')refreshWorkshop();
  if (name === 'settings') { section.querySelector('.sheet').scrollTop = 0; section.querySelector('[data-do=assist]').focus({ focusVisible: true }); return; }
  (section.querySelector('.browse [aria-pressed=true]') ?? section.querySelector('[aria-pressed=true]') ?? [...section.querySelectorAll('.go')].find(b => b.getClientRects().length && !b.disabled) ?? [...section.querySelectorAll('button')].find(b => b.getClientRects().length && !b.disabled))?.focus({ focusVisible: true });
}

// left and right on a slider or a list with a controller change it
function nudge(box, by) {
  if (box.type === 'range') {
    const step = +box.step || 1, wide = Math.max(step, (box.max - box.min) / 40), value = Math.max(+box.min, Math.min(+box.max, +box.value + by * Math.ceil(wide / step) * step));
    if (value !== +box.value) { box.value = value; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); }
    return true;
  }
  if (box.tagName !== 'SELECT') return false;
  const at = Math.max(0, Math.min(box.options.length - 1, box.selectedIndex + by));
  if (at !== box.selectedIndex) { box.selectedIndex = at; box.dispatchEvent(new Event('change', { bubbles: true })); }
  return true;
}
// arrow keys and the d-pad: go to the closest button, slider or list in that direction
export function moveFocus(direction) {
  const buttons = [...$(current).querySelectorAll('button, input, select, summary')].filter((b) => b.getClientRects().length && !b.disabled && b.type !== 'file');
  const from = buttons.includes(document.activeElement) ? document.activeElement : null;
  if (from && (direction === 'left' || direction === 'right') && nudge(from, direction === 'left' ? -1 : 1)) return;
  if (!from) { buttons[0]?.focus({ focusVisible: true }); return; }
  const center = (b) => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const [fx, fy] = center(from);
  let best = null, score = Infinity;
  for (const b of buttons) {
    const [x, y] = center(b);
    const [ahead, aside] = { up: [fy - y, x - fx], down: [y - fy, x - fx], left: [fx - x, y - fy], right: [x - fx, y - fy] }[direction];
    if (direction === 'left' || direction === 'right' ? Math.abs(aside) > ahead * 1.5 : false) continue; // that is a button above or below, not beside
    if (ahead < 5 || ahead + Math.abs(aside) * 2 >= score) continue;
    score = ahead + Math.abs(aside) * 2;
    best = b;
  }
  // into a row of pictures: onto the one that is picked, not the one that happens to be closest
  const album = best?.closest('.browse');
  if (album && from.parentElement !== album) best = album.querySelector('[aria-pressed=true]') ?? best;
  best?.focus({ focusVisible: true });
  if (album && from.parentElement === album) best.click(); // going along the row is looking at them. Nothing is bought or started by it
}

export function trackPicture(plan) {
  const line = (points, closed) => new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, -y, 0)), closed, 'centripetal')
    .getSpacedPoints(90).map((p) => `${p.x.toFixed(0)} ${p.y.toFixed(0)}`).join('L');
  const xs = plan.road.map((p) => p[0]), ys = plan.road.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const half = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 25;
  const dirt = [plan.shortcut, ...(plan.routes ?? [])].filter(Boolean).map((way) => `<path class="dirt" d="M${line(way.points, false)}"/>`).join('');
  return `<svg viewBox="${(cx - half).toFixed(0)} ${(-cy - half).toFixed(0)} ${(half * 2).toFixed(0)} ${(half * 2).toFixed(0)}" aria-hidden="true">${dirt}<path d="M${line(plan.road, true)}Z"/></svg>`;
}

// A row of cards where one is chosen. Moving over a card only highlights it: a click, A or Enter picks it.
// The same again on the card that is already picked goes on, but not straight away: on consoles one press can arrive twice.
const PICK_PAUSE = 400; // milliseconds
function cards(id, key, list, fill, onChange, onNext) {
  const box = $(id);
  box.dataset.key = key;
  let pickedAt = -Infinity;
  const choose = (value) => {
    settings[key] = value;
    for (const card of box.children) card.setAttribute('aria-pressed', card.dataset.value === value);
    onChange();
  };
  for (const item of list) {
    const card = make('button', 'card');
    card.dataset.value = item.id;
    fill(card, item);
    card.onclick = (e) => {
      const again = settings[key] === item.id && performance.now() - pickedAt > PICK_PAUSE;
      if (settings[key] !== item.id) { pickedAt = performance.now(); choose(item.id); }
      if (e.detail === 2 || (e.detail === 0 && again)) onNext(); // double click, or a second press
    };
    box.append(card);
  }
  if (!list.some((item) => item.id === settings[key])) settings[key] = list[0].id;
  choose(settings[key]);
}

export const chosen = () => ({
  driver: DRIVERS.find((d) => d.id === settings.driver),
  vehicle: VEHICLES.find((v) => v.id === settings.vehicle),
  tunedVehicle: tunedRide(VEHICLES.find(v=>v.id===settings.vehicle)??VEHICLES[0],garage),
  mods: modsOn(settings.vehicle),
  level: DIFFICULTIES.find((l) => l.id === settings.level),
  paint: paintFor(VEHICLES.find(v => v.id === settings.vehicle) ?? VEHICLES[0], settings.paint, career),
});

// A showroom selection is independent of the saved race loadout.
export function previewChoice(){
  const selection=chosen();
  if(current!=='garage')return selection;
  const vehicle=VEHICLES.find(v=>v.id===workshopRide)??VEHICLES[0];
  return {...selection,vehicle,paint:vehicle.paint[0]};
}

const STAT_ICONS=['topSpeed','acceleration','grip','drift','weight']; // in the order of statBars
// the ride the numbers are compared with, and the line that says so. null: it is the same one
function versus(id,vehicle,other){
  const against=VEHICLES.find(v=>v.id===other&&v.id!==vehicle.id)??null;
  $(id).textContent=against?`▲▼ against your ${against.name}`:'';
  return against;
}
function updateBars(id,driver,vehicle,against=null){
  const bars=$(id), stats=statBars(driver,tuned(vehicle),vehicle), theirs=against&&statBars(driver,tuned(against),against);
  if(!bars.children.length)for(const [i,{name}] of stats.entries()){
    const bar=make('div'),label=make('span','',name);bar.append(make('i'),make('em'));label.insertAdjacentHTML('afterbegin',icon(STAT_ICONS[i]));bars.append(label,bar,make('b'));
  }
  stats.forEach(({value,base,points,overflow},i)=>{
    const fill=bars.querySelectorAll('i')[i], track=fill.parentElement;
    fill.style.width=`${Math.min(base,1)*100}%`;
    fill.style.setProperty('--stat-excess',`${Math.max(0,base-1)*100}%`);
    track.classList.toggle('over-cap',base>1);
    addUpgrade(bars.querySelectorAll('em')[i],value,base);
    const number=bars.querySelectorAll('b')[i];if(number){number.textContent=points;const more=theirs?points-theirs[i].points:0;number.dataset.more=more>0?`▲${more}`:more<0?`▼${-more}`:'';number.dataset.way=more>0?'up':more<0?'down':'';}
    track.title=[value>base&&'Blue: from your upgrades',overflow&&'Beyond the normal range'].filter(Boolean).join(' · ');
  });
}
function addUpgrade(part,value,base){part.style.left=`${base*100}%`;part.style.width=`${(value-base)*100}%`;}

// Driving Assist: what the player picked, or for somebody new what suits the controls in their hands (see assist.js).
// Somebody who already raced before it existed keeps the driving they know until they choose.
export const assistLevel = () => settings.assist ?? (settings.newcomer ? defaultAssist(controls) : 'off');
export function assistFor(device) { if (controls === device) return; controls = device; refreshToggles(); }

const face = (id) => Object.assign(document.createElement('img'), { src: `models/portraits/face-${id}.webp?v=20270103-board`, alt: '', draggable: false, decoding: 'async' });
export const setTo = (b, what, value) => b.replaceChildren(`${what}: `, make('b', value === 'on' || value === 'off' ? `lever ${value}` : '', value));
export function refreshToggles() {
  for (const b of document.querySelectorAll('[data-do=assist]')) setTo(b, 'Driving Assist', `${assistLevel()}${settings.assist ? '' : settings.newcomer ? ' (automatic)' : ''}`);
  for (const b of document.querySelectorAll('[data-do=shortcuts]')) { setTo(b, 'Shortcuts', settings.shortcuts === false ? 'off' : 'on'); b.setAttribute('aria-pressed', String(settings.shortcuts !== false)); }
  for (const b of document.querySelectorAll('[data-do=graphics]')) setTo(b, 'Graphics', settings.graphics ?? 'auto');
  for (const b of document.querySelectorAll('[data-do=shadowQuality]')) setTo(b, 'Shadows', ['high','low','off'].includes(settings.shadowQuality) ? settings.shadowQuality : 'high');
  for (const b of document.querySelectorAll('[data-do=pixels]')) setTo(b, 'Pixel look', settings.pixels ? 'on' : 'off');
  for (const b of document.querySelectorAll('[data-do=pixelsize]')) setTo(b, 'Pixels', PIXEL_SIZES[settings.pixelSize ?? 2].name);
  for (const b of document.querySelectorAll('[data-do=fancy]')) setTo(b, 'Fancy graphics', settings.fancy !== false ? 'on' : 'off');
  for (const b of document.querySelectorAll('[data-do=sound]')) setTo(b, 'Sound', settings.sound ? 'on' : 'off');
  for (const b of document.querySelectorAll('[data-do=mph]')) setTo(b, 'Speed in', settings.mph ? 'mph' : 'km/h');
  document.documentElement?.classList.toggle('still', !!settings.reducedMotion);
  for (const b of document.querySelectorAll('[data-do=reducedMotion]')) setTo(b, 'Reduced motion', settings.reducedMotion ? 'on' : 'off');
  for (const b of document.querySelectorAll('[data-do=music]')) setTo(b, 'Music', settings.music !== false ? 'on' : 'off');
}

function recordOn(track) {
  const lap = bestLap(track), race = bestRace(track), points = bestDrift(track), trial = bestTrial(track), sprint = bestSprint(track);
  return settings.mode === 'drift' ? (points ? `Best ${points.toLocaleString()} pts` : 'No drift score yet')
      : settings.mode === 'trial' ? (trial ? `Best trial ${clock(trial)}` : 'No trial time yet')
      : settings.mode === 'sprint' ? (sprint ? `Best sprint ${clock(sprint)}` : 'No sprint time yet')
      : lap ? `Best lap ${clock(lap)}${race ? ` · race ${clock(race)}` : ''}` : oldRecords['best-laps'][track] ? `Old layout ${clock(oldRecords['best-laps'][track])}` : 'No lap time yet';
}
export function refreshRecords() {
  showPlace();
  for (const card of $('cup-cards').children) {
    cupScreen.refreshTile(card, (id) => trophyFor(card.dataset.value, id));
  }
}

// everything personal on the driver screen, in their own two colours
let filed = null;
function showFile({ id, name, about }) {
  if (filed === id) return;
  const file = fileOf(id);
  wear($('driver'), id);
  $('garage-name').textContent = name; $('driver-role').textContent = file.role;
  $('driver-about').replaceChildren(make('q', '', about), ...file.file.map(([what, text]) => { const line = make('p'); line.append(make('small', '', what), text); return line; }));
  if (filed) replay($('driver-intro'));
  filed = id;
}

// a ride's page in the logbook, and its stripes in its own two colours
const logbook = (ride) => { const { word, file } = rideFile(ride.id); return [make('q', '', word), ...file.map(([what, text]) => { const line = make('p'); line.append(make('small', '', what), text); return line; })]; };
let arrived = 'kart', ridden = {}; // the ride you came to the screen with, and the one each screen shows
function showRide(section, ride) {
  if (ridden[section] === ride.id) return;
  const { ink, second } = rideFile(ride.id), box = $(section);
  box.style.setProperty('--livery', ink); box.style.setProperty('--livery-2', second);
  for (const name of box.querySelectorAll('.ride-name')) name.textContent = ride.name.replace('-', '-\u2060'); // R-10 stays in one piece
  if (section === 'vehicle') $('vehicle-about').replaceChildren(...logbook(ride));
  const intro = box.querySelector('.intro, .blueprint'); if (ridden[section] && intro) replay(intro);
  ridden[section] = ride.id;
}
// the chosen track: its photo over the whole screen, what is on it, and what you did there
let sent = null;
function showPlace() {
  const plan = TRACKS.find((t) => t.id === settings.track) ?? TRACKS[0], cup = CUPS.find((c) => c.id === plan.cup), box = $('track');
  if (!cup) return;
  if (sent !== plan.id) {
    for (const [name, value] of [['--cup', cup.color], ['--cup-deep', cup.deep], ['--cup-light', cup.light]]) box.style.setProperty(name, value);
    const photo = cupScreen.bigPicture(Object.assign(document.createElement('img'), { alt: '', draggable: false }), plan.id), album = $('track-photo');
    while (album.children.length > 1) album.children[0].remove(); // the last one stays under the new one while that comes in
    album.append(photo);
    $('track-cup').textContent = cup.name; $('track-name').textContent = plan.name; $('track-blurb').textContent = plan.blurb;
    const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`, ways = [plan.shortcut, ...(plan.routes ?? [])].filter(Boolean).length;
    $('track-facts').textContent = [plan.ramps?.length && count(plan.ramps.length, 'ramp'), ways && count(ways, 'other way') + ' round', plan.night ?? plan.look?.night ? 'by night' : ''].filter(Boolean).join(' · ');
    $('track-line').innerHTML = trackPicture(plan);
    if (sent) replay($('track-place'));
    sent = plan.id;
  }
  $('track-record').textContent = recordOn(plan.id);
}
// onDo gets what a button says in data-do, onChoice runs when a driver or vehicle is picked
export function buildMenus(onDo, onChoice) {
  paintChanged = onChoice;
  const card = (b, { name, about }) => b.append(name, make('small', '', about));
  const changed = () => {
    saveSettings();
    const { driver, vehicle } = chosen();
    if (!driver || !vehicle) return; // an old saved choice that no longer exists, fixed a moment later
    showFile(driver); $('garage-ride').textContent = vehicle.name; $('vehicle-driver').textContent = driver.name;
    showRide('vehicle', vehicle);
    for(const id of ['driver-bars','online-bars'])updateBars(id,driver,vehicle);
    updateBars('vehicle-bars',driver,vehicle,versus('vehicle-against',vehicle,arrived));
    refreshWorkshop();onChoice();
  };
  refreshWorkshopStats=changed;
  const next = () => onDo('next');
  const portrait = (b, d) => {
    const image = document.createElement('img');
    image.src = `models/portraits/face-${d.id}.webp?v=20270103-board`;
    wear(b, d.id);
    image.alt = ''; image.draggable = false; image.decoding = 'async';
    b.append(make('b', 'race-no', fileOf(d.id).number), image, make('span', 'driver-name', d.name), make('small', 'driver-price'));
  };
  cards('driver-cards', 'driver', DRIVERS, portrait, changed, () => { if (locked(settings.driver)) $('driver-next').focus({ focusVisible: true }); else next(); }); // buying is only ever done with the button
  if(!canRaceRide())settings.vehicle=VEHICLES[0].id;
  const bay = (b, ride) => { const { ink, second } = rideFile(ride.id); b.style.setProperty('--livery', ink); b.style.setProperty('--livery-2', second); b.append(Object.assign(document.createElement('img'), { src: `models/vehicles/side-${ride.id}.webp?v=20270103-board`, alt: '', draggable: false, decoding: 'async' }), make('span', '', ride.name)); };
  cards('vehicle-cards','vehicle',VEHICLES,(b,ride)=>{bay(b,ride);b.append(make('small','ride-lock'));},changed,()=>{if(canRaceRide())next();else $('vehicle-next').focus({focusVisible:true});});
  for(const ride of VEHICLES){
    const b=make('button','card');b.dataset.value=ride.id;bay(b,ride);b.append(make('small','ride-lock'));
    const select=()=>{workshopRide=ride.id;refreshWorkshop();onChoice();};
    b.onclick=select;$('workshop-cards').append(b);
  }
  // the same pickers in the online lobby (they share the saved choice with the menus above)
  cards('online-drivers', 'driver', DRIVERS, (b, d) => { b.append(face(d.id), d.name); }, changed, () => {});
  cards('online-vehicles', 'vehicle', VEHICLES, (b, { id, name }) => b.append(Object.assign(document.createElement('img'), { src: `models/vehicles/side-${id}.webp?v=20270103-board`, alt: '', draggable: false, decoding: 'async' }), name), changed, () => {});
  cards('track-cards', 'track', TRACKS, (b, plan) => {
    const cup = CUPS.find((c) => c.id === plan.cup); b.style.setProperty('--cup', cup.color); b.style.setProperty('--cup-deep', cup.deep);
    b.append(Object.assign(document.createElement('img'), { src: cupScreen.mapPicture(plan.id), alt: '', draggable: false, decoding: 'async', loading: 'lazy' }), make('span', '', plan.name));
    b.title = `${plan.name} · ${cup.name}`;
  }, () => { saveSettings(); showPlace(); }, next);
  cards('level-cards', 'level', DIFFICULTIES, (b, { name }) => b.append(name), saveSettings, next);
  cards('mode-cards', 'mode', MODES, (b, mode) => { card(b, mode); b.append(make('small', 'facts', mode.facts)); b.insertAdjacentHTML('afterbegin', icon(mode.id)); b.style.setProperty('--ticket', mode.ink); }, saveSettings, next);
  cards('cup-cards', 'cup', allCups(), cupScreen.cupTile, () => { saveSettings(); refreshCup(); }, () => { if (playable(chosenCup())) next(); else showCustom(); });
  cards('cup-level-cards', 'level', DIFFICULTIES, (b, { name }) => b.append(name), () => { saveSettings(); refreshRecords(); refreshCup(); }, next);
  $('online-cup-choice').replaceChildren(...[['vote', 'Vote before every race'], ...allCups().map((c) => [c.id, c.name])].map(([id, name]) => Object.assign(make('option', '', name), { value: id })));
  for (const b of document.querySelectorAll('[data-do]')) b.onclick = () => onDo(b.dataset.do);
  for (const box of document.querySelectorAll('.steps')) { // race, driver, ride, track: how far you are
    box.replaceChildren(...['Race', 'Driver', 'Ride', 'Track'].map((name, i) => make('span', i + 1 === +box.dataset.at ? 'now' : i + 1 < box.dataset.at ? 'done' : '', name)));
    box.setAttribute('aria-label', `Step ${box.dataset.at} of 4`);
  }
  drawIcons();
  refreshToggles();
  refreshRecords();
  refreshCareer();
}

// ---------------------------------------------------------------- during the race

let hideAt = 0;
export function message(text, seconds = 1.6, big = false, boostTier = 0) {
  const box = $('message');
  box.textContent = text;
  box.className = big ? 'big' : boostTier ? 'burst tier-' + boostTier : '';
  void box.offsetWidth; // restarts the animation
  box.classList.add('show');
  hideAt = performance.now() + seconds * 1000;
}

// the name of the route you just turned onto
let routeAt = 0;
export function routeName(name) {
  const box = $('route-name');
  box.textContent = name;
  box.classList.remove('show'); void box.offsetWidth; box.classList.add('show');
  routeAt = performance.now() + 2200;
}

for (const t of TUNING.boostCharge.slice(0, -1)) { // where each boost tier starts
  const mark = make('i');
  mark.style.left = `${t / TUNING.boostCharge.at(-1) * 100}%`;
  $('meter').append(mark);
}

let map = null;
export function prepareHud(track) {
  const picture = document.createElement('canvas');
  picture.width = picture.height = 200;
  const { samples } = track.main;
  // Include outlying branches before fitting the map. Leave 14 px for outlines and marker rings.
  const points = [...samples, ...track.cuts.flatMap(cut => cut.samples)];
  const xs = points.map((p) => -p.x), ys = points.map((p) => -p.z);
  const left = Math.min(...xs), top = Math.min(...ys), w = Math.max(...xs) - left, h = Math.max(...ys) - top;
  const scale = 172 / Math.max(w, h);
  const place = (p) => [100 + (-p.x - left - w / 2) * scale, 100 + (-p.z - top - h / 2) * scale];
  const pen = picture.getContext('2d');
  pen.lineJoin = pen.lineCap = 'round';
  const line = (list, closed, width, color) => {
    pen.beginPath();
    list.forEach((p) => pen.lineTo(...place(p)));
    if (closed) pen.closePath();
    Object.assign(pen, { lineWidth: width, strokeStyle: color });
    pen.stroke();
  };
  for (const cut of track.cuts) line(cut.samples, false, 11, '#2f2836');
  line(samples, true, 13, '#2f2836');
  for (const cut of track.cuts) line(cut.samples, false, 6, '#ffca61');
  line(samples, true, 7, '#fff8e8');
  const [sx, sy] = place(samples[0]);
  pen.fillStyle = '#d66a60';
  pen.fillRect(sx - 5, sy - 5, 10, 10);
  map = { picture, place, pen: $('minimap').getContext('2d') };
}

// ---- tricks: the name of the one you're doing, what came before it in this jump, and what it all multiplies to
let tricksGone = 0;
function pop(box, how) { box.classList.remove('pop', 'land', 'gone'); void box.offsetWidth; box.classList.add(how); }
export function showTrick(name, { combo = 1, link = false, multiplier = 1 } = {}) {
  const box = $('tricks'), list = $('trick-list');
  if (combo === 1) list.replaceChildren();
  else { const before = $('trick-name').textContent; if (before) list.append(make('span', '', before)); }
  while (list.children.length > 4) list.firstElementChild.remove();
  $('trick-name').textContent = name;
  $('trick-times').textContent = combo > 1 ? `${link ? 'Perfect link! ' : ''}×${multiplier.toFixed(2).replace(/0$/, '')}` : '';
  box.dataset.combo = Math.min(3, combo);
  pop(box, 'pop');
  tricksGone = performance.now() + 1600;
}
export function landTrick({ multiplier = 1, count = 1 } = {}) {
  $('trick-times').textContent = count > 1 ? `Landed! ×${multiplier.toFixed(2).replace(/0$/, '')} boost` : 'Landed!';
  pop($('tricks'), 'land');
  tricksGone = performance.now() + 1100;
}
function tidyTricks(now) { if (tricksGone && (!now || performance.now() > tricksGone)) { tricksGone = 0; $('tricks').classList.remove('pop', 'land'); $('trick-name').textContent = ''; } }

// The page is only touched where something changed: rewriting it all every frame cost phones more than the driving.
const parts = {}, part = (id) => (parts[id] ??= $(id));
let mapDrawn = 0;
function say(id, text) { const e = part(id); text = String(text); if (e.textContent !== text) e.textContent = text; }
function style(id, name, value) { const e = part(id), key = `was_${name}`; if (e[key] !== value) { e[key] = value; e.style[name] = value; } }
function hide(id, hidden) { const e = part(id); if (e.hidden !== !!hidden) e.hidden = !!hidden; }
// what a new player is told right now (lessons.js). Counted once a race
let lessonRace = null, lessonsOn = {};
function teach(race) {
  const you = race?.player;
  if (!you || current || you.finished !== null) { hide('lesson', true); return; }
  if (lessonRace !== race) {
    lessonRace = race;
    const told = settings.told ?? {}, races = career.finishes;
    lessonsOn = { trick: teaches('trick', { done: career.tricks, told: told.trick, races }), landedAt: -Infinity, tricks: 0 };
  }
  const keys = keysFor(controls === 'touch' && settings.steering === 'tilt' ? 'tilt' : controls);
  if (lessonsOn.trick && race.stats.tricks > lessonsOn.tricks) { lessonsOn.tricks = race.stats.tricks; lessonsOn.landedAt = race.time; }
  const lesson = race.time >= 0 && lessonsOn.trick && lessonsOn.tricks <= ENOUGH.trick.done ? trickLesson(you, race.track, keys, race.time - lessonsOn.landedAt) : null;
  hide('lesson', !lesson);
  if (!lesson) return;
  if (!lessonsOn[`${lesson.id}Told`]) { lessonsOn[`${lesson.id}Told`] = true; settings.told = { ...settings.told, [lesson.id]: (settings.told?.[lesson.id] ?? 0) + 1 }; saveSettings(); }
  say('lesson-words', lesson.words); say('lesson-key', lesson.key ?? ''); hide('lesson-key', !lesson.key);
  if (part('lesson').dataset.mood !== lesson.mood) part('lesson').dataset.mood = lesson.mood;
}
export function updateHud(race) {
  teach(race);
  if (performance.now() > hideAt || current === 'results') say('message', '');
  if (routeAt && (performance.now() > routeAt || current)) { routeAt = 0; $('route-name').classList.remove('show'); }
  tidyTricks(race && !current);
  const racer = race?.player;
  hide('hud', !racer || current === 'results' || current === 'standings' || current === 'loading' || current === 'spectate');
  if (!racer || current === "spectate") return;
  const { car } = racer;
  const alone = race.racers.length === 1; // time trial
  hide('place', alone);
  const driftRanking=race.onlineDrift?driftOrder(race.racers,race.onlinePlayers):null;
  const place=driftRanking?driftRanking.indexOf(racer)+1:racer.place;
  say('place-number', place);
  say('place-rest', `${ordinal(place)} / ${driftRanking?.length??race.racers.length}`);
  const ahead = (driftRanking??race.order)?.[place-2];
  say('rival-gap', driftRanking ? (ahead ? `${ahead.name}: ${Math.max(0,driftPoints(ahead)-driftPoints(racer)).toLocaleString()} pts ahead` : 'Score leader') : ahead && !alone && racer.finished === null ? `${ahead.name}: ${Math.max(0, Math.round(ahead.progress - racer.progress))} m ahead` : !alone && racer.finished === null ? 'Race leader' : '');
  const length = race.track.length;
  const progress = race.practice ? (Math.max(0, racer.progress) % length) / length : Math.max(0, Math.min(1, racer.progress / (length * race.lapLimit)));
  style('race-progress-fill', 'width', `${Math.round(progress * 100)}%`);
  say('lap', race.practice ? String(racer.laps.length + 1) : `${race.lapOf(racer)}/${race.lapLimit}`);
  say('timer', clock(Math.max(0, racer.finished ?? race.time), 1));
  hide('practice-coach', !race.practice);
  if (race.practice) {
    const stats = race.stats;
    const tip = car.carryLeft > 0 ? 'Returning to the track…'
      : car.speed < TUNING.driftMinSpeed && !stats.driftBoosts ? 'Accelerate to build speed'
      : !stats.driftBoosts && !car.drifting ? controls === 'touch' ? 'Hold Drift while turning' : `Hold ${keysFor(controls).drift} while turning`
      : !stats.driftBoosts && !car.tier ? 'Steer into the slide to charge sparks'
      : !stats.driftBoosts ? 'Release drift to unleash a boost!'
      : !stats.purpleBoosts ? 'Nice! Hold a longer drift for purple sparks'
      : !stats.tricks ? `Press ${keysFor(controls).drift} in the air off a ramp for a trick`
      : 'Great work — try a clean lap or explore a shortcut';
    say('practice-tip', tip);
    say('practice-stats', `${stats.driftBoosts} drift boosts · ${stats.tricks} tricks · ${stats.rescues} resets`);
  }
  const drift = race.driftScore;
  const best = race.sprint ? bestSprint(race.track.id) : alone ? bestTrial(race.track.id) : bestLap(race.track.id);
  say('best', race.practice ? 'Free practice' : drift ? `Best ${bestDrift(race.track.id).toLocaleString()} pts` : best ? `${alone || race.sprint ? 'Record' : 'Best lap'} ${clock(best)}` : '');
  const split = $('lap-split');
  const delta = race.lastLapDelta;
  const splitText = !drift && !race.practice && !race.sprint && racer.laps.length ? (delta == null ? 'First lap recorded' : `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${Math.abs(delta).toFixed(2)}s vs best`) : '';
  say('lap-split', splitText);
  const pace = delta < 0 ? 'faster' : delta > 0 ? 'slower' : '';
  if (split.className !== pace) split.className = pace;
  hide('drift-score', !drift);
  if (drift) {
    const targets = driftTargets(race.track.length, LAPS);
    say('drift-total', drift.score.toLocaleString());
    say('drift-chain', drift.pending > 0 ? `+${drift.chainPoints.toLocaleString()} · ×${drift.multiplier}` : 'Start a slide to build a chain');
    const next = targets.find((t) => t > drift.score);
    say('drift-target', next ? `${['Bronze', 'Silver', 'Gold'][targets.indexOf(next)]} at ${next.toLocaleString()}` : 'Gold target reached!');
    style('drift-grace', 'width', `${drift.pending > 0 ? 100 * (1 - drift.idle / DRIFT_RULES.grace) : 0}%`);
  }
  say('gear', car.forwardSpeed < -0.5 ? 'R' : String(car.gear ?? 1));
  style('rev-fill', 'width', `${Math.round(Math.min(1, car.rpm ?? 0.22) * 50) * 2}%`);
  style('rev-fill', 'background', car.rpm > 0.88 ? '#ffb16b' : '#86d6bd');
  say('speed', Math.round(car.speed * (settings.mph ? 2.237 : 3.6))); // metres a second to mph or km/h
  say('speed-unit', settings.mph ? 'mph' : 'km/h');
  const drafting = !car.drifting && car.draft > 0.1 && car.boostLeft <= 0 && car.spinLeft <= 0;
  style('charge', 'width', `${Math.round(Math.min(1, drafting ? car.draft / TUNING.draftTime : car.charge / TUNING.boostCharge.at(-1)) * 100)}%`);
  style('charge', 'background', drafting ? '#9bdedb' : TIER_COLORS[car.tier]);
  say('boost-label', car.spinLeft > 0 ? 'Recovering' : !car.grounded && car.airTime > 0.15 && !(car.carryLeft > 0) ? (car.trick ? `${keysFor(controls).drift} again for a combo!` : `${keysFor(controls).drift} + a direction for a trick!`) : car.boostLeft > 0 ? 'BOOST!' : car.drifting ? ['Charging', 'Blue · release to boost', 'Orange · release to boost', 'Purple · max charge'][car.tier] : drafting ? 'Slipstream · stay behind' : `Hold ${keysFor(controls).drift} while turning`);
  style('boost-label', 'color', car.tier ? TIER_COLORS[car.tier] : '');
  const idle = !(car.spinLeft > 0 || car.boostLeft > 0 || car.drifting || drafting || (!car.grounded && car.airTime > 0.15));
  if (part('boost-label').was_idle !== idle) { part('boost-label').was_idle = idle; part('boost-label').classList.toggle('idle', idle); } // phones have no room for the reminder

  if (performance.now() - mapDrawn < 45) return; // the little map moves slowly enough
  mapDrawn = performance.now();
  const { pen, picture, place: mapPosition } = map;
  pen.clearRect(0, 0, 200, 200);
  pen.drawImage(picture, 0, 0);
  const dots = race.racers.map((r) => [r, r === racer ? '#ffffff' : r.human ? '#e8bd66' : '#83b6af']);
  for (const [r, color] of dots.sort(([a]) => (a === racer ? 1 : -1))) {
    pen.beginPath();
    pen.arc(...mapPosition(r.car.position), r === racer ? 9 : 6, 0, 7);
    Object.assign(pen, { fillStyle: color, strokeStyle: r === racer ? '#d66a60' : '#2f2836', lineWidth: r === racer ? 4 : 2 });
    pen.fill();
    pen.stroke();
  }
}

// gp: { number, of, totals: Map(driver id -> points before this race) } during a Grand Prix
export function fillResults(race, newRecord, { mode = 'single', gp = null, newRace = false, unlocks = [], trialRank = null, coinsEarned = 0 } = {}) {
  const you = race.player;
  const section = $('results');
  const stats = race.stats;
  $('results-stats').textContent = stats ? `${stats.driftBoosts} drift boosts · ${stats.tricks} tricks · ${stats.rescues} rescues · ${Math.round(stats.topSpeed * (settings.mph ? 2.237 : 3.6))} ${settings.mph ? 'mph' : 'km/h'} top speed` : '';
  $('results-coins').textContent = coinsEarned ? `+${coinsEarned.toLocaleString()} coins` : mode === 'drift' ? 'No coins: every 100 drift points is a coin' : '';
  paySlip(race, mode === 'trial' || mode === 'drift' ? null : you.place, MODES.find((m) => m.id === mode)?.name ?? '');
  $('results-unlocks').textContent = unlocks.length ? `Paint unlocked: ${unlocks.map(m => m.paint).join(', ')} · Equip on the ride screen` : '';
  section.dataset.mode = mode;
  $('results-world').hidden = mode !== 'trial';
  const head = $('results-head');
  if (mode === 'drift') {
    const drift = race.driftScore, targets = driftTargets(race.track.length, LAPS);
    $('results-title').textContent = `${driftMedal(drift.score, targets)} · ${drift.score.toLocaleString()} pts`;
    head.replaceChildren(...['', 'Drift Challenge', 'Points'].map((t) => make('th', '', t)));
    const row = (label, amount) => { const tr = make('tr'); tr.append(make('td'), make('td', '', label), make('td', '', amount.toLocaleString())); return tr; };
    $('results-rows').replaceChildren(...drift.laps.map((points, i) => row(`Lap ${i + 1}`, points)),
      row('Best chain', drift.bestChain), row('Chains banked', drift.banked), row('Chains lost', drift.lost), row('Total', drift.score));
    $('results-note').textContent = `${newRace ? 'New personal best! · ' : ''}Bronze ${targets[0].toLocaleString()} · Silver ${targets[1].toLocaleString()} · Gold ${targets[2].toLocaleString()}`;
    $('results-again').textContent = 'Try again';
    return;
  }
  if (mode === 'trial') {
    // just you: every lap, then the whole run
    const total = you.finished ?? race.time;
    $('results-title').textContent = newRace ? 'New record!' : 'Time trial';
    head.replaceChildren(...['', 'Lap', 'Time'].map((t) => make('th', '', t)));
    const best = Math.min(...you.laps);
    $('results-rows').replaceChildren(...you.laps.map((t, i) => {
      const row = make('tr', t === best ? 'you' : '');
      row.append(make('td', '', i + 1), make('td', '', t === best ? 'Lap (best)' : 'Lap'), make('td', '', clock(t)));
      return row;
    }), (() => { const row = make('tr'); row.append(make('td', '', ''), make('td', '', 'Total'), make('td', '', clock(total))); return row; })());
    const record = bestTrial(race.track.id);
    $('results-note').textContent = newRace ? `Your ghost will race this run next time.` : record ? `Record: ${clock(record)} (${total > record ? '+' : ''}${(total - record).toFixed(2)}s)` : '';
    if (trialRank) $('results-note').textContent += ` · Personal leaderboard #${trialRank}`;
    $('results-again').textContent = 'Try again';
    return;
  }
  $('results-title').textContent = (gp ? `Race ${gp.number} of ${gp.of}: ` : mode === 'sprint' ? 'Sprint · ' : '') +
    (you.place === 1 ? 'You won!' : you.place <= 3 ? `${you.place}${ordinal(you.place)} place, nice!` : `${you.place}${ordinal(you.place)} place`);
  head.replaceChildren(...(gp ? ['', 'Racer', 'Time', '+', 'Total'] : ['', 'Racer', 'Time', 'Best lap']).map((t) => make('th', '', t)));
  $('results-rows').replaceChildren(...race.order.map((r) => {
    const row = make('tr', r === you ? 'you' : '');
    const name = make('td', '', r === you ? `${r.name} (you)` : r.name);
    name.prepend(face(r.driver.id));
    name.append(make('small', '', `  ${r.ride}`));
    row.append(make('td', '', r.place), name, make('td', '', r.finished === null ? 'still racing' : clock(r.finished)));
    if (gp) {
      const earned = POINTS[r.place - 1] ?? 0;
      row.append(make('td', '', `+${earned}`), make('td', '', (gp.totals.get(r.driver.id) ?? 0) + (gp.counted ? 0 : earned)));
    } else row.append(make('td', '', r.laps.length ? clock(Math.min(...r.laps)) : ''));
    return row;
  }));
  $('results-note').textContent = mode === 'sprint' ? (newRace ? `New sprint record: ${clock(bestSprint(race.track.id))}!` : `Best sprint: ${clock(bestSprint(race.track.id) ?? you.finished)}`) : [newRecord ? `New best lap: ${clock(bestLap(race.track.id))}!` : '', newRace ? `New best race: ${clock(bestRace(race.track.id))}!` : ''].filter(Boolean).join('  ');
  $('results-next').textContent = gp && gp.number === gp.of ? 'Final standings' : 'Standings';
  $('results-again').textContent = 'Race again';
}

// your own corner of the front page: your face, your place and what you were paid
function paySlip(race, place, event) {
  const { driver } = race.player, picture = face(driver.id).src;
  wear($('results'), driver.id); if ($('results-face').src !== picture) $('results-face').src = picture;
  $('results-place').textContent = place ? `${place}${ordinal(place)}` : '';
  $('results-where').textContent = [event, race.track?.plan?.name].filter(Boolean).join(' · ');
  $('results-bank').textContent = `In the bank: ${coins(garage).toLocaleString()}`;
}
// A shared, host-locked results table for the two online modes.
export function fillOnlineModeResults(race,setup,result,players,coinsEarned,cupBonus) {
  const section=$('results'), you=race.player, drift=setup.mode==='drift';
  section.dataset.mode='online';
  $('results-world').hidden=true;
  $('results-unlocks').textContent='';
  paySlip(race, null, 'With friends');
  $('results-stats').textContent=drift?`Your score: ${driftPoints(you).toLocaleString()} pts`:'';
  $('results-coins').textContent=[coinsEarned?`+${coinsEarned} race coins`:'',cupBonus?`+${cupBonus} cup bonus`:''].filter(Boolean).join(' · ');
  // Before the host locks the result, show the live order, labeled provisional.
  const data=result??roundStandings(setup,race,players), finalCup=!!result&&result.final&&!drift;
  let rows=data.rows;
  if(finalCup){ // the same table, with the same rule for equal points, as the standings and the podium
    const table=freshTable();for(const places of setup.history??[])addRace(table,places);
    rows=standings(addRace(table,data.rows.map(r=>r.slot))).map(s=>data.rows.find(r=>r.slot===s.who));
  }
  $('results-title').textContent=drift?'Drift Challenge':finalCup?'Grand Prix · Final standings':`Grand Prix · Race ${setup.index+1}/${setup.rounds} · ${race.track.plan.name}`;
  const headings=drift?['','Racer','Score','Time']:finalCup?['','Racer','Cup points']:['','Racer','Time','+','Total'];
  $('results-head').replaceChildren(...headings.map(t=>make('th','',t)));
  $('results-rows').replaceChildren(...rows.map((row,i)=>{
    const r=race.racers.find(r=>r.slot===row.slot);
    if(!r)return make('tr');
    const tr=make('tr',r===you?'you':'');
    const name=make('td','',r.name+(r===you?' (you)':''));
    name.prepend(face(r.driver.id));
    tr.append(make('td','',i+1),name);
    if(drift)tr.append(make('td','',row.score.toLocaleString()),make('td','',row.time==null?'still racing':clock(row.time)));
    else if(finalCup)tr.append(make('td','',data.totals[row.slot]??0));
    else tr.append(make('td','',row.time==null?'still racing':clock(row.time)),make('td','',`+${row.points}`),make('td','',data.totals[row.slot]??0));
    return tr;
  }));
}
// the end of a Grand Prix: final standings next to the podium. rows: [{ name, points, you }]
export function fillPodium(cup, rows, { level, better = false, online = false, bonus = 0 }) {
  if (online) $('podium-unlocks').textContent = bonus ? `+${bonus} coins · Grand Prix bonus` : ''; // by yourself: awardCup wrote it
  const place = rows.findIndex((r) => r.you) + 1, trophy = trophyOf(place);
  $('podium-trophy').innerHTML = trophy ? trophyArt(trophy) : '';
  $('podium-title').textContent = trophy ? `${trophy.name}!` : place ? `You came ${place}${ordinal(place)}` : 'Grand Prix';
  $('podium-cup').textContent = `${cup.name} · ${level}`;
  $('podium-best').textContent = better ? 'Your best result in this cup!' : '';
  $('podium-again').hidden = $('podium-menu').hidden = online; $('podium-lobby').hidden = !online;
  $('podium-rows').replaceChildren(...rows.map((r, i) => {
    const row = make('tr', r.you ? 'you' : '');
    row.append(make('td', '', i + 1), make('td', '', r.you ? `${r.name} (you)` : r.name), make('td', '', `${r.points} pts`));
    return row;
  }));
}

// a little stat summary (five tiny bars) for a driver in a vehicle, for the online lobby's player list
export function miniStats(driver, vehicle, stock) {
  const box = make('div', 'mini');
  for (const { name, value, base } of statBars(driver, vehicle, stock)) {
    const bar = make('div'), fill = make('i'), more = make('em');
    fill.style.width = `${base * 100}%`; addUpgrade(more, value, base);
    bar.append(fill, more);
    box.append(make('span', '', name), bar);
  }
  return box;
}


export function updateSpectator(race, target, remaining) {
  $('spectate-status').textContent = `Spectating · ${remaining} still racing`;
  $('spectate-name').textContent = target.name;
  $('spectate-detail').textContent = race.onlineDrift ? `${driftPoints(target).toLocaleString()} pts · Lap ${race.lapOf(target)}/${race.lapLimit}` : `${target.place}${ordinal(target.place)} / ${race.racers.length} · Lap ${race.lapOf(target)}/${race.lapLimit}`;
  for (const b of $('spectate').querySelectorAll('[data-do=spectateprev], [data-do=spectatenext]')) b.disabled = remaining < 2;
}
