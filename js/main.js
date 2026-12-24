import { DEV } from './dev.js?v=20270102-polish'; // first: in there every save goes to a drawer of its own
import { encodeReplay, decodeReplay, replaySample, replayBoostTier, REPLAY_RATE } from './replay.js?v=20270102-polish';
import { exportSave, inspectSave, importSave, MAX_SAVE_BYTES } from './save-file.js?v=20270102-polish';
import * as THREE from 'three';
import { Sound } from './audio.js?v=20270102-polish';
import { MENU_MUSIC } from './music.js?v=20270102-polish';
import { TitleCinematic, titleEngine } from './title-cinematic.js?v=20270102-polish';
import { Clubhouse } from './clubhouse.js?v=20270102-polish';
import { lineUp, spectatorCandidates, chooseSpectator, canReturnToLobby, standsStill } from './spectate.js?v=20270102-polish';
import { driftTargets } from './drift-score.js?v=20270102-polish';
import { BOTS } from './bots.js?v=20270102-polish';
import { TRICKS, TRICK_LIST, CarView, TUNING } from './car.js?v=20270102-polish';
import { CAMERA, ChaseCamera } from './camera.js?v=20270102-polish';
import { Particles, SkidMarks, SpeedLines } from './effects.js?v=20270102-polish';
import { listen } from './input.js?v=20270102-polish';
import { loadModel } from './models.js?v=20270102-polish';
import { Post } from './post.js?v=20270102-polish';
import { addRace, cupById, freshTable, GOING_KEY, packCup, standings, TROPHIES, unpackCup } from './championship.js?v=20270102-polish';
import { LAPS, Race } from './race.js?v=20270102-polish';
import { combine, DIFFICULTIES, DRIVERS, VEHICLES, BOT_VEHICLES } from './roster.js?v=20270102-polish';
import { cleanMods, fitUpgrades } from './garage-economy.js?v=20270102-polish';
import { PROTOCOL, Lobby } from './online.js?v=20270102-polish';
import { showNet, noteNet } from './net-sign.js?v=20270102-polish';
import { showVote, hideVote } from './vote-screen.js?v=20270102-polish';
import { compatibleTracks,GP_ROUNDS,modeName,startSetup,roundStandings,nextCupSetup,driftPoints } from './online-modes.js?v=20270102-polish';
import { describe, logCrash, crashReport, watchErrors, saveUnfinished, unfinished, carryOn } from './crash-log.js?v=20270102-polish';
import { forget, keep } from './storage.js?v=20270102-polish';
import { freeScene } from './cleanup.js?v=20270102-polish';
import { ASSIST_LEVELS } from './assist.js?v=20270102-polish';
import { setupMobile } from './mobile.js?v=20270102-polish';
import { keepPageSize } from './page-zoom.js?v=20270102-polish';
import { Graphics, CHOICES, chip, phoneLevel, cardName as chipName } from './graphics.js?v=20270102-polish';
import { leanTrack, leanView, forgetSkins } from './lean.js?v=20270102-polish';
import { SoftRenderer } from './soft-renderer.js?v=20270102-polish';
import { isConsole } from './input.js?v=20270102-polish';
import { isTouchDevice } from './touch-input.js?v=20270102-polish';
import { Sky, shadowQuality } from './sky.js?v=20270102-polish';
import { sortMaterials } from './builder.js?v=20270102-polish';
import { TRACKS } from './tracks.js?v=20270102-polish';
import { loadTrack } from './track.js?v=20270102-polish';
import * as ui from './ui.js?v=20270102-polish';

const STEP = 1 / 60;
const KART_SIZE = 0.88; // on the track, so there is room to get past each other (the garage shows them full size)
const RACERS = 8;

// a slow download can still arrive after the page gave up on it and started the one-file version: never two games at once
if (window.DRIFT_CRITTERS_STARTED) throw new Error('Drift Critters is already running');
let canvas = document.getElementById('game');
window.DRIFT_CRITTERS_STARTED = true; // the page can stop waiting for the game to load, see index.html
const testing = new URLSearchParams(location.search).has('test');
const weak = isConsole(navigator.userAgent) || /CrOS/.test(navigator.userAgent) || (navigator.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4 || (!!globalThis.matchMedia?.('(pointer: coarse)')?.matches && !globalThis.matchMedia?.('(pointer: fine)')?.matches);
const phone = !isConsole(navigator.userAgent) && isTouchDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0, !!globalThis.matchMedia?.('(pointer: coarse)')?.matches);
const graphics = new Graphics({ choice: ui.settings.graphics ?? 'auto', weak: weak && !testing, mobile: phone && !testing, storage: testing ? null : localStorageOrNothing(), onChange: () => applyGraphics() });
if (graphics.crashed && ui.settings.graphics) { ui.settings.graphics = 'auto'; ui.saveSettings(); }
function localStorageOrNothing() { try { return localStorage; } catch { return null; } }
let renderer = null;
// No WebGL: when the browser hasn't got it, only fakes it with the processor, lost it several times, or the player says so.
const SOFT_KEY = 'drift-critters-no-webgl';
const remembered = () => { try { return localStorage.getItem(SOFT_KEY); } catch { return null; } };
const noWebgl = new URLSearchParams(location.search).has('nowebgl') || (!testing && remembered() === 'on');
if (!noWebgl) {
  // smooth edges come from post.js on high graphics, so the canvas doesn't need its own as well
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: ui.settings.pixels !== true && (phone ? (navigator.deviceMemory ?? 8) > 3 : !!graphics.now.smooth && !graphics.now.post), stencil: false, powerPreference: phone ? 'default' : 'high-performance' }); }
  catch { renderer = null; }
  if (renderer && !testing) {
    const kind = chip(renderer.getContext());
    if (kind === 'none' && remembered() !== 'off') { renderer.dispose(); renderer.forceContextLoss(); renderer = null; }
    else if (phone) graphics.startPhone(phoneLevel(chipName(renderer.getContext()), navigator.deviceMemory ?? 8));
    else if (kind !== 'strong') graphics.startAt('medium');
  }
}
if (!renderer) {
  const plain = canvas.cloneNode(); // a canvas that was ever used for WebGL can't be used for anything else
  canvas.replaceWith(plain);
  canvas = plain;
  try { renderer = new SoftRenderer(canvas); graphics.soft = true; }
  catch (error) {
    document.querySelector('#loading h2').textContent = 'This browser can\'t draw the game';
    document.getElementById('tip').textContent = 'Try another browser.';
    throw error;
  }
}
function setNoWebgl(on) { try { localStorage.setItem(SOFT_KEY, on ? 'on' : 'off'); } catch { /* private window */ } }
const shadowsNow = () => graphics.shadows(shadowQuality(ui.settings.shadowQuality));
renderer.shadowMap.enabled = shadowsNow() !== 'off';
renderer.shadowMap.type = THREE.PCFShadowMap; // soft edges, see SHADOWS in sky.js
const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 400);
const chase = new ChaseCamera(camera);
const sound = new Sound(ui.settings.sound);
sound.musicVolume = ui.settings.music === false ? 0 : 1;

const lines = new SpeedLines(document.getElementById('lines'));
const post = new Post();
const paintPicture = (scene, camera, options) => {
  if (ui.settings.fancy === false || !graphics.now.post || !post.works(renderer)) { post.rest(); renderer.setRenderTarget(null); renderer.render(scene, camera); }
  else post.render(renderer, scene, camera, { smooth: !ui.settings.pixels, ...options });
};
// pixel look: draw a fixed number of pixel rows whatever the window size, then stretch it without smoothing
const resize = () => {
  const titleFull = document.documentElement.classList.contains('title-cinematic');
  const pixel = ui.settings.pixels;
  const rows = ui.PIXEL_SIZES[ui.settings.pixelSize ?? 2].lines;
  // a 4K console or TV would otherwise draw 8 million pixels, more than it can keep up with
  const scale = Math.min(pixel ? 1 : Math.min(devicePixelRatio, titleFull ? 1.5 : 2), (pixel ? Math.min(rows, graphics.now.rows) : graphics.now.rows) / Math.max(1, phone ? Math.min(innerHeight, innerWidth * 1.15) : innerHeight)); // a phone held upright has more rows than it needs
  canvas.classList.toggle('pixels', pixel);
  lines.pixel = ui.settings.pixels ? 4 : phone ? 2 : 1;
  renderer.setSize(Math.round(innerWidth * scale), Math.round(innerHeight * scale), false);
  if (!innerWidth || !innerHeight) return; // minimised: there is nothing to fit
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  // the HUD is laid out for about 1280 x 720: shrink it on small screens so it doesn't cover the road
  const hud = Math.min(1.15, Math.max(HUD_SIZE.smallest, Math.min(innerWidth / HUD_SIZE.width, innerHeight / HUD_SIZE.height)));
  document.documentElement.style.setProperty('--hud', hud.toFixed(3));
};
const HUD_SIZE = { width: 1150, height: 680, smallest: 0.45 }; // pixels the HUD is drawn for, and the most it shrinks
addEventListener('resize', resize);
// swaps the world and the karts for their light versions, see lean.js. Heavier graphics come back with the next race
function makeLean(world, views, you) {
  const track = world.trackWorld ?? world.track;
  if (track.lean || !graphics.now.lean) return;
  leanTrack(track, world.sky, world.sky.fog, graphics.level);
  for (const view of views) leanView(view, graphics.level, view === you);
}
// after the graphics level changed: by hand, or because the game was too slow
function applyGraphics() {
  resize();
  const shadows = shadowsNow();
  renderer.shadowMap.enabled = shadows !== 'off';
  for (const world of [game, replayViewer]) {
    if (!world) continue;
    world.sky.setQuality(shadows);
    world.sky.setDetail(graphics.now.detail);
    (world.trackWorld ?? world.track).setDetail?.(graphics.now.detail);
    if (world === game && !busy) makeLean(game, game.race.racers.map((r) => r.view), game.subject.view);
    world.particles.rate = 0.35 + graphics.now.detail * 0.65;
  }
}
// ---- when the graphics crash. The browser takes them away when it runs out of memory: that was the white screen.
// First we wait for the browser to give them back, and carry on lighter. If it doesn't, or it happens again, the rest of the race
// is drawn without WebGL. The race itself lives on the processor, so nothing of it is lost either way.
let losses = 0, waitingForGraphics = 0;
function showCrash(title, text) {
  document.getElementById('crash-title').textContent = title;
  document.getElementById('crash-text').textContent = text;
  document.getElementById('crash').hidden = false;
  document.querySelector('#crash [data-crash=retry]').textContent = stuck ? 'Try again' : 'Keep racing';
  document.querySelector('#crash [data-crash=simple]').hidden = !!renderer.soft;
  document.querySelector('#crash [data-crash=retry]').focus();
  if (game && !game.online) paused = true; // your race waits for you
  sound.follow(null);
}
function hideCrash(back = true) {
  const box = document.getElementById('crash');
  if (box.hidden) return;
  box.hidden = true;
  last = performance.now();
  if (back && game?.race.player && !ui.screen() && !game.online) setPaused(true); // press Keep racing when you're ready
  else paused = paused && ui.screen() === 'pause';
}
function withoutWebgl(why) {
  if (renderer.soft) return;
  logCrash('switched to drawing without WebGL', why);
  clearTimeout(waitingForGraphics);
  const old = renderer, plain = canvas.cloneNode();
  old.setAnimationLoop(null);
  canvas.replaceWith(plain);
  canvas = plain;
  renderer = new SoftRenderer(canvas);
  graphics.soft = true;
  try { old.dispose(); } catch { /* it's gone already */ }
  setNoWebgl(true); // and next time straight away. Settings can switch it back
  window.game.renderer = renderer;
  for (const b of document.querySelectorAll('[data-do=nowebgl]')) ui.setTo(b, 'No WebGL mode', 'on');
  applyGraphics();
  if (!testing) renderer.setAnimationLoop(safeFrame);
}
function watchGraphics() {
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault(); // yes, we'd like them back
    losses++;
    logCrash('graphics lost', `number ${losses}`);
    if (losses > 1) { withoutWebgl('lost twice'); showCrash('The graphics crashed again', 'Now drawing in a simpler way that can\'t run out of graphics memory. Your race is still here.'); return; }
    showCrash('The graphics crashed', 'Your race is safe. Getting the graphics back...');
    waitingForGraphics = setTimeout(() => { withoutWebgl('not given back'); showCrash('Got it working again', 'Now drawing in a simpler way. Your race is still here.'); }, 4000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(waitingForGraphics);
    logCrash('graphics came back');
    graphics.stepDown(false); graphics.stepDown(false);
    ui.settings.graphics = 'auto'; ui.saveSettings(); ui.refreshToggles();
    applyGraphics();
    showCrash('Got the graphics back', 'They are a bit lighter now, so it shouldn\'t happen again. Your race is still here.');
  });
  // a graphics program this device can't build would draw nothing at all
  if (renderer.debug) renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    logCrash('shader failed', [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)].filter(Boolean).join(' ').slice(0, 300));
    if (!gl.isContextLost()) setTimeout(() => withoutWebgl('shader failed'));
  };
}
if (!renderer.soft) watchGraphics();
document.getElementById('crash').addEventListener('click', (event) => {
  const what = event.target.closest('[data-crash]')?.dataset.crash;
  if (what === 'retry') { if (stuck) location.reload(); else hideCrash(); }
  if (what === 'simple') { withoutWebgl('chosen on the crash screen'); if (stuck) location.reload(); else hideCrash(); }
  if (what === 'copy') copyReport(event.target);
});
let stuck = false; // the game itself broke, not just the picture: only loading it again helps
function copyReport(button) {
  const text = crashReport(), done = () => { button.textContent = 'Copied! Paste it in a message'; };
  const show = () => { const box = document.getElementById('crash-report'); box.value = text; box.hidden = false; box.select(); };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, show); else show();
}
describe(() => ({ version: '20270102-polish', track: game?.track.id ?? '-', mode: game?.online ? 'online' : ui.settings.mode, screen: ui.screen() ?? 'racing', seconds: Math.round(performance.now() / 1000), races: racesRun,
  graphics: graphics.level, size: `${canvas.width}x${canvas.height}`, card: cardName(), geometries: renderer.info?.memory?.geometries ?? 0, textures: renderer.info?.memory?.textures ?? 0,
  memory: performance.memory ? `${Math.round(performance.memory.usedJSHeapSize / 1e6)} MB` : '?' }));
