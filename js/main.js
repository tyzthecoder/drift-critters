import * as THREE from 'three';
import { Sound } from './audio.js';
import { BOTS } from './bots.js';
import { CarView, TUNING } from './car.js';
import { CAMERA, ChaseCamera } from './camera.js';
import { Haze, Particles, SkidMarks, SpeedLines } from './effects.js';
import { listen } from './input.js';
import { loadModel } from './models.js';
import { LAPS, Race } from './race.js';
import { combine, DIFFICULTIES, DRIVERS, TEAMS, VEHICLES } from './roster.js';
import { Sky } from './sky.js';
import { loadTrack } from './track.js';
import * as ui from './ui.js';

const STEP = 1 / 60;
const RACERS = 8; // four teams of two

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // soft edges, see SHADOWS in sky.js
const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 400);
const chase = new ChaseCamera(camera);
const sound = new Sound(ui.settings.sound);
sound.musicVolume = ui.settings.music === false ? 0 : 1;

const lines = new SpeedLines(document.getElementById('lines'));
const haze = new Haze();
// pixel look: draw a fixed number of pixel rows whatever the window size, then stretch it without smoothing
const resize = () => {
  const rows = ui.PIXEL_SIZES[ui.settings.pixelSize ?? 1].lines;
  const scale = ui.settings.pixels ? Math.min(1, rows / innerHeight) : Math.min(devicePixelRatio, 2);
  canvas.classList.toggle('pixels', ui.settings.pixels);
  renderer.setSize(Math.round(innerWidth * scale), Math.round(innerHeight * scale), false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);

// ---------------------------------------------------------------- a race on a track

let game = null; // what is being driven and drawn right now: { race, track, scene, sky, particles }
let paused = false;
let newRecord = false;
let resultsAt = Infinity;
let busy = false;

// Everybody races with their teammate: four teams of two, teammates side by side on the grid, the player at the back.
// The bots are every other driver, each in a random vehicle.
function lineUp(player) {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const teams = [...TEAMS].sort(() => Math.random() - 0.5);
  if (player) teams.push(...teams.splice(teams.findIndex((t) => t.id === player.driver.team), 1)); // your team starts last
  const painted = new Map(player ? [[player.vehicle, 1]] : []);
  const entries = [];
  for (const team of teams) {
    const pair = DRIVERS.filter((d) => d.team === team.id).sort((a) => (player && a === player.driver ? 1 : -1));
    for (const driver of pair) {
      const you = player && driver === player.driver;
      const vehicle = you ? player.vehicle : pick(VEHICLES);
      const n = you ? 0 : painted.get(vehicle) ?? 0;
      if (!you) painted.set(vehicle, n + 1);
      entries.push({ name: driver.name, ride: vehicle.name, stats: combine(driver, vehicle), player: you || undefined, driver, vehicle, team,
        paint: vehicle.paint[n % vehicle.paint.length] });
    }
  }
  return entries.slice(-RACERS);
}

async function makeView({ driver, vehicle, paint }) {
  return new CarView(...await Promise.all([loadModel(`vehicles/${vehicle.id}`, paint), loadModel(`drivers/${driver.id}`)]));
}

// player = null: only bots, as a moving picture behind the title
async function startRace(trackId, player, level) {
  if (busy) return;
  busy = true;
  ui.show('loading');
  sound.follow(null);
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); // let "Loading" appear first
  const entries = lineUp(player);
  const [track, ...views] = await Promise.all([loadTrack(trackId), ...entries.map(makeView)]);
  if (game) {
    if (game.track !== track) game.track.dispose();
    game.sky.dispose();
    game.particles.mesh.dispose();
    game.skids.mesh.dispose();
  }
  const race = new Race(track, entries, level);
  const scene = new THREE.Scene(), particles = new Particles(), skids = new SkidMarks(), sky = new Sky(track.look, track.lamps);
  race.racers.forEach((racer, i) => { racer.view = views[i]; });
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
  game = { race, track, scene, sky, particles, skids, dust, subject: race.player ?? race.racers[2], tier: 0 };
  Object.assign(window.game, game);
  sound.setSong(track.look.music ?? {});
  sound.setMood(1);
  ui.prepareHud(track);
  paused = newRecord = false;
  resultsAt = Infinity;
  owed = 0;
  chase.reset();
  busy = false;
  ui.show(player ? null : 'title');
}
const startChosen = () => startRace(ui.settings.track, ui.chosen(), ui.chosen().level);
const startDemo = () => startRace('lakeside', null, DIFFICULTIES[1]);

