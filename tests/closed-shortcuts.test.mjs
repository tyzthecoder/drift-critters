import test from 'node:test';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { TRACKS } from '../js/tracks.js';
import { Race } from '../js/race.js';
import { DIFFICULTIES, DRIVERS, VEHICLES, combine } from '../js/roster.js';
import { startSetup } from '../js/online-modes.js';

const pen = new Proxy({}, { get: (_, k) => (/Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}) });
globalThis.document ??= { createElement() { return { getContext() { return pen; } }; } };

test('with shortcuts off every shortcut on every map has a wall across both ends and earns nothing', () => {
  for (const plan of TRACKS) {
    const open = new Track(plan), shut = new Track(plan, { shortcuts: false });
    assert.equal(shut.cuts.length, 0, plan.id);
    assert.equal(shut.closedCuts.length, open.cuts.length, plan.id);
    for (const cut of shut.closedCuts) {
      for (const ends of [[0, 0.45], [1, 0.55]]) { // drive in from either end, down the middle and near both sides
        for (const d of [-0.6, 0, 0.6]) {
          let stopped = false;
          for (let k = 0; k <= 400 && !stopped; k++) {
            const s = (ends[0] + (ends[1] - ends[0]) * k / 400) * cut.length, p = cut.point(s, d * cut.half, 0.3), before = p.clone();
            shut.pushOut(p, 0.8);
            stopped = before.distanceTo(p) > 0.05;
          }
          assert.ok(stopped, `${plan.id}: a way in at end ${ends[0]}, ${d} across`);
        }
      }
      const middle = cut.point(cut.length / 2, 0), found = shut.locate(middle.x, middle.z, cut.from);
      assert.ok(!found?.ribbon || !found.ribbon.shut, plan.id);
    }
  }
});

test('opponents race to the finish on maps with their shortcuts closed', () => {
  for (const id of ['autumn', 'neon', 'aviator']) {
    let seed = 5; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const track = new Track(TRACKS.find((t) => t.id === id), { shortcuts: false });
    const race = new Race(track, Array.from({ length: 4 }, (_, i) => ({ name: `b${i}`, driver: DRIVERS[i], stats: combine(DRIVERS[i], VEHICLES[i % 5]) })), DIFFICULTIES[2], random);
    while (race.time < 200 && race.racers.some((r) => r.finished === null)) { race.step(null, 1 / 60); race.events.length = 0; }
    assert.ok(race.racers.every((r) => r.finished !== null), id);
  }
});

test('the host decides about shortcuts for everybody, and they are open unless somebody closes them', () => {
  const entries = [{ id: 'a' }, { id: 'b' }];
  assert.equal(startSetup('single', 'autumn', entries).shortcuts, true);
  assert.equal(startSetup('single', 'autumn', entries, false).shortcuts, false);
});

test('nothing walks or grows on a closed route, so nobody makes way for it', () => {
  let open = 0;
  for (const plan of TRACKS) {
    const shut = new Track(plan, { shortcuts: false });
    assert.ok(!(shut.walkers ?? []).some((w) => shut.closedCuts.includes(w.on)), plan.id);
    assert.equal(shut.mushrooms?.length ?? 0, (plan.mushrooms ?? []).filter((m) => m.route === undefined).length, plan.id);
    open += (plan.crossers ?? []).filter((c) => c.route !== undefined).length;
  }
  assert.ok(open > 0, 'some maps do have them when the routes are open');
});