let racesRun = 0;
function cardName() { try { const gl = renderer.getContext(), more = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).slice(0, 80); } catch { return 'none'; } }
watchErrors();
if (graphics.crashed) logCrash('the last visit ended while a race was starting', 'the browser probably ran out of memory');
addEventListener('pagehide', () => { graphics.running(); countRace(); }); // left on purpose, not crashed

// ---------------------------------------------------------------- a race on a track

let game = null; // what is being driven and drawn right now: { race, track, scene, sky, particles }
let paused = false;
let resume = null; // a race to carry on with after a crash, see crash-log.js
let newRecord = false;
let resultsAt = Infinity;
let busy = false;
let replayViewer = null, selectedWorldGhost = null;

// a little floating label with a player's name, always facing the camera
const NAMETAG = { height: 2.7, size: 0.5 }; // metres above the kart, metres tall
function nameTag(text, color = '#d66a60') {
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  const font = 'bold 44px sans-serif';
  pen.font = font;
  const w = Math.ceil(pen.measureText(text).width) + 40;
  canvas.width = w;
  canvas.height = 64;
  pen.font = font;
  pen.fillStyle = '#2f2836';
  pen.beginPath();
  pen.roundRect(0, 4, w, 56, 28);
  pen.fill();
  pen.fillStyle = color;
  pen.fillRect(14, 50, w - 28, 5);
  pen.fillStyle = '#fff8e8';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(text, w / 2, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, fog: false }));
  tag.scale.set(NAMETAG.size * w / 64, NAMETAG.size, 1);
  tag.position.y = NAMETAG.height;
  tag.renderOrder = 10;
  return tag;
}

async function makeView({ driver, vehicle, paint }) {
  const view = new CarView(...await Promise.all([loadModel(`vehicles/${vehicle.id}`, paint), loadModel(`drivers/${driver.id}`)]), driver);
  view.root.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  return view;
}

// player = null: only bots, as a moving picture behind the title
// entries: a fixed line-up (a Grand Prix keeps the same racers), otherwise a new one is drawn
// a race that can't be loaded gets the recovery screen, never an endless Loading
// Online a start can come in while something else is still loading. It waits for its turn; only the last one counts.
let queued = null;
const free = () => { // done loading: whatever was asked for meanwhile goes now
  busy = false;
  if (!queued) return;
  const { how, done } = queued; queued = null;
  startRace(...how).then(done);
};
// what a page shows next, or a moment later in a tab that nobody looks at: a browser draws nothing there, and the loading would wait for ever
const nextPicture = () => new Promise((done) => { const late = setTimeout(done, 250); requestAnimationFrame(() => setTimeout(() => { clearTimeout(late); done(); })); });
async function startRace(...how) {
  if (busy) return new Promise((done) => { queued = { how, done }; });
  let slow;
  try {
    slow = setTimeout(() => { logCrash('loading takes very long'); stuck = true; showCrash('This is taking long', 'The connection may be slow. You can wait, or try again.'); }, 45000);
    await loadRace(...how);
    racesRun++;
    if (stuck) { stuck = false; hideCrash(false); }
  } catch (error) {
    busy = false; queued = null;
    logCrash('race did not load', error);
    stuck = true;
    showCrash('The race didn\'t load', 'Your coins and records are safe. Try again.');
  } finally { clearTimeout(slow); }
}
function clearRace(keep = null) {
  if (!game) return;
  const old = game.scene;
  if (game.track !== keep) game.track.dispose();
  game.sky.dispose();
  for (const racer of game.race.racers) racer.view.pose.dispose();
  game.ghost?.view.pose.dispose();
  game.particles.dispose();
  freeScene(old, renderer);
  for (const key of Object.keys(game)) window.game[key] = null;
  game = null;
}
async function loadRace(trackId, player, level, entries = lineUp(player, ['trial', 'drift', 'practice'].includes(ui.settings.mode) && !!player), setup = null) {
  const lobby = online, unwanted = () => !!setup && (!!queued || !lobby || online !== lobby || !lobby.racing || lobby.setup?.roundId !== setup.roundId);
  if (graphics.hopeless && !player && !online) { setNoWebgl(true); location.reload(); return; } // back at the title: come back without WebGL
  busy = true;
  if(titleActive){titleActive=false;titleShot?.releaseReflections();document.documentElement.classList.remove('title-cinematic');resize();}
  if (player) graphics.promote(); // a phone that had it easy tries a better level
  graphics.starting();
  runningFor = 0;
  if (!gp && !setup) ui.loadingNote('');
  ui.show('loading');
  sound.follow(null);
  // the worldwide ticket comes in while everything loads and counts down: a slow or missing service never keeps you waiting
  const ranked = player && !online?.racing && ui.settings.mode === 'trial' && ui.worldEnabled()
    ? ui.beginWorldTrial(trackId, player.driver.id, player.vehicle.id, player.mods).then((ticket) => ({ ticket }), (error) => ({ error })) : null;
  await nextPicture(); // let "Loading" appear first
  if (!player) await prepareTitle(); // the menu begins with Starsky, not with the race he covers
  const [track, ...views] = await Promise.all([loadTrack(trackId, { shortcuts: setup ? setup.shortcuts !== false : !player || ui.settings.mode === 'trial' || ui.settings.shortcuts !== false }), ...entries.map(makeView)]);
  if (unwanted()) { // the host left, or everybody went on to something else while this was loading
    for (const view of views) view.pose.dispose();
    track.dispose();
    if (!queued) queued = { how: ['lakeside', null, DIFFICULTIES[1]], done: () => { if (online) { ui.show('online'); showLobby(); showChoice(); } } };
    free();
    return;
  }
  clearRace(track); // so that nothing of the last race stays in memory while the next one is put together
  forgetSkins();
  const race = new Race(track, entries, level);
  race.assist.set(ui.assistLevel());
  mobile.layout();
  const challenge = player && (setup ? setup.mode==='drift' : !online?.racing && ui.settings.mode === 'drift');
  const practice = player && !online?.racing && ui.settings.mode === 'practice';
  if (challenge) race.enableDriftChallenge();
  race.onlineDrift=!!setup && challenge;
  if (practice) race.enablePractice();
  if (player && !online?.racing && ui.settings.mode === 'sprint') race.enableSprint();
  const scene = new THREE.Scene(), particles = new Particles(!!graphics.now.lean || renderer.soft), skids = new SkidMarks(), sky = new Sky(track.look, track.lamps, shadowsNow());
  race.racers.forEach((racer, i) => {
    racer.view = views[i];
    racer.view.root.scale.setScalar(KART_SIZE);
    if (racer.human && !racer.player) racer.view.root.add(nameTag(racer.name)); // your friends, online
  });
  scene.fog = sky.fog;
  scene.add(track.group, sky.group, particles.mesh, skids.mesh, ...views.map((v) => v.root));
  // dust kicked up from each kind of ground, in that ground's colours
  const pale = (c, k = 0.25) => new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k);
  const look = track.look;
  const dust = {
    road: [pale(look.road[0], 0.75), pale(look.road[1], 0.6)],
    grass: look.grass.map((c) => pale(c)),
    dirt: look.dirt.map((c) => pale(c)),
    sand: [pale(look.sand ?? '#e6c98f', 0.15), pale(look.sand ?? '#e6c98f', 0.35)],
    snow: [pale('#ffffff', 0), pale('#dfe8f2', 0)],
  };
  track.setDetail(graphics.now.detail);
  sky.setDetail(graphics.now.detail);
  particles.rate = 0.35 + graphics.now.detail * 0.65;
  const you = (race.player ?? race.racers[2]).view;
  makeLean({ track, sky }, views, you);
  game = { race, track, scene, sky, particles, skids, dust, subject: race.player ?? race.racers[2], tier: 0, entries, newRace: false };
  if (online?.racing && player) { online.attach(race); game.online = true; game.onlineSetup=setup; game.waiting = !online.going; }
  // time trial: record this run, and race the saved best one as a see-through ghost
  game.recording = player && !game.online && race.racers.length === 1 && !challenge && !practice ? { driver: player.driver.id, vehicle: player.vehicle.id, mods: player.mods, frames: [] } : null;
  if (selectedWorldGhost && (ui.settings.mode!=='trial' || selectedWorldGhost.track!==trackId)) selectedWorldGhost=null;
  game.ghost = game.recording ? await makeGhost(trackId) : null;
  if (game.ghost) scene.add(game.ghost.view.root);
  if (game.recording) {
    const mine = game;
    mine.ranked = ranked;
    mine.worldStatus = ranked ? 'Starting worldwide trial…' : 'Personal record only · enable worldwide publishing in Time Trial Records';
    ranked?.then(({ ticket }) => {
      mine.worldStatus = ticket ? 'Ranked trial · your best time will be published'
        : 'Worldwide service unavailable · this run is personal only';
    });
  }
  Object.assign(window.game, game);
  sound.setSong(player ? track.look.music ?? {} : MENU_MUSIC);
  sound.setEnvironment(track.plan, track);
  sound.setMood(1);
  ui.prepareHud(track);
  paused = newRecord = false;
  resultsAt = Infinity;
  owed = 0;
  chase.reset();
  if (!renderer.soft) sortMaterials(scene);
  if (renderer.compile && !testing) { track.lean?.update(camera); renderer.compile(scene, camera); } // now, not in the first corner
  if (resume && player && !online && resume.track === trackId && resume.mode === ui.settings.mode) { carryOn(race, resume); chase.reset(); }
  if (player) resume = null;
  busy = false;
  ui.show(player ? null : 'title');
  if (race.resumed) ui.message('Carrying on. This one earns coins, not records', 3);
  if (game.online) {
    game.waiting = !online.going;
    online.loaded();
    if (game.waiting) ui.message('Waiting for everybody...', 60);
  }
  free();
}
// ---------------------------------------------------------------- game modes

let gp = null; // a Grand Prix: { cup, index: the race that is on, entries, level, table: points so far (championship.js), counted: this race is in it }
function startChosen() {
  if(!ui.canRaceRide()){ui.show('vehicle');return;}
  const { level } = ui.chosen();
  if (ui.settings.mode !== 'gp') { gp = null; startRace(ui.settings.track, ui.chosen(), level); return; }
  gp = { cup: ui.chosenCup(), index: 0, level, entries: lineUp(ui.chosen()), table: freshTable(), counted: false };
  keepCup(null);
  startCupRace();
}
function startCupRace() {
  gp.counted = false; gp.race = null;
  ui.loadingNote(`${gp.cup.name} · Race ${gp.index + 1} of ${gp.cup.tracks.length}`);
  const cup = gp;
  return startRace(gp.cup.tracks[gp.index], ui.chosen(), gp.level, gp.entries).then(() => { if (gp !== cup || !game?.race.player) return; cup.race = game.race; ui.message(`Race ${cup.index + 1} of ${cup.cup.tracks.length}`, 1.4); });
}
const restart = () => (gp ? startCupRace() : startChosen());
// the championship as it stands between two races: kept, so you can carry on another day
function keepCup(cup) { if (cup) keep(GOING_KEY, packCup(cup)); else forget(GOING_KEY); }
function goingCup() { try { const text = localStorage.getItem(GOING_KEY); return text && unpackCup(text, { drivers: DRIVERS, vehicles: VEHICLES, levels: DIFFICULTIES, tuned: ui.tuned }); } catch { return null; } }
const cupRows = (cup) => standings(cup.table).map((r) => { const entry = cup.entries.find((e) => e.driver.id === r.who); return { ...r, entry, name: entry.name, driver: entry.driver.id, you: !!entry.player }; });
// the race just run goes on the table, once. Also when you leave from the results or close the page there: a finished race counts
function countRace() {
  if (busy || !gp || gp.counted || !gp.race || gp.race !== game?.race || !(game.race.player.finished > 0)) return; // never the race before this one
  addRace(gp.table, game.race.order.map((r) => r.driver.id));
  gp.counted = true;
  gp.rows = cupRows(gp);
  gp.index++;
  // the leader starts at the front of the next grid, last place at the back
  gp.entries = gp.rows.map((r) => r.entry);
  const over = gp.index >= gp.cup.tracks.length;
  keepCup(over ? null : gp);
  if (!over) return;
  // the last race decides it: trophy and coins are yours right now, not only once you've clicked on to the podium
  const { cup, rows, level } = gp, you = rows.find((r) => r.you);
  gp.better = ui.submitChampionship({ cup, level: level.id, place: you.place, points: you.points, driver: you.driver });
  ui.awardCup(cup, you.place, level);
  ui.refreshRecords();
}
function cupStandings() {
  countRace();
  sound.play('ting', 0.5);
  ui.showStandings({ cup: gp.cup, race: gp.index, races: gp.cup.tracks.length, rows: gp.rows, next: gp.cup.tracks[gp.index] ?? null });
}
// on to the next map, or to the podium after the last one
function nextRace() {
  if (!gp.counted) { cupStandings(); return; }
  if (gp.index < gp.cup.tracks.length) { startCupRace(); return; }
  const { cup, rows, level, better } = gp;
  gp = null;
  showPodium(cup, rows, { level: level.name, better });
}
function continueCup() {
  const kept = goingCup();
  if (!kept) { keepCup(null); ui.offerContinue(null); return; }
  const you = kept.entries.find((e) => e.player);
  Object.assign(ui.settings, { driver: you.driver.id, vehicle: you.vehicle.id, level: kept.level.id, mode: 'gp', cup: kept.cup.id }); ui.saveSettings();
  gp = { ...kept, counted: true };
  gp.rows = cupRows(gp);
  startCupRace();
}

// ---------------------------------------------------------------- the time trial ghost

