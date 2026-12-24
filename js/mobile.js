// Everything that makes a phone feel like a console: button layout, tilt steering, fullscreen in landscape, the turn-your-phone screen,
// the little buzzes, and its page in Settings. On a computer only the first few lines run.
import { Pacer } from './pacer.js?v=20261228-clubhouse';

export const MOBILE = { steering: 'touch', autoGas: false, touchSize: 100, touchOpacity: 75, touchSense: 50, tiltSense: 50, haptics: true, autoFullscreen: true, saver: true };
export const option = (settings, key) => settings[key] ?? MOBILE[key];

// The size everything on the driving screen is built from, in pixels: as big as a thumb likes, but never so big that things overlap.
// size: the player's own choice in percent. safe: what the notch, round corners and the home bar take away
export function buttonUnit(width, height, size = 100, safe = { top: 0, right: 0, bottom: 0, left: 0 }) {
  const w = width - safe.left - safe.right, h = height - safe.top - safe.bottom;
  const wide = w > h, wanted = (wide ? Math.min(92, Math.max(58, h * 0.215)) : Math.min(92, Math.max(56, w * 0.175))) * size / 100;
  const most = wide ? Math.min((h - 78) / 2.32, (w - 190) / 4.9) : (w - 34) / 4.75;
  return Math.max(38, Math.round(Math.min(wanted, most)));
}
// how big the numbers are drawn: small phones a bit smaller, tablets bigger
export const hudScale = (width, height) => Math.min(1.6, Math.max(0.86, Math.min(width, height) / 390));

const BUZZ = { press: 7, tier: 16, boost: 26, trick: 14, land: 18, count: 12, go: 34 }; // milliseconds
const $ = (id) => document.getElementById(id);

