// Every way to play, from the menu to the results and back, in a real browser. node tests/browser/modes.mjs
import assert from 'node:assert/strict';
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
    const g = await saved(page, 'ghost-v5-lakeside'); assert.ok(g.packed.length > 100 && !g.frames);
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
      set('career-v1', 'broken'); set('best-laps-v2', '[]'); set('trial-board-v5', '7'); set('cups-v1', '{"a":'); set('trophies', 'null'); set('ghost-v5-city', '{}'); set('crashes', '{}'); });
    await press(page, 'career'); await onScreen(page, 'career'); await press(page, 'careerback'); await press(page, 'trialboard'); await page.keyboard.press('Escape');
    await walk(page, 'trial', () => pick(page, 'track', 'city')); await done(page); await onScreen(page, 'results');
    assert.ok(await coins(page) >= 5000); clean(page);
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