const GHOST = {
  rate: 20,        // snapshots per second that are recorded
  opacity: 0.4,    // how see-through it is
};
async function makeGhost(trackId) {
  const saved = selectedWorldGhost?.track === trackId ? selectedWorldGhost : ui.loadGhost(trackId);
  if (!saved?.frames?.length) return null;
  const driver = DRIVERS.find((d) => d.id === saved.driver) ?? DRIVERS[0], vehicle = VEHICLES.find((v) => v.id === saved.vehicle) ?? VEHICLES[0];
  const view = await makeView({ driver, vehicle, paint: vehicle.paint[0] });
  view.root.scale.setScalar(KART_SIZE);
  view.root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = false;
    o.material = [o.material].flat().map((m) => Object.assign(m.clone(), { transparent: true, opacity: GHOST.opacity, depthWrite: false }));
    if (o.material.length === 1) o.material = o.material[0];
  });
  const car = { previousPosition: new THREE.Vector3(), position: new THREE.Vector3(), previousQuaternion: new THREE.Quaternion(), quaternion: new THREE.Quaternion(), speed: 0, steer: 0, drifting: 0, slip: 0, forwardSpeed: 0, velocity:new THREE.Vector3(), surface:'road', rough:0 };
  return { view, car, ghost:true, frames: saved.frames, time: saved.time, rate: saved.rate ?? GHOST.rate };
}
function record(race) {
  const rec = game.recording;
  if (!rec || race.time < 0 || rec.complete) return;
  const finished = race.player.finished !== null;
  if (!finished && race.time * GHOST.rate < rec.frames.length) return;
  const { position: p, quaternion: q, steer, speed, drifting, boostLeft, slip, grounded, carryLeft, tier, boostTier, trickName, trickSide } = race.player.car;
  const r = (v, k = 100) => Math.round(v * k) / k;
  rec.frames.push([r(p.x), r(p.y), r(p.z), r(q.x, 1000), r(q.y, 1000), r(q.z, 1000), r(q.w, 1000), r(steer), r(speed, 10), Math.sign(drifting),
    boostLeft > 0 ? 1 : 0, r(slip || 0), grounded ? 1 : 0, carryLeft > 0 ? 1 : 0, drifting ? tier || 0 : boostLeft > 0 ? boostTier || 0 : 0,
    ...(trickName ? [(TRICK_LIST.indexOf(trickName) + 1) * trickSide] : [])]);
  if (finished) rec.complete = true;
}
function applyReplayPose(subject, time, dt) {
  const {a,b,i,j,alpha} = replaySample(subject.frames,time,subject.rate,subject.time), { car, view } = subject;
  car.previousPosition.set(a[0],a[1],a[2]);
  car.position.set(b[0],b[1],b[2]);
  car.previousQuaternion.set(a[3],a[4],a[5],a[6]).normalize();
  car.quaternion.set(b[3],b[4],b[5],b[6]).normalize();
  const lerp = (i, fallback=0) => THREE.MathUtils.lerp(a[i] ?? fallback,b[i] ?? fallback,alpha);
  const f=alpha<.5?a:b, index=alpha<.5?i:j;
  const wasBoosting=car.boostLeft>0;
  Object.assign(car,{steer:lerp(7),speed:lerp(8),forwardSpeed:lerp(8),drifting:f[9],boostLeft:f[10] ?? 0,slip:lerp(11),grounded:f[12]!==0,carryLeft:f[13] ?? 0,tier:f[9] ? f[14] ?? 0 : 0});
  car.boostTier=replayBoostTier(subject.frames,index,subject.rate);
  car.boostExtra=TUNING.boostSpeed[car.boostTier-1] ?? 8;
  car.velocity.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).multiplyScalar(subject.rate);
  // the trick of this moment, for as long as the recording shows it
  const trick=f[15] ?? 0;
  if (trick && trick!==subject.trick && TRICK_LIST[Math.abs(trick)-1]) {
    let last=index; while(subject.frames[last+1]?.[15]===trick)last++;
    view.trick({name:TRICK_LIST[Math.abs(trick)-1],side:Math.sign(trick),length:Math.max(.28,(last-index+1)/subject.rate)});
  }
  subject.trick=trick;
  subject.boostBegan=!wasBoosting && car.boostLeft>0;
  view.update(car,alpha,dt);
  // derive heading from interpolated orientation, not from movement across a drift
  const forward=subject.forward ??= new THREE.Vector3();
  forward.set(0,0,1).applyQuaternion(view.root.quaternion);
  car.heading=Math.atan2(forward.x,forward.z);
  car.rpm=Math.min(1,.22+car.speed/(car.topSpeed||30));
  view.root.updateMatrixWorld(true);
}
function moveGhost(race, dt) {
  const ghost = game.ghost;
  if (!ghost) return;
  applyReplayPose(ghost,Math.max(0,race.time),dt);
  ghost.view.root.visible = race.time < ghost.time + 2;
  if (race.time < 0 || race.time >= ghost.time) { ghost.car.boostLeft=0; ghost.car.drifting=0; ghost.boostBegan=false; }
}

// ---------------------------------------------------------------- worldwide replay spectator
const replayRates=[.25,.5,1,2,4], replayCameras=['Chase','Cinematic','Free'];
function replayData(data,trackId) {
  const driver=DRIVERS.find(d=>d.id===data.driver),vehicle=VEHICLES.find(v=>v.id===data.vehicle);
  const time=data.time_ms/1000;
  if(data.track!==trackId || !['handling-2','handling-3','handling-4','handling-5','handling-6','handling-7','handling-8'].includes(data.version) || !driver || !vehicle || typeof data.nickname!=='string' ||
      !/^[A-Za-z][A-Za-z0-9 _-]{2,15}$/.test(data.nickname) || !TRACKS.some(t=>t.id===trackId)) throw Error('Invalid replay metadata');
  return {track:trackId,version:data.version,driver:data.driver,vehicle:data.vehicle,mods:cleanMods(data.mods),nickname:data.nickname,time,rate:REPLAY_RATE,
    frames:decodeReplay(data.replay,time,data.rescues)};
}
async function openWorldReplay(id,trackId,action) {
  if(busy || ui.screen()!=='trialboard')return;
  busy=true;
  $('trial-replay-status').textContent='Loading recording…';
  try {
    const saved=replayData(await ui.fetchWorldReplay(id),trackId);
    $('trial-replay-status').textContent='';
    if(action==='ghost') { chooseWorldGhost(saved); return; }
    ui.show('loading');
    const driver=DRIVERS.find(d=>d.id===saved.driver),vehicle=VEHICLES.find(v=>v.id===saved.vehicle);
    const [track,view]=await Promise.all([loadTrack(trackId),makeView({driver,vehicle,paint:vehicle.paint[0]})]);
    const stats=combine(driver,fitUpgrades(vehicle,saved.mods));
    const sky=new Sky(track.look,track.lamps,shadowsNow()), scene=new THREE.Scene(), particles=new Particles();
    scene.fog=sky.fog; scene.add(track.group,sky.group,view.root,particles.mesh);
    const car={previousPosition:new THREE.Vector3(),position:new THREE.Vector3(),previousQuaternion:new THREE.Quaternion(),
      quaternion:new THREE.Quaternion(),stats,topSpeed:TUNING.topSpeed*stats.topSpeed,
      speed:0,heading:0,slip:0,steer:0,drifting:0,rough:0,surface:'road',grounded:true,velocity:new THREE.Vector3()};
    replayViewer={...saved,trackWorld:track,view,scene,sky,car,particles,at:0,playing:true,speedIndex:2,cameraIndex:0,seeked:true};
    $('replay-course').textContent=track.plan.name+' · Time Trial';
    $('replay-name').textContent=saved.nickname;
    $('replay-ride').textContent=driver.name+' · '+ui.rideName(vehicle,saved.mods);
    $('replay-seek').max=saved.time;
    $('replay-duration').textContent=ui.clock(saved.time);
    $('replay-angle').value=35;$('replay-height').value=5;$('replay-distance').value=9;
    syncReplayControls();chase.reset();sound.setSong(track.look.music??{});sound.setEnvironment(track.plan,track);ui.show('replay');
  } catch(e) {
    if(replayViewer)disposeReplay();
    ui.show('trialboard');
    $('trial-replay-status').textContent=e.message || 'Replay unavailable. Try again.';
  } finally {free();}
}
function clearWorldGhost() { selectedWorldGhost=null; $('world-ghost-note').hidden=true; }
function chooseWorldGhost(saved) {
  if(!ui.sameRoads(saved.version,saved.track)) { // it would drive through walls
    ui.show('trialboard'); $('trial-replay-status').textContent='Driven on the old roads of this map: you can watch it, but not race it.'; return;
  }
  selectedWorldGhost=saved;
  $('world-ghost-note').hidden=false;
  $('world-ghost-name').textContent='Ghost queued: '+saved.nickname+' · '+TRACKS.find(t=>t.id===saved.track).name;
  ui.settings.track=saved.track;ui.settings.mode='trial';ui.saveSettings();
  ui.show('driver');showChoice();
}
function disposeReplay() {
  if(!replayViewer)return;
  const { view, trackWorld, sky, particles, scene } = replayViewer; replayViewer=null;
  view.pose.dispose();trackWorld.dispose();sky.dispose();particles.dispose();freeScene(scene,renderer);
  chase.reset();sound.follow(null);sound.setSong(MENU_MUSIC);if(game?.track)sound.setEnvironment(game.track.plan,game.track);
}
function leaveReplay(raceGhost=false) {
  const saved=replayViewer && {track:replayViewer.track,version:replayViewer.version,driver:replayViewer.driver,vehicle:replayViewer.vehicle,mods:replayViewer.mods,nickname:replayViewer.nickname,time:replayViewer.time,rate:replayViewer.rate,frames:replayViewer.frames};
  disposeReplay();
  if(raceGhost && saved) chooseWorldGhost(saved);
  else {ui.show('trialboard');ui.refreshTrialBoard();}
}
function syncReplayControls() {
  const r=replayViewer;if(!r)return;
  $('replay-toggle').textContent=r.playing?'Pause':r.at>=r.time?'Replay':'Play';
  $('replay-rate').textContent=replayRates[r.speedIndex]+'×';
  $('replay-camera').textContent=replayCameras[r.cameraIndex];
  $('replay-free').hidden=r.cameraIndex!==2;
}
function seekReplay(time) {
  const r=replayViewer;if(!r)return;
  r.at=Math.max(0,Math.min(time,r.time));r.seeked=true;r.particles.clear();chase.reset();
}
function drawReplay(dt,draw) {
  const r=replayViewer,track=r.trackWorld;
  const elapsed=r.playing ? dt*replayRates[r.speedIndex] : 0;
  r.at=Math.min(r.time,r.at+elapsed);
  if(r.at>=r.time&&r.playing){r.playing=false;syncReplayControls();}
  const poseDt=r.seeked ? .1 : elapsed;
  const seeked=r.seeked;
  applyReplayPose(r,r.at,poseDt);r.seeked=false;
  if(elapsed>0 && !seeked && r.boostBegan) r.particles.boostBurst(r.car,r.view,r.car.boostExtra);
  if(elapsed>0){r.particles.emitFrom([r],{},elapsed);r.particles.update(elapsed);}
  if (r.cameraIndex===2) {
    const p=r.view.root.position,angle=THREE.MathUtils.degToRad(+$('replay-angle').value),distance=+$('replay-distance').value;
    camera.position.set(p.x+Math.sin(angle)*distance,p.y+ +$('replay-height').value,p.z+Math.cos(angle)*distance);
    camera.lookAt(p.x,p.y+.8,p.z);camera.fov=CAMERA.fov;camera.updateProjectionMatrix();
  } else chase.update(r.car,r.view.root.position,track,dt,r.cameraIndex===1,{cinematic:r.cameraIndex===1,reducedMotion:ui.settings.reducedMotion,view:'chase'});
  track.update(r.at,elapsed,[]);r.sky.update(camera,r.view,r.at);track.weather?.(camera,r.sky,r.at,elapsed);
  sound.follow(r.playing?r.car:null,.55);
  $('replay-clock').textContent=ui.clock(r.at);
  $('replay-seek').value=r.at;
  $('replay-speed').textContent=Math.round(r.car.speed*(ui.settings.mph?2.23694:3.6))+(ui.settings.mph?' mph':' km/h');
  $('replay-motion').textContent=r.car.boostLeft?'BOOST':r.car.drifting?'DRIFTING':r.car.carryLeft?'RESCUE':'';
  ui.updateHud(null);lines.draw(0,'#fff',dt);
  if(draw){r.sky.contacts.update(track,[r],camera,r.sky.quality);paintPicture(r.scene,camera,{time:r.at,haze:track.look.haze??0});}
}
// ---------------------------------------------------------------- the podium at the end of a Grand Prix

