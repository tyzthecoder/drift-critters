// The Dark Fantasy update: Moonlight Tavern in place of Gloomy Graveyard, and Merlor the wizard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TRACKS, CUPS, RETIRED, nowCalled } from '../js/tracks.js';
import { Track } from '../js/track.js';
import { cleanTracks, packCup, unpackCup, freshTable, addRace, standings } from '../js/championship.js';
import { DRIVERS, VEHICLES, DIFFICULTIES, combine } from '../js/roster.js';
import { exportSave, importSave } from '../js/save-file.js';
import { TRICKS, TRICK_LIST, signatureOf } from '../js/car.js';
import { DriverPose } from '../js/driver-pose.js';
import { makeMusic } from '../js/music.js';
import { PLACE } from '../js/ambience.js';
globalThis.self ??= globalThis;
const pen = new Proxy({}, { get: (_, k) => (/Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}) });
globalThis.document ??= { createElement() { return { getContext() { return pen; } }; } };

const plan = TRACKS.find((t) => t.id === 'moonlight'), merlor = DRIVERS.find((d) => d.id === 'merlor');
const store = (data) => { const map = new Map(Object.entries(data).map(([k, v]) => ['drift-critters-' + k, JSON.stringify(v)])); return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) }; };
const get = (s, k) => JSON.parse(s.getItem('drift-critters-' + k));

