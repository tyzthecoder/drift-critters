// Friends in real browsers, over real WebRTC on this computer, with an own PeerJS server. node tests/browser/online.mjs [which]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { check, launch, newPage, onScreen, press, serve, until } from './harness.mjs';
const { PeerServer } = createRequire(import.meta.url)('peer');
const server = await serve(), port = 9100 + process.pid % 800, peers = PeerServer({ port, host: '127.0.0.1', path: '/' });
const names = ['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Flo', 'Gus', 'Hal'];
async function gather(browser, count, mods) { // mods: the upgrades of the host's cars
  const seats = [];
  for (let i = 0; i < count; i++) {
    const page = await newPage(browser, { viewport: { width: 320, height: 180 } });
    if (mods && !i) await page.addInitScript((mods) => { if (!localStorage.length) localStorage.setItem('drift-critters-garage-v1', JSON.stringify({ earned: 900, owned: [], drivers: [], mods })); }, mods);
    await page.goto(`${server.url}?peerserver=127.0.0.1:${port}`); await onScreen(page, 'title', 60000);
    await page.evaluate(([n, d]) => { document.getElementById('online-name').value = n; }, [names[i]]);
    await press(page, 'online'); await onScreen(page, 'online');
    if (!i) await press(page, 'host');
    else { const code = await seats[0].evaluate(() => document.getElementById('online-shown-code').textContent); await page.evaluate((c) => { document.getElementById('online-code').value = c; }, code); await press(page, 'join'); }
    await until(page, (n) => window.game.lobby()?.players.length === n, i + 1, 30000); page.name = names[i]; seats.push(page);
  }
  return seats;
}
const all = (seats, f, ...a) => Promise.all(seats.map((s) => f(s, ...a)));
const vote = (seats) => all(seats, async (s) => { await onScreen(s, 'vote', 30000); await s.evaluate(() => document.querySelector('#vote-grid button').click()); });
// one lap, driven by the computer
const drive = (seats) => all(seats, async (s) => { await until(s, () => window.game.lobby()?.going && window.game.race?.time > 0.2, null, 90000); await s.evaluate(() => { const { race } = window.game; race.lapLimit = 1; race.player.autopilot = true; }); });
const done = (seats) => all(seats, (s) => until(s, () => window.game.race.player.finished !== null, null, 150000));
const clean = (seats) => { for (const s of seats) assert.deepEqual(s.problems, [], s.name); };
const agree = async (seats) => { const order = await all(seats, (s) => s.evaluate(() => window.game.race.order.filter((r) => r.human).map((r) => `${r.name} ${r.finished?.toFixed(4)}`).join())); assert.equal(new Set(order).size, 1, order.join(' | ')); };
const jobs = {
  async 'upgrades count online, the same on every screen'(b) {
    const seats = await gather(b, 2, { kart: ['topSpeed', 'topSpeed', 'topSpeed'] });
    assert.deepEqual(await seats[1].evaluate(() => window.game.lobby().players.map((p) => p.mods.length)), [3, 0]);
    await press(seats[0], 'startonline'); await vote(seats); await drive(seats);
    const speeds = await all(seats, (s) => s.evaluate(() => Object.fromEntries(window.game.race.racers.filter((r) => r.human).map((r) => [r.name, r.car.stats.topSpeed / r.driver.stats.topSpeed / r.vehicle.stats.topSpeed]))));
    for (const seen of speeds) { assert.ok(Math.abs(seen.Ann - 1.06) < 1e-9, JSON.stringify(seen)); assert.ok(Math.abs(seen.Bo - 1) < 1e-9, JSON.stringify(seen)); }
    await done(seats); clean(seats);
  },
  async 'three friends: vote, race, lobby, and straight into the next race'(b) {
    const seats = await gather(b, 3);
    for (let round = 0; round < 2; round++) {
      await press(seats[0], 'startonline'); await vote(seats); await drive(seats);
      await seats[0].waitForTimeout(8000);
      const spread = await all(seats, (s) => s.evaluate(() => Object.fromEntries(window.game.race.racers.filter((r) => r.human).map((r) => [r.name, r.progress])))); // everybody sees everybody in about the same place
      for (const n of Object.keys(spread[0])) { const at = spread.map((x) => x[n]); assert.ok(Math.max(...at) - Math.min(...at) < 45, `${n}: ${at.map(Math.round)}`); }
      await done(seats); await all(seats, (s) => until(s, () => !document.getElementById('results-lobby').disabled && document.querySelector('.screen:not([hidden])')?.id === 'results', null, 60000)); await agree(seats);
      await all(seats, async (s) => { await press(s, 'lobby').catch(() => {}); await onScreen(s, 'online', 20000); });
    }
    clean(seats);
  },
  async 'Grand Prix with a cup: one friend leaves halfway, then the host, and it goes on to the podium'(b) {
    const seats = await gather(b, 4);
    await seats[0].evaluate(() => { window.game.settings.customCup = ['lakeside', 'windmill', 'sakura']; const mode = document.getElementById('online-mode'), cup = document.getElementById('online-cup-choice'); mode.value = 'gp'; mode.onchange(); cup.value = 'custom'; cup.onchange(); });
    await press(seats[0], 'startonline'); await drive(seats); await seats[0].waitForTimeout(6000);
    await seats[3].context().close(); let left = seats.slice(0, 3);
    await done(left); await until(left[0], () => { const x = document.getElementById('results-online-next'); return x && !x.hidden && document.querySelector('.screen:not([hidden])')?.id === 'results'; }, null, 90000);
    await press(left[0], 'onlinenext'); await drive(left); await left[0].waitForTimeout(6000);
    await left[0].context().close(); left = left.slice(1); // the host is gone, in the middle of a race
    await until(left[0], () => window.game.lobby()?.hostId && window.game.lobby().players.length === 2, null, 60000);
    await done(left); const host = (await all(left, (s) => s.evaluate(() => window.game.lobby().isHost))).indexOf(true); assert.ok(host >= 0, 'a new host');
    await until(left[host], () => { const x = document.getElementById('results-online-next'); return x && !x.hidden && document.querySelector('.screen:not([hidden])')?.id === 'results'; }, null, 90000);
    await press(left[host], 'onlinenext'); await drive(left); await done(left);
    await all(left, async (s) => { await until(s, () => document.querySelector('.screen:not([hidden])')?.id === 'results' && [...document.querySelectorAll('#results button')].some((b) => b.dataset.do === 'standings' && b.getClientRects().length && !b.disabled), null, 90000); await press(s, 'standings'); await onScreen(s, 'podium', 30000); });
    clean(left);
  },
  async 'eight friends in one race, everybody arrives'(b) {
    const seats = await gather(b, 8);
    await press(seats[0], 'startonline'); await vote(seats); await drive(seats); await done(seats);
    await all(seats, (s) => until(s, () => window.game.race.racers.every((r) => r.finished !== null), null, 60000)); await agree(seats);
    await all(seats, (s) => until(s, () => !document.getElementById('results-lobby').disabled, null, 30000)); clean(seats);
  },
  async 'the host leaves while the others are still loading'(b) {
    const seats = await gather(b, 3);
    await press(seats[0], 'startonline'); await vote(seats);
    await until(seats[1], () => window.game.lobby()?.racing, null, 40000); await seats[0].context().close();
    const left = seats.slice(1); await drive(left); await done(left); clean(left);
  },
  async 'pressing Host three times quickly, and joining a lobby that is not there'(b) {
    const page = await newPage(b, { viewport: { width: 320, height: 180 } }); await page.goto(`${server.url}?peerserver=127.0.0.1:${port}`); await onScreen(page, 'title'); await press(page, 'online');
    await page.evaluate(() => { const x = document.querySelector('[data-do=host]'); x.click(); x.click(); x.click(); });
    await until(page, () => window.game.lobby()?.isHost); await page.waitForTimeout(1500); assert.ok(await page.evaluate(() => window.game.lobby()?.isHost && !window.game.lobby().closed));
    await press(page, 'leave'); await page.waitForTimeout(500); if (!await page.evaluate(() => document.getElementById('online-code').getClientRects().length)) await press(page, 'online');
    await page.evaluate(() => { document.getElementById('online-code').value = 'ZZZZ'; }); await press(page, 'join');
    await until(page, () => /connect|No lobby/i.test(document.getElementById('online-error').textContent) && !/Connecting/.test(document.getElementById('online-error').textContent), null, 40000); clean([page].map((p) => (p.problems = p.problems.filter((x) => !/peer/i.test(x)), p)));
  },
};
const wanted = process.argv[2];
for (const [name, f] of Object.entries(jobs)) if (!wanted || name.includes(wanted)) { const b = await launch(); await check(name, () => f(b)); await b.close(); }
server.close(); peers.close?.(); process.exit();
