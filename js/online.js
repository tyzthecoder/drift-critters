import { Quaternion, Vector3 } from 'three';
import { FINAL_SECONDS, RANDOM_MAP, REVEAL_SECONDS, VOTE_SECONDS, voteChoices, voteResult } from './map-vote.js?v=20261223-grandprix';
import { cleanTracks } from './championship.js?v=20261223-grandprix';
import { TRICK_LIST, TUNING } from './car.js?v=20261223-grandprix';

// 6: new routes on every map, the sea maps and cups with a fixed list of maps. 5: closed shortcuts and deep grass. 4: faster driving, tricks and votes for every map. Somebody with an older version has to refresh first.
export const PROTOCOL = 6;
// Online lobbies: one player hosts and gets a 4-letter code, friends join with it.
// Browsers talk straight to each other with PeerJS (its free public server only introduces them).
// The host runs the bots and sends everybody's karts out ONLINE.rate times a second;
// each player drives their own kart and sends it to the host.
export const ONLINE = {
  rate: 20,          // updates sent per second
  blend: 0.18,       // how quickly a remote kart slides to where it was last seen, per physics step
  ahead: 0.25,       // seconds a remote kart is predicted ahead along its velocity, at most
  readyWait: 20,     // seconds the host waits for slow loaders before starting anyway
  maxPlayers: 8,     // maximum humans in a lobby (remaining grid spots go to bots)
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
  peer.once('open', () => resolve(peer));
  peer.once('error', reject);
});
const r = (v, k = 100) => Math.round(v * k) / k;

export class Lobby {
  // events: { change(), start(setup), go(), left(reason) }
  constructor(me, events) {
    Object.assign(this, { me, events, players: [], track: 'lakeside', mode:'single', cup:'vote', cupTracks:[], shortcuts:true, roundCounter:0, voteCounter:0, vote:null, isHost: false, links: new Map(), ready: new Set() });
  }

  async connect() {
    Peer ??= window.peerjs?.Peer ?? (await import(ONLINE.peerjs)).Peer; // tests can load it first
  }

  async host() {
    await this.connect();
    for (let tries = 0; !this.peer; tries++) {
      this.code = newCode();
      try { this.peer = await opened(new Peer(ONLINE.prefix + this.code, SERVER)); } catch (error) { if (tries > 3) throw error; } // code taken: try another
    }
    this.isHost = true;
    this.id = 'host';
    this.players = [{ ...this.me, id: 'host', protocol:PROTOCOL }];
    this.peer.on('connection', (link) => {
      link.on('data', (m) => this.fromGuest(link, m));
      link.on('close', () => this.drop(link.peer));
      link.on('error', () => this.drop(link.peer));
    });
    this.peer.on('disconnected', () => this.peer.reconnect?.());
    this.events.change();
  }

