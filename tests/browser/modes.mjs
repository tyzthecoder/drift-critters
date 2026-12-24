// Every way to play, from the menu to the results and back, in a real browser. node tests/browser/modes.mjs
import assert from 'node:assert/strict';
import { VERSION } from '../../js/world-trials.js';
import { DRIVERS, VEHICLES } from '../../js/roster.js';
import { check, finish, launch, newPage, onScreen, press, screen, serve, until } from './harness.mjs';

const server = await serve(), browser = await launch();
// a second click on the chosen card already means "next"
const pick = (page, kind, value) => page.evaluate(([kind, value]) => { if (window.game.settings[kind] !== value) document.querySelector(`#${kind}-cards [data-value="${value}"]`).click(); }, [kind, value]);
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`drift-critters-${k}`)), key);
const coins = async (page) => (await saved(page, 'garage-v1'))?.earned ?? 0;
async function open(query = '', before) {
  const page = await newPage(browser);
  if (before) await page.addInitScript(before);
  await page.goto(`${server.url}?test${query}`);
  if (!query.includes('quick')) await onScreen(page, 'title'); else await until(page, () => window.game?.race?.player && !document.querySelector('.screen:not([hidden])'));
  return page;
}
async function walk(page, mode, rest) { // through the menus
  await press(page, 'play'); await pick(page, 'mode', mode); await press(page, 'next');
  await onScreen(page, 'driver'); await press(page, 'next'); await onScreen(page, 'vehicle'); await press(page, 'next');
  await rest(); await press(page, 'next');
  await until(page, () => window.game.race?.player && !document.querySelector('.screen:not([hidden])'));
}
const done = async (page) => { const time = await finish(page); assert.ok(time > 0, 'finished'); await page.evaluate(() => window.game.advance(6, false)); return time; };
const clean = (page) => assert.deepEqual(page.problems, []);
const jobs = {
  async 'single race: coins once, race again, menu'() {
    const page = await open();
    await walk(page, 'single', () => pick(page, 'track', 'city'));
    await done(page); await onScreen(page, 'results');
    const first = await coins(page); assert.ok(first > 0);
    await page.evaluate(() => window.game.advance(8, false)); assert.equal(await coins(page), first, 'one reward');
    await press(page, 'restart'); await until(page, () => window.game.race.player && window.game.race.time < 0 && !document.querySelector('.screen:not([hidden])'));
    await done(page); await onScreen(page, 'results'); assert.ok(await coins(page) > first);
    await press(page, 'quit'); await onScreen(page, 'title'); clean(page);
  },
  async 'time trial: ghost, packed on disk, and the replay'() {
    const page = await open('&quick=lakeside&mode=trial');
    await done(page); await onScreen(page, 'results');
    const g = await saved(page, 'ghost-v6-lakeside'); assert.ok(g.packed.length > 100 && !g.frames);
    await press(page, 'restart'); await until(page, () => window.game.race.player && window.game.race.time < 0 && !document.querySelector('.screen:not([hidden])'));
    assert.ok(await page.evaluate(() => !!window.game.ghost), 'you race your ghost'); await page.evaluate(() => window.game.advance(8));
    clean(page);
  },
  async 'drift challenge'() { const page = await open('&quick=windmill&mode=drift'); await done(page); await onScreen(page, 'results'); clean(page); },
  async 'sprint'() { const page = await open('&quick=neon&mode=sprint'); await done(page); await onScreen(page, 'results'); clean(page); },
  async 'practice: no end, and out through pause'() {
    const page = await open('&quick=coral&mode=practice');
    await page.evaluate(() => { window.game.race.player.autopilot = true; window.game.advance(300, true); });
    assert.equal(await page.evaluate(() => window.game.race.player.finished), null); assert.equal(await screen(page), null);
    await page.keyboard.press('Escape'); await onScreen(page, 'pause'); await press(page, 'settings'); await onScreen(page, 'settings');
    await page.keyboard.press('Escape'); await onScreen(page, 'pause'); await page.keyboard.press('Escape'); assert.equal(await screen(page), null);
    await page.keyboard.press('Escape'); await press(page, 'quit'); await onScreen(page, 'title'); clean(page);
  },
  async 'grand prix: five races, podium, paid once even when the page is closed before it'() {
    const page = await open();
    await walk(page, 'gp', async () => {});
    let count = 0;
    for (;;) {
      count++; await done(page); await onScreen(page, 'results'); await press(page, 'standings'); await onScreen(page, 'standings');
      if (await page.evaluate(() => /podium/i.test(document.getElementById('standings-go').textContent))) break;
      await press(page, 'nextrace'); await until(page, () => window.game.race?.player && window.game.race.time < 0 && !document.querySelector('.screen:not([hidden])'));
      assert.ok(count < 9);
    }
    assert.ok(count >= 3, `${count} races`);
    const paid = await coins(page), history = await saved(page, 'cups-v1'); assert.ok(JSON.stringify(history).length > 20, 'in the history before the podium');
    await press(page, 'nextrace'); await onScreen(page, 'podium'); await page.evaluate(() => window.game.advance(3)); assert.equal(await coins(page), paid);
    await press(page, 'cups'); await onScreen(page, 'cup'); clean(page);
  },
  async 'grand prix: leaving from the results keeps the race you finished'() {
    const page = await open(); await walk(page, 'gp', async () => {});
    await done(page); await onScreen(page, 'results');
    await page.reload(); await onScreen(page, 'title');
    await press(page, 'play'); await pick(page, 'mode', 'gp'); await press(page, 'next'); await onScreen(page, 'driver'); await press(page, 'next'); await press(page, 'next'); await onScreen(page, 'cup');
    assert.match(await page.evaluate(() => document.getElementById('gp-continue').textContent), /2/);
    await press(page, 'gpcontinue'); await until(page, () => window.game.race?.player && window.game.race.time < 0 && !document.querySelector('.screen:not([hidden])')); clean(page);
  },
  async 'loads in a tab that nobody looks at'() {
    const page = await open('', () => { window.requestAnimationFrame = () => 0; });
    await walk(page, 'single', () => pick(page, 'track', 'dunes')); clean(page);
  },
  async 'damaged and odd saves still start, and keep the coins'() {
    const page = await open('', () => { if (localStorage.length) return; const set = (k, v) => localStorage.setItem(`drift-critters-${k}`, v);
      set('garage-v1', JSON.stringify({ earned: 5000, owned: ['nope'], drivers: [], mods: { nope: ['x'] } })); set('settings', JSON.stringify({ pixelSize: 77, driver: 'gone', vehicle: 'gone', track: 'gone', mode: 'gone', cup: 'gone', level: 'gone', customCup: 5 }));
      set('career-v1', 'broken'); set('best-laps-v2', '[]'); set('trial-board-v6', '7'); set('cups-v1', '{"a":'); set('trophies', 'null'); set('ghost-v6-city', '{}'); set('crashes', '{}'); });
    await press(page, 'career'); await onScreen(page, 'career'); await press(page, 'careerback'); await press(page, 'trialboard'); await page.keyboard.press('Escape');
    await walk(page, 'trial', () => pick(page, 'track', 'city')); await done(page); await onScreen(page, 'results');
    assert.ok(await coins(page) >= 5000); clean(page);
  },
  async 'worldwide board (a pretend one): publish a time, watch it, race its ghost'() {
    const page = await newPage(browser), sent = {}; const id = 'ab'.repeat(16), json = (data) => ({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(data) });
    await page.context().route(/leaderboard/, (route) => {
      const url = route.request().url(), body = route.request().postDataJSON?.();
      if (route.request().method() === 'OPTIONS') return route.fulfill(json({}));
      if (url.includes('/api/start')) { Object.assign(sent, body); return route.fulfill(json({ ticket: 'tick' })); }
      if (url.includes('/api/submit')) { Object.assign(sent, body); sent.times = (sent.times ?? 0) + 1; return route.fulfill(json({ rank: 1, improved: true, best_ms: body.time * 1000, nickname_best_ms: body.time * 1000 })); }
      if (url.includes('/api/replay')) return route.fulfill(json({ track: 'cove', version: VERSION, driver: sent.driver, vehicle: sent.vehicle, mods: sent.mods, nickname: sent.nickname, time_ms: Math.round(sent.time * 1000), rescues: sent.rescues, replay: sent.replay }));
      return route.fulfill(json({ version: VERSION, rows: sent.time ? [{ nickname: sent.nickname, time_ms: Math.round(sent.time * 1000), lap_ms: Math.round(sent.laps[0] * 1000), driver: sent.driver, vehicle: sent.vehicle, mods: sent.mods, rescues: sent.rescues, replay_id: id }] : [] }));
    });
    await page.addInitScript(() => { if (!localStorage.length) localStorage.setItem('drift-critters-garage-v1', JSON.stringify({ earned: 900, owned: [], drivers: [], mods: { kart: ['topSpeed', 'topSpeed', 'grip'] } })); });
    await page.goto(`${server.url}?test`); await onScreen(page, 'title');
    await page.evaluate(() => { window.game.settings.track = 'cove'; }); await press(page, 'trialboard'); await press(page, 'worldboard');
    await page.evaluate(() => { document.getElementById('world-nickname').value = 'TurboFrog'; }); await press(page, 'worldsave'); await press(page, 'boardrace');
    await onScreen(page, 'driver'); await press(page, 'next'); await press(page, 'next'); await press(page, 'next');
    const going = () => until(page, () => window.game.race?.player && window.game.race.time < 0 && !document.querySelector('.screen:not([hidden])')); await going();
    await done(page); await onScreen(page, 'results'); for (let i = 0; i < 40 && !/rank #1/i.test(await page.evaluate(() => (window.game.advance(0.1, false), document.getElementById('results-world').textContent))); i++) await page.waitForTimeout(50);
    assert.equal(sent.times, 1); assert.ok(sent.replay.length > 100); assert.deepEqual(sent.mods, ['topSpeed', 'topSpeed', 'grip']);
    const speed = await page.evaluate(() => window.game.race.player.car.stats.topSpeed), driver = DRIVERS.find((d) => d.id === sent.driver), ride = VEHICLES.find((v) => v.id === sent.vehicle);
    assert.ok(Math.abs(speed / (driver.stats.topSpeed * ride.stats.topSpeed) - 1.04) < 1e-9, 'the race was driven with the upgrades');
    const ghost = await saved(page, 'ghost-v6-cove'); assert.deepEqual(ghost.mods, sent.mods); assert.equal(ghost.laps.length, 3); assert.deepEqual((await saved(page, 'trial-board-v6')).cove[0].mods, sent.mods);
    await press(page, 'quit'); await onScreen(page, 'title'); await press(page, 'trialboard'); await press(page, 'worldboard');
    let first = 0;
    for (let i = 0; i < 4; i++) {
      await until(page, () => document.querySelector('.replay-watch')); await page.evaluate(() => document.querySelector('.replay-watch').click()); await onScreen(page, 'replay'); assert.match(await page.evaluate(() => document.getElementById('replay-ride').textContent), /\+3$/);
      for (const b of ['replaypause', 'replaypause', 'replayforward', 'replayspeed', 'replaycamera', 'replayrewind']) { await press(page, b); await page.evaluate(() => window.game.advance(0.5)); }
      const m = await page.evaluate(() => window.game.renderer.info.memory.geometries); first ||= m; assert.ok(m < first + 25, `geometries ${first} -> ${m}`);
      await press(page, 'replayexit'); await onScreen(page, 'trialboard');
    }
    await until(page, () => document.querySelector('.replay-ghost')); await page.evaluate(() => document.querySelector('.replay-ghost').click()); await onScreen(page, 'driver'); await press(page, 'next'); await press(page, 'next'); await press(page, 'next'); await going();
    assert.ok(await page.evaluate(() => !!window.game.ghost)); await page.evaluate(() => window.game.advance(8)); clean(page);
  },
  async 'worldwide list that takes for ever: the race starts anyway, and a late ticket still counts'() {
    const page = await newPage(browser); let answer, sent = 0; const waiting = new Promise((r) => { answer = r; }), json = (data) => ({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(data) });
    await page.addInitScript(() => { AbortSignal.timeout = () => new AbortController().signal; localStorage.setItem('drift-critters-world-profile', JSON.stringify({ nickname: 'TurboFrog', enabled: true, device: 'ab'.repeat(16) })); });
    await page.context().route(/leaderboard/, async (route) => {
      const url = route.request().url(); if (route.request().method() === 'OPTIONS') return route.fulfill(json({}));
      if (url.includes('/api/submit')) { sent++; return route.fulfill(json({ rank: 1, improved: true, best_ms: 1, nickname_best_ms: 1 })); }
      await waiting; return route.fulfill(json(url.includes('/api/start') ? { ticket: 'tick' } : { version: VERSION, rows: [] }));
    });
    await page.goto(`${server.url}?test&quick=cove&mode=trial`); await until(page, () => window.game?.race?.player && !document.querySelector('.screen:not([hidden])'));
    await done(page); await onScreen(page, 'results'); assert.equal(sent, 0); answer();
    for (let i = 0; i < 60 && !sent; i++) await page.waitForTimeout(50);
    assert.equal(sent, 1); clean(page);
  },
  async 'grand prix: starting a race again halfway keeps the points, after the finish it goes to the standings'() {
    const page = await open(); await walk(page, 'gp', async () => {});
    await page.evaluate(() => window.game.advance(8, false)); await page.keyboard.press('Escape'); await onScreen(page, 'pause'); await press(page, 'restart');
    await until(page, () => window.game.race?.player && window.game.race.time < 0 && !document.querySelector('.screen:not([hidden])'));
    await done(page); await onScreen(page, 'results'); await page.evaluate(() => document.querySelector('[data-do="restart"]').click()); await onScreen(page, 'standings');
    assert.equal((await saved(page, 'cup-going')).index, 1); await press(page, 'nextrace');
    await until(page, () => window.game.race?.player && window.game.race.time < 0 && !document.querySelector('.screen:not([hidden])')); clean(page);
  },
  async 'the page is closed in the middle of a race: carry on where you were'() {
    const page = await newPage(browser); await page.goto(`${server.url}?quick=city&mode=single`); await until(page, () => window.game?.race?.player && window.game.race.time > 1);
    await page.evaluate(() => { const { race } = window.game; race.player.autopilot = true; for (let i = 0; i < 60 * 45; i++) race.step({}, 1 / 60); }); await page.waitForTimeout(6000);
    const was = await page.evaluate(() => window.game.race.time);
    await page.goto(server.url); await onScreen(page, 'title'); await press(page, 'carryon'); await until(page, () => window.game.race?.player && !document.querySelector('.screen:not([hidden])'));
    const now = await page.evaluate(() => [window.game.race.time, window.game.race.player.laps.length, window.game.race.track.id]); assert.ok(now[0] > 40 && now[0] < was + 5, `${was} -> ${now}`); assert.equal(now[2], 'city'); clean(page);
  },
  async 'the one-file game for older browsers: a whole race'() {
    const page = await open('&onefile&quick=wreck&mode=single'); assert.ok(await page.evaluate(() => !!document.querySelector('script[src*=old-browsers]')));
    await done(page); await onScreen(page, 'results'); await press(page, 'quit'); await onScreen(page, 'title'); clean(page);
  },
  async 'a browser without the newest things (no AbortSignal.timeout, no roundRect) gets the one-file game and it works'() {
    const page = await open('', () => { delete AbortSignal.timeout; delete CanvasRenderingContext2D.prototype.roundRect; delete Array.prototype.at; delete Element.prototype.replaceChildren; });
    assert.ok(await page.evaluate(() => !!document.querySelector('script[src*=old-browsers]')));
    await walk(page, 'drift', () => pick(page, 'track', 'tomb')); await done(page); await onScreen(page, 'results'); clean(page);
  },
  async 'two tabs: coins of one are not lost by the other'() {
    const a = await open('&quick=city&mode=single'), b = await a.context().newPage(); b.problems = a.problems;
    await b.goto(`${server.url}?test`); await onScreen(b, 'title');
    for (let i = 0; i < 3; i++) { // three rewards here against one over there
      if (i) { await press(a, 'restart'); await until(a, () => window.game.race.player && window.game.race.time < 0 && !document.querySelector('.screen:not([hidden])')); }
      await done(a); await onScreen(a, 'results');
    }
    const had = await coins(a); await b.waitForTimeout(300);
    await b.evaluate(() => { window.game.settings.mode = 'single'; window.game.settings.track = 'cove'; });
    await walk(b, 'single', () => pick(b, 'track', 'cove')); await done(b); await onScreen(b, 'results');
    assert.ok(await coins(b) > had); clean(a);
  },
  async 'twenty races in a row leave nothing behind on the graphics card'() {
    const page = await open('&quick=oasis&mode=single'), measure = () => page.evaluate(() => { const m = window.game.renderer.info.memory; return [m.geometries, m.textures]; });
    const again = async (t) => { await page.evaluate(() => window.game.advance(4)); await page.keyboard.press('Escape'); await press(page, 'quit'); await onScreen(page, 'title');
      await walk(page, 'single', () => pick(page, 'track', t)); };
    for (const t of ['atlantis', 'oasis']) await again(t);
    await page.evaluate(() => window.game.advance(4)); const [g, x] = await measure();
    for (let i = 0; i < 9; i++) for (const t of ['atlantis', 'oasis']) await again(t);
    await page.evaluate(() => window.game.advance(4)); const [g2, x2] = await measure();
    console.log(`     geometries ${g} -> ${g2}, textures ${x} -> ${x2}`);
    assert.ok(g2 < g * 1.1 + 20 && x2 < x * 1.1 + 10); clean(page);
  },
};
const wanted = process.argv[2], list = Object.entries(jobs).filter(([n]) => !wanted || n.includes(wanted));
await Promise.all([0, 1, 2].map(async () => { while (list.length) await check(...list.shift()); }));
await browser.close(); server.close();
