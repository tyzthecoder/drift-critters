import { CatmullRomCurve3, Vector3 } from 'three';
import { TUNING } from './car.js';
import { TIER_COLORS } from './effects.js';
import { LAPS, POINTS } from './race.js';
import { DIFFICULTIES, DRIVERS, statBars, teamOf, VEHICLES } from './roster.js';
import { TRACKS } from './tracks.js';

const $ = (id) => document.getElementById(id);
const make = (tag, className = '', text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
export const ordinal = (n) => ['st', 'nd', 'rd'][n - 1] ?? 'th';
export const clock = (seconds, digits = 2) => {
  const whole = Math.floor(seconds * 10 ** digits + 1e-6) / 10 ** digits; // 59.999 must not become 0:60
  return `${Math.floor(whole / 60)}:${(whole % 60).toFixed(digits).padStart(3 + digits, '0')}`;
};

// ---------------------------------------------------------------- saved between visits

const read = (key, fallback) => {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(`drift-critters-${key}`)) }; } catch { return fallback; }
};
const write = (key, value) => {
  try { localStorage.setItem(`drift-critters-${key}`, JSON.stringify(value)); } catch { /* private window: just don't remember */ }
};
export const settings = read('settings', { pixels: true, pixelSize: 1, sound: true, music: true, driver: 'cat', vehicle: 'kart', track: 'lakeside', level: 'normal' });
// how many rows of pixels the game is drawn with when the pixel look is on
export const PIXEL_SIZES = [{ name: 'chunky', lines: 240 }, { name: 'medium', lines: 320 }, { name: 'fine', lines: 440 }];
export const saveSettings = () => write('settings', settings);
const records = read('best-laps', {});
export const bestLap = (track) => records[track];
export function submitLap(track, seconds) {
  if (records[track] <= seconds) return false;
  records[track] = seconds;
  write('best-laps', records);
  return true;
}

// ---------------------------------------------------------------- menus

let current = 'loading';
export const screen = () => current;

// shows one screen, or none during the race
const TIPS = [
  'Steer into a drift to charge blue, orange, then purple sparks faster.',
  'Press accelerate just as the 2 shows for a rocket start. Too early and you spin!',
  'Press drift in the air off a jump to do a trick, then land it for a boost.',
  'Sit right behind someone to catch their slipstream.',
  'Cones, crates and fences go flying if you hit them, but they slow you down a bit.',
  'In Aviator Danger, the sharp path is faster but has no barriers.',
  'Sand pits pull you in: steer outwards to escape.',
  'Your teammate\'s points count towards your team score.',
];
export function show(name) {
  if (name === 'loading') $('tip').textContent = `Tip: ${TIPS[Math.floor(Math.random() * TIPS.length)]}`;
  for (const section of document.querySelectorAll('.screen')) section.hidden = section.id !== name;
  current = name;
  document.activeElement?.blur();
  if (!name) return;
  const section = $(name);
  (section.querySelector('[aria-pressed=true]') ?? section.querySelector('.go'))?.focus({ focusVisible: true });
}

// arrow keys and the d-pad: go to the closest button in that direction
export function moveFocus(direction) {
  const buttons = [...$(current).querySelectorAll('button')].filter((b) => b.offsetParent);
  const from = buttons.includes(document.activeElement) ? document.activeElement : null;
  if (!from) { buttons[0]?.focus({ focusVisible: true }); return; }
  const center = (b) => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const [fx, fy] = center(from);
  let best = null, score = Infinity;
  for (const b of buttons) {
    const [x, y] = center(b);
    const [ahead, aside] = { up: [fy - y, x - fx], down: [y - fy, x - fx], left: [fx - x, y - fy], right: [x - fx, y - fy] }[direction];
    if (ahead < 5 || ahead + Math.abs(aside) * 2 >= score) continue;
    score = ahead + Math.abs(aside) * 2;
    best = b;
  }
  best?.focus({ focusVisible: true });
}