test('Moonlight Tavern takes the graveyard\'s place in the Four Seasons cup, with a picture of its own', () => {
  assert.deepEqual(CUPS.find((c) => c.id === 'seasons').tracks, ['lakeside', 'autumn', 'moonlight', 'sakura']);
  assert.ok(!TRACKS.some((t) => t.id === 'graveyard') && plan.cup === 'seasons' && plan.name === 'Moonlight Tavern');
  assert.ok(existsSync(new URL('../models/maps/moonlight.webp', import.meta.url)));
  assert.equal(new Set(TRACKS.map((t) => t.id)).size, 20);
});
test('graveyard records stay graveyard records, and choices move on to the new map', () => {
  assert.deepEqual([nowCalled('graveyard'), nowCalled('city'), nowCalled('toString')], ['moonlight', 'city', 'toString']);
  assert.deepEqual(cleanTracks(['graveyard', 'city', 'moonlight']), ['moonlight', 'city']);
  assert.ok(Object.values(RETIRED).every((id) => TRACKS.some((t) => t.id === id)));
  // an old save file comes in whole: nothing is refused, and no graveyard time turns into a time on the new road
  const row = { time: 120, lap: 38, driver: 'cat', vehicle: 'kart', rescues: 0 };
  const old = store({ settings: { track: 'graveyard', customCup: ['graveyard', 'city'] }, 'best-laps-v2': { graveyard: 31, city: 40 }, 'career-v1': { finishes: 4, tracks: { graveyard: { finishes: 4, wins: 2, medal: 3 } } }, 'trial-board-v5': { graveyard: [row] } });
  const now = store({ 'best-laps-v2': { city: 45 } });
  importSave(exportSave(old), now);
  assert.deepEqual(get(now, 'best-laps-v2'), { graveyard: 31, city: 40 });
  assert.deepEqual([get(now, 'settings').track, get(now, 'settings').customCup], ['moonlight', ['moonlight', 'city']]);
  assert.equal(get(now, 'career-v1').tracks.graveyard.wins, 2);
  assert.equal(get(now, 'trial-board-v5').graveyard.length, 1);
  assert.equal(get(now, 'trial-board-v5').moonlight, undefined);
  // half a cup from before the update is carried on, with the same points
  const entries = DRIVERS.slice(0, 8).map((driver, i) => ({ driver, vehicle: VEHICLES[i % 3], paint: {}, player: i === 7 || undefined, name: driver.name, ride: 'x', stats: combine(driver, VEHICLES[i % 3]) }));
  const table = addRace(freshTable(), entries.map((e) => e.driver.id)), text = packCup({ cup: CUPS[0], index: 1, level: DIFFICULTIES[1], entries, table }).replace('moonlight', 'graveyard');
  assert.ok(text.includes('graveyard'));
  const back = unpackCup(text, { drivers: DRIVERS, vehicles: VEHICLES, levels: DIFFICULTIES });
  assert.deepEqual([back.cup.tracks[2], standings(back.table)], ['moonlight', standings(table)]);
});
test('the circuit crosses itself with room to spare, and every road is wide enough for eight', () => {
  const track = new Track(plan), { main } = track;
  assert.ok(main.length > 1150 && main.length < 1400 && main.half * 2 >= 14.5, `${main.length}`);
  assert.equal(track.cuts.length, 2);
  assert.ok(plan.ramps.length >= 2);
  let crossings = 0;
  for (let i = 0; i < main.samples.length; i += 2) for (let j = i + 30; j < main.samples.length; j += 2) {
    const a = main.samples[i], b = main.samples[j], away = Math.min(j - i, main.samples.length - j + i) * main.step;
    if (away < 40 || Math.hypot(a.x - b.x, a.z - b.z) > 5) continue;
    crossings++; assert.ok(Math.abs(a.y - b.y) > 5, `${i} ${j}: only ${Math.abs(a.y - b.y)} m`);
  }
  assert.ok(crossings > 2, 'bridges');
  // on the road there is always something under the wheels, at the height it should be
  for (let s = 0; s < main.length; s += 6) for (const d of [-5, 0, 5]) { const p = main.point(s, d), hit = track.raycastDown(p.x, p.y + 1.2, p.z, 3); assert.ok(hit && Math.abs(hit.y - p.y) < 1, `${s} ${d} ${hit?.y} ${p.y}`); }
  const kinds = new Set(); for (let s = 0; s < main.length; s += 10) kinds.add(track.place.under(main.point(s)));
  assert.deepEqual([...kinds].sort(), ['cobble', 'stone', 'wood']);
  for (const [name, spots] of Object.entries(track.place.sounds)) assert.ok(spots.length && spots.every((p) => Number.isFinite(p.x + p.z)), name);
  for (let t = 0; t < 12; t += 0.5) track.update(t, 1 / 60, []);
  track.dispose();
});
test('the tune and the sounds of the night are finite, loud enough and loop without a click', () => {
  const { samples, right, rate } = makeMusic(plan.look.music);
  assert.ok(samples.length / rate > 35 && samples.length === right.length);
  let peak = 0; for (const side of [samples, right]) for (const v of side) { assert.ok(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); }
  assert.ok(peak <= 0.681 && peak > 0.6);
  assert.ok(Math.abs(samples[0] - samples.at(-1)) < 0.2);
  for (const [name, build] of Object.entries(PLACE)) { const s = build(); assert.ok(s.length > 5000 && s.every(Number.isFinite) && Math.max(...s.slice(0, 40000)) > 0.02, name); }
});
test('Merlor corners and drifts better than most, and only Starsky does it better still', () => {
  const starsky = DRIVERS.find((d) => d.id === 'starsky'), sum = (d) => Object.values(d.stats).reduce((a, b) => a + b, 0);
  for (const key of ['grip', 'drift']) for (const d of DRIVERS) if (d !== starsky) assert.ok(d.stats[key] < starsky.stats[key], `${d.name} ${key}`);
  assert.ok(starsky.stats.topSpeed <= 1 && starsky.stats.acceleration <= 1, 'the ride brings the speed');
  for (const d of DRIVERS) if (!d.price) assert.ok(merlor.stats.drift > d.stats.drift && merlor.stats.grip > d.stats.grip, d.name);
  assert.ok(sum(merlor) < sum(starsky));
  assert.equal(signatureOf('merlor'), 'arcane');
  assert.equal(TRICK_LIST.at(-1), 'arcane'); // recordings and friends online know tricks by number
  assert.equal(TRICKS.arcane.name, 'Arcane Ascension');
});
test('Merlor\'s beard, hat, sleeves and staff move, never explode, and stay clear of the road', async () => {
  console.error = () => {};
  const b = readFileSync(new URL('../models/drivers/merlor.glb', import.meta.url)), { scene } = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  const meshes = []; scene.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  assert.deepEqual(meshes.map((m) => m.name).sort(), ['body', 'glow']);
  const wheel = new THREE.Group(); wheel.position.set(0, 0.59, 0.26);
  const pose = new DriverPose(scene, wheel, new THREE.Vector3(0, 0.29, -0.16));
  for (const name of ['beard_1', 'beard_2', 'flow_1', 'flow_2', 'flow_3', 'hat_1', 'hat_2', 'mane_1', 'mane_2', 'cape', 'sleeve_L', 'sleeve_R', 'lids', 'staff']) assert.ok(pose.bones[name], name);
  pose.update({}); const still = pose.bones.flow_3.position.y, dull = pose.shine.material.color.r;
  let blinked = false;
  for (let i = 0; i < 900; i++) { // a wild ride: fast, thrown about, up and down
    const t = i / 60; pose.update({ pace: 1, time: t, roll: Math.sin(t * 7) * 0.9, pitch: Math.cos(t * 5) * 0.4, slide: Math.sin(t * 3) * 0.17, fall: Math.sin(t * 2) * 12, magic: t > 14 ? 1 : 0 }, 1 / 60);
    for (const bone of Object.values(pose.bones)) assert.ok(Number.isFinite(bone.position.length() + bone.quaternion.x) && bone.position.length() < 2, bone.name);
    const lid = pose.bones.lids.position.distanceTo(pose.bones.head.position); blinked ||= Math.abs(lid - pose.bones.lids.userData.rest.distanceTo(pose.bones.head.userData.rest)) > 0.012;
    assert.ok(pose.bones.beard_1.quaternion.length() > 0.99);
  }
  assert.ok(blinked, 'he blinks');
  assert.ok(pose.shine.material.color.r > dull + 1, 'the crystal burns during his trick');
  pose.sway.vx = pose.sway.vz = pose.sway.x = pose.sway.z = 0;
  for (let i = 0; i < 120; i++) pose.update({ pace: 1, time: 0 }, 1 / 60);
  assert.ok(pose.bones.flow_3.position.y > still + 0.03, 'his beard flies at speed');
  pose.dispose();
});