const PODIUM = {
  steps: [{ x: 0, height: 1.6, color: '#e8bd66' }, { x: -3.4, height: 1.1, color: '#c9d3dc' }, { x: 3.4, height: 0.7, color: '#c98a5a' }],
  distance: 16, height: 5.5, lookAt: 2.2, fov: 30, fit: 11, spin: 0.25, sway: 0.5, // camera: metres away, up, aimed at; fit = metres across always in view
};
const podium = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(PODIUM.fov, 1, 0.1, 100), particles: null, views: [] };
{
  const { scene } = podium;
  scene.background = new THREE.Color('#87aba6');
  scene.fog = new THREE.Fog('#a9cdd0', 25, 60);
  scene.add(new THREE.AmbientLight(new THREE.Color().setRGB(0.62, 0.74, 0.82), 1.1));
  scene.add(new THREE.HemisphereLight('#c8e9ed', '#a89c80', 0.8));
  const sun = new THREE.DirectionalLight('#fff3df', 2.6);
  sun.position.set(5, 9, 7);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 3;
  const paint = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 28).rotateX(-Math.PI / 2), paint('#8fbc7a'));
  floor.receiveShadow = true;
  scene.add(sun, floor);
  // the grandstand behind them: one painted picture on a bent wall, so a full house costs one draw
  const crowd = document.createElement('canvas'); crowd.width = 512; crowd.height = 96;
  const brush = crowd.getContext('2d'), box = (color, x, y, w, h) => { brush.fillStyle = color; brush.fillRect(x, y, w, h); };
  const coats = ['#d8361f', '#f5bb36', '#3f63c9', '#fff3ea', '#7a5cc0', '#ec7a2c', '#2f9a63'], furs = ['#e08a3c', '#8a6a4a', '#f0d9b8', '#6fae3a', '#c9a27c', '#4b3350'];
  box('#1f5a4c', 0, 0, 512, 96);
  for (let row = 0; row < 6; row++) {
    const y = 8 + row * 12; box(row % 2 ? '#2b4f49' : '#264740', 0, y, 512, 12);
    for (let x = row % 2 * 4; x < 512; x += 8) {
      const n = (x * 7 + row * 131 + (x >> 3) * 53) % 97; if (n < 9) continue; // an empty seat
      const fur = furs[n % furs.length], up = n % 3;
      box(coats[(n + row) % coats.length], x + 1, y + 7 - up, 6, 6); box(fur, x + 2, y + 2 - up, 4, 5);
      if (n % 2) { box(fur, x + 2, y + 1 - up, 1, 1); box(fur, x + 5, y + 1 - up, 1, 1); }
    }
  }
  for (let x = 0; x < 512; x += 4) for (let y = 0; y < 8; y += 4) box((x + y) / 4 % 2 ? '#2a1a2e' : '#fff3ea', x, y, 4, 4);
  box('#d8361f', 0, 80, 512, 16); box('#fff3ea', 0, 80, 512, 2);
  Object.assign(brush, { fillStyle: '#fff3ea', font: '400 13px Shrikhand, serif', textBaseline: 'middle' });
  for (let x = 14; x < 512; x += 128) brush.fillText('Drift Critters', x, 89);
  const map = new THREE.CanvasTexture(crowd); map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter; map.wrapS = THREE.RepeatWrapping; map.repeat.x = -2;
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(19, 19, 7.2, 96, 12, true, Math.PI * .62, Math.PI * .76), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, fog: false }));
  stand.position.set(0, 3.6, 6);
  scene.add(stand);
  PODIUM.steps.forEach(({ x, height, color }, i) => {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.2, height, 3.2), paint(color));
    step.position.set(x, height / 2, 0);
    step.castShadow = step.receiveShadow = true;
    // the place number on the front, as a little block
    const label = document.createElement('canvas');
    label.width = label.height = 64;
    const pen = label.getContext('2d');
    Object.assign(pen, { fillStyle: '#2f2836', font: '58px "Jersey 25", sans-serif', textAlign: 'center', textBaseline: 'middle' });
    pen.fillText(i + 1, 32, 36);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(label), transparent: true }));
    sign.position.set(x, height / 2, 1.61);
    scene.add(step); if (!renderer.soft) scene.add(sign); // it can't draw a picture with holes
  });
  // a gold, a silver and a bronze trophy turning over the three of them, each with a shape of its own
  const outlines = {
    gold: [[0, 0], [0.5, 0], [0.5, 0.12], [0.36, 0.18], [0.34, 0.34], [0.12, 0.42], [0.1, 0.72], [0.24, 0.84], [0.56, 1.12], [0.64, 1.55], [0.6, 1.62], [0.52, 1.5]],
    silver: [[0, 0], [0.46, 0], [0.44, 0.12], [0.13, 0.24], [0.1, 0.62], [0.2, 0.74], [0.5, 0.95], [0.54, 1.35], [0.47, 1.38]],
    bronze: [[0, 0], [0.44, 0], [0.42, 0.14], [0.16, 0.22], [0.13, 0.42], [0.36, 0.56], [0.46, 0.8], [0.48, 1.1], [0.41, 1.12]],
  };
  podium.trophies = TROPHIES.map(({ id, color, deep }, i) => {
    const trophy = new THREE.Group(), metal = new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(deep).multiplyScalar(0.45), flatShading: true, side: THREE.DoubleSide });
    trophy.add(new THREE.Mesh(new THREE.LatheGeometry(outlines[id].map(([x, y]) => new THREE.Vector2(x, y)), 12), metal));
    if (id !== 'bronze') for (const side of [-1, 1]) {
      const handle = new THREE.Mesh(new THREE.TorusGeometry(id === 'gold' ? 0.3 : 0.24, 0.055, 6, 12, Math.PI), metal);
      handle.rotation.z = side * Math.PI / 2;
      handle.position.set(side * (id === 'gold' ? 0.58 : 0.48), id === 'gold' ? 1.25 : 1.1, 0);
      trophy.add(handle);
    } else trophy.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1).translate(0, 1.18, 0), metal));
    if (id === 'gold') trophy.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.2).translate(0, 1.95, 0), metal));
    trophy.traverse((o) => { o.castShadow = true; });
    trophy.position.set(PODIUM.steps[i].x, 0, 0);
    trophy.scale.setScalar([1, 0.82, 0.74][i]);
    scene.add(trophy);
    return trophy;
  });
}
// rows: the final table, best first, each with its entry (driver, vehicle, paint)
async function showPodium(cup, rows, { level, better = false, online: friends = false, bonus = 0 }) {
  if (busy) return;
  busy = true;
  ui.show('loading');
  const top = rows.slice(0, 3);
  // without somebody's kart there is still a podium, never a Loading that stays
  const views = await Promise.all(top.map(({ entry }) => makeView(entry).catch((error) => { logCrash('podium', error); return null; })));
  for (const view of podium.views) { if (!view) continue; podium.scene.remove(view.root); view.pose.dispose(); }
  podium.particles?.dispose();
  podium.particles = new Particles();
  podium.scene.add(podium.particles.mesh);
  podium.views = views;
  views.forEach((view, i) => {
    if (!view) return;
    view.root.position.set(PODIUM.steps[i].x, PODIUM.steps[i].height, 0);
    view.root.rotation.y = 0; // facing the camera
    podium.scene.add(view.root);
  });
  podium.time = 0;
  podium.cheerAt = 0;
  podium.scene.background.set(cup.color).lerp(new THREE.Color('#dff0ea'), 0.35); podium.scene.fog.color.copy(podium.scene.background);
  ui.fillPodium(cup, rows, { level, better, online: friends, bonus });
  sound.follow(null);
  busy = false;
  ui.show('podium');
  sound.play('finish');
  free();
}
const PARKED = { speed: 0, steer: 0, drifting: 0, slip: 0, forwardSpeed: 0 }; // sat still
function drawPodium(dt) {
  const { scene, camera: eye, particles, views, trophies } = podium;
  podium.time += dt;
  trophies.forEach((trophy, i) => { // come down one after the other, bronze first
    const drop = Math.max(0, 1 - Math.max(0, podium.time - (2 - i) * 0.35) / 0.7) ** 3;
    trophy.rotation.y = podium.time * 1.4 + i;
    trophy.position.y = PODIUM.steps[i].height + 2.45 + Math.sin(podium.time * 2 + i) * 0.1 + (ui.settings.reducedMotion ? 0 : drop * 7);
  });
  if (podium.time > podium.cheerAt) { // everybody bounces now and then, the winner most
    podium.cheerAt = podium.time + 1.2;
    views.forEach((view, i) => { if (view && Math.random() < 1 - i * 0.3) { view.cheer(); view.hop(); } });
    particles.confetti(new THREE.Vector3((Math.random() - 0.5) * 6, 2, 0));
  }
  for (const view of views) {
    if (!view) continue;
    const at = view.root.position.clone(), turn = view.root.quaternion.clone();
    view.update({ ...PARKED, previousPosition: at, position: at, previousQuaternion: turn, quaternion: turn }, 1, dt);
  }
  particles.update(dt);
  const angle = Math.sin(podium.time * PODIUM.spin) * PODIUM.sway;
  renderer.getSize(canvasSize);
  const { x: w, y: h } = canvasSize, sheet = document.querySelector('#podium .sheet')?.getBoundingClientRect(), left = innerWidth > innerHeight ? (sheet?.right ?? 0) / innerWidth : 0;
  eye.aspect = w / h;
  eye.fov = Math.max(PODIUM.fov, 2 * THREE.MathUtils.radToDeg(Math.atan(PODIUM.fit / 2 / PODIUM.distance / eye.aspect / Math.max(.3, 1 - left))));
  eye.position.set(Math.sin(angle) * PODIUM.distance, PODIUM.height, Math.cos(angle) * PODIUM.distance);
  eye.lookAt(0, PODIUM.lookAt, 0);
  eye.setViewOffset(w, h, -left / 2 * w, 0, w, h);
  eye.updateProjectionMatrix();
  renderer.setRenderTarget(null);
  renderer.render(scene, eye);
}
// Back to the menu. Starsky covers whatever is behind it, so there is nothing to load: the race only has to go away.
// The moving race is for when he isn't there: the first time, without WebGL, or when his picture didn't work.
function startDemo() {
  if (busy || !titleShot || titleFailed || renderer.soft || graphics.hopeless) return startRace('lakeside', null, DIFFICULTIES[1]);
  sound.follow(null); sound.setSong(MENU_MUSIC); sound.setEnvironment({}); sound.setMood(1);
  clearRace();
  paused = newRecord = false; resultsAt = Infinity; owed = 0;
  ui.show('title');
  return Promise.resolve();
}

function showResults() {
  resultsAt = Infinity;
  game.table = null;
  game.subject = game.race.player;
  chase.reset();
  ui.show('results');
}
function spectate(delta = 0) {
  if (!game?.online || game.race.player?.finished == null || game.spectatorEnded) return;
  const target = chooseSpectator(game.race, game.subject, delta);
  if (!target) { showResults(); return; }
  if (game.subject !== target || ui.screen() !== 'spectate') {
    game.subject = target;
    chase.reset();
  }
  resultsAt = Infinity;
  if (ui.screen() !== 'spectate') ui.show('spectate');
}
function lobbyReady() {
  return game.spectatorEnded || canReturnToLobby(game.race, online?.players ?? []);
}