export function setupMobile({ settings, save, readInput, say, race, pause, back, relayout, online }) {
  const { drive, tilt, controls, touchDevice } = readInput, root = document.documentElement;
  const pacer = new Pacer(), portrait = globalThis.matchMedia?.('(orientation: portrait)');
  let upright = false, turning = false, wasDriving = false, awake = null, guarded = false, told = '';
  const get = (key) => option(settings, key);

  // ---- layout
  function safeArea() {
    const s = getComputedStyle($('safe-probe'));
    return { top: parseFloat(s.paddingTop) || 0, right: parseFloat(s.paddingRight) || 0, bottom: parseFloat(s.paddingBottom) || 0, left: parseFloat(s.paddingLeft) || 0 };
  }
  function layout() {
    const on = touchDevice || controls.mode === 'touch';
    root.classList.toggle('mobile', on);
    root.classList.toggle('phone', on && Math.min(innerWidth, innerHeight) < 560);
    root.classList.toggle('upright', on && innerHeight > innerWidth);
    if (!on) return;
    root.style.setProperty('--u', `${buttonUnit(innerWidth, innerHeight, get('touchSize'), safeArea())}px`);
    root.style.setProperty('--mh', hudScale(innerWidth, innerHeight).toFixed(3));
    root.style.setProperty('--see', get('touchOpacity') / 100);
  }
  // Safari tells the new size a moment after turning the phone, sometimes twice
  const settle = () => { layout(); for (const ms of [120, 450]) setTimeout(() => { scrollTo(0, 0); relayout(); layout(); }, ms); };
  addEventListener('resize', layout);
  addEventListener('orientationchange', settle);
  globalThis.visualViewport?.addEventListener('resize', () => { if (Math.abs(visualViewport.scale - 1) < 0.01) layout(); });

  // ---- options
  function apply() {
    Object.assign(drive.options, { steering: get('steering'), autoGas: get('autoGas'), touchSense: get('touchSense'), tiltSense: get('tiltSense') });
    tilt.neutral = Number.isFinite(settings.tiltNeutral) ? settings.tiltNeutral : 0;
    root.classList.toggle('auto-gas', get('autoGas'));
    layout(); refresh();
  }
  const TILT_SAYS = {
    waiting: 'Looking for the motion sensor…', asking: 'Tap Allow to let the game feel you tilt your phone.', tap: 'Tap anywhere to switch tilt steering on.',
    on: 'Tilt steering is on. The steering buttons are hidden while you race.',
    denied: 'Your phone said no to motion access, so touch steering is on. To try again: close this tab, open the game again and tap Allow.',
    missing: 'No motion sensor found, so touch steering stays on.',
  };
  function refresh() {
    const wants = get('steering') === 'tilt';
    root.classList.toggle('tilting', drive.tilting);
    for (const b of document.querySelectorAll('[data-steer]')) b.setAttribute('aria-pressed', String(b.dataset.steer === get('steering')));
    $('tilt-settings').hidden = !wants; $('touch-sense-row').hidden = drive.tilting;
    $('tilt-status').textContent = wants ? TILT_SAYS[tilt.state] ?? '' : '';
    const texts = { steering: `Steering: ${wants ? 'tilt' : 'touch'}`, autoGas: `Automatic gas: ${get('autoGas') ? 'on' : 'off'}`, haptics: `Vibration: ${get('haptics') ? 'on' : 'off'}`,
      autoFullscreen: `Fullscreen: ${get('autoFullscreen') ? 'on' : 'off'}`, saver: `Frame rate: ${get('saver') ? '60, stays cool' : 'as fast as it can'}` };
    for (const b of document.querySelectorAll('[data-mobile]')) {
      const key = b.dataset.mobile;
      if (texts[key]) b.textContent = texts[key];
      if (key === 'calibrate') b.disabled = !tilt.on;
      if (key === 'haptics') b.hidden = !navigator.vibrate;
      if (key === 'autoFullscreen') b.hidden = !root.requestFullscreen;
    }
    document.querySelector('#pause [data-mobile=calibrate]').hidden = !tilt.on;
    for (const [id, key, unit] of SLIDERS) { $(id).value = get(key); $(id).nextElementSibling.textContent = `${get(key)}${unit}`; }
    $('touch-hints').textContent = hint();
  }
  const SLIDERS = [['tilt-sense', 'tiltSense', ''], ['touch-sense', 'touchSense', ''], ['touch-size', 'touchSize', '%'], ['touch-opacity', 'touchOpacity', '%']];
  const standalone = () => navigator.standalone === true || !!globalThis.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)')?.matches;
  const hint = () => (!root.requestFullscreen && !standalone() ? 'For real fullscreen: tap Share, then Add to Home Screen.' : '');
  const change = (key, value) => { settings[key] = value; save(); apply(); };

  let previewing = 0;
  function preview() { // see the buttons themselves while changing them
    clearTimeout(previewing);
    $('touch-controls').hidden = false;
    document.body.classList.add('touch-preview');
    previewing = setTimeout(endPreview, 1400);
  }
  function endPreview() {
    clearTimeout(previewing);
    if (!document.body.classList.contains('touch-preview')) return;
    document.body.classList.remove('touch-preview');
    if (!wasDriving) $('touch-controls').hidden = true;
  }
  for (const [id, key] of SLIDERS) $(id).oninput = () => { change(key, +$(id).value); if (id === 'touch-size' || id === 'touch-opacity') preview(); };
  function steerWith(how) {
    change('steering', how);
    if (how === 'tilt') tilt.start(); else tilt.stop();
  }
  function calibrate() {
    const middle = tilt.calibrate();
    if (middle === null) return;
    change('tiltNeutral', middle);
    buzz('tier'); say('Straight ahead set', 1.2);
    $('tilt-status').textContent = 'Got it: this is straight ahead now.';
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-mobile], [data-steer], [data-tab]');
    if (!b) return;
    const what = b.dataset.mobile;
    if (b.dataset.tab) { showTab(b.dataset.tab); return; }
    if (b.dataset.steer) steerWith(b.dataset.steer);
    else if (what === 'steering') steerWith(get('steering') === 'tilt' ? 'touch' : 'tilt');
    else if (what === 'calibrate') calibrate();
    else if (what === 'defaults') { for (const key of [...Object.keys(MOBILE), 'tiltNeutral']) delete settings[key]; save(); tilt.stop(); apply(); preview(); }
    else { change(what, !get(what)); if (what === 'haptics') buzz('boost'); if (what === 'autoFullscreen' && !get(what)) leaveFullscreen(); }
  });
  function showTab(tab) {
    $('settings').dataset.tab = tab;
    for (const b of $('settings-tabs').children) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
    $('settings').scrollTop = 0;
  }
  showTab('touch');
  tilt.onChange = (state) => {
    refresh(); drive.reset();
    if (['denied', 'missing'].includes(state) && race()) say('Touch steering is on', 1.6);
  };

  // ---- fullscreen, landscape, and a screen that stays lit
  function goFullscreen() {
    if (!get('autoFullscreen') || !root.requestFullscreen || document.fullscreenElement || standalone()) { turnScreen(); return; }
    root.requestFullscreen({ navigationUI: 'hide' }).then(turnScreen, () => {});
  }
  const turnScreen = () => { try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not on this phone */ } };
  const leaveFullscreen = () => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && wasDriving && !online()) pause(); settle(); });
  let wanted = false;
  async function stayAwake(on) {
    wanted = on;
    try {
      if (on && !awake && !document.hidden) { awake = 'asking'; awake = await navigator.wakeLock?.request('screen') ?? null; awake?.addEventListener?.('release', () => { awake = null; }); if (!wanted) await stayAwake(false); } // the race was over before the phone answered
      else if (!on && awake?.release) { const lock = awake; awake = null; await lock.release(); }
    } catch { awake = null; }
  }
  // a tap that starts something: the only moment a browser allows fullscreen, and an iPhone asks about its motion sensor
  const STARTS = new Set(['play', 'next', 'resume', 'restart', 'nextrace', 'carryon', 'boardrace', 'host', 'join', 'startonline', 'onlinenext', 'lobby']);
  addEventListener('click', (e) => {
    if (!e.isTrusted || !root.classList.contains('mobile')) return;
    if (get('steering') === 'tilt' && ['off', 'tap'].includes(tilt.state) && !e.target.closest?.('[data-steer], [data-mobile]')) tilt.start();
    if (STARTS.has(e.target.closest?.('[data-do]')?.dataset.do) || e.target.closest?.('.card')) goFullscreen();
  }, true);

  // ---- things a browser does that a game shouldn't
  for (const name of ['gesturestart', 'gesturechange']) document.addEventListener(name, (e) => { if (root.classList.contains('mobile')) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', (e) => { if (wasDriving) e.preventDefault(); });
  // the back gesture pauses the race or goes one menu back, it doesn't throw you out of the game
  const guard = () => { if (!guarded) { guarded = true; history.pushState({ driftCritters: true }, ''); } };
  if (touchDevice) addEventListener('popstate', () => {
    if (!guarded) return;
    guarded = false;
    if (back()) guard();
  });

  // ---- turn your phone
  $('rotate-stay').onclick = () => { upright = true; };
  // called every frame. driving: a race with touch controls is on screen. Returns whether the race has to wait
  let readyAt = 0;
  function update(now, driving, screenName) {
    const sideways = !portrait?.matches, ask = driving && !sideways && !upright;
    if (ask !== turning) {
      turning = ask;
      $('rotate').hidden = !ask;
      readInput.clearTouch();
      if (!ask && driving && !online() && race()?.time > 0) { readyAt = now + 1300; say('Ready?', 1.2); }
    }
    if (driving !== wasDriving) {
      wasDriving = driving;
      if (driving) { endPreview(); layout(); }
      stayAwake(driving);
    }
    if (touchDevice && screenName !== 'title' && screenName !== 'loading') guard();
    const state = `${drive.tilting}${tilt.state}`;
    if (state !== told) { told = state; refresh(); }
    if (drive.tilting && (screenName === 'settings' || (driving && !ask))) {
      if (screenName === 'settings') tilt.read(get('tiltSense'), now); // nobody else is reading it
      const turned = Math.max(-1, Math.min(1, screenName === 'settings' ? steerNow() : drive.lastSteer ?? 0)), shift = `${Math.round(-turned * 50)}%`;
      const dial = (screenName === 'settings' ? $('tilt-meter') : $('tilt-dial')).firstElementChild;
      if (dial.dataset.at !== shift) { dial.dataset.at = shift; dial.style.left = `calc(50% + ${shift})`; }
    }
    if ($('tilt-dial').hidden === drive.tilting) $('tilt-dial').hidden = !drive.tilting;
    return (ask || now < readyAt) && !online();
  }
  const steerNow = () => tilt.read(get('tiltSense'), performance.now());

  // ---- your kart, on the Drift button
  let tier = 0, charge = -1, word = '', air = false;
  function show(car, time) {
    const flying = !car.grounded && car.airTime > 0.12 && !(car.carryLeft > 0), says = time < 0 && get('autoGas') ? 'Rev' : flying ? 'Trick' : car.drifting && car.tier ? 'Let go!' : 'Drift';
    if (says !== word) { word = says; $('drift-word').textContent = says; }
    if (flying !== air) { air = flying; $('touch-controls').classList.toggle('flying', air); }
    if (car.tier !== tier) { tier = car.tier; $('touch-controls').dataset.tier = tier; if (tier) buzz('tier'); }
    const full = Math.round(Math.min(1, car.charge / show.most) * 25) * 4;
    if (full !== charge) { charge = full; $('drift-ring').style.strokeDashoffset = 100 - full; }
  }
  show.most = 2.8; // seconds, set from TUNING.boostCharge in main.js
  function buzz(what, power = 1) {
    if (!get('haptics') || controls.mode !== 'touch') return;
    try { navigator.vibrate?.(Math.round((BUZZ[what] ?? 10) * power)); } catch { /* not allowed yet */ }
  }
  readInput.onPress = () => buzz('press');

  apply();
  if (get('steering') === 'tilt' && touchDevice) tilt.start(); // an iPhone may say no until the first tap, see the click above
  return { update, show, buzz, layout, refresh, pacer, touchDevice, saver: () => get('saver'), get on() { return touchDevice; }, get turning() { return turning; } };
}
