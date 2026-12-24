// Testing on this computer: http://localhost:<port>/?dev unlocks every driver, car and upgrade with a billion coins. It does nothing anywhere else.
// It has a save of its own, so it never touches the real one, that save can't be exported, and nothing is sent to the worldwide list.
export const isDev = (at) => !!at && /^https?:$/.test(at.protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(at.hostname) && new URLSearchParams(at.search).has('dev');
export const DEV = isDev(globalThis.location);

// everything the game keeps goes under names of its own
export function apart(real, mark = 'dev:') {
  const mine = () => Array.from({ length: real.length }, (_, i) => real.key(i)).filter((k) => k?.startsWith(mark));
  return { getItem: (k) => real.getItem(mark + k), setItem: (k, v) => real.setItem(mark + k, v), removeItem: (k) => real.removeItem(mark + k),
    key: (i) => mine()[i]?.slice(mark.length) ?? null, get length() { return mine().length; } };
}
if (DEV) {
  try { Object.defineProperty(globalThis, 'localStorage', { value: apart(globalThis.localStorage), configurable: true }); } catch { /* private window: nothing is kept anyway */ }
  const badge = Object.assign(document.createElement('div'), { textContent: 'DEV: everything unlocked, times are not ranked' });
  badge.style.cssText = 'position:fixed;left:50%;bottom:2px;transform:translateX(-50%);z-index:99;padding:1px 8px;font:11px sans-serif;color:#fff;background:#a33c;border-radius:4px;pointer-events:none';
  document.body.append(badge);
}