function react() {
  const { race, particles, subject } = game, you = race.player;
  for (const racer of race.racers) {
    const mine = racer === subject, loud = racer === you;
    for (const event of racer.car.events.splice(0)) {
      const { type, power } = event;
      const { position } = racer.car;
      if (type === 'land') {
        racer.view.land(power);
        if (mine) chase.land(power);
        if (power > 5) particles.land(position);
        if (mine) chase.shake(power * 0.02);
        if (loud && power > 5) mobile.buzz('land', Math.min(1.6, power / 9));
        if (loud && power > 4) sound.play('land', Math.min(0.9, power * 0.07), 0.9 + Math.random() * 0.2);
      } else if (type === 'hit' || type === 'bump') {
        if (power > 5) particles.hit(position);
        racer.view.impact(power);
        if (mine) chase.shake(power * 0.03);
        if (loud && power > 3) mobile.buzz('land', Math.min(2, power / 7));
        if (loud) sound.play(type === 'bump' ? 'thud' : 'wall', Math.min(1, 0.25 + power * 0.06), type === 'bump' ? 1.25 : 0.9 + Math.random() * 0.2);
      } else if (type === 'smash') {
        particles.smash(event);
        if (mine) chase.shake(0.06);
        if (loud) sound.play('smash', 0.7, 0.85 + Math.random() * 0.3);
      } else if (type === 'driftentry') {
        racer.view.driftEntry();
        if (mine) chase.shake(0.045);
        if (loud) sound.play('gear', 0.55, 1.3);
      } else if (type === 'shift') {
        if (loud) sound.play('gear', 0.34, 0.85 + power * 0.09);
      } else if (type === 'hop') {
        racer.view.hop();
        if (loud) sound.play('hop', 0.35);
      } else if (type === 'vent') {
        particles.stars(position, 3);
        if (loud) { sound.play('bubbles', 0.9); mobile.buzz('boost'); }
      } else if (type === 'boost') {
        racer.view.kick(power);
        particles.boostBurst(racer.car, racer.view, power, event.tier ?? racer.car.boostTier);
        if (power >= 9) racer.view.cheer();
        if (mine) { chase.shake(0.06 + power * 0.008); chase.punch(power); }
        if (loud) { sound.play('boost', 0.9, 0.85 + power * 0.03); mobile.buzz('boost'); }
        if (loud && power >= 9) sound.play('whoosh', 0.5, 0.8 + power * 0.02);
      } else if (type === 'driftboost') {
        if (loud) ui.message(['', 'Blue boost!', 'Orange boost!', 'Purple boost!'][event.tier], 0.75, false, event.tier);
      } else if (type === 'trick') {
        racer.view.trick(event);
        if (event.combo > 1) particles.stars(position, event.combo);
        if (mine) chase.punch(3 + event.combo * 1.5);
        if (loud) {
          ui.showTrick(TRICKS[event.name].name, event);
          mobile.buzz('trick');
          sound.play('trick', 0.7, 1 + (event.combo - 1) * 0.14); // every next one a note higher
          sound.play('whoosh', 0.4, 1.5);
          if (event.link) sound.play('ting', 0.45, 1.9);
        }
      } else if (type === 'trickland') {
        racer.view.cheer();
        particles.stars(position, event.count + 1);
        if (loud) { ui.landTrick(event); sound.play('ting', 0.6, 1.3 + Math.min(4, event.count) * 0.12); }
      } else if (type === 'spin') {
        racer.view.flinch();
        if (loud && race.time > 0.15) ui.message('Spin-out!', 0.8);
        if (loud) sound.play('thud', 0.6, 0.7);
      } else if (type === 'draft') {
        if (loud) { ui.message('Slipstream!', 0.8); sound.play('boost', 0.6, 1.2); }
      }
      if ((type === 'hit' || type === 'bump') && power > 4) racer.view.flinch();
    }
  }
  for (const event of race.events.splice(0)) {
    const mine = event.racer && event.racer === you;
    if (event.type === 'splash') {
      particles.splash(event);
      if (mine) sound.play('splash');
    }
    if (!you) continue;
    if (event.type === 'count') {
      ui.message(event.number, 1.1, true);
      sound.play('beep'); mobile.buzz('count');
    } else if (event.type === 'go') {
      ui.message('GO!', 1, true);
      sound.play('go'); mobile.buzz('go');
    } else if (event.type === 'rocket' && mine) {
      ui.message('Rocket start!', 1.2, true);
    } else if (event.type === 'botched' && mine) {
      ui.message('Too early!', 1.2);
    } else if (event.type === 'fall' && mine) {
      ui.message('Whoops!', 1.2);
      sound.play('whoosh', 0.6, 0.7);
    } else if (event.type === 'respawn' && mine) {
      chase.reset();
    } else if (event.type === 'checkpointMissed' && mine) {
      ui.message('Checkpoint missed — lap not counted', 2);
    } else if ((event.type === 'lap' || event.type === 'finish') && mine) {
      if (race.practice) { ui.message(`Lap ${event.lap + 1}`, 1); continue; }
      const previous = ui.bestLap(race.track.id);
      if (!race.driftScore) race.lastLapDelta = previous ? event.time - previous : null;
      const record = !race.driftScore && !race.sprint && !race.resumed && ui.submitLap(race.track.id, event.time);
      newRecord ||= record;
      if (event.type === 'lap') {
        sound.play('lap');
        ui.message(event.lap === race.lapLimit - 1 ? 'Final lap!' : `Lap ${event.lap + 1}`, 1.6);
      } else {
        sound.play('finish');
        saveUnfinished(null);
        ui.message('Finish!', 2.5, true);
        particles.confetti(you.car.position);
        resultsAt = race.time + 2.6;
        if (race.resumed) game.newRace = false;
        else if (race.driftScore) game.newRace = ui.submitDrift(race.track.id, race.driftScore.score);
        else if (game.recording) {
          game.newRace = ui.submitTrial(race.track.id, you.finished);
          if (game.newRace) ui.saveGhost(race.track.id, { ...game.recording, time: you.finished, laps: you.laps, rescues: race.stats.rescues });
          game.trialRank = ui.submitTrialRun(race.track.id, {time:you.finished, lap:Math.min(...you.laps), driver:you.driver.id, vehicle:you.vehicle.id, mods:game.recording.mods, rescues:race.stats.rescues});
          if (game.ranked) {
            const completed = game;
            const replay=encodeReplay(completed.recording.frames,you.finished);
            completed.ranked.then(({ ticket }) => {
              if (!ticket) return null;
              completed.worldStatus = 'Submitting worldwide time…';
              return ui.submitWorldTrial(ticket, {time:you.finished, laps:you.laps, rescues:race.stats.rescues, ...(replay?{replay}:{})});
            }).then(result => {
              if (!result) return;
              completed.worldStatus = result.nickname_best_ms < result.best_ms ? `Worldwide rank #${result.rank} · faster time under this nickname still stands` : result.improved ? `Worldwide rank #${result.rank} · time submitted!${result.replaySaved?' · Replay saved':''}` : `Worldwide rank #${result.rank} · your best time still stands`;
            }).catch(() => { completed.worldStatus = 'Worldwide submission failed · personal time saved'; });
          }
        } else if (race.sprint) game.newRace = ui.submitSprint(race.track.id, you.finished);
        else game.newRace = ui.submitRace(race.track.id, you.finished);
        const coinMode = game.online ? 'online' : gp ? 'gp' : ui.settings.mode;
        if (!game.online || game.onlineSetup?.mode==='single') game.coinsEarned = ui.awardRaceCoins(race, coinMode) || game.coinsEarned;
        if (!game.online && !game.careerAwarded) {
          game.careerAwarded = true;
          const medal = race.driftScore ? driftTargets(race.track.length, LAPS).filter(t => race.driftScore.score >= t).length : 0;
          game.unlocks = ui.awardEvent({ ...race.stats, track: race.track.id, competitive: race.racers.length > 1,
            place: you.place, medal, clean: race.stats.hardHits === 0 && race.stats.rescues === 0 });
        }
        ui.refreshRecords();
      }
    }
  }
  if (!you) return;
  if (you.on !== game.on) { // onto another route: say its name, once a lap
    game.on = you.on;
    if (you.on?.plan.name && you.finished === null && race.time > 0 && !(race.time < (game.named?.get(you.on) ?? -99) + 20)) { (game.named ??= new Map()).set(you.on, race.time); ui.routeName(you.on.plan.name); }
  }
  if (you.car.tier > game.tier) sound.play('ting', 0.55, [1, 1, 1.26, 1.5][you.car.tier]); // a rising ting per tier
  game.tier = you.car.tier;
  if (you.wrongFor > 1 && you.finished === null) ui.message('Wrong way!', 0.3);
  if (race.time > resultsAt && !['results', 'loading'].includes(ui.screen())) {
    if (game.online && !game.spectatorEnded && spectatorCandidates(race).length) spectate();
    else showResults();
  }
  if (ui.screen() === 'spectate') {
    if (game.spectatorEnded || (!spectatorCandidates(race).length && over(game.subject))) showResults();
    else {
      if (game.subject.finished !== null && over(game.subject)) spectate(); // see them cross the line first
      ui.updateSpectator(race, game.subject, spectatorCandidates(race).length);
    }
  }
  // the host decides when a round is over, also when it is the host who walked away and everybody else is done
  const hostGone = game.online && online?.isHost && !!you && you.finished === null && standsStill(race, you)
    && race.racers.every((r) => r === you || !online.players.some((p) => p.id === r.owner) || r.finished !== null || standsStill(race, r));
  if(game.online && game.onlineSetup && game.onlineSetup.mode!=='single' && online?.isHost && !game.onlineResult && (lobbyReady() || (hostGone && race.racers.some((r) => r.human && r.finished !== null)))){
    race.rank();
    online.publishRound(roundStandings(game.onlineSetup,race,online.players));
  }
  if (ui.screen() === 'results') { // the others may still be crossing the line
    const table = race.order.map((r) => r.name + r.ride + r.finished + (race.onlineDrift?driftPoints(r):'')).join()+JSON.stringify(game.onlineResult??null);
    if (table !== game.table) {
      if(game.online && game.onlineSetup?.mode!=='single' && game.onlineSetup) ui.fillOnlineModeResults(race,game.onlineSetup,game.onlineResult,online?.players??[],game.coinsEarned??0,game.cupBonus??0);
      else ui.fillResults(race, newRecord, { mode: game.online ? 'online' : race.driftScore ? 'drift' : game.recording ? 'trial' : race.sprint ? 'sprint' : gp ? 'gp' : 'single', newRace: game.newRace,
        gp: gp && { number: gp.index + (gp.counted ? 0 : 1), of: gp.cup.tracks.length, totals: gp.table.totals, counted: gp.counted }, unlocks: game.unlocks, trialRank: game.trialRank, coinsEarned: game.coinsEarned });
    }
    game.table = table;
    $('results-spectate').hidden = !game.online || game.spectatorEnded || !spectatorCandidates(race).length;
    const mode=game.onlineSetup?.mode, inCup=game.online&&mode==='gp';
    $('results-online-next').hidden=!(inCup&&online?.isHost&&game.onlineResult&&!game.onlineResult.final);
    $('results-standings').hidden=!(inCup&&game.onlineResult); $('results-standings').textContent=game.onlineResult?.final?'Podium':'Standings';
    $('results-lobby').hidden=!!(inCup&&(!game.onlineResult||!game.onlineResult.final));
    $('results-lobby').disabled = !!game.online && (!lobbyReady() || (mode==='drift' && !game.onlineResult));
    if (game.spectatorEnded) for (const r of $('results-rows').querySelectorAll('td')) if (r.textContent === 'still racing') r.textContent = 'Unfinished';
    if (game.online) $('results-note').textContent = inCup&&game.onlineResult&&!game.onlineResult.final ? (online?.isHost?game.onlineSetup.tracks?.length ? `Next: ${TRACKS.find((t) => t.id === game.onlineSetup.tracks[game.onlineSetup.index + 1])?.name}` : 'Next: everybody votes for the map.':'Waiting for the host to go on.') : lobbyReady() ? 'All connected players have finished.' : 'Waiting for other players to finish.';
    if (game.recording) document.getElementById('results-world').textContent = game.worldStatus ?? '';
  }
}

// ---------------------------------------------------------------- the spinning preview while choosing

// Title scene is lazy, so quick races do not download Starsky or the Cruiser.
const TITLE_BACKDROP = new Set(['title', 'settings', 'mode', 'track', 'cup', 'custom', 'career', 'trialboard', 'vote']);
const FULL = new Set(['track', 'cup']); // these fill the whole window: the picture behind them only has to stay ready
let titleShot=null, titlePending=null, titleFailed=false, titleActive=false;
function prepareTitle() {
  if(titleShot || titlePending || titleFailed || renderer.soft) return titlePending;
  return titlePending=makeView({driver:DRIVERS.find(d=>d.id==='starsky'),vehicle:VEHICLES.find(v=>v.id==='car')}).then(view=>{
    if(!view.pose.skeleton) { view.pose.dispose(); titleFailed=true; return; }
    titleShot=new TitleCinematic(view);
  }).catch(error=>{titleFailed=true;logCrash('title cinematic',error);}).finally(()=>{titlePending=null;});
}
function showTitleShot(dt,draw) {
  if(!TITLE_BACKDROP.has(ui.screen()) || game?.race.player || renderer.soft || titleFailed) {
    if(titleActive){titleActive=false;titleShot?.releaseReflections();document.documentElement.classList.remove('title-cinematic');sound.follow(null);resize();}
    return false;
  }
  prepareTitle();
  if(!titleShot) return false;
  const first=!titleActive, sheet=document.querySelector(`#${ui.screen()} .sheet`);
  if(draw || first){const part=sheet ? sheet.offsetWidth/innerWidth : .4;titleShot.asideGoal=Math.min(.42,part/2);titleShot.below=part>.9 && innerHeight>innerWidth;}
  if(first){titleActive=true;document.documentElement.classList.add('title-cinematic');sound.follow(null);resize();}
  const reduced=ui.settings.reducedMotion || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  try {
    const a=((draw && !FULL.has(ui.screen())) || first) ? titleShot.render(renderer,dt,reduced,graphics.level==='high',first,['high','medium'].includes(graphics.level)) : titleShot.animate(dt,reduced);
    titleEngine(sound,a.rev);
    return true;
  } catch(error) {
    titleFailed=true;titleActive=false;titleShot?.releaseReflections();document.documentElement.classList.remove('title-cinematic');sound.follow(null);resize();logCrash('title cinematic',error);
    return false; // preserve the original title on a device that cannot draw the portrait
  }
}

// The clubhouse is built the first time somebody goes there, so a quick race never pays for it.
const CLUB = new Set(['driver', 'vehicle', 'garage', 'online']);
let club = null;
const calm = () => !!ui.settings.reducedMotion || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const studio = { wanted: null, pending: null, key: '' };

// ahead: get it ready while somebody still picks a race, so that opening the door doesn't take a moment
async function showChoice(ahead = false) {
  const { driver, vehicle, paint } = ui.previewChoice();
  if (!driver || !vehicle || !(ahead || CLUB.has(ui.screen()))) return;
  club ??= new Clubhouse();
  club.spotlight(!ui.ownedDriver(driver.id) || (ui.screen() === 'vehicle' && !ui.ownedRide(vehicle.id)));
  const colours = ui.screen() === 'online' ? vehicle.paint[0] : paint, key = JSON.stringify([driver.id, vehicle.id, colours]);
  if (studio.key === key && club.parked) { studio.wanted = Symbol('preview'); studio.pending = null; return; }
  if (studio.pending === key) return;
  studio.pending = key;
  const wanted = studio.wanted = Symbol('preview');
  let view;
  try { view = await makeView({ driver, vehicle, paint: colours }); }
  catch (error) { if (studio.wanted === wanted) studio.pending = null; logCrash('preview', error); return; } // the next pick tries again
  if (studio.wanted !== wanted) { view.pose.dispose(); return; } // somebody already picked something else
  const before = studio.key ? JSON.parse(studio.key) : [];
  club.bring(view, driver.id, { same: before[0] === driver.id && before[1] === vehicle.id, still: calm() });
  studio.key = key;
  studio.pending = null;
  if (ahead && !renderer.soft) renderer.compileAsync(club.scene, club.camera).catch((error) => logCrash('clubhouse', error));
}
// a new driver signs for the club: the lights come up and everybody finds out
function welcome() {
  if (!club) return;
  club.spotlight(false);
  club.hello();
  if (!calm()) {
    if (!club.bits) { club.bits = new Particles(true); club.scene.add(club.bits.mesh); }
    club.bits.confetti(new THREE.Vector3(0, 0.6, 0.4));
  }
  sound.play('finish', 0.7);
}