function react() {
  const { race, particles, subject } = game, you = race.player;
  for (const racer of race.racers) {
    const mine = racer === subject, loud = racer === you;
    for (const event of racer.car.events.splice(0)) {
      const { type, power } = event;
      const { position } = racer.car;
      if (type === 'land') {
        racer.view.land(power);
        if (power > 5) particles.land(position);
        if (mine) chase.shake(power * 0.02);
        if (loud && power > 4) sound.play('land', Math.min(0.9, power * 0.07), 0.9 + Math.random() * 0.2);
      } else if (type === 'hit' || type === 'bump') {
        if (power > 5) particles.hit(position);
        if (mine) chase.shake(power * 0.03);
        if (loud) sound.play(type === 'bump' ? 'thud' : 'wall', Math.min(1, 0.25 + power * 0.06), type === 'bump' ? 1.25 : 0.9 + Math.random() * 0.2);
      } else if (type === 'smash') {
        particles.smash(event);
        if (mine) chase.shake(0.06);
        if (loud) sound.play('smash', 0.7, 0.85 + Math.random() * 0.3);
      } else if (type === 'hop') {
        racer.view.hop();
        if (loud) sound.play('hop', 0.35);
      } else if (type === 'boost') {
        racer.view.kick(power);
        if (power >= 9) racer.view.cheer();
        if (mine) { chase.shake(0.06 + power * 0.008); chase.punch(power); }
        if (loud) sound.play('boost', 0.9, 0.85 + power * 0.03);
        if (loud && power >= 9) sound.play('whoosh', 0.5, 0.8 + power * 0.02);
      } else if (type === 'trick') {
        racer.view.trick();
        if (loud) { sound.play('trick', 0.7); sound.play('whoosh', 0.4, 1.5); }
      } else if (type === 'trickland') {
        racer.view.cheer();
        if (loud) { ui.message('Trick!', 0.8); sound.play('ting', 0.6, 1.5); }
      } else if (type === 'spin') {
        racer.view.flinch();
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
      sound.play('beep');
    } else if (event.type === 'go') {
      ui.message('GO!', 1, true);
      sound.play('go');
    } else if (event.type === 'rocket' && mine) {
      ui.message('Rocket start!', 1.2, true);
    } else if (event.type === 'botched' && mine) {
      ui.message('Too early!', 1.2);
    } else if (event.type === 'fall' && mine) {
      ui.message('Whoops!', 1.2);
      sound.play('whoosh', 0.6, 0.7);
    } else if (event.type === 'respawn' && mine) {
      chase.reset();
    } else if ((event.type === 'lap' || event.type === 'finish') && mine) {
      const record = ui.submitLap(race.track.id, event.time);
      newRecord ||= record;
      if (event.type === 'lap') {
        sound.play('lap');
        ui.message(you.laps.length === LAPS - 1 ? 'Final lap!' : `Lap ${you.laps.length + 1}`, 1.6);
      } else {
        sound.play('finish');
        ui.message('Finish!', 2.5, true);
        particles.confetti(you.car.position);
        resultsAt = race.time + 2.6;
        ui.refreshRecords();
      }
    }
  }
  if (!you) return;
  if (you.car.tier > game.tier) sound.play('ting', 0.55, [1, 1, 1.26, 1.5][you.car.tier]); // a rising ting per tier
  game.tier = you.car.tier;
  if (you.wrongFor > 1 && you.finished === null) ui.message('Wrong way!', 0.3);
  else if (you.lostFor > 0.6) ui.message('Back to the road!', 0.3);
  if (race.time > resultsAt && !['results', 'loading'].includes(ui.screen())) ui.show('results');
  if (ui.screen() === 'results') { // the others may still be crossing the line
    const table = race.order.map((r) => r.name + r.ride + r.finished).join();
    if (table !== game.table) ui.fillResults(race, newRecord);
    game.table = table;
  }
}

// ---------------------------------------------------------------- the spinning preview while choosing

const studio = { scene: new THREE.Scene(), spot: new THREE.Group(), camera: new THREE.PerspectiveCamera(32, 1, 0.1, 50), wanted: '' };
{
  const { scene, spot } = studio;
  scene.background = new THREE.Color('#a9cdd0');
  scene.add(new THREE.AmbientLight(new THREE.Color().setRGB(0.62, 0.74, 0.82), 2.3));
  const sun = new THREE.DirectionalLight('#fff3df', 2.2);
  sun.position.set(4, 7, 5);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 3;
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 0.3, 14), new THREE.MeshLambertMaterial({ color: '#e8bd66', flatShading: true }));
  plate.position.y = -0.15;
  plate.receiveShadow = true;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8fbcc0' }));
  floor.position.y = -0.3;
  floor.receiveShadow = true;
  scene.add(sun, plate, floor, spot);
}

