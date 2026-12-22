// The kind of graphics chip, from the name the browser gives it: 'none' = drawn by the processor anyway, 'strong' = a gaming card
export function chip(gl) {
  let name = '';
  try { const more = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''); } catch { /* hidden by the browser */ }
  if (/swiftshader|llvmpipe|basic render|software/i.test(name)) return 'none';
  if (/geforce|rtx|gtx|quadro|radeon (rx|pro)|arc\(?.* a\d|apple m\d/i.test(name)) return 'strong';
  return 'ordinary';
}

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
const ORDER = CHOICES.slice(1), STORE = 'drift-critters-graphics', STARTING = 'drift-critters-starting';
const SHADOW_ORDER = ['off', 'low', 'high'];
const lower = (level) => ORDER[Math.max(0, ORDER.indexOf(level) - 1)];

export class Graphics {
  constructor({ choice = 'auto', weak = false, storage = null, onChange = () => {} } = {}) {
    Object.assign(this, { storage, onChange, times: [], slowWindows: 0, rows: LEVELS.simple.rows });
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
    this.times.length = this.slowWindows = 0;
    this.onChange();
  }

  // first visit on something that isn't a gaming computer: start in the middle
  startAt(level) { if (this.first && !this.crashed && ORDER.indexOf(level) < ORDER.indexOf(this.auto)) this.auto = level; }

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
  frame(ms) {
    if ((this.choice !== 'auto' && !this.soft) || ms > GOVERNOR.ignore) return;
    this.times.push(ms);
    if (this.times.length < GOVERNOR.frames) return;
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

  // remembered while a race starts, forgotten once it runs or the page is left on purpose
  starting() { this.write(STARTING, this.level); }
  running() { this.write(STARTING, null); }
}
