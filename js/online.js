import { FINAL_SECONDS, RANDOM_MAP, REVEAL_SECONDS, VOTE_SECONDS, voteChoices, voteResult } from './map-vote.js?v=20261229-worldwide';
import { cleanTracks } from './championship.js?v=20261229-worldwide';
import { cleanMods } from './garage-economy.js?v=20261229-worldwide';
import { HEAD_BYTES, KART_BYTES, kartBytes, kartIndex, KARTS, kartTime, readKart, writeKart } from './net-packets.js?v=20261229-worldwide';
import { NetKart } from './net-kart.js?v=20261229-worldwide';
import { Link, Ticker } from './net-link.js?v=20261229-worldwide';

// 7: karts in small timed packets, one race clock for everybody, reconnecting and a new host when the old one is gone. 6: new routes on every map, the sea maps and cups with a fixed list of maps.
// 12: animals, rolling things and mummies wait longer beside the road, by the same clock for everybody.
// 13: everybody's upgrades count.
// Somebody with an older version has to refresh first.
export const PROTOCOL = 13;
// Online lobbies: one player hosts and gets a 4-letter code, friends join with it.
// Browsers talk straight to each other with PeerJS (its free public server only introduces them).
// Everybody drives their own kart and tells the host where it is; the host drives the bots and passes on every kart exactly
// as it came in, never its own smoothed picture of it. See net-link.js (the line), net-packets.js (what goes over it) and
// net-kart.js (what you see). When the host is gone the next player in the list takes over.
export const ONLINE = {
  rate: 30,          // times a second everybody's kart is measured and sent
  far: 90,           // metres: karts further away than this from yours come less often...
  farEvery: 95,      // ...milliseconds between two
  still: 200,        // and one that stands still
  readyWait: 40,     // seconds the host waits for slow loaders before starting anyway. A computer drives for them until they are there
  maxPlayers: 8,     // maximum humans in a lobby (remaining grid spots go to bots)
  countdown: 3,      // seconds, see COUNTDOWN in race.js
  helper: 1500,      // milliseconds without a word from a player before a computer driver helps out
  away: 5000,        // before everybody is told they have connection trouble
  grace: 25000,      // before they lose their place
  loading: 60000,    // a computer that builds a map can be silent for a while
  worry: 4000,       // milliseconds without a word from the host before we look for it
  heir: 9000,        // and before the next player takes over, when nobody knows whether the host is really gone
  giveUp: 60000,
  search: 180000,    // a host that ended up alone keeps looking for the others this long
  catchUp: 3,        // seconds of race that are still caught up with after a hiccup: longer and the rest is skipped
  prefix: 'driftcritters-',
  peerjs: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/+esm',
};