const canvasSize = new THREE.Vector2();
function drawClub(dt, time) {
  // No need for a 240 Hz picture here. Frames are spaced evenly, and the room moves by the real time since the last one.
  const interval = 1 / (['high', 'medium'].includes(graphics.level) ? 60 : 30), gap = time - (studio.lastPaint ?? -Infinity);
  const fresh = gap < 0 || gap > .2 || studio.nextPaint === undefined;
  if (!fresh && time + .0001 < studio.nextPaint) return;
  if (!fresh) dt = Math.min(.1, gap);
  studio.lastPaint = time;
  studio.nextPaint = fresh ? time + interval : Math.max(time, studio.nextPaint + interval);
  club ??= new Clubhouse();
  const still = calm();
  renderer.getSize(canvasSize);
  club.floor.visible = !renderer.soft && renderer.shadowMap.enabled;
  club.animate(dt, still);
  club.frame(ui.screen(), canvasSize.x, canvasSize.y, dt, still, placeInPicture(ui.screen()));
  renderer.setRenderTarget(null);
  renderer.render(club.scene, club.camera);
}
// Where the kart goes: the middle of the part of the screen that no menu covers (css says which part, with .stage).
function placeInPicture(name) {
  const stage = document.querySelector(`#${name} .stage`)?.getBoundingClientRect();
  if (!stage?.width || !stage.height) return {};
  const x = (stage.left + stage.width / 2) / innerWidth, y = (stage.top + stage.height / 2) / innerHeight;
  return { x, y, wide: stage.width / innerWidth, tall: stage.height / innerHeight };
}
addEventListener('pointermove', (e) => { if (club && e.pointerType === 'mouse') { club.pointer.x = e.clientX / innerWidth * 2 - 1; club.pointer.y = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
{ // turn the kart round by dragging it
  let from = null;
  addEventListener('pointerdown', (e) => { if (CLUB.has(ui.screen()) && e.target.closest?.('.stage')) from = e.clientX; });
  addEventListener('pointermove', (e) => { if (from === null || !club) return; club.rotate((e.clientX - from) * .011); from = e.clientX; }, { passive: true });
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { from = null; });
}

// ---------------------------------------------------------------- online lobbies

let online = null;
const $ = (id) => document.getElementById(id);
// your name in the lobby, on the results and on the tag above your kart: what you typed, or your driver's name
const myself = () => { const vehicle = ui.canRaceRide()?ui.settings.vehicle:'kart'; return { name: $('online-name').value.trim().slice(0, 12) || DRIVERS.find((d) => d.id === ui.settings.driver)?.name,
  driver: ui.settings.driver, vehicle, mods: ui.modsOn(vehicle) }; };
$('online-name').value = ui.settings.playerName ?? '';
$('online-name').onchange = () => { ui.settings.playerName = $('online-name').value.trim(); ui.saveSettings(); online?.update(myself()); };
const modeBox=$('online-mode');
modeBox.onchange=()=>online?.setMode(modeBox.value);
// a Grand Prix with friends: vote before every race, one of the cups, or the host's own custom one
const cupBox = $('online-cup-choice');
cupBox.onchange = () => { ui.settings.onlineCup = cupBox.value; ui.saveSettings(); online?.setMode('gp', cupBox.value, cupTracks(cupBox.value)); showLobby(); };
const cupTracks = (id) => (id === 'vote' ? [] : cupById(id, ui.settings.customCup).tracks);
const setupCup = (setup) => (setup.tracks?.length ? cupById(setup.cup, setup.tracks) : { ...cupById('custom', setup.played), name: 'Grand Prix' });
function onlineRows() { // the table of a championship with friends, the same for everybody
  const { onlineSetup: setup, onlineResult: result, race } = game, table = freshTable();
  for (const places of setup.history ?? []) addRace(table, places);
  if (result) addRace(table, result.rows.map((r) => r.slot));
  return standings(table).map((r) => { const racer = race.racers.find((x) => x.slot === r.who); return { ...r, entry: racer, name: racer.name, driver: racer.driver.id, you: racer === race.player }; });
}
function onlineStandings() {
  const { onlineSetup: setup, onlineResult: result } = game ?? {};
  if (!result || setup?.mode !== 'gp') return;
  if (result.final) { showPodium(setupCup(setup), onlineRows(), { level: 'With friends', online: true, better: !!game.cupBetter, bonus: game.cupBonus ?? 0 }); return; }
  ui.showStandings({ cup: setupCup(setup), race: setup.index + 1, races: setup.rounds, rows: onlineRows(), next: setup.tracks?.[setup.index + 1] ?? null, wait: online?.isHost ? '' : setup.tracks?.length ? 'Waiting for the host to start the next race.' : 'The next map is up to everybody\'s votes.' }, { online: true, host: online?.isHost });
}
let championship = null; // the Grand Prix that goes on when the vote for its next map is over: { setup, result }
function showBallot() {
  if (!online?.vote) { hideVote(); return; }
  // still driving, or still waiting for others to finish: the vote waits for you
  if (online.going || (game?.online && !lobbyReady())) return;
  if (ui.screen() !== 'vote') ui.show('vote');
  const fresh = $('vote-grid').childElementCount === 0 || !document.activeElement?.closest?.('#vote');
  showVote(online, { draw: ui.trackPicture, cast: (id) => online?.castVote(id), modeName: modeName(online.vote.mode ?? online.mode),
    portrait: (p) => `models/portraits/face-${DRIVERS.some((d) => d.id === p.driver) ? p.driver : 'cat'}.webp?v=20270102-polish` });
  if (fresh) $('vote-grid').firstElementChild?.focus({ preventScroll: true });
}

function showLobby() {
  const inside = !!online?.code && (online.isHost || online.link);
  $('online-start').hidden = inside;
  $('online-lobby').hidden = !inside;
  $('online').classList.toggle('hosting', !!online?.isHost);
  $('online').classList.toggle('inside', inside);
  if (!inside) { $('online-leave').textContent = 'Back'; return; }
  $('online-shown-code').textContent = online.code;
  modeBox.value=online.mode;modeBox.disabled=!!online.vote;
  const cupChoice = online.cup === 'vote' || !online.cup ? 'vote' : online.cup, fixed = online.mode === 'gp' && cupChoice !== 'vote';
  $('online-cup-row').hidden = online.mode !== 'gp'; cupBox.value = cupChoice; cupBox.disabled = !!online.vote;
  $('online-rule').textContent=(online.mode==='drift'?'Humans only · best drift score after 3 laps':`${LAPS} laps · bots fill the empty places`)+(online.shortcuts?' · shortcuts open':' · shortcuts closed');
  $('online-count').textContent=`${online.players.length} / ${RACERS}`;
  $('online-leave').textContent='Leave lobby';
  document.querySelector('#online-lobby [data-do=shortcuts]').disabled=!!online.vote;
  $('online-map').hidden=true;
  $('online-cup').textContent=modeName(online.mode);
  $('online-track-name').textContent=fixed ? (cupChoice === 'custom' ? 'Custom Grand Prix' : cupById(cupChoice).name) : 'Map vote';
  $('online-blurb').textContent=fixed ? (online.cupTracks.length >= 2 ? online.cupTracks.map((id) => TRACKS.find((t) => t.id === id)?.name).join(' · ') : 'Pick your maps first: Race!, Grand Prix, Custom') : online.mode==='gp'?`${GP_ROUNDS} races. Before each one everybody votes for a map.`:'Everybody votes, for any map there is.';
  const outdated=online.players.filter(p=>p.protocol!==PROTOCOL);
  $('online-wait').textContent=outdated.length?'Refresh and rejoin: '+outdated.map(p=>p.name).join(', '):online.players.find((p)=>p.id===online.hostId)?.away?'The host lost connection…':`Waiting for ${online.players.find((p)=>p.id===online.hostId)?.name??'the host'} to start…`;
  $('online-wait').classList.toggle('version-warning',outdated.length>0);
  $('online-start-race').hidden=!!online.vote;
  const startButton=document.querySelector('[data-do=startonline]');startButton.disabled=outdated.length>0||!!online.vote||(fixed&&online.cupTracks.length<2);startButton.textContent=online.mode==='single'?'Start race':'Start '+modeName(online.mode);
  showBallot();
  // everybody in the lobby on their own place on the grid: name, driver, vehicle, their stats, and whether we can go
  const state = (p) => p.protocol !== PROTOCOL ? ['old', 'Has to refresh'] : p.away ? ['away', 'Reconnecting…'] : ['ready', 'Ready'];
  $('online-players').replaceChildren(...online.players.map((p, i) => {
    const driver = DRIVERS.find((d) => d.id === p.driver) ?? DRIVERS[0], vehicle = VEHICLES.find((v) => v.id === p.vehicle) ?? VEHICLES[0];
    const item = document.createElement('li');
    const [mood, words] = state(p), at = document.createElement('b'), sign = document.createElement('small');
    item.className = [mood, p.id === online.id && 'you'].filter(Boolean).join(' ');
    at.className = 'spot'; at.textContent = i + 1; sign.className = 'state'; sign.textContent = words;
    const who = document.createElement('span');
    who.className = 'who';
    who.append(p.name);
    const tag = document.createElement('small');
    tag.textContent = [p.id === online.hostId && 'Host', p.id === online.id && 'You'].filter(Boolean).join(' · ');
    if (tag.textContent) who.append(tag);
    const ride = document.createElement('span');
    ride.className = 'ride';
    ride.textContent = `${driver.name} · ${ui.rideName(vehicle, p.mods)}`;
    const face = Object.assign(new Image(), { src: `models/portraits/face-${driver.id}.webp?v=20270102-polish`, alt: '' });
    item.append(at, face, who, ride, ui.miniStats(driver, fitUpgrades(vehicle, cleanMods(p.mods)), vehicle), sign);
    return item;
  }), ...Array.from({ length: Math.max(0, RACERS - online.players.length) }, (_, i) => {
    const item = document.createElement('li'), at = document.createElement('b');
    item.className = 'open'; at.className = 'spot'; at.textContent = online.players.length + i + 1;
    item.append(at, online.mode === 'drift' ? 'Open' : 'Open · bot');
    return item;
  }));
}
function leaveOnline() {
  online?.close(); noteNet('');
  online = null;championship=null;hideVote();
}
// the same line-up for everybody: the real players at the back, bots in front, at most 8
function onlineLineUp() {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const humans = online.players.map((p) => ({ driver: p.driver, vehicle: p.vehicle, mods: p.mods, owner: p.id, nick: p.name }));
  const taken = new Set(humans.map((h) => h.driver));
  const bots = DRIVERS.filter((d) => !taken.has(d.id)).sort(() => Math.random() - 0.5)
    .slice(0, Math.max(0, RACERS - humans.length)).map((d) => ({ driver: d.id, vehicle: pick(BOT_VEHICLES).id, owner: 'bot' }));
  const painted = new Map();
  return [...bots, ...humans.sort(() => Math.random() - 0.5)].map((e) => {
    const n = painted.get(e.vehicle) ?? 0;
    painted.set(e.vehicle, n + 1);
    return { ...e, paint: n };
  });
}
function entriesFrom(setup) {
  return setup.entries.map(({ driver: d, vehicle: v, mods, paint, owner, nick, slot },i) => {
    const driver = DRIVERS.find((x) => x.id === d) ?? DRIVERS[0], vehicle = VEHICLES.find((x) => x.id === v) ?? VEHICLES[0];
    return { name: owner === 'bot' ? driver.name : nick || driver.name, ride: vehicle.name, stats: combine(driver, fitUpgrades(vehicle, cleanMods(mods))), driver, vehicle, owner, slot:slot??i, human: owner !== 'bot',
      paint: vehicle.paint[paint % vehicle.paint.length], player: owner === online.id || undefined };
  });
}
// stop the finished race behind the menu: no more results popping back up, no more sending, less work for the computer
function endOnlineRace() {
  online?.finished();
  resultsAt = Infinity;
  paused = true;
  if (game) game.online = false;
  sound.follow(null);
}
async function onlineAct(what) {
  $('online-error').textContent = '';
  let mine = null; // the lobby this press opened
  try {
    if (what === 'online' || what === 'lobby') {
      if (what === 'lobby') {
        if (game?.online && (!lobbyReady() || (game.onlineSetup?.mode==='gp' && !game.onlineResult?.final) || (game.onlineSetup?.mode==='drift'&&!game.onlineResult))) return;
        endOnlineRace();
      }
      ui.show('online');
      showLobby();
      showChoice();
      if (what === 'lobby' && !online) startDemo().then(() => { ui.show('online'); showLobby(); });
    } else if (what === 'leave') {
      leaveOnline();
      if (game?.race.player) startDemo(); else ui.show('title');
    } else if (what === 'host' || what === 'join') {
      leaveOnline();
      const code = $('online-code').value;
      if (what === 'join' && code.trim().length !== 4) throw new Error('Type the 4-letter code from your friend');
      $('online-error').textContent = 'Connecting...';
      mine = online = new Lobby(myself(), {
        change: () => {
          // A host can open a new vote while a guest is still reading results.
          if (online?.vote && !online.isHost && online.racing && !online.going && game?.online && lobbyReady()) endOnlineRace();
          showLobby();
        },
        voted: (track) => {
          if (!online?.isHost) return;
          const next = championship && nextCupSetup(championship.setup, championship.result, online.players, track);
          championship = null;
          online.start(next || startSetup(online.mode, track, onlineLineUp(), online.shortcuts));
        },
        start: (setup) => { gp = null; setup={...setup,mode:setup.mode??'single'}; ui.loadingNote(setup.mode === 'gp' ? `${setupCup(setup).name} · Race ${setup.index + 1} of ${setup.rounds}` : '');startRace(setup.track, ui.chosen(), DIFFICULTIES[1], entriesFrom(setup), setup); },
        round: (result) => {
          if(!game?.online || result.roundId!==game.onlineSetup?.roundId || game.onlineResult) return;
          game.onlineResult=result;game.table=null;game.spectatorEnded=true;
          if(ui.screen()==='spectate' || (online?.isHost && game.race.player.finished===null))showResults();
          const you=game.race.player, setup=game.onlineSetup;
          if(you.finished!==null){const rank=result.rows.find(r=>r.slot===you.slot)?.place;if(rank)game.coinsEarned=ui.awardRaceCoins(game.race,'online',rank);}
          if(setup.mode==='gp' && result.final && you.finished!==null){const cup = setupCup(setup), rows = onlineRows(), mine = rows.find((r) => r.you); // the bonus is for the place on the podium, the same table
            game.cupBonus=ui.awardOnlineCup(mine?.place, setup.rounds);
            if (mine) game.cupBetter = ui.submitChampionship({ cup, level: 'online', place: mine.place, points: mine.points, driver: mine.driver });}
          if (ui.screen() === 'standings') onlineStandings();
        },
        go: () => { if (game?.online) { game.waiting = false; ui.message('', 0); } },
        note: (text) => noteNet(text),
        pulse: quietly,
        // the old host is gone and we took over: between two races of a championship, that goes on too
        promoted: () => {
          if (online.vote?.round && game?.onlineSetup?.mode === 'gp' && game.onlineResult && !game.onlineResult.final) championship = { setup: game.onlineSetup, result: game.onlineResult };
          if (game) game.table = null;
          if (ui.screen() === 'standings' && game?.online) onlineStandings();
        },
        ended: () => { if (game?.online) { game.spectatorEnded = true; if (!['podium', 'standings'].includes(ui.screen())) showResults(); // still enjoying the podium
          react(); paused = true; } },
        left: (reason) => { leaveOnline(); startDemo().then(() => { ui.show('online'); showLobby(); $('online-error').textContent = reason; }); },
      });
      if (what === 'host') { online.track = ui.settings.track; online.shortcuts = ui.settings.shortcuts !== false; online.cup = ui.settings.onlineCup ?? 'vote'; online.cupTracks = cupTracks(online.cup); await mine.host(); } else await mine.join(code);
      if (online !== mine) return; // pressed again, or left, before it was there
      $('online-error').textContent = '';
      showLobby();
    } else if (what === 'startonline' && online?.isHost) {
      championship = null;
      if (online.mode === 'gp' && online.cup !== 'vote' && online.cupTracks.length >= 2) { online.start(startSetup('gp', online.cupTracks[0], onlineLineUp(), online.shortcuts, { cup: online.cup, tracks: online.cupTracks })); return; }
      online.beginVote(compatibleTracks(online.mode), online.mode==='gp'?{number:1,of:GP_ROUNDS}:null);
    } else if (what==='onlinenext' && online?.isHost && game?.onlineResult && lobbyReady()) {
      const { onlineSetup: setup, onlineResult: result } = game;
      if (setup.mode !== 'gp' || result.final) return;
      endOnlineRace();
      if (setup.tracks?.length) { online.start(nextCupSetup(setup, result, online.players, setup.tracks[setup.index + 1])); return; }
      championship = { setup, result };
      if (!online.beginVote(compatibleTracks('gp', setup.played), { number: setup.index + 2, of: setup.rounds })) { championship = null; ui.show('online'); showLobby(); $('online-error').textContent = 'Everybody has to refresh the page first.'; }
    }
  } catch (error) {
    if (mine && online !== mine) return; // an attempt that was already given up must not close the next one
    leaveOnline();
    showLobby();
    $('online-error').textContent = `Couldn't connect: ${error.message ?? error}`;
  }
}

// ---------------------------------------------------------------- buttons and keys

// the menus in order, which depend on the mode: a Grand Prix picks a cup, the others a track
const steps = () => ['title', 'mode', 'driver', 'vehicle', ui.settings.mode === 'gp' ? 'cup' : 'track'];
function toggle(setting) {
  if (setting === 'assist') {
    ui.settings.assist = ASSIST_LEVELS[(ASSIST_LEVELS.indexOf(ui.assistLevel()) + 1) % ASSIST_LEVELS.length];
    ui.saveSettings(); ui.refreshToggles();
    game?.race.assist.set(ui.assistLevel()); // straight away, also in the middle of a race
    return;
  }
  if (setting === 'shortcuts') {
    const on = ui.settings.shortcuts === false; // undefined = on
    ui.settings.shortcuts = on;
    ui.saveSettings(); ui.refreshToggles();
    if (online?.isHost && ui.screen() === 'online') online.setShortcuts(on);
    return;
  }
  if (setting === 'nowebgl') { setNoWebgl(!renderer.soft); location.reload(); return; }
  if (setting === 'graphics') {
    ui.settings.graphics = CHOICES[(CHOICES.indexOf(ui.settings.graphics ?? 'auto') + 1) % CHOICES.length];
    ui.saveSettings(); ui.refreshToggles();
    graphics.choose(ui.settings.graphics);
    return;
  }
  if (setting === 'shadowQuality') {
    const order = ['high', 'low', 'off'];
    ui.settings.shadowQuality = order[(order.indexOf(shadowQuality(ui.settings.shadowQuality)) + 1) % order.length];
    const quality = shadowsNow();
    renderer.shadowMap.enabled = quality !== 'off';
    game?.sky.setQuality(quality);
    replayViewer?.sky.setQuality(quality);
    ui.saveSettings(); ui.refreshToggles();
    return;
  }
  if (setting === 'pixelsize') ui.settings.pixelSize = ((ui.settings.pixelSize ?? 2) + 1) % ui.PIXEL_SIZES.length;
  else if (setting === 'fancy') ui.settings.fancy = ui.settings.fancy === false;
  else ui.settings[setting] = !ui.settings[setting];
  ui.saveSettings();
  ui.refreshToggles();
  if (setting === 'pixels' || setting === 'pixelsize') resize();
  else if (setting === 'music') sound.setMusicOn(ui.settings.music);
  else if (setting === 'mph' || setting === 'reducedMotion' || setting === 'fancy') return;
  else sound.setOn(ui.settings.sound);
}

let displayedMode = '';
function refreshControlHints() {
  const { mode } = readInput.controls;
  if (mode !== displayedMode) {
    ui.assistFor(mode); // new players get what suits their controls, until they choose
    game?.race.assist.set(ui.assistLevel());
    $('keyboard-hints').hidden = mode !== 'keyboard';
    $('gamepad-hints').hidden = mode !== 'gamepad';
    $('touch-hints').hidden = mode !== 'touch';
    displayedMode = mode;
    mobile.layout(); mobile.refresh();
  }
  const driving=mode==='touch' && !busy && !ui.screen() && !replayViewer && !paused && !!game?.race.player && game.race.player.finished===null;
  readInput.setTouchEnabled(driving && !mobile.turning);
  readInput.drive.racing=driving && game.race.time>=0;
  if(document.body.classList.contains('touch-driving')!==driving){document.body.classList.toggle('touch-driving',driving);mobile.layout();}
  return driving;
}
function act(what) {
  if (busy) return;
  const at = steps().indexOf(ui.screen());
  sound.play('click', 0.6);
  if (what === 'play') { clearWorldGhost(); ui.show('mode'); setTimeout(() => { if (ui.screen() === 'mode' && !club) showChoice(true); }, 300); } // once the page has slid in
  else if (what === 'clearghost') clearWorldGhost();
  else if (what === 'garage') { ui.show('garage'); showChoice(); }
  else if (what === 'garageback') ui.show('title');
  else if (['buyride','resetmods'].includes(what)) ui.workshopAction(what);
  else if (what === 'career') { ui.refreshCareer(); ui.show('career'); }
  else if (what === 'careerback') ui.show('title');
  else if (what === 'trialboard') { ui.refreshWorldProfile(); ui.refreshTrialBoard(ui.settings.track); ui.show('trialboard'); }
  else if (what === 'worldboard' || what === 'localboard') ui.scopeTrialBoard(what === 'worldboard' ? 'world' : 'local');
  else if (['worldsave','worlddisable','worlddelete'].includes(what)) ui.worldProfileAction(what);
  else if (what === 'boardprev' || what === 'boardnext') ui.stepTrialBoard(what === 'boardnext' ? 1 : -1);
  else if (what === 'exportsave') {
    try {
      if (DEV) { $('save-status').textContent = "Developer mode: this save can't be exported."; return; }
      const url = URL.createObjectURL(new Blob([exportSave()], {type:'application/json'}));
      const a = document.createElement('a'); a.href = url; a.download = 'drift-critters-save.json';
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      $('save-status').textContent = 'Save exported.';
    } catch (e) { $('save-status').textContent = e.message; }
  }
  else if (what === 'importsave') $('save-file').click();
  else if (what === 'boardrace') { clearWorldGhost(); ui.settings.track = ui.selectedBoardTrack(); ui.settings.mode = 'trial'; ui.saveSettings(); ui.show('driver'); showChoice(); }
  else if (what === 'next' && ui.screen() === 'driver' && !ui.takeDriver()) { if (ui.ownedDriver(ui.settings.driver)) welcome(); else sound.play('ting', 0.6); }
  else if (what === 'next') { if(ui.screen()==='vehicle'&&!ui.takeRide()){if(ui.canRaceRide())welcome();return;} if (at === steps().length - 1) startChosen(); else { const next = steps()[at + 1]; if (next === 'cup') ui.offerContinue(goingCup()); ui.show(next); if (next === 'driver' || next === 'vehicle') showChoice(); } }
  else if (what === 'back') ui.show(steps()[at - 1]);
  else if (what === 'restart') { if (game?.online) return; if (gp && game?.race.player?.finished > 0) { cupStandings(); return; } restart(); } // a finished cup race counts: no second go at it
  else if (what === 'nextrace' && gp) nextRace();
  else if (what === 'standings') { if (game?.online) onlineStandings(); else if (gp) cupStandings(); }
  else if (what === 'standingsback') ui.show('results');
  else if (what === 'gpcontinue') continueCup();
  else if (what === 'cups') { gp = null; startDemo().then(() => { ui.settings.mode = 'gp'; ui.offerContinue(null); ui.show('cup'); }); }
  else if (what === 'customback') ui.show('cup');
  else if (what === 'customclear') ui.showCustom([]);
  else if (what === 'customrandom') ui.randomCustom();
  else if (what === 'customdone') { if (ui.keepCustom()) ui.show('cup'); }
  else if (what === 'carryon') {
    const saved = unfinished();
    saveUnfinished(null); $('carry-on').hidden = true;
    if (!saved) return;
    for (const key of ['track', 'mode', 'level', 'driver', 'vehicle']) ui.settings[key] = saved[key];
    resume = saved; startChosen();
  }
  else if (what === 'crashreport') copyReport(document.querySelector('[data-do=crashreport]'));
  else if (what === 'quit') { countRace(); saveUnfinished(null); clearWorldGhost(); gp = null; leaveOnline(); startDemo(); }
  else if (['online', 'host', 'join', 'startonline', 'lobby', 'leave', 'onlinenext'].includes(what)) onlineAct(what);
  else if (what === 'viewleft' || what === 'viewright') club?.rotate((what === 'viewleft' ? -1 : 1) * Math.PI / 3);
  else if (what.startsWith('replay') && replayViewer) {
    const r=replayViewer;
    if(what==='replayexit')leaveReplay();
    else if(what==='replayghost')leaveReplay(true);
    else if(what==='replaypause'){if(r.at>=r.time)seekReplay(0);r.playing=!r.playing;}
    else if(what==='replayrewind')seekReplay(r.at-10);
    else if(what==='replayforward')seekReplay(r.at+10);
    else if(what==='replayspeed')r.speedIndex=(r.speedIndex+1)%replayRates.length;
    else if(what==='replaycamera'){r.cameraIndex=(r.cameraIndex+1)%replayCameras.length;chase.reset();}
    syncReplayControls();
  }
  else if (what === 'spectate') spectate();
  else if (what === 'spectateprev' || what === 'spectatenext') spectate(what === 'spectateprev' ? -1 : 1);
  else if (what === 'spectateresults') showResults();
  else if (what === 'resume') setPaused(false);
  else if (what === 'settings') { settingsFrom = ui.screen(); ui.show('settings'); }
  else if (what === 'done') ui.show(settingsFrom ?? 'title');
  else toggle(what);
}

ui.onReplayAction(openWorldReplay);
$('replay-seek').oninput=e=>seekReplay(+e.target.value);
$('trial-track-select').onchange = e => ui.refreshTrialBoard(e.target.value);
$('save-file').onchange = async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try {
    if (file.size > MAX_SAVE_BYTES) throw Error('Save file is too large.');
    const raw = await file.text(); inspectSave(raw);
    if (!confirm('Import this save? Your best records and highest career progress will be kept. Imported preferences will replace current preferences and the game will reload. Export a backup first if needed.')) return;
    importSave(raw); location.reload();
  } catch (err) { $('save-status').textContent = err.message; }
};
let settingsFrom = null; // the screen Settings was opened from, to go back to
function setPaused(on) {
  paused = on && !game?.online;
  readInput.clearTouch();
  mobile.refresh();
  ui.show(on ? 'pause' : null);
  if (on) sound.follow(null);
}

// The browser of a console can turn A into a click of its own, on top of ours. Whichever comes second is ignored,
// or one press would pick something and leave the screen, or go two screens on.
const ONE_PRESS = 300; // milliseconds
let browserClick = -Infinity, padClick = -Infinity;
addEventListener('click', (e) => {
  if (!e.isTrusted) return;
  if (performance.now() - padClick < ONE_PRESS) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  browserClick = performance.now();
}, true);
const readInput = listen((action) => {
  sound.wake(); // a controller never clicks or presses a key
  if (action === 'accept' && ui.screen() !== null) {
    if (performance.now() - browserClick < ONE_PRESS) return;
    padClick = performance.now();
  }
  if (!$('crash').hidden) { // a controller works on the recovery screen too
    const buttons = [...$('crash').querySelectorAll('button')], at = buttons.indexOf(document.activeElement);
    if (action === 'accept') (buttons[at] ?? buttons[0]).click();
    if (action === 'up' || action === 'down') buttons[(at + (action === 'down' ? 1 : buttons.length - 1) + buttons.length) % buttons.length].focus({ focusVisible: true });
    return;
  }
  if (busy) return;
  const menu = ui.screen();
  if (action === 'pixels') {
    toggle('pixels');
    ui.message(`Pixel look ${ui.settings.pixels ? 'on' : 'off'}`, 1.2);
  } else if (menu === 'replay' && ['back','pause','camera'].includes(action)) { if(action==='back')leaveReplay();else act(action==='camera'?'replaycamera':'replaypause');
  } else if (menu === 'spectate' && ['left','right','back','pause'].includes(action)) {
    if (action === 'left' || action === 'right') spectate(action === 'left' ? -1 : 1);
    else showResults();
  } else if (!menu) {
    const { race } = game;
    if (action === 'pause') setPaused(true);
    if (action === 'camera') {
      const modes = ['chase', 'close', 'bumper'];
      ui.settings.cameraView = modes[(modes.indexOf(ui.settings.cameraView ?? 'chase') + 1) % modes.length];
      ui.saveSettings();
      chase.reset();
      ui.message({ chase: 'Chase camera', close: 'Close chase', bumper: 'Bumper camera' }[ui.settings.cameraView], 1.1);
    }
    if (action === 'reset' && race.time > 0 && race.player.finished === null) race.respawn(race.player);
  } else if (['up', 'down', 'left', 'right'].includes(action)) ui.moveFocus(action);
  else if (action === 'viewleft' || action === 'viewright') act(action);
  else if (action === 'accept') document.activeElement?.click?.();
  else if (action === 'back' || action === 'pause') goBack();
}, () => ui.screen() !== null, $('touch-controls'));
// one step back, for Escape, B on a controller and the back gesture of a phone. False on the title screen: there it may leave the page
function goBack() {
  const menu = ui.screen();
  if (menu === 'title') return false;
  if (menu === null) { if (game?.race.player && !game.online) setPaused(true); }
  else if (menu === 'pause') setPaused(false);
  else if (menu === 'settings') act('done');
  else if (menu === 'garage') act('garageback');
  else if (menu === 'custom') act('customback');
  else if (menu === 'standings' && game?.online) act('standingsback');
  else if (menu === 'career' || menu === 'trialboard') act('careerback');
  else if (menu === 'online' && !online) act('leave');
  else if (menu === 'replay') leaveReplay();
  else if (menu === 'spectate') showResults();
  else if (steps().indexOf(menu) > 0) act('back');
  return true;
}
const mobile = setupMobile({ settings: ui.settings, save: ui.saveSettings, readInput, say: ui.message, race: () => (ui.screen() ? null : game?.race.player && game.race),
  pause: () => { if (game?.race.player && !ui.screen()) setPaused(true); }, back: goBack, relayout: () => resize(), online: () => !!game?.online });
const checkZoom = keepPageSize({ wanted: () => readInput.consoleDevice || (!phone && readInput.controls.mode === 'gamepad'), note: (text) => logCrash('zoom', text) });
checkZoom();
addEventListener('gamepadconnected', () => setTimeout(checkZoom, 500));
mobile.show.most = TUNING.boostCharge.at(-1);
document.addEventListener('visibilitychange', () => {
  if(document.hidden && replayViewer){replayViewer.playing=false;syncReplayControls();}
  if (document.hidden && game?.race.player && !ui.screen()) setPaused(true);
});

// ---------------------------------------------------------------- every frame

let last = performance.now();
let owed = 0;
let kept = 0;
// where you are in a race on your own, every 2 seconds, so a crash of the whole browser doesn't cost you the race either
function keepUnfinished(now) {
  if (now - kept < 2000 || testing || paused) return;
  const { race } = game, you = race.player;
  if (!you || game.online || gp || race.practice || race.time <= 1 || !['single', 'sprint', 'drift'].includes(ui.settings.mode)) return;
  kept = now;
  if (you.finished !== null) { saveUnfinished(null); return; }
  const { score, lapBase, laps, bestChain } = race.driftScore ?? {};
  saveUnfinished({ track: race.track.id, mode: ui.settings.mode, level: ui.settings.level, driver: ui.settings.driver, vehicle: ui.settings.vehicle, time: race.time, progress: you.progress, laps: you.laps, lapStart: you.lapStart,
    gaps: race.racers.filter((r) => r !== you).map((r) => Math.round(r.progress - you.progress)), stats: race.stats, ...(race.driftScore ? { drift: { score, lapBase, laps, bestChain } } : {}) });
}
let runningFor = 0; // seconds since the last race was loaded
// One bad frame is skipped and written down. When every frame fails the recovery screen comes up instead of a frozen or white picture.
let failures = 0;
// screens that cover what moves behind them: hardly worth drawing it on a phone
const COVERED = new Set(['mode', 'track', 'cup', 'custom', 'standings', 'career', 'trialboard', 'settings', 'vote', 'loading', 'pause']);
function drawingKind() {
  const screen = ui.screen();
  if (screen === null || screen === 'replay' || screen === 'spectate') return 'race';
  if (screen === 'settings' && readInput.drive.tilting) return 'menu'; // the tilt meter moves
  return COVERED.has(screen) && !game?.online ? 'still' : 'menu';
}
function safeFrame(now) {
  if (phone && !mobile.pacer.due(now, drawingKind(), mobile.saver())) return;
  try { frame(now); failures = Math.max(0, failures - 0.02); }
  catch (error) {
    logCrash('frame', error);
    if (++failures >= 5 && document.getElementById('crash').hidden) { stuck = true; showCrash('Something went wrong', 'Your coins and records are safe. Try again to carry on.'); }
  }
}
// ---- online the race goes by the clock of the lobby, not by the pictures: everybody is at the same moment, however slow their computer is
let drove = -Infinity, askedFor = '';
function driveOnline(race, input, now) {
  drove = performance.now();
  if (!online) return;
  race.onlinePlayers = online.players;
  owed = online.owed(race, now);
  for (let n = 0; owed >= STEP && n < 30; n++) { race.step(input, STEP); owed = Math.max(0, owed - STEP); }
  online.tick();
  if (!game.waiting) return;
  const late = online.isHost ? online.loading.filter((p) => p.id !== online.id).map((p) => p.name).join(', ') : ''; // the host knows who isn't there yet
  if (late !== askedFor) { askedFor = late; ui.message(late ? `Waiting for ${late}...` : 'Waiting for everybody...', 60); }
}
// In the background a browser draws nothing. The race goes on all the same, or it would stop for everybody we drive for.
const NOTHING = { throttle: 0, brake: 0, steer: 0, drift: false };
function quietly() {
  showNet(online, ui.screen());
  if (!game?.online || busy || paused || performance.now() - drove < 90) return;
  driveOnline(game.race, window.game.forceInput ?? NOTHING, performance.now());
  react();
}
const LINGER = 1.6; // seconds that you still watch somebody who has just finished
const over = (racer) => racer.finished === null || game.race.time > racer.finished + LINGER;
const looking = new THREE.Frustum(), lookingAt = new THREE.Matrix4(), seen = new THREE.Vector3();
function frame(now, draw = true) {
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.1)) || 0; // never backwards: a picture can be a little older than the moment loading was done
  if (!busy && game && !testing) {
    if (runningFor < 6 && (runningFor += dt) >= 6) graphics.running(); // it got going without crashing
    else if (runningFor >= 6 && !paused && !document.hidden && (ui.screen()===null || ui.screen()==='spectate') && !(phone && (ui.screen() || held))) graphics.frame(now - last, busyFor);
  }
  const began = phone ? performance.now() : 0;
  last = now;
  held = mobile.update(now, refreshControlHints(), ui.screen()); // the phone has to be turned first
  const input = window.game.forceInput ?? readInput(now); // also in menus, so a gamepad can use them (tests can force one)
  refreshControlHints();
  if(busy)return;
  if(replayViewer){drawReplay(dt,draw);return;}
  if(!game && titleFailed) { startDemo(); return; }
  if(showTitleShot(dt,draw)) { ui.updateHud(null); lines.draw(0,'#fff',dt); return; }
  if (game) keepUnfinished(now);
  if (ui.screen() === 'podium') {
    ui.updateHud(null);
    lines.draw(0, '#fff', dt);
    if (draw) drawPodium(dt);
    return;
  }
  if (CLUB.has(ui.screen())) { // your driver in your ride, in the clubhouse
    ui.updateHud(null);
    lines.draw(0, '#fff', dt);
    if (draw) drawClub(dt, now / 1000);
    return;
  }
  if (!game) return;
  const { race, track, sky, scene, particles } = game;
  if (!paused && !held) {
    if (game.online) driveOnline(race, input, now);
    else for (owed += dt; owed >= STEP; owed -= STEP) { race.step(input, STEP); record(race); }
    react();
    const subject = game.subject;
    moveGhost(race, dt);
    looking.setFromProjectionMatrix(lookingAt.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); // the last picture
    for (const { car, view, net } of race.racers) {
      // nobody can see it, nor its shadow: the driver's bones can wait
      seen.setFromMatrixPosition(view.root.matrixWorld);
      let away = Infinity;
      for (const plane of looking.planes) away = Math.min(away, plane.distanceToPoint(seen));
      view.unseen = away < -12 && view !== subject.view;
      view.poseEvery = track.lean && view !== subject.view ? (view.root.position.distanceToSquared(camera.position) > 900 ? 5 : 2) : 0;
      if (net) net.near = !view.unseen && view.root.position.distanceToSquared(camera.position) < 3600; // springs further away than this can't be seen
      view.update(car, Math.min(1, owed / STEP), dt);
      view.root.updateMatrixWorld();
    }
    const ghost = game.ghost;
    if (ghost?.boostBegan && ghost.view.root.visible) particles.boostBurst(ghost.car,ghost.view,ghost.car.boostExtra);
    particles.emitFrom(ghost?.view.root.visible ? [...race.racers,ghost] : race.racers, game.dust, dt);
    particles.update(dt);
    game.skids.emitFrom(race.racers);
    game.skids.update(dt);
    // what moves by itself is shown at exactly this moment too, not at the last physics step: smooth on 120 and 144 Hz screens
    const shown = race.time - STEP + owed;
    track.advanceHazards(Math.max(0, shown), 0);
    track.update(shown, dt, race.cars);
    if (chase.healed !== healed) { healed = chase.healed; logCrash('camera', `started afresh, ${healed}`); }
    chase.update(subject.car, subject.view.root.position, track, dt, !race.player || (race.player.finished !== null && ui.screen() !== "spectate"), { lookBack: !ui.screen() && input.lookBack, reducedMotion: ui.settings.reducedMotion, view: ui.settings.cameraView, cinematic: ui.screen() === "title" && !race.player });
    sky.update(camera, subject.view, race.time);
    track.weather?.(camera, sky, race.time, dt);
    if (track.thunder) { if (race.player) sound.play('thunder', track.thunder); track.thunder = 0; }
    if (track.call) { if (race.player && !race.player.finished) sound.play(track.call, 0.32); track.call = null; }
    if (ui.screen() === "spectate") sound.follow(subject.car, 0.55);
    else if (race.player) sound.follow(race.player.car, race.player.autopilot ? 0.6 : race.time < 0 ? input.throttle * 0.8 : input.throttle);
    else sound.follow(null);
  }
  ui.updateHud(race);
  const you = race.player?.car;
  if (you && mobile.on && !ui.screen()) mobile.show(you, race.time);
  const rush = you && !ui.screen() ? Math.max(Math.max(0, you.speed / you.topSpeed - 0.75) * 2.2, you.boostLeft > 0 ? 1 : 0, Math.min(1, you.draft / 1.5) * 0.7) : 0;
  lines.draw(paused || ui.settings.reducedMotion ? 0 : Math.min(1, rush), you?.boostLeft > 0 ? '#fff3c4' : '#ffffff', dt);
  if (!draw) return;
  sky.contacts.update(track,race.racers,camera,sky.quality);
  track.lean?.update(camera);
  paintPicture(scene, camera, { time: race.time, haze: track.look.haze ?? 0 });
  if (phone) busyFor = performance.now() - began;
}
let held = false, busyFor = 0, healed;

