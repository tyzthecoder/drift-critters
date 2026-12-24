// The Grand Prix screens: choosing a cup, putting your own one together, the table between two races, and the trophy cabinet.
// They only show things. What a championship is and what is saved lives in championship.js.
import { CUPS, TRACKS } from './tracks.js?v=20270104-records';
import { CUSTOM, CUSTOM_RACES, mostPoints, trophyOf } from './championship.js?v=20270104-records';
import { cupBanner, cupEmblem, trophyArt } from './cup-art.js?v=20270104-records';
import { DIFFICULTIES } from './roster.js?v=20270104-records';

const $ = (id) => document.getElementById(id);
const make = (tag, className = '', text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const drawing = (html, className = '') => { const box = make('span', className); box.innerHTML = html; return box; };
const nth = (n) => `${n}${['st', 'nd', 'rd'][n - 1] ?? 'th'}`;
export const mapPicture = (id) => `models/maps/${id}.webp?v=20270104-records`;
// the same picture for a whole window: the browser takes the size that fits its screen, and until that is there you see the small one
export function bigPicture(image, id, sizes = 'max(100vw, 178vh)') {
  image.style.background = `url(${mapPicture(id)}) 50% 62% / cover`;
  image.sizes = sizes;
  image.srcset = [[800, ''], [1600, '-1600'], [2880, '-2880']].map(([wide, size]) => `models/maps/${id}${size}.webp?v=20270104-records ${wide}w`).join(', ');
  return image;
}
const plan = (id) => TRACKS.find((t) => t.id === id);
const portrait = (id) => `models/portraits/face-${id}.webp?v=20270104-records`;

// a map as a little photo with its outline over it
function preview(id, draw, number) {
  const p = plan(id), card = make('div', 'race-card'), view = make('span', 'map-view'), image = new Image(), line = make('span', 'map-line');
  Object.assign(image, { src: mapPicture(id), alt: '', decoding: 'async', draggable: false });
  image.onerror = () => image.remove();
  line.innerHTML = draw(p);
  view.append(image, line);
  if (number) view.append(make('b', 'race-number', String(number)));
  card.append(view, make('strong', '', p.name), make('small', '', p.blurb));
  return card;
}

// one of the big round buttons at the top. results: { easy, normal, hard } -> best place
export function cupTile(button, cup) {
  button.classList.add('cup-tile');
  button.style.setProperty('--cup', cup.color); button.style.setProperty('--cup-deep', cup.deep); button.style.setProperty('--cup-light', cup.light);
  button.append(drawing(cupEmblem(cup), 'cup-emblem'), make('b', '', cup.name), make('span', 'tile-trophies'));
}
export function refreshTile(button, placeOn) {
  const row = button.querySelector('.tile-trophies');
  row.replaceChildren(...DIFFICULTIES.map(({ id, name }) => { const t = trophyOf(placeOn(id)), box = drawing(trophyArt(t)); box.title = `${name}: ${t ? t.name : 'no trophy yet'}`; return box; }));
}

// everything about the chosen cup. best: { place, points } on this difficulty or null
export function fillCup(cup, { draw, level, best, placeOn, edit }) {
  const box = $('cup-detail'), poster = $('cup'), races = cup.tracks.length;
  poster.style.setProperty('--cup', cup.color); poster.style.setProperty('--cup-deep', cup.deep); poster.style.setProperty('--cup-light', cup.light);
  const head = make('div', 'cup-head'), text = make('div', 'cup-title');
  head.append(drawing(cupBanner(cup), 'cup-back'));
  text.append(make('strong', '', cup.name), make('span', '', cup.about), make('small', '', races ? `${races} races · 3 laps each · ${mostPoints(races)} points at most` : 'No maps picked yet'));
  const cabinet = make('div', 'cup-trophies');
  for (const { id, name } of DIFFICULTIES) {
    const place = placeOn(id), one = make('div', id === level.id ? 'now' : '');
    one.append(drawing(trophyArt(trophyOf(place))), make('small', '', name), make('b', '', place ? nth(place) : '–'));
    cabinet.append(one);
  }
  head.append(text, cabinet);
  const row = make('div', 'cup-races');
  row.style.setProperty('--races', Math.max(4, races));
  row.append(...cup.tracks.map((id, i) => preview(id, draw, i + 1)));
  if (cup.id === CUSTOM) { const b = make('button', 'cup-edit', races ? 'Change the maps' : `Pick ${CUSTOM_RACES.least} to ${CUSTOM_RACES.most} maps`); b.type = 'button'; b.onclick = edit; if (races) text.append(b); else row.append(b); }
  box.replaceChildren(head, row);
  $('cup-best').textContent = best ? `Best on ${level.name}: ${nth(best.place)}${best.points ? `, ${best.points} points` : ''}${best.wins > 1 ? ` · won ${best.wins} times` : ''}` : `Not finished on ${level.name} yet`;
}

// ---- your own Grand Prix: tap maps in the order you want to race them
export function fillCustom(picked, { draw, change }) {
  const grid = $('custom-grid');
  if (!grid.childElementCount) for (const cup of CUPS) {
    const group = make('section'), list = make('div', 'custom-maps');
    group.append(make('h3', '', cup.name), list);
    group.style.setProperty('--cup', cup.color);
    for (const id of cup.tracks) { const b = make('button', 'map-pick'); b.type = 'button'; b.dataset.id = id; b.append(preview(id, draw), make('b', 'pick-number')); list.append(b); }
    grid.append(group);
  }
  for (const b of grid.querySelectorAll('.map-pick')) {
    const at = picked.indexOf(b.dataset.id);
    b.setAttribute('aria-pressed', String(at >= 0));
    b.setAttribute('aria-label', `${plan(b.dataset.id).name}${at >= 0 ? `, race ${at + 1}` : ''}`);
    b.querySelector('.pick-number').textContent = at >= 0 ? at + 1 : '';
    b.disabled = at < 0 && picked.length >= CUSTOM_RACES.most;
    b.onclick = () => change(at >= 0 ? picked.filter((id) => id !== b.dataset.id) : [...picked, b.dataset.id]);
  }
  const row = $('custom-order');
  row.replaceChildren(...picked.map((id, i) => {
    const item = make('li'), up = make('button', '', '‹'), out = make('button', '', '×'), down = make('button', '', '›');
    const swap = (j) => { const next = [...picked]; [next[i], next[j]] = [next[j], next[i]]; change(next); };
    up.disabled = i === 0; down.disabled = i === picked.length - 1;
    up.onclick = () => swap(i - 1); down.onclick = () => swap(i + 1); out.onclick = () => change(picked.filter((x) => x !== id));
    for (const [b, label] of [[up, 'Earlier'], [out, 'Remove'], [down, 'Later']]) { b.type = 'button'; b.setAttribute('aria-label', `${label}: ${plan(id).name}`); }
    item.append(make('b', '', String(i + 1)), make('span', '', plan(id).name), up, out, down);
    return item;
  }));
  const missing = CUSTOM_RACES.least - picked.length;
  $('custom-note').textContent = missing > 0 ? `Pick ${missing} more map${missing === 1 ? '' : 's'}` : `${picked.length} races, ${mostPoints(picked.length)} points at most`;
  $('custom-done').disabled = missing > 0;
}

// ---- the table between two races
// rows: from standings() in championship.js, each with { name, driver, you }. next: map id of the next race, or null after the last one
export function fillStandings({ cup, race, races, rows, next, draw, wait = '' }) {
  const section = $('standings');
  section.style.setProperty('--cup', cup.color); section.style.setProperty('--cup-deep', cup.deep); section.style.setProperty('--cup-light', cup.light);
  $('standings-emblem').innerHTML = cupEmblem(cup);
  $('standings-cup').textContent = cup.name;
  $('standings-title').textContent = next ? `After race ${race} of ${races}` : 'Final standings';
  $('standings-dots').replaceChildren(...Array.from({ length: races }, (_, i) => make('i', i < race ? 'done' : i === race ? 'next' : '')));
  const most = Math.max(1, rows[0].points), lead = rows[0].points, list = $('standings-rows');
  list.replaceChildren(...rows.map((r, i) => {
    const row = make('li', r.you ? 'you' : ''), face = new Image(), bar = make('span', 'bar'), fill = make('i'), old = make('i', 'old');
    Object.assign(face, { src: portrait(r.driver), alt: '', draggable: false });
    row.style.setProperty('--row', i);
    fill.style.width = `${r.points / most * 100}%`; old.style.width = `${(r.points - r.gained) / most * 100}%`;
    bar.append(fill, old);
    const move = make('span', `move ${r.moved > 0 ? 'up' : r.moved < 0 ? 'down' : ''}`, r.moved > 0 ? `▲${r.moved}` : r.moved < 0 ? `▼${-r.moved}` : '');
    move.setAttribute('aria-label', r.moved ? `${Math.abs(r.moved)} places ${r.moved > 0 ? 'up' : 'down'}` : 'same place');
    const name = make('span', 'who', r.name); if (r.you) name.append(make('small', '', ' you'));
    row.append(make('b', 'place', String(r.place)), move, face, name, bar, make('span', 'gained', `+${r.gained}`), make('b', 'points', String(r.points)));
    return row;
  }));
  const you = rows.find((r) => r.you), left = races - race;
  let text = '';
  if (you && next) {
    const second = rows[1]?.points ?? 0;
    text = you.place === 1 ? (you.points - second > left * 15 ? 'The gold trophy is already yours!' : you.points === second ? 'Level at the top. The next race decides!' : `You lead by ${you.points - second}.`)
      : `${lead - you.points} point${lead - you.points === 1 ? '' : 's'} behind ${rows[0].name}${lead - you.points <= left * 15 ? '. You can still win this!' : '.'}`;
  }
  $('standings-note').textContent = text;
  $('standings-next').replaceChildren(...(next ? [make('small', 'up-next', left === 1 ? 'The last race' : 'Up next'), preview(next, draw, race + 1)] : []));
  $('standings-wait').textContent = wait;
}

// ---- the trophy cabinet, in the career
export function fillCabinet(cups, { history, placeOn }) {
  $('cabinet').replaceChildren(...cups.map((cup) => {
    const shelf = make('article', 'shelf');
    shelf.style.setProperty('--cup', cup.color); shelf.style.setProperty('--cup-deep', cup.deep);
    const row = make('div', 'cup-trophies');
    for (const { id, name } of [...DIFFICULTIES, { id: 'online', name: 'Online' }]) { const place = placeOn(cup.id, id), one = make('div'); one.append(drawing(trophyArt(trophyOf(place))), make('small', '', name)); one.title = place ? `${name}: ${nth(place)}` : `${name}: not finished yet`; row.append(one); }
    const text = make('div'); text.append(make('b', '', cup.name), row);
    shelf.append(drawing(cupEmblem(cup), 'cup-emblem'), text);
    return shelf;
  }));
  const day = (when) => new Date(when).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  $('cup-log').replaceChildren(...history.log.slice(0, 8).map((e) => {
    const item = make('li'), cup = cups.find((c) => c.id === e.cup), face = new Image();
    Object.assign(face, { src: portrait(e.driver), alt: '', draggable: false });
    item.append(face, make('span', '', `${cup?.name ?? 'Grand Prix'} · ${e.level === 'online' ? 'Online' : DIFFICULTIES.find((l) => l.id === e.level)?.name}`), make('b', '', nth(e.place)), make('small', '', `${e.points} pts · ${day(e.when)}`));
    return item;
  }));
  $('cup-log-title').hidden = !history.log.length;
  $('cup-done').textContent = history.done ? `${history.done} championship${history.done === 1 ? '' : 's'} finished` : 'Finish a Grand Prix to put something in here.';
}
