// The kind of graphics chip, from the name the browser gives it: 'none' = drawn by the processor anyway, 'strong' = a gaming card
export function chip(gl) {
  let name = '';
  try { const more = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''); } catch { /* hidden by the browser */ }
  if (/swiftshader|llvmpipe|basic render|software/i.test(name)) return 'none';
  if (/geforce|rtx|gtx|quadro|radeon (rx|pro)|arc\(?.* a\d|apple m\d/i.test(name)) return 'strong';
  return 'ordinary';
}
// Phones and tablets: which level to begin with. They step down and climb back by themselves after that.
export function phoneLevel(name = '', memory = 8) {
  if (memory <= 2 || /adreno.* [2-5]\d\d|mali-(4|t|g3|g5[12])|powervr|videocore/i.test(name)) return 'lowest';
  if (/apple gpu|apple a\d|apple m\d|adreno.* (6[4-9]\d|[78]\d\d)|mali-g(7[1-9]|[67]\d\d)|immortalis|xclipse/i.test(name) && memory > 3) return 'medium';
  return 'low';
}
export const cardName = (gl) => { try { const more = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''); } catch { return ''; } };

// How heavy the picture may be. 'auto' starts gently on consoles and phones, and steps down by itself when the game
// runs slowly or the browser ran out of graphics memory last time. Settings > Graphics picks one by hand.
//   lean: everything that stands still is melted together, see lean.js. smooth: smooth edges
//   rows: most pixel rows drawn, however sharp the screen is. post: glow and smooth edges. detail: grass, fans, leaves, smoke (0..1)
export const LEVELS = {
  simple: { rows: 300, post: false, shadows: 'off', detail: 0, lean: true }, // only together with js/soft-renderer.js
  lowest: { rows: 480, post: false, shadows: 'off', detail: 0, lean: true },
  low: { rows: 640, post: false, shadows: 'off', detail: 0.25, lean: true },
  medium: { rows: 864, post: false, shadows: 'off', detail: 0.6, lean: true, smooth: true },
  high: { rows: 1440, post: true, shadows: 'high', detail: 1, smooth: true },
};
export const CHOICES = ['auto', 'lowest', 'low', 'medium', 'high'];
export const GOVERNOR = {
  best: 1000 / 120, // frames this quick are the goal, or as quick as the screen can show them (most screens: 60 a second)
  slow: 1.35,    // times slower than the goal is too slow...
  awful: 2.8,    // ...and this much drops two levels straight away
  frames: 45,    // ...for most of this many frames...
  windows: 2,    // ...this many times in a row, and the picture steps down one level
  ignore: 400,   // a longer pause than this is loading or another window, not slowness
};
// Phones get warm, and then slow. So there the sharpness gives way first, a little at a time and hardly visible, a whole level only
// after that, and it all comes back once the phone keeps up again.
export const PHONE = {
  slow: 1.22,        // times slower than 60 frames a second is too slow
  windows: 2,        // measured this many times in a row
  step: 0.12,        // this much less sharp each time...
  least: 0.7,        // ...down to here, then a lighter level (which starts at `fresh`)
  fresh: 0.88,
  bottom: 0.55,      // on the very lightest level it may go down to this
  calm: 10,          // seconds without trouble before it gets a step sharper again
  patience: 160,     // it waits twice as long after every time that didn't work out, up to this many seconds
  climb: 45,         // seconds at full sharpness before the next race tries a better level
};
const ORDER = CHOICES.slice(1), STORE = 'drift-critters-graphics', STARTING = 'drift-critters-starting', TRIED = 'drift-critters-graphics-tried';
const SHADOW_ORDER = ['off', 'low', 'high'];
const lower = (level) => ORDER[Math.max(0, ORDER.indexOf(level) - 1)];

export class Graphics {
  constructor({ choice = 'auto', weak = false, mobile = false, storage = null, onChange = () => {} } = {}) {
    Object.assign(this, { storage, onChange, mobile, calm: 0, wait: PHONE.calm, raisedAt: Infinity, drops: 0, times: [], slowWindows: 0, rows: LEVELS.simple.rows });
    const saved = this.read(STORE);
    this.first = !ORDER.includes(saved);
    this.scale = 1;            // share of the level's pixel rows, for when the lightest level is still too slow
    this.screen = 1000 / 60;   // milliseconds between two pictures on this screen, as far as we've seen
    this.auto = this.first ? (weak ? 'low' : 'high') : saved;
    this.choice = CHOICES.includes(choice) ? choice : 'auto';
    // last time the game never got going: the browser most likely ran out of memory
    if (this.read(STARTING)) { this.crashed = true; this.stepDown(false); this.write(STARTING, null); }
  }

  read(key) { try { return this.storage?.getItem(key) ?? null; } catch { return null; } }
  write(key, value) { try { if (value === null) this.storage?.removeItem(key); else this.storage?.setItem(key, value); } catch { /* private window */ } }

  get level() { return this.soft ? 'simple' : this.choice === 'auto' ? this.auto : this.choice; }
  get now() {
    if (this.soft) return { ...LEVELS.simple, rows: this.rows };
    return this.scale === 1 ? LEVELS[this.level] : { ...LEVELS[this.level], rows: Math.round(LEVELS[this.level].rows * this.scale) };
  }
  get goal() { return Math.max(GOVERNOR.best, Math.min(1000 / 60, this.screen)); }
  shadows(wanted) { return SHADOW_ORDER[Math.min(SHADOW_ORDER.indexOf(wanted), SHADOW_ORDER.indexOf(this.now.shadows))]; }