// for tweaking in the browser console, for example game.TUNING.driftGrip = 3
for (const b of document.querySelectorAll('[data-do=nowebgl]')) ui.setTo(b, 'No WebGL mode', renderer.soft ? 'on' : 'off');
window.game = { mobile, readInput, graphics, TUNING, CAMERA, BOTS, renderer, camera, sound, settings: ui.settings, nameTag, lobby: () => online };
// ?test stops the clock so automatic tests can step the game frame by frame: game.advance(seconds, drawLast)
let fakeNow = 0;
window.game.frameAt = (now) => frame(now, false); // one picture at a time of your choosing
window.game.drawAt = () => { if(titleActive && titleShot){titleShot.render(renderer,0,ui.settings.reducedMotion,graphics.level==='high',true);return;} const t = game.track; game.sky.contacts.update(t, game.race.racers, camera, game.sky.quality); t.lean?.update(camera); paintPicture(game.scene, camera, { time: game.race.time, haze: t.look.haze ?? 0 }); }; // draw what is there now, to measure it
window.game.advance = (seconds, drawLast = true) => {
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) { fakeNow += 1000 / 60; frame(fakeNow, drawLast && i === frames - 1); }
};

// ?quick=autumn&driver=frog&vehicle=truck&level=hard skips the menus
const wish = new URLSearchParams(location.search);
for (const key of ['driver', 'vehicle', 'level', 'mode']) if (wish.has(key)) ui.settings[key] = wish.get(key);
if (wish.has('quick')) { ui.settings.track = wish.get('quick'); ui.settings.mode = wish.get('mode') ?? 'single'; }
ui.buildMenus(act, () => { showChoice(); if (online) { online.update(myself()); showLobby(); } });
// volume sliders: saved with the other settings, 0..100
for (const [id, key] of [['volume', 'volume'], ['music-volume', 'musicVolume']]) {
  const slider = document.getElementById(id);
  slider.value = ui.settings[key] ?? 80;
  slider.oninput = () => {
    ui.settings[key] = +slider.value;
    ui.saveSettings();
    sound.setOn(ui.settings.sound, (ui.settings.volume ?? 80) / 100);
    sound.setMusicOn(ui.settings.music !== false, (ui.settings.musicVolume ?? 80) / 100);
  };
  slider.onchange = () => sound.play('click', 0.6);
}
sound.setOn(ui.settings.sound, (ui.settings.volume ?? 80) / 100);
sound.setMusicOn(ui.settings.music !== false, (ui.settings.musicVolume ?? 80) / 100);
resize();
refreshControlHints();
if (!wish.has('test')) renderer.setAnimationLoop(safeFrame);
else { last = fakeNow = performance.now(); }
// B on a console controller also means "back" to the browser, which threw people out of the game
if (isConsole(navigator.userAgent)) {
  history.pushState({ game: true }, '');
  addEventListener('popstate', () => history.pushState({ game: true }, ''));
}
{ const saved = !testing && unfinished(); if (saved) { $('carry-on').hidden = false; $('carry-on').textContent = `Carry on: ${TRACKS.find((t) => t.id === saved.track)?.name ?? 'your race'}, lap ${saved.laps.length + 1}`; } }
if (wish.has('quick')) startChosen();
else startDemo();

