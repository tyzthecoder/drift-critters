// Everything the game remembers between visits is written through here. A browser gives a page about 5 MB and then refuses, and the
// recorded ghosts are by far the biggest: without care a full drawer of ghosts meant that coins and records silently weren't kept either.
// Nothing is ever thrown away to make room: ghosts are only packed smaller, and a new one that would leave no room for the rest isn't kept.
const GHOST = /^drift-critters-ghost-/, RESERVE = 60000; // letters always left for coins, records, settings and the career
const box = (storage) => { try { return storage ?? globalThis.localStorage ?? null; } catch { return null; } }; // blocked in some private windows
const keysOf = (storage) => { const out = []; for (let i = 0; i < (storage.length ?? 0); i++) { const k = storage.key?.(i); if (k) out.push(k); } return out; };

export function peek(key, storage) { try { return box(storage)?.getItem(key) ?? null; } catch { return null; } }
export function forget(key, storage) { try { box(storage)?.removeItem(key); } catch { /* private window */ } }
// true when it was really written
export function keep(key, text, storage) {
  const at = box(storage);
  if (!at) return false;
  const put = () => { try { at.setItem(key, text); return true; } catch { return false; } };
  if (put()) return true;
  try { return packGhosts(at) && put(); } catch { return false; } // full: is there anything that can be stored smaller?
}
// the same for something big that you can miss: only when there is plenty of room left after it
export function keepBig(key, text, storage) {
  const old = peek(key, storage), spare = 'drift-critters-room';
  if (!keep(key, text, storage)) return false;
  const room = keep(spare, ' '.repeat(RESERVE), storage);
  forget(spare, storage);
  if (!room) { if (old === null) forget(key, storage); else keep(key, old, storage); }
  return room;
}

// What is stored under a key. Damaged text (a computer that crashed while writing, a newer version) is put aside first instead of being
// overwritten by the next save, so it can still be repaired.
export function setAside(key, storage) {
  const raw = peek(key, storage);
  if (raw && peek(`${key}-damaged`, storage) !== raw) keep(`${key}-damaged`, raw, storage);
}
export function readJson(key, storage) {
  const raw = peek(key, storage);
  if (raw === null) return null;
  try { return JSON.parse(raw); } catch { setAside(key, storage); return null; }
}

// ---- ghosts: twenty pictures a second of 15 or 16 numbers, each stored as the difference with the one before. A third of the size, and exactly the same numbers
const SCALE = [100, 100, 100, 1000, 1000, 1000, 1000, 100, 10, 1, 1, 100, 1, 1, 1, 1];
export function packFrames(frames) {
  if (!Array.isArray(frames) || !frames.length) return null;
  const bytes = [], before = new Array(SCALE.length).fill(0);
  for (const f of frames) {
    if (!Array.isArray(f) || f.length < 15 || f.length > 16) return null;
    for (let i = 0; i < SCALE.length; i++) {
      const x = f[i] ?? 0, n = Math.round(x * SCALE[i]);
      if (!Number.isFinite(x) || Math.abs(n) > 1e8 || n / SCALE[i] !== x + 0) return null; // not one of ours: stays as it is
      let d = n - before[i]; before[i] = n;
      for (d = d < 0 ? -d * 2 - 1 : d * 2; d > 127; d = Math.floor(d / 128)) bytes.push(d % 128 + 128);
      bytes.push(d);
    }
  }
  let raw = '';
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.slice(i, i + 8192));
  return btoa(raw);
}
export function unpackFrames(text) {
  const raw = atob(text), frames = [], before = new Array(SCALE.length).fill(0);
  let at = 0;
  while (at < raw.length) {
    const f = [];
    for (let i = 0; i < SCALE.length; i++) {
      let d = 0, size = 1, byte;
      do { if (at >= raw.length) return frames; byte = raw.charCodeAt(at++); d += (byte % 128) * size; size *= 128; } while (byte > 127);
      before[i] += d % 2 ? -(d + 1) / 2 : d / 2;
      f.push(before[i] / SCALE[i]);
    }
    if (!f[15]) f.pop(); // no trick going on
    frames.push(f);
  }
  return frames;
}
export function packGhost(ghost) {
  const { frames, ...rest } = ghost ?? {}, packed = packFrames(frames);
  return packed ? { ...rest, packed } : ghost;
}
export function unpackGhost(ghost) {
  if (!ghost || typeof ghost.packed !== 'string') return ghost;
  const { packed, ...rest } = ghost;
  try { return { ...rest, frames: unpackFrames(packed) }; } catch { return { ...rest, frames: [] }; }
}

// making room: true when something got smaller
function packGhosts(storage) {
  let made = false;
  for (const key of keysOf(storage).filter((k) => GHOST.test(k))) {
    const text = storage.getItem(key); let smaller;
    try { smaller = JSON.stringify(packGhost(JSON.parse(text))); } catch { continue; }
    if (smaller.length < text.length) { storage.setItem(key, smaller); made = true; }
  }
  return made;
}