  async join(code) {
    await this.connect();
    this.code = code.trim().toUpperCase();
    this.peer = await opened(new Peer(SERVER));
    this.id = this.peer.id;
    this.link = this.peer.connect(ONLINE.prefix + this.code, { serialization: 'json', reliable: true });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No lobby with that code')), 8000);
      this.link.once('open', () => { clearTimeout(timer); resolve(); });
      this.peer.once('error', (e) => { clearTimeout(timer); reject(e.type === 'peer-unavailable' ? new Error('No lobby with that code') : e); });
    });
    this.link.on('data', (m) => this.fromHost(m));
    this.link.on('close', () => this.events.left('The host left the lobby'));
    this.link.send({ type: 'hello', me: this.me, protocol:PROTOCOL });
  }

  // ------------------------------------------------ host side

  fromGuest(link, m) {
    if (m.type === 'hello') {
      if (this.players.length >= ONLINE.maxPlayers || this.racing || this.vote || this.links.has(link.peer)) { link.send({ type: 'full' }); setTimeout(() => link.close(), 300); return; }
      this.links.set(link.peer, link);
      this.players.push({ ...m.me, id: link.peer, protocol:Number.isInteger(m.protocol)?m.protocol:1 });
      this.share();
    } else if (m.type === 'vote') {
      this.acceptVote(link.peer,m.id,m.choice);
    } else if (m.type === 'me') {
      const player = this.players.find((p) => p.id === link.peer);
      if (player) Object.assign(player, { name: String(m.me?.name ?? player.name).slice(0, 12), driver: m.me?.driver ?? player.driver, vehicle: m.me?.vehicle ?? player.vehicle });
      this.share();
    } else if (m.type === 'ready') {
      if (m.roundId !== undefined && m.roundId !== this.setup?.roundId) return;
      this.ready.add(link.peer);
      this.maybeGo();
    } else if (m.type === 'car') {
      // Only the guest assigned to this grid slot may control it. Never trust a client-supplied racer index.
      const index = this.race?.racers.findIndex((racer) => racer.owner === link.peer) ?? -1;
      if (this.going && (m.roundId===undefined||m.roundId===this.setup?.roundId) && index >= 0 && Array.isArray(m.car) && m.car[0] === index) this.apply(m.car,m.fx,m.score);
    }
  }

  drop(id) {
    if (!this.links.has(id)) return;
    this.links.delete(id);
    this.players = this.players.filter((p) => p.id !== id);
    const racer = this.race?.racers.find((x) => x.owner === id);
    if (racer) { racer.remote = null; racer.autopilot = true; racer.owner = 'bot'; racer.human = false; } // a bot takes over their kart
    this.ready.delete(id);
    if(this.vote && !this.vote.winner){delete this.vote.ballots[id];if(this.players.length)this.checkVotes();}
    this.maybeGo();
    this.share();
  }

  send(message) { for (const link of this.links.values()) if (link.open) link.send(message); }

  share() {
    this.send({ type: 'lobby', players: this.players, track: this.track, mode:this.mode, cup:this.cup, cupTracks:this.cupTracks, shortcuts:this.shortcuts });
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
    this.setup=setup;this.roundResult=null;this.race=null;
    this.ready = new Set();
    this.racing = true;
    this.going = false;
    this.send({ type: 'start', setup });
    this.events.start(setup);
    clearTimeout(this.readyTimer);
    this.readyTimer = setTimeout(() => this.go(), ONLINE.readyWait * 1000);
  }

  loaded() { // this computer finished loading the track
    if (this.isHost) { this.ready.add('host'); this.maybeGo(); } else this.link?.send({ type: 'ready',roundId:this.setup?.roundId });
  }

  maybeGo() {
    if (!this.isHost || !this.racing || this.going) return;
    if (this.players.every((p) => this.ready.has(p.id))) this.go();
  }

  go() {
    if (this.going) return;
    this.going = true;
    clearTimeout(this.readyTimer);
    this.send({ type: 'go',roundId:this.setup?.roundId });
    this.events.go();
  }

  publishRound(result) {
    if(!this.isHost || this.roundResult || result.roundId!==this.setup?.roundId)return;
    this.roundResult=result;
    this.send({type:'round-result',result});
    this.events.round?.(result);
  }

  finished() { // back in the lobby, ready for another race
    if (this.isHost && this.racing && this.race) {
      this.send({ type: "cars", roundId:this.setup?.roundId, cars: this.race.racers.map(pack), fx: this.race.racers.map(r=>packEffects(r.car)), scores:this.race.racers.map(r=>r.driftScore?.score??r.netDrift??0) });
      this.send({ type: "race-ended" });
    }
    this.racing = this.going = false;
    this.race = null;
    if (this.isHost) this.share();
  }

  // ------------------------------------------------ guest side

  fromHost(m) {
    if (m.type === 'lobby') {
      this.players = m.players;
      this.track = m.track;
      this.shortcuts=m.shortcuts!==false;this.mode=m.mode??'single';this.cup=m.cup??'vote';this.cupTracks=cleanTracks(m.cupTracks);
      this.events.change();
    } else if(m.type==='ballot' && m.vote?.id && Array.isArray(m.vote.options) && Number.isFinite(m.vote.remaining) && !this.going){
      this.vote={...m.vote,until:Date.now()+m.vote.remaining};this.events.change();
    } else if (m.type === 'full') this.events.left('That lobby is full or already racing');
    else if (m.type === 'start') { this.vote=null;this.setup=m.setup;this.roundResult=null;this.race=null;this.racing = true; this.going = false; this.events.start(m.setup); }
    else if (m.type === 'go') { if(m.roundId!==undefined&&m.roundId!==this.setup?.roundId)return;this.going = true; this.events.go(); }
    else if(m.type==='round-result' && !this.roundResult && m.result?.roundId===this.setup?.roundId){this.roundResult=m.result;this.events.round?.(m.result);}
    else if (m.type === 'race-ended' && this.racing) { this.going = false; this.events.ended?.(); }
    else if (m.type === 'cars' && (m.roundId===undefined||m.roundId===this.setup?.roundId)) for (const car of m.cars) if (car[0] !== this.myIndex) this.apply(car,Array.isArray(m.fx)?m.fx[car[0]]:null,Array.isArray(m.scores)?m.scores[car[0]]:null);
  }

  update(me) { // a new driver or vehicle picked in the lobby
    this.me = me;
    if (this.isHost) { Object.assign(this.players[0], me); this.share(); } else this.link?.send({ type: 'me', me });
  }

  // ------------------------------------------------ during the race

  // which karts are driven elsewhere: everybody else's, and on guests also the bots
  attach(race) {
    this.race = race;
    this.clock = 0;
    race.racers.forEach((racer, i) => {
      if(this.isHost && racer.owner!=='bot' && !this.players.some(p=>p.id===racer.owner)){racer.owner='bot';racer.human=false;racer.autopilot=true;}
      if (racer.owner === this.id) { this.myIndex = i; return; }
      if (this.isHost && racer.owner === 'bot') return;
      racer.remote = REMOTE;
      racer.autopilot = false;
    });
  }

  // every frame: send what we drive
  tick(dt) {
    const race = this.race;
    if (!race || !this.going) return;
    this.clock += dt;
    if (this.clock < 1 / ONLINE.rate) return;
    this.clock = 0;
    if (this.isHost) this.send({ type: 'cars', roundId:this.setup?.roundId, cars: race.racers.map((racer, i) => pack(racer, i)), fx: race.racers.map(r=>packEffects(r.car)), scores:race.racers.map(r=>r.driftScore?.score??r.netDrift??0) });
    else if (this.myIndex !== undefined) this.link?.send({ type: 'car', roundId:this.setup?.roundId, car: pack(race.racers[this.myIndex], this.myIndex), fx: packEffects(race.racers[this.myIndex].car), score:race.racers[this.myIndex].driftScore?.score??0 });
  }

  apply(packet, fx, score) {
    if (!Array.isArray(packet) || packet.length !== 17) return;
    const [i, x, y, z, qx, qy, qz, qw, vx, vy, vz, heading, steer, drifting, progress, finished, laps] = packet;
    if (!Number.isInteger(i) || ![x, y, z, qx, qy, qz, qw, vx, vy, vz, heading, steer, progress].every(Number.isFinite) || (finished !== null && (!Number.isFinite(finished) || finished < 0)) || !Array.isArray(laps) || laps.some((lap) => !Number.isFinite(lap))) return;
    const racer = this.race?.racers[i];
    if (!racer?.remote) return;
    racer.net = { p: new Vector3(x, y, z), q: new Quaternion(qx, qy, qz, qw).normalize(), v: new Vector3(vx, vy, vz), at: performance.now() };
    Object.assign(racer.car, { heading, steer, drifting });
    applyEffects(racer.car,fx);
    racer.progress = progress;
    racer.laps = laps;
    racer.finished = finished;
    if(Number.isInteger(score)&&score>=0&&score<=1000000)racer.netDrift=Math.max(racer.netDrift??0,score);
  }

  close() {
    clearTimeout(this.readyTimer);clearTimeout(this.voteTimer);this.vote=null;
    this.peer?.destroy();
    this.peer = null;
  }
}

