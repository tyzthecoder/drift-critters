import test from 'node:test';
import assert from 'node:assert/strict';
import { scanRoad } from './tools/road-scan.mjs';
import { TRACKS } from '../js/tracks.js';

// Things that lie on the road on purpose: the turning sand of the pits, the vents of the abyss
const MEANT = { dunes: 220, abyss: 80 };
for (const { id } of TRACKS) test(`${id}: every bit of road is drawn once, where the wheels feel it`, () => {
  const { buried, hole, step, fight, looked } = scanRoad(id);
  assert.ok(looked > 30000); assert.ok(step <= 2, `${step} steps under the wheels`); assert.ok(hole <= 6, `${hole} holes`); // a few looks fall exactly on a seam
  assert.ok(buried <= (MEANT[id] ?? 20), `${buried} places where something covers the road`); assert.ok(fight <= 50, `${fight} places that flicker`);
});