let Peer = null;
// ?peerserver=localhost:9000 uses your own PeerJS server instead of the free public one (for testing)
const custom = new URLSearchParams(location.search).get('peerserver');
const SERVER = custom ? { host: custom.split(':')[0], port: +custom.split(':')[1] || 9000, path: '/', secure: false } : {};
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
const opened = (peer) => new Promise((resolve, reject) => {
  const late = setTimeout(() => { peer.destroy(); reject(new Error('The lobby server doesn\'t answer. Try again in a moment')); }, 15000);
  peer.once('open', () => { clearTimeout(late); resolve(peer); });
  peer.once('error', (error) => { clearTimeout(late); reject(error); });
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.now();
const clean = (me = {}) => ({ name: String(me.name ?? 'Player').slice(0, 12), driver: String(me.driver ?? 'cat'), vehicle: String(me.vehicle ?? 'kart'), mods: cleanMods(me.mods) });

export class Lobby {
  // events: { change(), start(setup), go(), left(reason), round(result), ended(), voted(track), note(text), promoted(), pulse() }
  constructor(me, events) {
    Object.assign(this, { me, events, players: [], track: 'lakeside', mode:'single', cup:'vote', cupTracks:[], shortcuts:true, roundCounter:0, voteCounter:0, vote:null, isHost: false, links: new Map(), ready: new Set(),
      hostId: null, epoch: 0, shift: 0, startAt: 0, waiting: [], strangers: new Set(), lastPulse: now(), told: [], wires: [], closed: false });
    this.lines = { message: (link, m) => this.message(link, m), packet: (link, view) => this.packet(link, view), closed: (link) => this.hungUp(link) };
    this.buffer = new Uint8Array(HEAD_BYTES + KART_BYTES * ONLINE.maxPlayers); this.view = new DataView(this.buffer.buffer);
  }

  // ------------------------------------------------ getting in touch

  async connect() {
    Peer ??= globalThis.window?.peerjs?.Peer; // tests can load it first
    if (!Peer) { try { ({ Peer } = await import('./vendor/peerjs.js?v=20261229-worldwide')); } catch { ({ Peer } = await import(ONLINE.peerjs)); } }
    this.ticker ??= new Ticker(40, () => this.pulse());
    if (!this.leaving) { this.leaving = () => this.close(); globalThis.addEventListener?.('pagehide', this.leaving); }
  }

  async host() {
    await this.connect();
    for (let tries = 0; !this.peer; tries++) {
      this.code = newCode();
      try { this.peer = await opened(new Peer(ONLINE.prefix + this.code, SERVER)); } catch (error) { if (tries > 3) throw error; } // code taken: try another
    }
    if (this.closed) { this.peer.destroy(); return; }
    this.isHost = true;
    this.id = this.hostId = this.peer.id;
    this.players = [{ ...this.me, id: this.id, protocol:PROTOCOL }];
    this.listen(this.peer);
    this.events.change();
  }

  async join(code) {
    await this.connect();
    this.code = code.trim().toUpperCase();
    this.peer = await opened(new Peer(SERVER));
    if (this.closed) { this.peer.destroy(); return; }
    this.id = this.peer.id;
    this.listen(this.peer);
    let to = ONLINE.prefix + this.code;
    for (let hops = 0; hops < 4; hops++) {
      const answer = await this.dial(to, 12000);
      if (this.closed) return;
      if (answer.link) { this.adopt(answer); return; }
      if (answer.moved) { to = answer.moved; continue; } // the one who made this lobby isn't its host any more
      if (answer.full) throw new Error('that lobby is full or already racing');
      if (answer.gone) throw new Error('No lobby with that code');
      break;
    }
    throw new Error('the lobby is there, but your computers can\'t reach each other. Try another wifi or a phone\'s hotspot');
  }

  listen(peer) {
    peer.on('connection', (conn) => { const link = this.wire(conn); this.strangers.add(link); link.since = now(); });
    peer.on('disconnected', () => this.keepSignal(peer)); // only from the server that introduces people: races go on
    peer.on('error', (error) => { if (error?.type === 'peer-unavailable') this.unavailable?.(String(error.message ?? '')); });
  }
  wire(conn) { const link = new Link(conn, this.lines); link.time = () => this.netNow(); return link; }
  // so that people can still join, and find each other again
  keepSignal(peer) {
    if (this.closed || peer.destroyed || peer.trying) return;
    peer.tries = (peer.tries ?? 0) + 1;
    peer.trying = setTimeout(() => { peer.trying = null; if (this.closed || peer.destroyed) return; if (!peer.disconnected) { peer.tries = 0; return; } try { peer.reconnect(); } catch { /* next time */ } this.keepSignalLater(peer); }, Math.min(8000, 300 * 2 ** peer.tries));
  }
  keepSignalLater(peer) { setTimeout(() => { if (peer.disconnected) this.keepSignal(peer); else if (peer.open) peer.tries = 0; }, 2500); }

  // Calls another player. Answers { link, sync } | { moved: who hosts now } | { gone } (nobody there) | { hold } (lost its host too) | { full } | {} (no answer)
  dial(id, ms = 5000) {
    return new Promise((resolve) => {
      if (!this.peer || this.peer.destroyed || this.peer.disconnected) { resolve({ offline: true }); return; }
      let conn = null, link = null, over = false, held = false;
      const done = (answer) => {
        if (over) return; over = true;
        clearTimeout(timer); this.calls?.delete(done); if (this.unavailable === missing) this.unavailable = null;
        if (!answer.link && link) link.close();
        resolve(answer);
      };
      const before = this.unavailable, missing = (text) => { if (text.includes(id)) done({ gone: true }); else before?.(text); };
      let timer = setTimeout(() => done(held ? { hold: true } : {}), ms);
      this.unavailable = missing; (this.calls ??= new Set()).add(done);
      try { conn = this.peer.connect(id, { serialization: 'json', reliable: true }); } catch { /* handled below */ }
      if (!conn) { done({ offline: true }); return; }
      link = new Link(conn, { packet: (l, view) => { if (over && this.link === l) this.packet(l, view); }, closed: (l) => { if (over) this.hungUp(l); else done({}); },
        message: (l, m) => {
          if (over) { this.message(l, m); return; }
          if (m.type === 'sync' || m.type === 'lobby') done({ link: l, sync: m });
          else if (m.type === 'moved') done({ moved: m.to });
          else if (m.type === 'full') done({ full: true });
          else if (m.type === 'hold' && !held) { held = true; clearTimeout(timer); timer = setTimeout(() => done({ hold: true }), ms); }
        } });
      link.time = () => this.netNow();
      conn.on('open', () => link.send({ type: 'hello', me: this.me, protocol: PROTOCOL, again: !!this.players.length, roundId: this.isLoaded ? this.setup?.roundId : null }));
    });
  }

  // this is our line to the host from now on
  adopt({ link, sync }) {
    const old = this.link;
    this.link = link; this.hostId = link.peer; this.clockSet = false;
    if (old && old !== link) old.close();
    if (sync.type === 'sync') this.caughtUp(sync); else this.fromHost(sync);
    this.events.change();
  }

  // ------------------------------------------------ keeping in touch: about 25 times a second, also in the background

  netNow(local = now()) { return local + this.shift; } // the clock of the lobby: the same moment is the same number for everybody
  pulse() {
    if (this.closed) return;
    const time = now(), gap = time - this.lastPulse;
    this.lastPulse = time;
    if (gap > 1000) for (const link of this.everyLine()) link.heard = Math.min(time, link.heard + gap); // it was us who weren't listening
    for (const link of this.everyLine()) link.ping();
    for (const link of this.strangers) if (time - link.since > 12000 || link.over) { this.strangers.delete(link); if (!this.waiting.some((w) => w.link === link)) link.close(); }
    if (this.isHost) this.watchGuests(time);
    else if (this.link) {
      const { clock } = this.link;
      if (clock.known) { // small corrections are spread out, so that no race clock ever jumps
        const off = clock.goal - this.shift, most = gap * 0.04;
        if (!this.clockSet || !this.going || Math.abs(off) > 250) { this.shift = clock.goal; this.clockSet = clock.samples.length > 3; } else this.shift += Math.max(-most, Math.min(most, off));
      }
      if (!this.recovering && (this.link.over || this.link.silent > (this.going ? ONLINE.worry : ONLINE.worry * 3))) this.recover();
    }
    this.events.pulse?.();
  }
  *everyLine() { if (this.link) yield this.link; yield* this.links.values(); yield* this.strangers; }

  // for the little sign on the screen: { ping in ms, quality: good | fair | poor | gone }
  get health() {
    if (!this.isHost) return { ping: Math.round(this.link?.rtt ?? 0), quality: this.recovering ? 'gone' : this.link?.quality() ?? 'gone' };
    let ping = 0, quality = 'good';
    const order = ['good', 'fair', 'poor', 'gone'];
    for (const link of this.links.values()) { ping = Math.max(ping, link.rtt); const q = link.quality(); if (order.indexOf(q) > order.indexOf(quality)) quality = q; }
    return { ping: Math.round(ping), quality: quality === 'gone' ? 'poor' : quality, alone: !this.links.size }; // one friend's bad line isn't the host's
  }

  message(link, m) {
    if (link === this.link) this.fromHost(m);
    else if (this.links.get(link.peer) === link) this.fromGuest(link, m);
    else if (m.type === 'hello') this.hello(link, m);
    else if (m.type === 'claim') this.claimed(link, m);
    else if (m.type === 'moved' && link.claims && m.to !== this.id) { this.askNext = m.to; link.close(); } // the others have a new host: settle it with that one
  }
  hungUp(link) {
    this.strangers.delete(link);
    if (link === this.link) this.recover();
    else if (this.links.get(link.peer) === link) link.heard = Math.min(link.heard, now() - ONLINE.helper); // they call again, or lose their place
  }

  // somebody calls: a new player, one who lost the line, or one who lost the host
  hello(link, m) {
    if (!this.isHost) {
      if (this.link?.open && !this.recovering && this.link.silent < ONLINE.worry) { link.send({ type: 'moved', to: this.hostId }); setTimeout(() => link.close(), 1500); } else { link.send({ type: 'hold' }); this.waiting.push({ link, m }); }
      return;
    }
    let known = this.players.find((p) => p.id === link.peer);
    const seat = known ? null : this.seats?.get(link.peer);
    if (seat && this.racing && seat.roundId === this.setup?.roundId && m.again && this.players.length < ONLINE.maxPlayers) { // gone so long that they lost their place, but their kart is still in this race
      this.players.push(known = { ...seat.player, away: true });
      const racer = this.race?.racers[seat.index];
      if (racer?.owner === 'bot') { racer.owner = link.peer; racer.human = true; }
    }
    this.seats?.delete(link.peer);
    if (!known) {
      if (this.players.length >= ONLINE.maxPlayers || this.racing || this.vote) { link.send({ type: 'full' }); setTimeout(() => link.close(), 500); return; }
      this.players.push({ ...clean(m.me), id: link.peer, protocol:Number.isInteger(m.protocol)?m.protocol:1 });
    } else {
      const old = this.links.get(link.peer);
      if (old && old !== link) old.close();
      if (known.away) this.events.note?.(`${known.name} is back`);
      delete known.away;
    }
    this.strangers.delete(link);
    this.links.set(link.peer, link);
    link.sentAt = null;
    if (m.roundId && m.roundId === this.setup?.roundId) this.ready.add(link.peer);
    link.send(this.wholeStory(link.peer));
    this.share();
    this.maybeGo();
  }

  lobbyNow() { return { players: this.players, track: this.track, mode:this.mode, cup:this.cup, cupTracks:this.cupTracks, shortcuts:this.shortcuts, epoch:this.epoch, code:this.code, host:this.hostId }; }
  // everything somebody has to know who was away
  wholeStory(id) {
    const { race } = this, mine = race?.racers.findIndex((r) => r.owner === id) ?? -1, racing = !!this.racing;
    if (mine >= 0) this.measure(mine);
    return { type: 'sync', ...this.lobbyNow(), racing, going: !!this.going, at: this.startAt, setup: racing ? this.setup : null, result: this.roundResult ?? null, round: this.roundCounter,
      laps: race ? race.racers.map((r) => [r.laps, r.finished, this.scoreOf(r)]) : null, kart: this.going && mine >= 0 && !race.racers[mine].remote ? Array.from(this.wires[mine].bytes) : null };
  }

  // ------------------------------------------------ host side

  fromGuest(link, m) {
    const player = this.players.find((p) => p.id === link.peer);
    if (m.type === 'hello') this.hello(link, m);
    else if (m.type === 'bye') this.drop(link.peer, true);
    else if (m.type === 'vote') this.acceptVote(link.peer,m.id,m.choice);
    else if (m.type === 'me') {
      if (player) { const { name, driver, vehicle, mods } = m.me ?? {}; Object.assign(player, clean({ name: name ?? player.name, driver: driver ?? player.driver, vehicle: vehicle ?? player.vehicle, mods: mods ?? player.mods })); }
      this.share();
    } else if (m.type === 'ready') {
      if (m.roundId !== undefined && m.roundId !== this.setup?.roundId) return;
      this.ready.add(link.peer);
      if (this.going) link.send(this.wholeStory(link.peer)); // took so long that the race is on: they take over from the computer
      this.maybeGo();
    } else if (m.type === 'again') link.send(this.wholeStory(link.peer));
    else if (m.type === 'laps') {
      // Only the guest assigned to this grid slot may speak for it. Never trust a client-supplied racer index.
      const racer = this.race?.racers.find((x) => x.owner === link.peer);
      if (racer && m.roundId === this.setup?.roundId) { if (!racer.remote && this.going) this.handBack(racer); this.takeLaps(racer, m); }
    }
  }

  watchGuests(time) {
    if (this.links.size + this.players.length < 2) return;
    for (const player of [...this.players]) {
      if (player.id === this.id) continue;
      const link = this.links.get(player.id), silent = link ? link.silent : time - (player.since ?? (player.since = time));
      const loading = this.racing && !this.ready.has(player.id) && link?.open;
      const racer = this.going ? this.race?.racers.find((r) => r.owner === player.id) : null;
      if (racer?.remote && silent > ONLINE.helper) this.takeOver(racer);
      if (silent > (loading ? ONLINE.loading : ONLINE.grace)) { this.drop(player.id); continue; }
      if (!player.away && silent > (loading ? ONLINE.loading / 2 : ONLINE.away)) { player.away = true; this.events.note?.(`${player.name} lost connection${this.going ? '. A computer drives for them' : ''}`); this.share(); this.maybeGo(); }
      else if (player.away && link?.open && silent < 1000) { delete player.away; this.events.note?.(`${player.name} is back`); this.share(); }
    }
  }

  // bye: they chose to. Somebody who only lost the line can come back to the same kart
  drop(id, bye = false) {
    if (!this.players.some((p) => p.id === id) || id === this.id) return;
    const link = this.links.get(id), player = this.players.find((p) => p.id === id), { name } = player;
    this.links.delete(id);
    if (link) link.close();
    this.players = this.players.filter((p) => p.id !== id);
    const racer = this.race?.racers.find((x) => x.owner === id);
    if (racer && !bye) (this.seats ??= new Map()).set(id, { player, index: this.race.racers.indexOf(racer), roundId: this.setup?.roundId });
    if (racer) { if (racer.remote) this.takeOver(racer); racer.owner = 'bot'; racer.human = false; } // a bot takes over their kart
    this.ready.delete(id);
    this.events.note?.(`${name} left${racer ? '. A computer takes over' : ''}`);
    if(this.vote && !this.vote.winner){delete this.vote.ballots[id];if(this.players.length)this.checkVotes();}
    this.maybeGo();
    this.share();
  }

  // a kart that was driven elsewhere is driven by the computer here from now on, from right where it is
  takeOver(racer) {
    const { race } = this, { track } = race, { car } = racer, step = track ? track.length / track.checkpoints : 0;
    racer.remote = null; racer.autopilot = true;
    if (!step) return;
    racer.checkpoint = Math.max(0, racer.laps.length * track.checkpoints, Math.floor(racer.progress / step));
    racer.lapStart = racer.laps.reduce((a, b) => a + b, 0);
    Object.assign(racer, { cutPosition: null, cornerCut: null, lostFor: 0, stuckFor: 0, fallFor: 0, last: null });
    car.pace = 1; car.trick = 0; car.lastRise = 0; car.wantsDrift = false; racer.bot.takeWheel(racer.progress);
  }
  handBack(racer) { racer.remote = racer.net; racer.autopilot = false; racer.net.pretend = racer.net.count > 0; }

  send(message) { for (const link of this.links.values()) link.send(message); }

  share() {
    this.send({ type: 'lobby', ...this.lobbyNow() });
    if(this.vote)this.shareVote();
    this.events.change();
  }

  setTrack(track) { this.track = track; this.share(); }
  setShortcuts(on) { if (!this.isHost || this.racing || this.vote) return; this.shortcuts = !!on; this.share(); }
  // cup: 'vote' or a cup's id, tracks: its maps
  setMode(mode,cup=this.cup,tracks=this.cupTracks) { if(!this.isHost||this.racing||this.vote)return;this.mode=mode;this.cup=cup;this.cupTracks=tracks;this.share(); }

  // ids: every map that goes with the mode. round: { number, of } in a Grand Prix
  beginVote(ids, round = null) {
    if (!this.isHost || this.racing || this.vote || this.players.some((p) => p.protocol !== PROTOCOL)) return false;
    const options = voteChoices(ids);
    if (!options.length) return false;
    this.vote = { id: ++this.voteCounter, options, round, mode: this.mode, shortcuts: this.shortcuts, ballots: Object.create(null), winner: null, final: false };
    this.voteUntil(VOTE_SECONDS);
    this.shareVote();
    return true;
  }
  voteUntil(seconds) {
    clearTimeout(this.voteTimer);
    this.vote.until = Date.now() + seconds * 1000;
    this.voteTimer = setTimeout(() => this.finishVote(), seconds * 1000);
  }
  shareVote() {
    if (!this.vote) return;
    this.send({ type: 'ballot', vote: { ...this.vote, remaining: Math.max(0, this.vote.until - Date.now()) } });
    this.events.change();
  }
  castVote(choice) {
    if (!this.vote || this.vote.winner) return;
    if (this.isHost) this.acceptVote(this.id, this.vote.id, choice);
    else this.link?.send({ type: 'vote', id: this.vote.id, choice });
  }
  // one vote each: a new choice takes the place of the last one. Anything that isn't on the list doesn't count.
  acceptVote(id, ballotId, choice) {
    const v = this.vote;
    if (!this.isHost || !v || v.winner || v.id !== ballotId || Date.now() >= v.until || (choice !== RANDOM_MAP && !v.options.includes(choice)) || !this.players.some((p) => p.id === id)) return;
    if (v.ballots[id] === choice) return;
    v.ballots[id] = choice;
    this.checkVotes();
    this.shareVote();
  }
  // everybody voted: no need to wait for the whole clock, but there is a moment left to change your mind
  checkVotes() {
    const v = this.vote;
    if (!v || v.winner || v.final || !this.players.every((p) => Object.hasOwn(v.ballots, p.id))) return;
    v.final = true;
    if (v.until - Date.now() > FINAL_SECONDS * 1000) this.voteUntil(FINAL_SECONDS);
  }
  finishVote() {
    const v = this.vote;
    if (!this.isHost || !v || v.winner) return;
    clearTimeout(this.voteTimer);
    Object.assign(v, voteResult(v.options, v.ballots, this.players)); // decided once, here; everybody loads this one
    this.shareVote();
    this.reveal(v);
  }
  reveal(v) {
    clearTimeout(this.voteTimer);
    this.voteTimer = setTimeout(() => {
      if (this.vote !== v) return;
      this.vote = null;
      this.events.voted?.(v.track);
    }, REVEAL_SECONDS * 1000);
  }
  // setup: { track, entries: [{ driver, vehicle, paint, owner }] }, the same for everybody
  start(setup) {
    clearTimeout(this.voteTimer);this.vote=null;
    setup={...setup,roundId:++this.roundCounter};
    this.newRound(setup);
    this.ready = new Set();
    this.send({ type: 'start', setup });
    this.events.start(setup);
    this.waitForLoaders();
  }
  newRound(setup) { clearTimeout(this.voteTimer); Object.assign(this, { vote: null, setup, roundResult: null, race: null, racing: true, going: false, isLoaded: false, hold: false, startAt: 0 }); }
  waitForLoaders() { clearTimeout(this.readyTimer); this.readyTimer = setTimeout(() => this.go(), ONLINE.readyWait * 1000); }

  loaded() { // this computer finished loading the track
    this.isLoaded = true;
    if (this.isHost) { this.ready.add(this.id); this.maybeGo(); return; }
    if (this.going) this.hold = true; // the others are off already: wait until the host says where our kart is
    this.link?.send({ type: 'ready',roundId:this.setup?.roundId });
  }
  get loading() { return this.players.filter((p) => !this.ready.has(p.id) && !p.away); } // who we wait for, on the host

  maybeGo() {
    if (!this.isHost || !this.racing || this.going) return;
    if (this.ready.has(this.id) && this.players.every((p) => p.away || this.ready.has(p.id))) this.go();
  }

  // everybody starts the countdown at the same moment, a little later than now so that the slowest line has heard of it
  go() {
    if (this.going || !this.racing) return;
    if (!this.ready.has(this.id)) { this.waitForLoaders(); return; }
    this.going = true;
    clearTimeout(this.readyTimer);
    let slowest = 0; for (const link of this.links.values()) slowest = Math.max(slowest, link.rtt ?? 0);
    this.startAt = this.netNow() + Math.max(250, Math.min(900, slowest + 150)) + ONLINE.countdown * 1000;
    this.send({ type: 'go',roundId:this.setup?.roundId, at: this.startAt });
    for (const player of this.players) if (!this.ready.has(player.id)) { const racer = this.race?.racers.find((r) => r.owner === player.id); if (racer?.remote) this.takeOver(racer); } // still loading, or lost
    this.events.go();
  }

  publishRound(result) {
    if(!this.isHost || this.roundResult || result.roundId!==this.setup?.roundId)return;
    this.roundResult=result;
    this.send({type:'round-result',result});
    this.events.round?.(result);
  }

  finished() { // back in the lobby, ready for another race
    if (this.racing) this.doneRound = this.setup?.roundId;
    if (this.isHost && this.racing && this.race) { this.tellLaps(); this.send({ type: 'race-ended', roundId: this.setup?.roundId }); }
    clearTimeout(this.readyTimer);
    this.racing = this.going = false;
    this.race = null;
    if (this.isHost) this.share();
  }

  // ------------------------------------------------ guest side

  takeLobby(m) {
    if (!Array.isArray(m.players)) return;
    this.players = m.players;
    this.track = m.track; if (m.code) this.code = m.code; if (Number.isInteger(m.epoch)) this.epoch = m.epoch;
    if (typeof m.host === 'string') this.hostId = m.host; // who it really is: after a change of host the code leads to somebody else
    this.shortcuts=m.shortcuts!==false;this.mode=m.mode??'single';this.cup=m.cup??'vote';this.cupTracks=cleanTracks(m.cupTracks);
  }
  fromHost(m) {
    if (m.type === 'lobby') { this.takeLobby(m); this.events.change(); }
    else if (m.type === 'sync') this.caughtUp(m);
    else if (m.type === 'bye') { const host = this.players.find((p) => p.id === this.hostId); this.players = this.players.filter((p) => p !== host); this.recover(true, host?.name); }
    else if(m.type==='ballot' && m.vote?.id && Array.isArray(m.vote.options) && Number.isFinite(m.vote.remaining) && !this.going){
      this.vote={...m.vote,until:Date.now()+m.vote.remaining-(this.link?.rtt??0)/2};this.events.change();
    } else if (m.type === 'full') this.lose('That lobby is full or already racing');
    else if (m.type === 'start') { if (!m.setup || (this.racing && m.setup.roundId === this.setup?.roundId)) return; this.newRound(m.setup); this.events.start(m.setup); }
    else if (m.type === 'go') { if(m.roundId!==undefined&&m.roundId!==this.setup?.roundId)return; this.setOff(m.at); }
    else if(m.type==='round-result' && !this.roundResult && m.result?.roundId===this.setup?.roundId){this.roundResult=m.result;this.events.round?.(m.result);}
    else if (m.type === 'race-ended' && this.racing) { if (m.roundId !== undefined && m.roundId !== this.setup?.roundId) return; this.going = false; this.events.ended?.(); }
    else if (m.type === 'laps' && m.roundId === this.setup?.roundId) { const racer = this.race?.racers[m.i]; if (racer?.remote) this.takeLaps(racer, m); }
  }
  setOff(at) {
    if (this.going) return;
    this.startAt = Number.isFinite(at) ? at : this.netNow() + ONLINE.countdown * 1000;
    this.going = true;
    this.events.go();
  }
  // back in touch: what did we miss?
  caughtUp(m) {
    this.takeLobby(m);
    if (Number.isInteger(m.round)) this.roundCounter = m.round;
    if (!m.racing) { if (this.going) { this.going = false; this.events.ended?.(); } this.events.change(); return; }
    if (!m.setup) return;
    if (!this.racing && m.setup.roundId === this.doneRound) { this.events.change(); return; } // we've finished that one and are back in the lobby: don't get pulled into it again
    if (!this.racing || this.setup?.roundId !== m.setup.roundId) { this.newRound(m.setup); this.events.start(m.setup); if (m.going) this.setOff(m.at); this.events.change(); return; }
    if (m.going) { if (this.going) this.startAt = m.at; else this.setOff(m.at); }
    const { race } = this;
    if (race && Array.isArray(m.laps)) race.racers.forEach((racer, i) => { const [laps, finished, score] = m.laps[i] ?? []; if (racer.remote) this.takeLaps(racer, { laps, finished, score }); else if (this.hold && laps?.length >= racer.laps.length) { this.takeLaps(racer, { laps, finished }); } });
    if (race && this.hold) {
      const mine = race.racers[this.myIndex], at = {};
      if (mine && Array.isArray(m.kart) && readKart(new DataView(new Uint8Array(m.kart).buffer), 0, at) && at.progress > mine.progress) { // the computer drove on for us
        const { car } = mine, { track } = race;
        car.placeAt({ x: at.x, y: at.y, z: at.z }, at.heading); car.velocity.set(at.vx, at.vy, at.vz);
        Object.assign(mine, { progress: at.progress, checkpoint: Math.max(mine.laps.length * track.checkpoints, Math.floor(at.progress / (track.length / track.checkpoints))), lapStart: mine.laps.reduce((a, b) => a + b, 0), cutPosition: null, cornerCut: null, fallFor: 0, lostFor: 0 });
        this.events.note?.('You\'re back in the race!');
      }
      this.hold = false;
    }
    this.told.length = 0; // say our own laps again
    if (m.result && !this.roundResult && m.result.roundId === this.setup.roundId) { this.roundResult = m.result; this.events.round?.(m.result); }
    this.events.change();
  }

  update(me) { // a new driver or vehicle picked in the lobby
    this.me = me;
    if (this.isHost) { Object.assign(this.players.find((p) => p.id === this.id), me); this.share(); } else this.link?.send({ type: 'me', me });
  }

  lose(reason) { if (this.closed) return; this.events.left(reason); }

  // ------------------------------------------------ the line to the host is gone

  // First we call the host again. Is it really gone, then the next player in the list takes over, and the others call them.
  // Meanwhile the race goes on: computers drive the karts we hear nothing of.
  async recover(bye = false, who = '') {
    if (this.recovering) { this.hostLeft ||= bye; return; }
    if (this.isHost || this.closed || !this.link) return;
    this.recovering = true; this.hostLeft = bye;
    const began = now(), name = who || this.players.find((p) => p.id === this.hostId)?.name || 'The host';
    const back = () => this.link && !this.hostLeft && this.link.open && this.link.silent < 800;
    let gone = false;
    this.events.change();
    try {
      while (!this.closed) {
        if (back()) { this.link.send({ type: 'again' }); break; } // the line came back by itself
        if (!this.hostLeft) {
          const answer = await this.dial(this.hostId, 4000);
          if (this.closed) return;
          if (back()) { answer.link?.close(); this.link.send({ type: 'again' }); break; }
          if (answer.link) { this.adopt(answer); break; }
          if (answer.moved && answer.moved !== this.hostId) { if (answer.moved === this.id) break; const next = await this.dial(answer.moved, 5000); if (next.link) { this.adopt(next); break; } }
          gone = !!answer.gone;
        }
        if (this.hostLeft || gone || now() - began > ONLINE.heir) {
          const result = await this.findHost(name, this.hostLeft);
          if (result) break;
        }
        if (now() - began > ONLINE.giveUp) { this.lose(`Lost the connection to the lobby. Check your internet, then join again with code ${this.code}`); return; }
        await wait(400);
      }
    } finally { this.recovering = false; if (!this.closed) this.events.change(); }
  }
  async findHost(name, left) {
    const old = this.hostId;
    for (const heir of this.players.filter((p) => p.id !== old && !p.away)) {
      if (heir.id === this.id) {
        if (this.peer.disconnected) return false; // it's our own internet that is down
        const others = left ? [] : this.players.filter((p) => p.id !== old && p.id !== this.id && !p.away);
        const answers = await Promise.all(others.map((p) => (this.waiting.some((w) => w.link.peer === p.id) ? {} : this.dial(p.id, 2500))));
        if (this.closed) return true;
        for (const a of answers) a.link?.close();
        if (answers.some((a) => a.moved === old)) return false; // only our line to the host is broken: keep trying that
        const elsewhere = answers.find((a) => a.moved && a.moved !== this.id);
        if (elsewhere) { const next = await this.dial(elsewhere.moved, 5000); if (next.link) { this.adopt(next); return true; } return false; }
        this.promote(name, left);
        return true;
      }
      const answer = await this.dial(heir.id, 5000);
      if (this.closed) return true;
      if (answer.link) { this.adopt(answer); this.events.note?.(`${name} ${left ? 'left' : 'lost connection'}. ${heir.name} is the host now`); return true; }
      if (answer.moved && answer.moved !== this.id) { const next = await this.dial(answer.moved, 5000); if (next.link) { this.adopt(next); return true; } return false; }
      if (answer.hold || answer.offline) return false; // still finding out: ask again in a moment
    }
    return false;
  }

  // we are the host now
  promote(name, left) {
    const old = this.hostId, link = this.link;
    Object.assign(this, { isHost: true, hostId: this.id, link: null, epoch: this.epoch + 1, hold: false });
    link?.close();
    this.oldHost = left ? null : old;
    this.roundCounter = Math.max(this.roundCounter, this.setup?.roundId ?? 0);
    this.voteCounter = Math.max(this.voteCounter, this.vote?.id ?? 0);
    if (left) this.players = this.players.filter((p) => p.id !== old);
    for (const p of this.players) if (p.id !== this.id) { p.since = now(); if (p.id === old) p.away = true; }
    this.ready = new Set(this.isLoaded ? [this.id] : []);
    if (this.race) for (const racer of this.race.racers) {
      const owner = this.players.find((p) => p.id === racer.owner);
      if (racer === this.race.racers[this.myIndex]) continue;
      if (!owner) { racer.owner = 'bot'; racer.human = false; }
      if (racer.remote && (!owner || owner.away)) this.takeOver(racer);
    }
    this.told.length = 0;
    this.events.note?.(`${name} ${left ? 'left' : 'lost connection'}. You're the host now`);
    this.events.promoted?.();
    const callers = this.waiting; this.waiting = [];
    for (const { link: caller, m } of callers) if (caller.open) this.hello(caller, m);
    if (this.racing && !this.going) { this.waitForLoaders(); this.maybeGo(); }
    if (this.vote) { if (this.vote.winner) this.reveal(this.vote); else { this.vote.ballots = Object.assign(Object.create(null), this.vote.ballots); this.voteUntil(Math.max(3, (this.vote.until - Date.now()) / 1000)); } }
    this.share();
    this.openDoor();
    if (this.oldHost) this.claim();
  }
  // so that the code still works: whoever types it gets to us
  async openDoor() {
    const id = ONLINE.prefix + this.code;
    while (this.isHost && !this.closed && !this.door && this.peer.id !== id) {
      const door = new Peer(id, SERVER);
      try { await opened(door); } catch { door.destroy(); await wait(6000); continue; } // the old host still holds it, and sends people on to us
      if (this.closed || !this.isHost) { door.destroy(); return; }
      this.door = door; this.listen(door);
    }
  }
  // the old host may only have been out of reach. When it's back there are two: the one with most players stays
  async claim() {
    const old = this.oldHost, until = now() + ONLINE.search;
    this.askNext = null;
    while (this.isHost && !this.closed && this.oldHost === old && (this.players.some((p) => p.id === old && p.away) || (!this.live && now() < until))) {
      let conn = null; const who = this.askNext ?? old; this.askNext = null;
      if (!this.peer.disconnected) try { conn = this.peer.connect(who, { serialization: 'json', reliable: true }); } catch { /* later */ }
      if (conn) {
        const link = this.wire(conn); link.claims = true;
        conn.on('open', () => link.send({ type: 'claim', epoch: this.epoch, live: this.live }));
        for (let k = 0; k < 8 && !this.askNext; k++) await wait(500);
        if (this.links.get(who) !== link) link.close();
      } else await wait(1500);
    }
  }
  get live() { let n = 0; for (const link of this.links.values()) if (link.open && link.silent < ONLINE.worry) n++; return n; }
  claimed(link, m) {
    if (!this.isHost) { if (this.hostId !== link.peer && this.link?.open) link.send({ type: 'moved', to: this.hostId }); return; }
    const theirs = m.live > this.live || (m.live === this.live && m.epoch > this.epoch);
    if (!theirs) { if (!m.answer) link.send({ type: 'claim', answer: true, epoch: this.epoch, live: this.live }); return; }
    this.stepDown(link.peer);
  }
  async stepDown(to) {
    if (!this.isHost) return;
    clearTimeout(this.voteTimer); clearTimeout(this.readyTimer);
    for (const link of this.links.values()) link.close();
    this.links.clear(); this.door?.destroy(); this.door = null;
    this.isHost = false; this.hostId = to; this.recovering = true;
    if (this.race) this.attach(this.race);
    for (let tries = 0; tries < 5 && !this.closed; tries++) {
      const answer = await this.dial(to, 5000);
      if (answer.link) { this.recovering = false; this.adopt(answer); return; }
      await wait(500);
    }
    this.recovering = false;
    this.lose(`Lost the connection to the lobby. Join again with code ${this.code}`);
  }

  // ------------------------------------------------ during the race

  // which karts are driven elsewhere: everybody else's, and on guests also the bots
  attach(race) {
    this.race = race;
    race.sharedOrder = true;
    this.told = []; this.myIndex = undefined;
    race.racers.forEach((racer, i) => {
      const owner = this.players.find((p) => p.id === racer.owner);
      if(this.isHost && racer.owner!=='bot' && !owner && racer.owner!==this.id){racer.owner='bot';racer.human=false;}
      racer.net ??= new NetKart(racer, race.track);
      const bytes = new Uint8Array(KART_BYTES);
      this.wires[i] = { bytes, view: new DataView(bytes.buffer), size: 0, version: 0, measured: -Infinity };
      if (racer.owner === this.id) { this.myIndex = i; return; }
      if (this.isHost && (racer.owner === 'bot' || owner?.away)) { racer.remote = null; racer.autopilot = true; return; }
      racer.remote = racer.net;
      racer.autopilot = false;
    });
    for (const link of this.links.values()) link.sentAt = null;
  }

  // How much of the race this computer still has to run to be where everybody is, in seconds. local: the time of this picture.
  // The race follows the clock of the lobby and not the pictures, so a slow computer doesn't get a slower race.
  owed(race, local = now()) {
    if (!this.going || !this.startAt) return 0;
    const behind = (this.netNow(local) - this.startAt) / 1000 - race.time;
    if (behind > ONLINE.catchUp) { // the page was asleep: skip to now
      race.time += behind - 1 / 60;
      if (!this.isHost && race.time > 0) { this.hold = true; this.link?.send({ type: 'again' }); } // a computer has driven for us
      return 1 / 60;
    }
    return Math.max(0, behind);
  }

  scoreOf(racer) { return Math.max(0, Math.floor(racer.driftScore?.score ?? racer.netDrift ?? 0)); }
  // where one of our own karts is right now, ready to be sent
  measure(i) {
    const racer = this.race.racers[i], wire = this.wires[i];
    if (racer.remote) return;
    wire.size = writeKart(wire.view, 0, i, racer, this.race.time, !!this.race.onlineDrift);
    wire.version++;
  }

  // every frame: send what we drive, and on the host what the others drive
  tick() {
    const { race } = this, time = now();
    if (!race || !this.going || race !== this.race) return;
    this.tellLaps();
    if (!this.isHost && (this.hold || !this.link || this.myIndex === undefined)) return;
    const every = 1000 / ONLINE.rate;
    if (!(time < this.nextAt)) { // an even rhythm, whatever the pictures do
      this.nextAt = Math.max((this.nextAt ?? time) + every, time - every);
      race.racers.forEach((racer, i) => {
        if (racer.remote || (!this.isHost && i !== this.myIndex)) return;
        const wire = this.wires[i], still = racer.car.speed < 0.05 && racer.car.grounded && !(racer.car.spinLeft > 0);
        if (still && time - wire.measured < ONLINE.still) return;
        wire.measured = time;
        this.measure(i);
      });
    }
    if (this.isHost) this.passOn(time); else this.flush(this.link, time);
  }
  passOn(time = now()) { for (const link of this.links.values()) this.flush(link, time); }

  // sends whatever is new for this player, all in one packet
  flush(link, time) {
    if (!link.open || !this.going) return;
    const count = this.wires.length && this.race ? this.race.racers.length : 0;
    link.sentAt ??= new Float64Array(16).fill(-1e9); link.versions ??= new Uint32Array(16);
    if (time - (link.lastKarts ?? -1e9) < (this.isHost ? Math.max(8, this.links.size * 3) : 8)) return;
    const { racers } = this.race, theirs = this.isHost ? racers.find((r) => r.owner === link.peer) : null, { view, buffer } = this;
    const near = !theirs || theirs.finished !== null ? null : theirs.car.position;
    let at = HEAD_BYTES, n = 0;
    for (let i = 0; i < count; i++) {
      const wire = this.wires[i];
      if (racers[i] === theirs || !wire.size || (!this.isHost && i !== this.myIndex)) continue;
      if (link.sentVersion?.[i] === wire.version) continue;
      const far = near && near.distanceToSquared(racers[i].car.position) > ONLINE.far ** 2;
      if (time - link.sentAt[i] < (far ? ONLINE.farEvery : 1000 / ONLINE.rate - 9) * link.slow) continue;
      buffer.set(wire.size === KART_BYTES ? wire.bytes : wire.bytes.subarray(0, wire.size), at);
      at += wire.size; n++;
      link.versions[i] = wire.version; link.picked = (link.picked ?? 0) | (1 << i);
    }
    const { picked } = link; link.picked = 0;
    if (!n) return;
    view.setUint8(0, KARTS); view.setUint8(1, this.setup.roundId & 255); view.setUint16(2, link.seq); view.setUint8(4, n);
    if (!link.fast(buffer.subarray(0, at))) return; // no room on the line: next time there is something newer
    link.seq = (link.seq + 1) & 0xffff; link.lastKarts = time;
    link.sentVersion ??= new Uint32Array(16);
    for (let i = 0; i < count; i++) if (picked & (1 << i)) { link.sentVersion[i] = link.versions[i]; link.sentAt[i] = time; }
  }

  packet(link, view) {
    if (view.getUint8(0) !== KARTS || view.byteLength < HEAD_BYTES || !this.race || !this.going || view.getUint8(1) !== (this.setup?.roundId & 255)) return;
    const guest = this.isHost;
    if (guest ? this.links.get(link.peer) !== link : link !== this.link) return;
    link.count?.(view.getUint16(2));
    const { racers } = this.race, time = this.race.time, many = view.getUint8(4);
    for (let k = 0, at = HEAD_BYTES; k < many && at + 42 <= view.byteLength; k++) {
      const size = kartBytes(view, at), i = kartIndex(view, at), racer = racers[i];
      if (at + size > view.byteLength) return;
      // only the guest assigned to this grid slot may drive it
      if (racer && (guest ? racer.owner === link.peer : racer.remote) && kartTime(view, at) < time + 5) {
        if (guest && !racer.remote && kartTime(view, at) > racer.net.latest) this.handBack(racer);
        if (racer.net.take((spot) => readKart(view, at, spot), time) && guest) { // passed on exactly as it came
          const wire = this.wires[i];
          for (let b = 0; b < size; b++) wire.bytes[b] = view.getUint8(at + b);
          wire.size = size; wire.version++;
        }
      }
      at += size;
    }
    if (guest) this.passOn(); // straight away, not at the next picture
  }

  // laps and finishes have to arrive, exactly once and in order: they go over the other lane, only when something changed
  tellLaps() {
    const { race } = this;
    if (!race || !this.setup) return;
    race.racers.forEach((racer, i) => {
      if (!this.isHost && i !== this.myIndex) return;
      const key = `${racer.laps.length}/${racer.finished}`;
      if (this.told[i] === key || (this.told[i] === undefined && !racer.laps.length && racer.finished === null)) return;
      if (!this.isHost && (this.hold || !this.link?.open)) return;
      this.told[i] = key;
      const message = { type: 'laps', roundId: this.setup.roundId, i, laps: racer.laps, finished: racer.finished, score: this.scoreOf(racer) };
      if (this.isHost) this.send(message); else this.link.send(message);
    });
  }
  takeLaps(racer, { laps, finished = null, score }) {
    if (!Array.isArray(laps) || laps.length > 20 || laps.some((lap) => !Number.isFinite(lap) || lap < 0) || (finished !== null && !(Number.isFinite(finished) && finished >= 0))) return false;
    racer.laps = laps.slice(); racer.finished = finished;
    if(Number.isInteger(score)&&score>=0&&score<=1000000)racer.netDrift=Math.max(racer.netDrift??0,score);
    return true;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.readyTimer);clearTimeout(this.voteTimer);this.vote=null;
    this.send({ type: 'bye' }); this.link?.send({ type: 'bye' });
    this.ticker?.stop();
    for (const done of [...(this.calls ?? [])]) done({});
    if (this.leaving) globalThis.removeEventListener?.('pagehide', this.leaving);
    const lines = [...this.everyLine()], { peer, door } = this;
    this.peer = this.door = null;
    clearTimeout(peer?.trying); clearTimeout(door?.trying);
    setTimeout(() => { for (const link of lines) link.close(); peer?.destroy(); door?.destroy(); }, 200); // the goodbye goes first
  }
}