// Optional message field: old clients retain their original 17-value
// position packet and can still race. New clients relay effects alongside it.
export function packEffects(car) {
  return [car.tier, r(car.boostLeft), r(car.boostExtra), car.boostTier ?? 0, car.grounded ? 1 : 0, r(car.slip), r(car.rough),
    car.trickName ? (TRICK_LIST.indexOf(car.trickName) + 1) * car.trickSide : 0, car.trick]; // which trick, minus = to the right, and the how manieth of this jump
}
export function applyEffects(car, fx) {
  if (!Array.isArray(fx) || fx.length !== 9 || fx.some(n=>!Number.isFinite(n))) return false;
  const [tier, left, power, boostTier, grounded, slip, rough, trick, count] = fx;
  if (!Number.isInteger(tier) || tier<0 || tier>3 || !Number.isInteger(boostTier) || boostTier<0 || boostTier>3 ||
      left<0 || left>5 || power<0 || power>40 || ![0,1].includes(grounded) || Math.abs(slip)>4 || rough<0 || rough>1 ||
      !Number.isInteger(trick) || Math.abs(trick)>TRICK_LIST.length || !Number.isInteger(count) || count<0 || count>20) return false;
  if (trick && (trick!==car.netTrick || count!==car.netCount)) car.events.push({type:'trick',name:TRICK_LIST[Math.abs(trick)-1],side:Math.sign(trick),length:.45,combo:count,remote:true});
  car.netTrick=trick;car.netCount=count;
  const started = left>0 && (car.boostLeft<=0 || left>car.boostLeft+.22);
  Object.assign(car,{charge:tier?TUNING.boostCharge[tier-1]:0,boostLeft:left,boostExtra:power,boostTier:left?boostTier:0,grounded:!!grounded,slip,rough});
  if (started) {
    car.events.push({type:'boost',power,tier:boostTier});
    if (boostTier) car.events.push({type:'driftboost',tier:boostTier,power});
  }
  return true;
}