function trackPicture(plan) {
  const line = (points, closed) => new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, -y, 0)), closed, 'centripetal')
    .getSpacedPoints(90).map((p) => `${p.x.toFixed(0)} ${p.y.toFixed(0)}`).join('L');
  const xs = plan.road.map((p) => p[0]), ys = plan.road.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const half = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 25;
  const dirt = plan.shortcut ? `<path class="dirt" d="M${line(plan.shortcut.points, false)}"/>` : '';
  return `<svg viewBox="${(cx - half).toFixed(0)} ${(-cy - half).toFixed(0)} ${(half * 2).toFixed(0)} ${(half * 2).toFixed(0)}" aria-hidden="true">${dirt}<path d="M${line(plan.road, true)}Z"/></svg>`;
}

// A row of cards where one is chosen. Focusing a card chooses it, Enter on it goes on.
function cards(id, key, list, fill, onChange, onNext) {
  const box = $(id);
  const choose = (value) => {
    settings[key] = value;
    for (const card of box.children) card.setAttribute('aria-pressed', card.dataset.value === value);
    onChange();
  };
  for (const item of list) {
    const card = make('button', 'card');
    card.dataset.value = item.id;
    fill(card, item);
    card.onfocus = () => { if (settings[key] !== item.id) choose(item.id); };
    card.onclick = (e) => { choose(item.id); if (e.detail === 0 || e.detail === 2) onNext(); }; // keyboard or double click
    box.append(card);
  }
  if (!list.some((item) => item.id === settings[key])) settings[key] = list[0].id;
  choose(settings[key]);
}

export const chosen = () => ({
  driver: DRIVERS.find((d) => d.id === settings.driver),
  vehicle: VEHICLES.find((v) => v.id === settings.vehicle),
  level: DIFFICULTIES.find((l) => l.id === settings.level),
});

export function refreshToggles() {
  for (const b of document.querySelectorAll('[data-do=pixels]')) b.textContent = `Pixel look: ${settings.pixels ? 'on' : 'off'}`;
  for (const b of document.querySelectorAll('[data-do=pixelsize]')) b.textContent = `Pixels: ${PIXEL_SIZES[settings.pixelSize ?? 1].name}`;
  for (const b of document.querySelectorAll('[data-do=sound]')) b.textContent = `Sound: ${settings.sound ? 'on' : 'off'}`;
  for (const b of document.querySelectorAll('[data-do=music]')) b.textContent = `Music: ${settings.music !== false ? 'on' : 'off'}`;
}

export function refreshRecords() {
  for (const card of $('track-cards').children) {
    const time = bestLap(card.dataset.value);
    card.querySelector('.record').textContent = time ? `Best lap ${clock(time)}` : 'No lap time yet';
  }
}

// onDo gets what a button says in data-do, onChoice runs when a driver or vehicle is picked
export function buildMenus(onDo, onChoice) {
  const card = (b, { name, about }) => b.append(name, make('small', '', about));
  const changed = () => {
    saveSettings();
    const { driver, vehicle } = chosen();
    if (!driver || !vehicle) return; // an old saved choice that no longer exists, fixed a moment later
    const about = $('driver-about');
    about.replaceChildren(make('b', '', `${driver.name} · ${teamOf(driver).name}`), driver.about);
    for (const id of ['driver-bars', 'vehicle-bars']) {
      const bars = $(id);
      if (!bars.children.length) for (const { name } of statBars(driver, vehicle)) {
        const bar = make('div');
        bar.append(make('i'));
        bars.append(make('span', '', name), bar);
      }
      statBars(driver, vehicle).forEach(({ value }, i) => { bars.querySelectorAll('i')[i].style.width = `${value * 100}%`; });
    }
    onChoice();
  };
  const next = () => onDo('next');
  cards('driver-cards', 'driver', DRIVERS, (b, d) => { b.append(teamChip(teamOf(d)), d.name, make('small', '', teamOf(d).name)); }, changed, next);
  cards('vehicle-cards', 'vehicle', VEHICLES, card, changed, next);
  const CUPS = { city: 'City Cup', desert: 'Sand Desert Cup', grass: 'Grasslands Cup' };
  cards('track-cards', 'track', TRACKS, (b, plan) => {
    b.append(make('small', 'cup', CUPS[plan.cup] ?? 'Classic'), plan.name);
    b.insertAdjacentHTML('beforeend', trackPicture(plan));
    b.append(make('small', '', plan.blurb), make('small', 'record'));
  }, saveSettings, next);
  cards('level-cards', 'level', DIFFICULTIES, (b, { name }) => b.append(name), saveSettings, next);
  for (const b of document.querySelectorAll('[data-do]')) b.onclick = () => onDo(b.dataset.do);
  refreshToggles();
  refreshRecords();
}