  choose(choice) {
    this.choice = choice;
    this.scale = 1;
    this.calm = this.drops = 0; this.locked = false;
    this.times.length = this.slowWindows = 0;
    this.onChange();
  }

  // first visit on something that isn't a gaming computer: start in the middle
  startAt(level) { if (this.first && !this.crashed && ORDER.indexOf(level) < ORDER.indexOf(this.auto)) this.auto = level; }

  // a phone whose graphics chip we know: begin where it belongs
  startPhone(level) { if (this.first && !this.crashed && this.mobile) this.auto = level; }

  // one level lighter, also when somebody picked a heavy one by hand and it crashed
  stepDown(tell = true) {
    const next = lower(this.level);
    if (next === this.level) return false;
    this.auto = next;
    this.choice = 'auto';
    this.write(STORE, next);
    this.times.length = this.slowWindows = 0;
    if (tell) this.onChange();
    return true;
  }

  // milliseconds since the last frame, only while really driving
  // work: milliseconds of it the game itself was busy, only used on phones
  frame(ms, work = 0) {
    if ((this.choice !== 'auto' && !this.soft) || ms > GOVERNOR.ignore) return;
    this.times.push(ms);
    this.work = (this.work ?? work) * 0.95 + work * 0.05;
    if (this.times.length < GOVERNOR.frames) return;
    if (this.mobile && !this.soft) { this.phoneWindow(); return; }
    this.times.sort((a, b) => a - b);
    const middle = this.times[GOVERNOR.frames >> 1];
    this.screen = Math.min(this.screen, Math.max(4, this.times[GOVERNOR.frames >> 2])); // a quarter of the frames were at least this quick
    this.times.length = 0;
    const slow = middle > this.goal * GOVERNOR.slow;
    this.slowWindows = slow ? this.slowWindows + 1 : 0;
    if (this.soft) { // nothing left to switch off, only fewer pixels
      if (slow && this.rows > 180) { this.rows = Math.max(180, Math.round(this.rows * 0.8)); this.onChange(); }
      return;
    }
    if (middle > this.goal * GOVERNOR.awful && this.level !== 'lowest') { this.stepDown(false); this.stepDown(false); this.onChange(); } // no point in waiting
    else if (this.level === 'lowest' && this.scale <= 0.6 && middle > this.goal * GOVERNOR.awful) this.hopeless = true; // drawing without WebGL can't be worse
    else if (this.slowWindows >= GOVERNOR.windows && !this.stepDown() && this.scale > 0.6) { this.scale = Math.max(0.6, this.scale - 0.15); this.slowWindows = 0; this.onChange(); }
  }

  phoneWindow() {
    const goal = 1000 / 60, seconds = this.times.reduce((a, b) => a + b, 0) / 1000;
    this.times.sort((a, b) => a - b);
    const n = this.times.length, middle = this.times[n >> 1], late = this.times[Math.floor(n * 0.85)], early = this.times[Math.floor(n * 0.15)];
    this.times.length = 0;
    // battery saver on an iPhone draws 30 pictures a second whatever the game does: uglier graphics wouldn't change that
    const steady30 = early > 30 && middle > 32 && middle < 34.8 && late < 37 && this.work < 14;
    if (this.locked && steady30) return;
    this.locked = false;
    if (middle > goal * PHONE.slow || late > goal * 1.9) {
      this.calm = 0;
      if (++this.slowWindows < PHONE.windows && middle < goal * GOVERNOR.awful) return;
      this.slowWindows = 0;
      if (this.raisedAt < PHONE.calm * 1.5) this.wait = Math.min(PHONE.patience, this.wait * 2); // that was too sharp
      this.raisedAt = Infinity;
      if (steady30 && ++this.drops > 2) { this.locked = true; this.scale = 1; this.onChange(); return; }
      this.lighten(middle > goal * GOVERNOR.awful);
      return;
    }
    this.slowWindows = this.drops = 0;
    this.calm += seconds; this.raisedAt += seconds;
    if (this.scale < 1 && this.calm >= this.wait) {
      this.scale = Math.min(1, this.scale + PHONE.step);
      this.calm = this.raisedAt = 0;
      this.onChange();
    }
  }
  lighten(awful) {
    if (this.level === 'lowest') {
      if (this.scale > PHONE.bottom) { this.scale = Math.max(PHONE.bottom, this.scale - PHONE.step); this.onChange(); }
      else if (awful) this.hopeless = true;
      return;
    }
    if (!awful && this.scale - PHONE.step >= PHONE.least - 0.01) { this.scale -= PHONE.step; this.onChange(); return; }
    if (this.trying === this.level) this.write(TRIED, `${this.read(TRIED) ?? ''} ${this.level}`); // tried it and it was too much: not again
    this.trying = null;
    this.stepDown(false);
    this.scale = PHONE.fresh;
    this.onChange();
  }
  // before a race: has it been easy for a while? Then a better level, but never one that was too much before
  promote() {
    if (!this.mobile || this.soft || this.choice !== 'auto' || this.scale < 1 || this.calm < PHONE.climb) return false;
    const next = ORDER[ORDER.indexOf(this.auto) + 1];
    if (!next || next === 'high' || (this.read(TRIED) ?? '').split(' ').includes(next)) return false;
    this.auto = this.trying = next;
    this.calm = 0;
    this.write(STORE, next);
    return true;
  }

  // remembered while a race starts, forgotten once it runs or the page is left on purpose
  starting() { this.write(STARTING, this.level); }
  running() { this.write(STARTING, null); }
}
