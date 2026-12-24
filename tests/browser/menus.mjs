// Every menu on every kind of screen, and somebody hammering on everything. node tests/browser/menus.mjs [seconds of hammering]
import assert from 'node:assert/strict';
import { check, devices, launch, newPage, onScreen, press, screen, serve, until } from './harness.mjs';
const server = await serve(), browser = await launch();
const SIZES = { laptop: { viewport: { width: 1280, height: 720 } }, ultrawide: { viewport: { width: 2560, height: 1080 } }, small: { viewport: { width: 1024, height: 600 } }, phone: devices['iPhone 13 landscape'], 'small phone': devices['Galaxy S9+ landscape'], tablet: devices['iPad Mini landscape'], upright: devices['Pixel 7'] };
const open = async (options, query = '') => { const page = await newPage(browser, options); await page.goto(`${server.url}?test${query}`); if (!query.includes('quick')) await onScreen(page, 'title'); return page; };
const clean = (page) => assert.deepEqual(page.problems, []);
// buttons that can't be reached or lie on top of each other, pictures that didn't load
const faults = (page) => page.evaluate(async () => {
  const at = document.querySelector('.screen:not([hidden])'), out = [], boxes = [];
  if (!at) return [];
  await Promise.all([...at.querySelectorAll('img')].filter((i) => i.getClientRects().length && i.src).map((i) => i.decode().catch(() => out.push(`${at.id}: picture ${i.src}`))));
  for (const b of at.querySelectorAll('button, input, select, summary')) {
    if (!b.getClientRects().length) continue;
    b.scrollIntoView({ block: 'center', inline: 'center' });
    const r = b.getBoundingClientRect(), name = `${at.id}: "${(b.textContent.trim() || b.ariaLabel || b.id || b.dataset.do || b.className).slice(0, 30)}"`;
    if (!r.width || !r.height) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) { out.push(`${name} is off the screen (${Math.round(x)}, ${Math.round(y)})`); continue; }
    const top = document.elementFromPoint(x, y);
    if (top && top !== b && !b.contains(top) && !top.contains(b) && !top.closest('label')?.contains(b)) out.push(`${name} is under ${top.tagName}#${top.id}.${top.className}`);
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`${at.id}: the page is ${document.documentElement.scrollWidth - innerWidth} px too wide`);
  return out;
});
const jobs = Object.fromEntries(Object.entries(SIZES).map(([name, options]) => [`menus on a ${name}`, async () => {
  const page = await open(options), bad = [], look = async () => { await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime < 5000).map((a) => a.finished.catch(() => {})))); bad.push(...await faults(page)); }; // once the page has slid in
  await look();
  for (const [go, id, back] of [['career', 'career', 'careerback'], ['garage', 'garage', 'garageback'], ['settings', 'settings', 'done']]) { await press(page, go); await onScreen(page, id); await page.evaluate(() => window.game.advance(0.2)); await look(); await press(page, back); await onScreen(page, 'title'); }
  await press(page, 'online'); await onScreen(page, 'online'); await look(); await page.keyboard.press('Escape'); await onScreen(page, 'title');
  await press(page, 'play');
  for (const id of ['mode', 'driver', 'vehicle', 'track']) { await onScreen(page, id); await page.evaluate(() => window.game.advance(0.2)); await look(); if (id !== 'track') await press(page, 'next'); }
  await press(page, 'next'); await until(page, () => window.game.race?.player && !document.querySelector('.screen:not([hidden])'));
  await page.evaluate(() => window.game.advance(4)); await page.keyboard.press('Escape'); await onScreen(page, 'pause'); await look();
  await press(page, 'resume'); await page.evaluate(() => { window.game.race.player.autopilot = true; window.game.advance(180, false); }); await onScreen(page, 'results'); await look();
  assert.deepEqual(bad, []); clean(page);
}]));
jobs['controller: every menu can be walked through, and a slider can be moved'] = async () => {
  const page = await newPage(browser); await page.addInitScript(() => { window.pad = { index: 0, id: 'Xbox', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.pad]; });
  await page.goto(`${server.url}?test`); await onScreen(page, 'title');
  const push = (i) => page.evaluate((i) => { const b = window.pad.buttons[i]; window.game.advance(0.1, false); b.pressed = true; b.value = 1; window.game.advance(0.05, false); b.pressed = false; b.value = 0; window.game.advance(0.1, false); return document.activeElement?.id || document.activeElement?.dataset?.do || document.activeElement?.textContent; }, i);
  await press(page, 'settings'); await onScreen(page, 'settings');
  // everything there is to press can be reached with the d-pad from where you start, in every menu
  const reach = () => page.evaluate(() => {
    const at = document.querySelector('.screen:not([hidden])'), all = [...at.querySelectorAll('button, input, select, summary')].filter((b) => b.getClientRects().length && !b.disabled && b.type !== 'file');
    const press = (i) => { const b = window.pad.buttons[i]; window.game.advance(1 / 60, false); b.pressed = true; b.value = 1; window.game.advance(1 / 60, false); b.pressed = false; b.value = 0; window.game.advance(1 / 60, false); };
    const start = all.includes(document.activeElement) ? document.activeElement : (press(13), document.activeElement), seen = new Set([start]), todo = [start];
    while (todo.length) { const b = todo.pop(); for (const i of [12, 13, 14, 15]) { if (i > 13 && b.matches('select, [type=range]')) continue; b.focus(); press(i); const to = document.activeElement; if (all.includes(to) && !seen.has(to)) { seen.add(to); todo.push(to); } } }
    return all.filter((b) => !seen.has(b)).map((b) => `${at.id}: ${b.id || b.dataset.do || b.textContent.trim().slice(0, 20)}`);
  });
  const lost = [...await reach()];
  await page.evaluate(() => document.getElementById('volume').focus()); const before = await page.evaluate(() => +document.getElementById('volume').value);
  await push(14); assert.ok(await page.evaluate(() => +document.getElementById('volume').value) < before);
  await push(1); await onScreen(page, 'title');
  await press(page, 'online'); await onScreen(page, 'online'); lost.push(...await reach()); await push(1); await onScreen(page, 'title');
  for (const id of ['career', 'garage']) { await press(page, id); await onScreen(page, id); lost.push(...await reach()); await push(1); await onScreen(page, 'title'); }
  lost.push(...await reach()); await press(page, 'play');
  for (const id of ['mode', 'driver', 'vehicle', 'track']) { await onScreen(page, id); const missed = await reach(); if (id !== 'vehicle') lost.push(...missed);
    // walking over the drivers ends on one who still costs coins: then there is nothing to go on with, until you pick your own again
    if (id === 'driver') { assert.ok(await page.evaluate(() => document.getElementById('driver-next').disabled)); await page.evaluate(() => { document.querySelector('#driver-cards [data-value="cat"]').click(); window.game.advance(0.1, false); }); }
    if (id === 'vehicle') { assert.ok(await page.evaluate(() => document.getElementById('vehicle-next').disabled)); await page.evaluate(() => { const b = document.querySelector('#vehicle-cards [data-value="kart"]'); b.focus(); b.click(); window.game.advance(0.1, false); });
      let at = ''; for (const i of [12, 15, 13, 13, 15, 13]) if (at !== 'vehicle-next') at = await push(i); assert.equal(at, 'vehicle-next', 'from a ride of your own to Next with the d-pad'); } // the walk ends on a locked ride too
    if (id !== 'track') await press(page, 'next'); }
  assert.deepEqual(lost, []); clean(page);
};
const seconds = +(process.argv[3] ?? 25);
for (const seed of [1, 2, 3]) jobs[`hammering on everything, ${seed}`] = async () => {
  const page = await open(seed === 2 ? devices['iPhone 13 landscape'] : {}); page.on('dialog', (d) => d.dismiss()); let r = seed * 7919; const random = (n) => (r = (r * 16807) % 2147483647) % n, end = Date.now() + seconds * 1000; let stuck = 0, count = 0; const log = [], visited = new Set();
  while (Date.now() < end) {
    const what = await page.evaluate(([a, b]) => {
      const kinds = ['Escape', 'Enter', 'ArrowDown', 'ArrowLeft', 'KeyR', 'KeyC', 'Space', 'KeyW'], at = document.querySelector('.screen:not([hidden])')?.id ?? 'race';
      const list = [...document.querySelectorAll('.screen:not([hidden]) button, #touch-controls:not([hidden]) button')].filter((x) => x.getClientRects().length && !x.disabled && !['nowebgl', 'worldsave', 'worlddelete', 'host', 'join', 'importsave', 'exportsave'].includes(x.dataset.do));
      const n = 1 + a % 3, did = [];
      for (let i = 0; i < n; i++) {
        if (b % 4 === 0 || !list.length) { const code = kinds[(a + i) % kinds.length]; did.push(code); (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true })); (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); }
        else { const x = list[(a * 31 + i * 7) % list.length]; did.push(x.dataset.do || x.textContent.trim().slice(0, 12)); x.click(); }
      }
      if (at === 'race' && window.game.race?.player && a % 3 === 0) { window.game.race.player.autopilot = true; window.game.advance(60, false); }
      window.game.advance(a % 5 / 4, a % 6 === 0);
      return [at, ...did];
    }, [random(1e6), random(1e6)]);
    log.push(what.join(' ')); visited.add(what[0]); count++;
    if (what[0] === 'loading') { stuck++; await page.waitForTimeout(50); } else stuck = 0;
    assert.ok(stuck < 200, `stuck in Loading after ${log.slice(-215, -195).join(' | ')}`);
    if (page.problems.length) assert.fail(`${page.problems[0]}\n     after ${log.slice(-6).join(' | ')}`);
  }
  console.log(`     ${count} steps through ${[...visited].join(', ')}`);
};
const wanted = process.argv[2], list = Object.entries(jobs).filter(([n]) => !wanted || wanted === 'all' || n.includes(wanted));
await Promise.all([0, 1, 2].map(async () => { while (list.length) await check(...list.shift()); }));
await browser.close(); server.close();