// ---------------------------------------------------------------- during the race

let hideAt = 0;
export function message(text, seconds = 1.6, big = false) {
  const box = $('message');
  box.textContent = text;
  box.className = big ? 'big' : '';
  void box.offsetWidth; // restarts the animation
  box.classList.add('show');
  hideAt = performance.now() + seconds * 1000;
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
  const xs = samples.map((p) => -p.x), ys = samples.map((p) => -p.z);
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
  if (track.shortcut) line(track.shortcut.samples, false, 4, '#c9a878');
  line(samples, true, 13, '#2f2836');
  line(samples, true, 7, '#fff8e8');
  const [sx, sy] = place(samples[0]);
  pen.fillStyle = '#d66a60';
  pen.fillRect(sx - 5, sy - 5, 10, 10);
  map = { picture, place, pen: $('minimap').getContext('2d') };
}

export function updateHud(race) {
  if (performance.now() > hideAt || current === 'results') $('message').textContent = '';
  const racer = race?.player;
  $('hud').hidden = !racer || current === 'results' || current === 'loading';
  if (!racer) return;
  const { car } = racer;
  $('place-number').textContent = racer.place;
  $('place-rest').textContent = `${ordinal(racer.place)} / ${race.racers.length}`;
  $('lap').textContent = `${race.lapOf(racer)}/${LAPS}`;
  $('timer').textContent = clock(Math.max(0, racer.finished ?? race.time), 1);
  const best = bestLap(race.track.id);
  $('best').textContent = best ? `Best lap ${clock(best)}` : '';
  $('speed').textContent = Math.round(car.speed * 3.6);
  $('charge').style.width = `${Math.min(1, car.charge / TUNING.boostCharge.at(-1)) * 100}%`;
  $('charge').style.background = TIER_COLORS[car.tier];

  const { pen, picture, place } = map;
  pen.clearRect(0, 0, 200, 200);
  pen.drawImage(picture, 0, 0);
  const dots = race.racers.map((r) => [r, r === racer ? '#ffffff' : r.team?.color ?? '#8573a8']);
  for (const [r, color] of dots.sort(([a]) => (a === racer ? 1 : -1))) {
    pen.beginPath();
    pen.arc(...place(r.car.position), r === racer ? 9 : 6, 0, 7);
    Object.assign(pen, { fillStyle: color, strokeStyle: r === racer ? racer.team?.color ?? '#d66a60' : '#2f2836', lineWidth: r === racer ? 4 : 2 });
    pen.fill();
    pen.stroke();
  }
}

export function fillResults(race, newRecord) {
  const you = race.player;
  $('results-title').textContent = you.place === 1 ? 'You won!' : you.place <= 3 ? `${you.place}${ordinal(you.place)} place, nice!` : `${you.place}${ordinal(you.place)} place`;
  $('results-rows').replaceChildren(...race.order.map((r) => {
    const row = make('tr', r === you ? 'you' : '');
    const name = make('td', '', r === you ? `${r.name} (you)` : r.name);
    if (r.team) name.prepend(teamChip(r.team));
    name.append(make('small', '', `  ${r.ride}`));
    row.append(make('td', '', r.place), name, make('td', '', r.finished === null ? 'still racing' : clock(r.finished)),
      make('td', '', r.laps.length ? clock(Math.min(...r.laps)) : ''));
    return row;
  }));
  $('results-note').textContent = newRecord ? `New best lap: ${clock(bestLap(race.track.id))}!` : '';
  // team score: both teammates' points added up
  const teams = new Map();
  for (const r of race.order) if (r.team) teams.set(r.team, (teams.get(r.team) ?? 0) + (POINTS[r.place - 1] ?? 0));
  const box = $('results-teams');
  box.replaceChildren(...[...teams].sort((a, b) => b[1] - a[1]).map(([team, points], i) => {
    const item = make('div', team === you.team ? 'mine' : '');
    item.append(make('b', '', `${i + 1}`), teamChip(team), make('span', '', team.name), make('em', '', `${points} pts`));
    return item;
  }));
}

export function teamChip(team) {
  const chip = make('i', 'team', team.badge);
  chip.style.background = team.color;
  chip.title = team.name;
  return chip;
}