async function showChoice() {
  const { driver, vehicle } = ui.chosen();
  const wanted = studio.wanted = driver.id + vehicle.id;
  const view = await makeView({ driver, vehicle });
  if (studio.wanted !== wanted) return; // somebody already picked something else
  studio.spot.clear();
  studio.spot.add(view.root);
  studio.view = view;
  view.hop();
}
const PARKED = { speed: 0, steer: 0, drifting: 0, slip: 0, forwardSpeed: 0, previousPosition: new THREE.Vector3(), position: new THREE.Vector3(), previousQuaternion: new THREE.Quaternion(), quaternion: new THREE.Quaternion() };

// Where the preview sits: the space right of the menu, kart on a turntable, seen at 3/4 from slightly above.
const STUDIO = {
  distance: 8.6,   // metres from the middle of the turntable
  height: 3.6,     // camera height: higher = looking down more
  lookAt: 0.6,     // height of the point it aims at
  fov: 24,         // vertical view angle when there is plenty of room
  fit: 4.8,        // metres across that must always be visible, so narrow spaces zoom out instead of cutting off
  spin: 0.7,       // turntable speed, radians per second
};
const studioSize = new THREE.Vector2();

function drawStudio(dt, time) {
  const { scene, spot, camera: eye, view } = studio;
  spot.rotation.y = 0.5 + time * STUDIO.spin;
  view?.update(PARKED, 1, dt);
  // draw only into the part of the canvas that the menu doesn't cover, with that part's own shape, so nothing stretches
  renderer.getSize(studioSize);
  const { x: w, y: h } = studioSize;
  const menu = document.querySelector('.screen:not([hidden])')?.getBoundingClientRect().width ?? 0;
  const left = Math.round(w * Math.min(0.6, menu / innerWidth)), free = Math.max(1, w - left);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
  renderer.setClearColor(scene.background);
  renderer.clear();
  renderer.setViewport(left, 0, free, h);
  renderer.setScissor(left, 0, free, h);
  renderer.setScissorTest(true);
  eye.aspect = free / h;
  const needed = 2 * THREE.MathUtils.radToDeg(Math.atan(STUDIO.fit / 2 / STUDIO.distance / eye.aspect));
  eye.fov = Math.max(STUDIO.fov, needed);
  eye.clearViewOffset();
  eye.position.set(0, STUDIO.height, STUDIO.distance);
  eye.lookAt(0, STUDIO.lookAt, 0);
  eye.updateProjectionMatrix();
  renderer.render(scene, eye);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
}

// ---------------------------------------------------------------- buttons and keys

const STEPS = ['title', 'driver', 'vehicle', 'track'];
function toggle(setting) {
  if (setting === 'pixelsize') ui.settings.pixelSize = ((ui.settings.pixelSize ?? 1) + 1) % ui.PIXEL_SIZES.length;
  else ui.settings[setting] = !ui.settings[setting];
  ui.saveSettings();
  ui.refreshToggles();
  if (setting === 'pixels' || setting === 'pixelsize') resize();
  else if (setting === 'music') sound.setMusicOn(ui.settings.music);
  else sound.setOn(ui.settings.sound);
}

function act(what) {
  if (busy) return;
  const at = STEPS.indexOf(ui.screen());
  sound.play('click', 0.6);
  if (what === 'play') ui.show('driver');
  else if (what === 'next') { if (at === 3) startChosen(); else ui.show(STEPS[at + 1]); }
  else if (what === 'back') ui.show(STEPS[at - 1]);
  else if (what === 'restart') startChosen();
  else if (what === 'quit') startDemo();
  else if (what === 'resume') setPaused(false);
  else toggle(what);
}

