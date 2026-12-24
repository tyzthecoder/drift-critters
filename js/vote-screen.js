// The map vote before an online race: every map as a big card, who voted for what, one clock for everybody and the
// winner at the end. It only shows what the lobby says (online.js); the host decides everything.
import { CUPS, TRACKS } from './tracks.js?v=20270104-records';
import { countVotes, RANDOM_MAP, revealRun } from './map-vote.js?v=20270104-records';
import { bigPicture, mapPicture } from './cup-screen.js?v=20270104-records';

const $ = (id) => document.getElementById(id);
const make = (tag, className = '', text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const cupOf = (plan) => CUPS.find((c) => c.id === plan.cup);
const nameOf = (id) => (id === RANDOM_MAP ? 'Random map' : TRACKS.find((t) => t.id === id)?.name ?? id);

let shown = null;      // the ballot on screen
let cards = new Map(); // choice -> { card, count, voters }
let filter = 'all', revealed = null, ticking = 0;

function mapCard(id, draw, cast) {
  const plan = TRACKS.find((t) => t.id === id), card = make('button', 'map-card');
  card.type = 'button';
  card.dataset.choice = id;
  const view = make('span', 'map-view');
  if (plan) {
    const image = new Image();
    Object.assign(image, { src: mapPicture(id), alt: '', decoding: 'async', draggable: false });
    image.onerror = () => image.remove(); // the outline alone still says which one it is
    const outline = make('span', 'map-line');
    outline.innerHTML = draw(plan);
    view.append(image, outline);
    card.dataset.group = plan.cup ?? 'classic';
  } else {
    view.classList.add('map-random');
    view.append(make('b', '', '?'));
    card.dataset.group = 'any';
  }
  const count = make('span', 'map-count'), voters = make('span', 'map-voters'), yours = make('span', 'map-yours', 'Your vote');
  view.append(count, yours);
  const text = make('span', 'map-text');
  text.append(make('strong', '', nameOf(id)), make('small', '', plan ? cupOf(plan)?.name ?? 'Classic' : 'Any of them, let luck decide'));
  card.append(view, text, voters);
  card.onclick = () => cast(id);
  card.onfocus = () => card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // a controller or the arrow keys: the list comes along
  cards.set(id, { card, count, voters, outline: view });
  return card;
}

function applyFilter(to) {
  filter = to;
  for (const b of $('vote-filters').children) b.setAttribute('aria-pressed', String(b.dataset.filter === to));
  for (const { card } of cards.values()) card.hidden = to !== 'all' && card.dataset.group !== to && card.dataset.group !== 'any';
}

// draw(plan): the outline of a map. cast(choice): vote. portrait(player): the picture of their driver
export function showVote(lobby, { draw, cast, portrait, modeName }) {
  const vote = lobby.vote;
  if (shown?.id !== vote.id) { // a new ballot
    shown = vote;
    revealed = null;
    cards = new Map();
    $('vote').classList.remove('done', 'won');
    $('vote-reveal').hidden = true;
    $('vote-mode').textContent = vote.round ? `${modeName} · Race ${vote.round.number} of ${vote.round.of}` : modeName;
    if (vote.shortcuts === false) $('vote-mode').textContent += ' · Shortcuts closed';
    $('vote-grid').replaceChildren(mapCard(RANDOM_MAP, draw, cast), ...vote.options.map((id) => mapCard(id, draw, cast)));
    const groups = new Set(vote.options.map((id) => TRACKS.find((t) => t.id === id)?.cup ?? 'classic'));
    $('vote-filters').replaceChildren(...[['all', `All maps (${vote.options.length})`], ...CUPS.map((c) => [c.id, c.name])].filter(([id]) => id === 'all' || groups.has(id)).map(([id, name]) => {
      const b = make('button', '', name);
      b.type = 'button'; b.dataset.filter = id; b.onclick = () => applyFilter(id);
      return b;
    }));
    applyFilter('all');
    $('vote-scroll').scrollTop = 0;
  }
  shown = vote;
  const counts = countVotes(vote.options, vote.ballots, lobby.players), most = Math.max(1, ...counts.values()), mine = vote.ballots[lobby.id];
  for (const [id, { card, count, voters }] of cards) {
    const n = counts.get(id) ?? 0, who = lobby.players.filter((p) => vote.ballots[p.id] === id);
    card.classList.toggle('mine', mine === id);
    card.classList.toggle('leading', n > 0 && n === most);
    card.setAttribute('aria-pressed', String(mine === id));
    card.setAttribute('aria-label', `${nameOf(id)}, ${n} vote${n === 1 ? '' : 's'}${mine === id ? ', your vote' : ''}`);
    card.disabled = !!vote.winner;
    if (count.textContent !== String(n || '')) { count.textContent = n || ''; count.classList.remove('bump'); void count.offsetWidth; if (n) count.classList.add('bump'); }
    const key = who.map((p) => p.id + p.driver).join();
    if (voters.dataset.key !== key) {
      voters.dataset.key = key;
      voters.replaceChildren(...who.map((p) => { const image = new Image(); Object.assign(image, { src: portrait(p), alt: p.name, title: p.name, draggable: false }); return image; }));
    }
  }
  const voted = lobby.players.filter((p) => vote.ballots[p.id] !== undefined).length;
  $('vote-status').textContent = vote.winner ? '' : vote.final ? 'Everybody voted! Last chance to change your mind.' : mine === undefined ? `Pick a map · ${voted} of ${lobby.players.length} voted` : `${voted} of ${lobby.players.length} voted · you can still change yours`;
  $('vote').classList.toggle('final', !!vote.final && !vote.winner);
  if (vote.winner && revealed !== vote.id) reveal(vote, lobby.players, draw);
  tickVote();
  clearInterval(ticking);
  ticking = setInterval(tickVote, 200);
}

export function hideVote() {
  shown = null;
  clearInterval(ticking);
}

function tickVote() {
  if (!shown) return;
  const left = Math.max(0, (shown.until - Date.now()) / 1000);
  $('vote-clock').textContent = shown.winner ? '✓' : Math.ceil(left);
  $('vote-clock').classList.toggle('hurry', !shown.winner && left <= 5);
}

// The maps that were in the running stay, a light runs over them, slows down on the winner, and then that fills the screen.
// All of it fits in REVEAL_SECONDS (map-vote.js), after which the race loads.
const RUN = 1400, HOLD = 380; // milliseconds the light runs, and rests on the winner
function reveal(vote, players, draw) {
  revealed = vote.id;
  $('vote').classList.add('done');
  applyFilter('all');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('still');
  const run = calm ? [] : revealRun(vote.winner, vote.options, vote.ballots, players), stay = new Set([...run, vote.winner]);
  for (const [id, { card }] of cards) card.hidden = !stay.has(id);
  $('vote-scroll').scrollTop = 0;
  const light = (id) => { for (const [key, { card }] of cards) card.classList.toggle('lit', key === id); };
  const plan = TRACKS.find((t) => t.id === vote.track), box = $('vote-reveal'), slower = run.map((_, i) => (i + 2) ** 1.3), all = slower.reduce((a, b) => a + b, 0);
  bigPicture($('reveal-image'), vote.track); // comes in while the light is running
  let at = 0;
  const finish = () => {
    if (revealed !== vote.id) return;
    $('reveal-line').innerHTML = draw(plan);
    $('reveal-why').textContent = vote.winner === RANDOM_MAP ? (vote.votes ? 'Random map won, and it picked' : 'Nobody voted, so it is') : vote.tie ? 'It was a tie! Drawn at random:' : `The winner with ${vote.votes} vote${vote.votes === 1 ? '' : 's'}`;
    $('reveal-name').textContent = plan.name;
    $('reveal-blurb').textContent = plan.blurb;
    box.hidden = false;
  };
  const next = () => {
    if (revealed !== vote.id) return;
    if (at >= run.length - 1) { light(vote.winner); $('vote').classList.add('won'); setTimeout(finish, calm ? 0 : HOLD); return; }
    light(run[at]);
    setTimeout(next, slower[at++] / all * RUN);
  };
  next();
}
