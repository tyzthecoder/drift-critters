// One connection to another player, over WebRTC (PeerJS introduces the two). It has two lanes:
// - send(): messages that must arrive, in order: votes, the start, laps, results.
// - fast(): where the karts are. A lost one is never sent again: a newer one is on its way already. When the line can't keep
//   up they are left out instead of piling up, which used to put everybody seconds behind.
// It also measures the connection: how long there and back, how steady, how much gets lost, and how long it has been silent.
import { NetClock, newer, PING, PONG } from './net-packets.js?v=20261228-clubhouse';

export const LINK = {
  lane: 77,           // number of the fast lane, the same on both sides
  full: 1400,         // bytes still waiting to go out: more than this and the next packet is skipped
  ping: 500,          // milliseconds between two measurements
  slowest: 3.2,       // times fewer packets on a bad line, at most
  opens: 4000,        // milliseconds the fast lane gets to open. After that everything goes over the other one
};
const now = () => performance.now();

export class Link {
  // events: { message(link, m), packet(link, view), closed(link) }
  constructor(conn, events) {
    Object.assign(this, { conn, events, peer: conn.peer, heard: now(), clock: new NetClock(), lost: 0, seq: 0, seen: -1, slow: 1, skipped: 0, over: false, lastSent: -Infinity, pinged: -Infinity });
    conn.on('data', (m) => {
      this.heard = now();
      if (m?.type === 'fast' && Array.isArray(m.data)) { if (m.data.length) this.receive(new Uint8Array(m.data).buffer); } // a browser without the fast lane
      else if (m && typeof m === 'object') events.message(this, m);
    });
    conn.on('close', () => this.end());
    conn.on('error', () => { if (!conn.open) this.end(); }); // one message that didn't go is no reason to hang up
    this.openLane();
  }
  openLane() {
    try {
      const pc = this.conn.peerConnection;
      this.lane = pc?.createDataChannel?.('karts', { negotiated: true, id: LINK.lane, ordered: false, maxRetransmits: 0 }) ?? null;
      if (!this.lane) return;
      this.lane.binaryType = 'arraybuffer';
      this.lane.onmessage = (e) => { if (e.data instanceof ArrayBuffer && e.data.byteLength) this.receive(e.data); };
      this.lane.onerror = () => {}; // closing says enough
    } catch { this.lane = null; } // a very old browser: everything over the other lane
  }
  get open() { return !this.over && !!this.conn.open; }
  get silent() { return now() - this.heard; } // milliseconds
  get rtt() { return this.clock.rtt; }

  send(message) {
    if (!this.open) return false;
    try { this.conn.send(message); return true; } catch { return false; }
  }
  // true when it went. bytes: an ArrayBuffer view
  fast(bytes) {
    if (!this.open) return false;
    const { lane } = this;
    if (lane?.readyState === 'open') {
      if (lane.bufferedAmount > LINK.full) { this.skipped++; this.slow = Math.min(LINK.slowest, this.slow * 1.15); return false; }
      try { lane.send(bytes); this.lastSent = now(); return true; } catch { return false; }
    }
    if (lane && lane.readyState !== 'closed' && now() - (this.since ??= now()) < LINK.opens) return false; // it opens in a moment
    const waiting = this.conn.dataChannel?.bufferedAmount ?? 0;
    if (waiting > LINK.full) { this.skipped++; this.slow = Math.min(LINK.slowest, this.slow * 1.15); return false; }
    this.lastSent = now();
    return this.send({ type: 'fast', data: Array.from(bytes) });
  }
  receive(buffer) {
    this.heard = now();
    const view = new DataView(buffer), kind = view.getUint8(0);
    if (kind === PING && view.byteLength >= 9) {
      const back = this.reply ??= new DataView(new ArrayBuffer(17));
      back.setUint8(0, PONG); back.setFloat64(1, view.getFloat64(1)); back.setFloat64(9, this.time?.() ?? now());
      this.fast(new Uint8Array(back.buffer));
    } else if (kind === PONG && view.byteLength >= 17) this.answered(view.getFloat64(1), view.getFloat64(9));
    else this.events.packet(this, view);
  }
  answered(sent, there) {
    const { clock } = this;
    clock.add(sent, there, now());
    this.unanswered = 0;
    // the line fills up when answers take far longer than the quickest one did
    if (clock.rtt > clock.base + 140 + clock.base * 0.5) this.slow = Math.min(LINK.slowest, this.slow * 1.25); else this.slow = Math.max(1, this.slow - 0.12);
  }
  // counts packets that never came
  count(seq) {
    if (this.seen < 0) { this.seen = seq; return; }
    if (!newer(seq, this.seen)) return;
    const missing = ((seq - this.seen) & 0xffff) - 1;
    this.seen = seq;
    if (missing > 60) return; // a pause, not a loss
    for (let i = 0; i < missing; i++) this.lost += (1 - this.lost) * 0.02;
    this.lost += (0 - this.lost) * 0.02;
  }
  ping() {
    const time = now();
    if (time - this.pinged < (this.clock.samples.length < 6 ? 120 : LINK.ping)) return;
    this.pinged = time; this.unanswered = (this.unanswered ?? 0) + 1;
    const out = this.ask ??= new DataView(new ArrayBuffer(9));
    out.setUint8(0, PING); out.setFloat64(1, time);
    this.fast(new Uint8Array(out.buffer));
  }
  // good, fair, poor or gone
  quality() {
    const { rtt, jitter } = this.clock;
    if (!this.open || this.silent > 1600) return 'gone';
    if (rtt > 280 || jitter > 70 || this.lost > 0.12 || this.slow > 2) return 'poor';
    return rtt > 150 || jitter > 30 || this.lost > 0.04 ? 'fair' : 'good';
  }
  end() { if (this.over) return; this.over = true; this.events.closed(this); }
  // quiet: we know, don't tell us that it closed
  close(quiet = true) {
    if (quiet) this.over = true;
    try { this.lane?.close(); } catch { /* it is closed */ }
    if (this.lane) this.lane.onmessage = null;
    try { this.conn.close(); } catch { /* it is closed */ }
  }
}

// A clock that keeps ticking while the page is in the background, where a browser stops drawing and slows down its timers:
// that used to stop the whole race for everybody when the host looked at another tab.
export class Ticker {
  constructor(every, tick) {
    try {
      this.url = URL.createObjectURL(new Blob([`setInterval(function(){postMessage(0)},${every})`], { type: 'text/javascript' }));
      this.worker = new Worker(this.url);
      this.worker.onmessage = () => tick();
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.timer ??= setInterval(tick, every); };
    } catch { this.timer = setInterval(tick, every); }
  }
  stop() { this.worker?.terminate(); this.worker = null; clearInterval(this.timer); if (this.url) URL.revokeObjectURL(this.url); this.url = null; }
}