function setPaused(on) {
  paused = on;
  ui.show(on ? 'pause' : null);
  if (on) sound.follow(null);
}

const readInput = listen((action) => {
  if (busy) return;
  const menu = ui.screen();
  if (action === 'pixels') {
    toggle('pixels');
    ui.message(`Pixel look ${ui.settings.pixels ? 'on' : 'off'}`, 1.2);
  } else if (!menu) {
    const { race } = game;
    if (action === 'pause') setPaused(true);
    if (action === 'reset' && race.time > 0 && race.player.finished === null) race.respawn(race.player);
  } else if (['up', 'down', 'left', 'right'].includes(action)) ui.moveFocus(action);
  else if (action === 'accept') document.activeElement?.click?.();
  else if (action === 'back' || action === 'pause') {
    if (menu === 'pause') setPaused(false);
    else if (STEPS.indexOf(menu) > 0) act('back');
  }
}, () => ui.screen() !== null);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game?.race.player && !ui.screen()) setPaused(true);
});

// ---------------------------------------------------------------- every frame

let last = performance.now();
let owed = 0;
function frame(now, draw = true) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const input = window.game.forceInput ?? readInput(); // also in menus, so a gamepad can use them (tests can force one)
  if (busy || !game) return;
  if (['driver', 'vehicle'].includes(ui.screen())) {
    ui.updateHud(null);
    lines.draw(0, '#fff', dt);
    if (draw) drawStudio(dt, now / 1000);
    return;
  }
  const { race, track, sky, scene, particles, subject } = game;
  if (!paused) {
    for (owed += dt; owed >= STEP; owed -= STEP) race.step(input, STEP);
    react();
    for (const { car, view } of race.racers) {
      view.update(car, owed / STEP, dt);
      view.root.updateMatrixWorld();
    }
    particles.emitFrom(race.racers, game.dust, dt);
    particles.update(dt);
    game.skids.emitFrom(race.racers);
    game.skids.update(dt);
    track.update(race.time, dt, race.cars);
    chase.update(subject.car, subject.view.root.position, track, dt, !race.player || race.player.finished !== null);
    sky.update(camera, subject.view, race.time);
    track.weather?.(camera, sky, race.time, dt);
    if (track.thunder) { if (race.player) sound.play('thunder', track.thunder); track.thunder = 0; }
    if (race.player) sound.follow(race.player.car, race.player.autopilot ? 0.6 : race.time < 0 ? input.throttle * 0.8 : input.throttle);
    else sound.follow(null);
  }
  ui.updateHud(race);
  const you = race.player?.car;
  const rush = you && !ui.screen() ? Math.max(Math.max(0, you.speed / you.topSpeed - 0.75) * 2.2, you.boostLeft > 0 ? 1 : 0, Math.min(1, you.draft / 1.5) * 0.7) : 0;
  lines.draw(paused ? 0 : Math.min(1, rush), you?.boostLeft > 0 ? '#fff3c4' : '#ffffff', dt);
  if (!draw) return;
  if (track.look.haze) haze.render(renderer, scene, camera, race.time, track.look.haze);
  else renderer.render(scene, camera);
}

// for tweaking in the browser console, for example game.TUNING.driftGrip = 3
window.game = { TUNING, CAMERA, BOTS, renderer, camera, sound, settings: ui.settings };
// ?test stops the clock so automatic tests can step the game frame by frame: game.advance(seconds, drawLast)
let fakeNow = 0;
window.game.advance = (seconds, drawLast = true) => {
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) { fakeNow += 1000 / 60; frame(fakeNow, drawLast && i === frames - 1); }
};

// ?quick=autumn&driver=frog&vehicle=truck&level=hard skips the menus
const wish = new URLSearchParams(location.search);
for (const key of ['driver', 'vehicle', 'level']) if (wish.has(key)) ui.settings[key] = wish.get(key);
if (wish.has('quick')) ui.settings.track = wish.get('quick');
ui.buildMenus(act, showChoice);
resize();
if (!wish.has('test')) renderer.setAnimationLoop(frame);
else { last = fakeNow = performance.now(); }
if (wish.has('quick')) startChosen();
else startDemo();