function pack(racer, i) {
  const { car } = racer, p = car.position, q = car.quaternion, v = car.velocity;
  return [i, r(p.x), r(p.y), r(p.z), r(q.x, 1000), r(q.y, 1000), r(q.z, 1000), r(q.w, 1000), r(v.x), r(v.y), r(v.z),
    r(car.heading, 1000), r(car.steer), car.drifting, r(racer.progress), racer.finished, racer.laps.map((t) => r(t, 1000))];
}

// moves a kart that somebody else drives: keep going the way it was going, and slide towards where it really is
const target = new Vector3();
const REMOTE = {
  step(racer, dt) {
    const { car, net } = racer;
    car.previousPosition.copy(car.position);
    car.previousQuaternion.copy(car.quaternion);
    if (!net) return;
    if (!racer.placed) { car.position.copy(net.p); car.quaternion.copy(net.q); racer.placed = true; }
    const age = Math.min((performance.now() - net.at) / 1000, ONLINE.ahead);
    target.copy(net.p).addScaledVector(net.v, age);
    car.velocity.copy(net.v);
    car.position.addScaledVector(car.velocity, dt).lerp(target, ONLINE.blend);
    car.quaternion.slerp(net.q, 0.3);
    car.forwardSpeed = car.speed;
    car.boostLeft = Math.max(0,car.boostLeft-dt);
    if (!car.boostLeft) car.boostTier=0;
  },
};
