// A whole online lobby without browsers: the real Lobby, NetKart and Race, but a pretend internet and a pretend clock.
// So a minute of racing over a bad line takes a second or two, and goes the same way every time.
import { mock } from 'node:test';
globalThis.location ??= { search: '' };
export const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

let current = null, everyPeer = null;
export class Internet {
  constructor({ delay = 25, jitter = 0, loss = 0, seed = 7 } = {}) {
    Object.assign(this, { delay, jitter, loss, random: dice(seed), time: 0, post: [], peers: new Map(), cut: new Set(), bytes: 0, made: 0 });
    current = this;
    this.Peer = everyPeer;
  }
  static peer() {
    return class {
      constructor(id, options) {
        const net = this.net = current;
        if (id && typeof id === 'object') { options = id; id = undefined; }
        this.id = id ?? `guest-${++net.made}`; this.on_ = {}; this.conns = []; this.destroyed = this.disconnected = this.open = false;
        net.later(20, () => {
          if (this.destroyed) return;
          if (net.peers.has(this.id)) { this.emit('error', Object.assign(new Error(`ID "${this.id}" is taken`), { type: 'unavailable-id' })); return; }
          net.peers.set(this.id, this); this.open = true; this.emit('open', this.id);
        });
      }
      on(name, f) { (this.on_[name] ??= []).push(f); }
      once(name, f) { const g = (...a) => { this.on_[name] = this.on_[name].filter((x) => x !== g); f(...a); }; this.on(name, g); }
      emit(name, ...a) { for (const f of [...(this.on_[name] ?? [])]) f(...a); }
      connect(id) {
        const { net } = this;
        const mine = net.line(this, id);
        net.later(net.delay * 3, () => {
          const other = net.peers.get(id);
          if (net.cut.has(this.id)) return;
          if (!other) { this.emit('error', Object.assign(new Error(`Could not connect to peer ${id}`), { type: 'peer-unavailable' })); return; }
          if (net.cut.has(id) || mine.over) return;
          const theirs = net.line(other, this.id);
          mine.other = theirs; theirs.other = mine;
          other.emit('connection', theirs);
          for (const c of [mine, theirs]) net.later(net.delay, () => { if (!c.over) { c.open = true; for (const l of c.lanes) l.readyState = 'open'; c.emit('open'); } });
        });
        return mine;
      }
      reconnect() { this.disconnected = false; }
      destroy() { if (this.destroyed) return; this.destroyed = true; this.open = false; const { net } = this; if (net.peers.get(this.id) === this) net.peers.delete(this.id); for (const c of this.conns) c.close(); }
    };
  }
  later(ms, f) { this.post.push({ at: this.time + ms, f, n: this.post.n = (this.post.n ?? 0) + 1 }); }
  // one connection as PeerJS gives it, with room for the fast lane next to it
  line(owner, peer) {
    const net = this;
    const c = { peer, open: false, over: false, lanes: [], on_: {}, inOrder: 0,
      on(name, f) { (c.on_[name] ??= []).push(f); }, emit(name, ...a) { for (const f of c.on_[name] ?? []) f(...a); },
      blocked: () => net.cut.has(owner.id) || net.cut.has(peer),
      send(m) { // arrives for sure and in order, even when that takes a while
        const copy = structuredClone(m), go = () => { if (c.over || !c.other || c.other.over) return; if (c.blocked()) { net.later(100, go); return; } c.other.emit('data', copy); };
        c.inOrder = Math.max(c.inOrder + 0.01, net.time + net.delay + net.random() * net.jitter);
        net.later(c.inOrder - net.time, go);
      },
      close() { if (c.over) return; c.over = true; c.open = false; for (const l of c.lanes) l.readyState = 'closed'; const { other } = c; if (other && !c.blocked()) net.later(net.delay, () => other.close()); net.later(0, () => c.emit('close')); },
      peerConnection: { createDataChannel() {
        const lane = { readyState: 'connecting', bufferedAmount: 0, close() { lane.readyState = 'closed'; },
          send(bytes) { net.bytes += bytes.byteLength; if (c.blocked() || net.random() < net.loss) return; const copy = bytes.slice().buffer; net.later(net.delay + net.random() * net.jitter, () => { const l = c.other?.lanes[0]; if (l?.readyState === 'open') l.onmessage?.({ data: copy }); }); } };
        c.lanes.push(lane); return lane;
      } } };
    owner.conns.push(c);
    return c;
  }
}

everyPeer = Internet.peer(); // online.js keeps the first one it gets

// everybody's computer: a lobby and, once it starts, a race
export class Table {
  constructor(options) {
    this.net = new Internet(options); this.seats = [];
    mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
    this.clock = performance.now; performance.now = () => this.net.time;
  }
  async open(makeRace) { this.makeRace = makeRace; globalThis.window = { ...(globalThis.window ?? {}), peerjs: { Peer: this.net.Peer } }; ({ Lobby: this.Lobby } = await import('../../js/online.js')); return this; }
  seat(name) {
    const seat = { name, notes: [], left: null, race: null, frames: true, slowLoad: 0, results: 0 };
    seat.lobby = new this.Lobby({ name, driver: 'cat', vehicle: 'kart' }, { change() {}, voted: () => {}, go() {}, promoted() { seat.promoted = true; }, round() { seat.results++; }, ended() { seat.ended = true; }, note: (t) => seat.notes.push(t), left: (r) => { seat.left = r; seat.lobby.close(); },
      pulse: () => { if (!seat.frames) this.drive(seat); }, // a page in the background only gets these
      start: (setup) => { seat.race = null; const load = () => { seat.race = this.makeRace(setup, seat.lobby.id); seat.lobby.attach(seat.race); seat.lobby.loaded(); }; if (seat.slowLoad) setTimeout(load, seat.slowLoad); else load(); } });
    this.seats.push(seat);
    return seat;
  }
  drive(seat) {
    const { race, lobby } = seat;
    if (!race || lobby.closed || !lobby.going) return;
    race.onlinePlayers = lobby.players;
    for (let n = 0, owed = lobby.owed(race); owed >= 1 / 60 && n < 30; n++, owed -= 1 / 60) { race.step({ throttle: 0, brake: 0, steer: 0 }, 1 / 60); for (const r of race.racers) r.car.events.length = 0; race.events.length = 0; }
    lobby.tick();
  }
  // lets time go by. look(): every picture
  async pass(seconds, look) {
    const { net } = this, step = 1000 / 60, end = net.time + seconds * 1000;
    while (net.time < end - 1) {
      net.time += step;
      net.post.sort((a, b) => a.at - b.at || a.n - b.n);
      while (net.post.length && net.post[0].at <= net.time) { net.post.shift().f(); for (let k = 0; k < 6; k++) await null; } // as in a browser: promises get their turn after every message
      mock.timers.tick(step);
      for (const seat of this.seats) if (seat.frames) this.drive(seat);
      look?.();
      for (let k = 0; k < 3; k++) await new Promise((r) => { setImmediate(r); });
    }
  }
  async gather(names) {
    const [first, ...rest] = names.map((n) => this.seat(n)), hosting = first.lobby.host();
    await this.pass(0.2); await hosting;
    const joins = rest.map((s) => s.lobby.join(first.lobby.code));
    await this.pass(1.5); await Promise.all(joins);
    return this.seats;
  }
  // a race that everybody but a slow loader is in
  async race(setup) { this.seats.find((s) => s.lobby.isHost).lobby.start(setup); await this.pass(0.6); }
  close() { for (const s of this.seats) s.lobby.close(); performance.now = this.clock; mock.timers.reset(); }
}
