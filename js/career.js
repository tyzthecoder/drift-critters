// Local, cosmetic-only progression. No randomness, paid currency or stat upgrades.
import { keep, readJson } from './storage.js?v=20261229-worldwide';
export const CAREER_KEY = 'drift-critters-career-v1';
const KEY = CAREER_KEY;
const counter = (n) => Number.isFinite(n) && n >= 0 ? Math.min(n, 1e9) : 0;
export function freshCareer() {
  return { finishes: 0, wins: 0, podiums: 0, clean: 0, driftBoosts: 0, purpleBoosts: 0,
    tricks: 0, rocketStarts: 0, distance: 0, tracks: {}, cups: {} };
}
export function loadCareer(storage) {
  const profile = freshCareer();
  try {
    const saved = readJson(KEY, storage);
    if (!saved || typeof saved !== 'object') return profile;
    for (const k of Object.keys(profile)) {
      if (k === 'tracks' || k === 'cups') {
        if (saved[k] && typeof saved[k] === 'object' && !Array.isArray(saved[k])) {
          for (const [id, value] of Object.entries(saved[k])) {
            if (!/^[a-z][a-z0-9-]{0,39}$/.test(id) || !value || typeof value !== 'object') continue;
            profile[k][id] = k === 'tracks' ? { finishes: counter(value.finishes), wins: counter(value.wins), clean: counter(value.clean), medal: Math.min(3, Math.floor(counter(value.medal))) } : { gold: value.gold ? 1 : 0 };
          }
        }
      } else profile[k] = counter(saved[k]);
    }
  } catch { /* storage may be blocked or corrupted */ }
  return profile;
}
export function saveCareer(profile, storage) {
  return keep(KEY, JSON.stringify(profile), storage); // refused: the progress stays for this session
}
const trackCount = (p) => Object.values(p.tracks).filter((t) => t.finishes > 0).length;
const winCount = (p) => Object.values(p.tracks).filter((t) => t.wins > 0).length;
const medalCount = (p) => Object.values(p.tracks).filter((t) => t.medal >= 1).length;
const goldCount = (p) => Object.values(p.tracks).filter((t) => t.medal >= 3).length;

// Each milestone awards a paint theme usable on all three rides; themes are purely visual.
export const MILESTONES = [
  { id: 'mint', name: 'First Finish', goal: 'Finish any event', target: 1, value: p => p.finishes, paint: 'Mint Chip', colors: ['#8ec5a0','#486f62','#f7e2b8'] },
  { id: 'berry', name: 'On the Podium', goal: 'Finish top 3 in a race', target: 1, value: p => p.podiums, paint: 'Berry Jam', colors: ['#c46a99','#783d68','#f1d0a4'] },
  { id: 'sunset', name: 'First Victory', goal: 'Win a race against bots', target: 1, value: p => p.wins, paint: 'Sunset', colors: ['#efad63','#ba633f','#fff1ba'] },
  { id: 'cloud', name: 'Smooth Operator', goal: 'Finish an event without hard hits or rescues', target: 1, value: p => p.clean, paint: 'Cloud Nine', colors: ['#d7e6f2','#759db3','#e8b66a'] },
  { id: 'plum', name: 'Corner Artist', goal: 'Release 15 drift boosts in completed events', target: 15, value: p => p.driftBoosts, paint: 'Plum Punch', colors: ['#9e80be','#65517f','#f0c080'] },
  { id: 'lime', name: 'Purple Power', goal: 'Release 5 maximum-tier drift boosts', target: 5, value: p => p.purpleBoosts, paint: 'Lime Pop', colors: ['#b2ca68','#667e43','#f4d786'] },
  { id: 'sky', name: 'Stunt Critter', goal: 'Land 8 tricks in completed events', target: 8, value: p => p.tricks, paint: 'Breezy Blue', colors: ['#77b8d8','#436d99','#f5d6ac'] },
  { id: 'sand', name: 'Explorer', goal: 'Complete events on 5 different tracks', target: 5, value: trackCount, paint: 'Sandstone', colors: ['#d9b47a','#9c704d','#f7e7bf'] },
  { id: 'rose', name: 'Slide Collector', goal: 'Earn drift medals on 3 different tracks', target: 3, value: medalCount, paint: 'Rose Quartz', colors: ['#e9a0aa','#a86077','#f4e0b2'] },
  { id: 'midnight', name: 'Track Champion', goal: 'Win races on 5 different tracks', target: 5, value: winCount, paint: 'Midnight', colors: ['#556786','#303d57','#f1c66d'] },
  { id: 'gold', name: 'Golden Slides', goal: 'Earn gold drift medals on 3 tracks', target: 3, value: goldCount, paint: 'Golden Hour', colors: ['#f0c761','#aa783c','#fff1bc'] },
  { id: 'aurora', name: 'Cup Champion', goal: 'Win a Grand Prix cup', target: 1, value: p => Object.values(p.cups).filter(c=>c.gold).length, paint: 'Aurora', colors: ['#61b3a8','#4f657e','#f2a8bd'] },
  { id: 'champion', name: 'World Tour', goal: 'Complete an event on 15 different tracks', target: 15, value: trackCount, paint: 'World Tour', colors: ['#b9274a','#592f63','#ffd880'] },
];
export const unlocked = (profile, id) => id === 'original' || MILESTONES.some(m => m.id === id && m.value(profile) >= m.target);
export const newUnlocks = (before, after) => MILESTONES.filter(m => !unlocked(before, m.id) && unlocked(after, m.id));

// Safely accumulate an already completed event. Call once, at the finish line, never in free practice.
export function recordEvent(profile, event) {
  const next = JSON.parse(JSON.stringify(profile));
  const track = next.tracks[event.track] ??= { finishes: 0, wins: 0, clean: 0, medal: 0 };
  next.finishes++;
  track.finishes++;
  if (event.competitive && event.place === 1) { next.wins++; track.wins++; }
  if (event.competitive && event.place <= 3) next.podiums++;
  if (event.clean) { next.clean++; track.clean++; }
  for (const k of ['driftBoosts', 'purpleBoosts', 'tricks', 'rocketStarts', 'distance']) next[k] += counter(event[k]);
  track.medal = Math.max(track.medal, Math.min(3, counter(event.medal)));
  return next;
}
export function recordCup(profile, id, place) {
  const next = JSON.parse(JSON.stringify(profile));
  if (place === 1) next.cups[id] = { gold: 1 };
  return next;
}
export function paintFor(vehicle, id, profile) {
  const m = MILESTONES.find(m => m.id === id && unlocked(profile, id));
  if (!m) return vehicle.paint[0];
  const [main, dark, accent] = m.colors;
  if (vehicle.id === 'kart') return { red: main, red_dark: dark, cream: accent };
  if (vehicle.id === 'roadster') return { teal: main, teal_dark: dark, cream: accent };
  if (vehicle.id === 'vortex') return { iron: main, yellow: accent, metal_dark: dark };
  if (vehicle.id === 'rally') return { yellow: main, red_dark: dark, cream: accent };
  if (vehicle.id === 'car') return { sky: main, metal_dark: dark, cream: accent };
  return { grape: main, yellow: accent, metal_dark: dark };
}
