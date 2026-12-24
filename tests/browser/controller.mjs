// "It zooms in randomly and turns bright white until I refresh": everything a controller, or the browser of a console, can do to the picture.
import { launch, newPage, serve, until } from './harness.mjs';
const server = await serve(), browser = await launch(); let bad = 0;
const ok = (yes, what) => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'NOT OK', what); };
const open = async (agent) => {
  const page = await newPage(browser, { viewport: { width: 960, height: 540 }, ...(agent ? { userAgent: agent } : {}) });
  await page.addInitScript(() => { window.pad = { index: 0, id: 'Xbox', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.pad]; });
  await page.goto(`${server.url}?test&quick=city`);
  await until(page, () => window.game?.race?.player && !document.querySelector('.screen:not([hidden])'));
  await page.evaluate(() => { game.settings.cameraView = 'chase'; game.race.player.autopilot = true; game.advance(6); });
  return page;
};
// how light the picture is, how much of it is white or one single colour, and what the camera is up to
const look = (page) => page.evaluate(() => {
  game.advance(1 / 60); const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(game.renderer.domElement, 0, 0, 64, 36);
  const d = g.getImageData(0, 0, 64, 36).data, colours = new Set(); let white = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i] + d[i + 1] + d[i + 2] > 735) white++; colours.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); }
  const p = game.race.player.car.position, away = Math.hypot(game.camera.position.x - p.x, game.camera.position.y - p.y, game.camera.position.z - p.z);
  return { white: white / 2304, colours: colours.size, fov: game.camera.fov, away };
});
const fine = (r) => r.white < 0.3 && r.colours > 25 && r.fov > 40 && r.fov < 95 && r.away < 16;
const after = async (page, what, seconds = 1.5) => { await page.evaluate((s) => game.advance(s, false), seconds); const r = await look(page); ok(fine(r), `${what}: ${JSON.stringify(r)}`); };

const page = await open();
await after(page, 'driving');
await page.evaluate(() => { game.camera.aspect = NaN; game.advance(0.1, false); game.camera.aspect = 960 / 540; }); await after(page, 'a window without a size');
await page.evaluate(() => { const t = performance.now(); game.frameAt(t + 1e7); game.frameAt(t); game.frameAt(t - 5000); game.frameAt(NaN); }); await after(page, 'pictures that come in the wrong order');
await page.evaluate(() => { game.race.player.car.heading = NaN; game.race.player.car.velocity.x = Infinity; game.advance(0.2, false); }); await after(page, 'a kart with a broken number', 6);
await page.evaluate(() => { game.race.player.autopilot = false; Object.assign(window.pad, { axes: [NaN, Infinity, NaN, undefined] }); for (const b of window.pad.buttons) b.value = NaN; game.advance(0.5, false); window.pad.axes = [0, 0, 0, 0]; for (const b of window.pad.buttons) b.value = 0; game.race.player.autopilot = true; }); await after(page, 'a controller that sends nonsense');
const press = (seconds) => page.evaluate((s) => { game.race.player.autopilot = false; window.pad.buttons[7].value = 1; window.pad.buttons[11].pressed = true; game.advance(s, false); window.pad.buttons[11].pressed = false; game.advance(0.1, false); return game.settings.cameraView; }, seconds);
ok(await press(0.2) === 'chase', 'the right stick pressed by accident changes nothing');
ok(await press(0.7) === 'close', 'held in, it takes the next camera'); ok(await press(3) === 'bumper', 'and only one'); ok(await press(0.7) === 'chase', 'and round again');
await page.close();

// the triggers of an Xbox zoom the page: you must not see any of it
const xbox = await open('Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox One) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edge/44.18363.8131');
const cdp = await xbox.context().newCDPSession(xbox), box = () => xbox.evaluate(() => { const v = visualViewport, r = document.getElementById('game').getBoundingClientRect(); return { scale: v.scale, seen: [r.left - v.offsetLeft, r.top - v.offsetTop, r.width].map((n) => Math.round(n * v.scale)) }; });
const before = await box();
await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2.5 }).catch(() => {}); await until(xbox, () => document.documentElement.style.transform, null, 5000).catch(() => {}); // a busy computer takes its time
const zoomed = await box();
ok(zoomed.seen[0] === before.seen[0] && zoomed.seen[1] === before.seen[1] && Math.abs(zoomed.seen[2] - before.seen[2]) < 3, `the page zoomed ${zoomed.scale} times, the picture stays: ${before.seen} and ${zoomed.seen}`);
await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }).catch(() => {}); await xbox.waitForTimeout(400);
ok(await xbox.evaluate(() => visualViewport.scale > 1.01 || !document.documentElement.style.transform), 'and nothing is left of it afterwards');
ok(await xbox.evaluate(() => { const e = new WheelEvent('wheel', { ctrlKey: true, cancelable: true, bubbles: true }); document.body.dispatchEvent(e); return e.defaultPrevented; }), 'zooming with the wheel is refused');
await browser.close(); server.close(); console.log(bad ? `FAILED ${bad}` : 'controller ok'); process.exit(bad ? 1 : 0);
