// Things newer browsers have built in and older console browsers don't. Only used by js/old-browsers.js.
const add = (on, name, value) => { if (on && !on[name]) Object.defineProperty(on, name, { value, writable: true, configurable: true }); };
const at = function (n) { n = Math.trunc(n) || 0; return this[n < 0 ? this.length + n : n]; };
if (typeof globalThis === 'undefined') window.globalThis = window;
for (const kind of [Array, String, Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array]) add(kind.prototype, 'at', at);
add(Object, 'hasOwn', (o, k) => Object.prototype.hasOwnProperty.call(o, k));
add(Object, 'fromEntries', (list) => { const o = {}; for (const [k, v] of list) o[k] = v; return o; });
add(Array.prototype, 'findLast', function (test) { for (let i = this.length - 1; i >= 0; i--) if (test(this[i], i, this)) return this[i]; });
add(Array.prototype, 'findLastIndex', function (test) { for (let i = this.length - 1; i >= 0; i--) if (test(this[i], i, this)) return i; return -1; });
add(Array.prototype, 'flat', function (d = 1) { return this.reduce((a, v) => a.concat(Array.isArray(v) && d > 1 ? v.flat(d - 1) : v), []); });
add(Array.prototype, 'flatMap', function (f) { return this.map(f).flat(); });
add(String.prototype, 'replaceAll', function (a, b) { return a instanceof RegExp ? this.replace(a, b) : this.split(a).join(typeof b === 'function' ? b(a) : b); });
add(window, 'structuredClone', (v) => JSON.parse(JSON.stringify(v)));
add(window, 'queueMicrotask', (f) => { Promise.resolve().then(f); });
add(Element.prototype, 'replaceChildren', function (...list) { while (this.firstChild) this.removeChild(this.firstChild); this.append(...list); });
add(window.CanvasRenderingContext2D?.prototype, 'roundRect', function (x, y, w, h, r = 0) {
  r = Math.min(Array.isArray(r) ? r[0] : r, w / 2, h / 2);
  this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
});
if (window.crypto && !crypto.randomUUID) crypto.randomUUID = () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
