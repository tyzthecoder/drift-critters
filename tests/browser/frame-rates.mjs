// The same drive on a slow and a fast screen has to end in the same place: node tests/browser/frame-rates.mjs
import assert from 'node:assert/strict';
import { check, launch, newPage, serve, until } from './harness.mjs';
const server = await serve(), browser = await launch(), RATES = [20, 30, 60, 90, 120, 144, 240];
await check(`one drive at ${RATES.join(', ')} pictures a second`, async () => {
  const ends = await Promise.all(RATES.map(async (rate) => {
    const page = await newPage(browser); await page.goto(`${server.url}?test&quick=lakeside&mode=trial&driver=cat&vehicle=kart`);
    await until(page, () => window.game?.race?.player, null, 60000);
    const end = await page.evaluate((rate) => {
      const { game } = window, { race } = game, you = race.player.car, from = performance.now() + 1000, marks = []; game.frameAt(from);
      let t = 0; const cam = [];
      for (let i = 1; race.time < 14; i++) {
        t = race.time; // steering that changes on whole tenths of a second, a drift each way, and a boost out of both
        game.forceInput = { throttle: t > -1.7 ? 1 : 0, brake: 0, steer: t > 2.6 && t < 4 ? 0.9 : t > 6 && t < 7.2 ? -0.8 : 0, drift: (t > 2.6 && t < 4) || (t > 6 && t < 7.2), device: 'gamepad' };
        game.frameAt(from + i * 1000 / rate); if (t > 1) cam.push(game.camera.position.distanceTo(you.position));
        if (Math.floor(t) !== Math.floor(race.time)) marks.push([you.position.x, you.position.z]);
      }
      return { at: marks.slice(0, 9), far: Math.max(...cam), near: Math.min(...cam), fov: game.camera.fov };
    }, rate);
    assert.deepEqual(page.problems, []); await page.context().close(); return end;
  }));
  const plain = ends[RATES.indexOf(60)], apart = ends.map((e) => Math.max(...e.at.map((p, i) => Math.hypot(p[0] - plain.at[i][0], p[1] - plain.at[i][1]))));
  console.log('     metres from the 60 a second drive', apart.map((m, i) => `${RATES[i]}: ${m.toFixed(2)}`).join('  '), ' camera', ends.map((e) => `${e.near.toFixed(1)}-${e.far.toFixed(1)}`).join(' '));
  apart.forEach((m, i) => assert.ok(m < (RATES[i] < 60 ? 6 : 2.5), `${RATES[i]}: ${m} m away`)); // a button is noticed up to one picture later on a slow screen
});
await browser.close(); server.close();
