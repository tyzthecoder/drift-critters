import test from 'node:test';
import assert from 'node:assert/strict';
import {compatibleTracks,GP_ROUNDS,startSetup,roundStandings,nextCupSetup,cupOrder,driftOrder} from '../js/online-modes.js';
import {TRACKS} from '../js/tracks.js';
import {Car} from '../js/car.js';
import {claimRaceReward} from '../js/garage-economy.js';
globalThis.location??={search:''};
const {Lobby}=await import('../js/online.js');
const players=[{id:'host',protocol:2},{id:'guest',protocol:2}];
const entries=[{owner:'host',driver:'cat',vehicle:'kart'},{owner:'guest',driver:'cat',vehicle:'kart'},{owner:'bot',driver:'frog',vehicle:'kart'}];
test('full online Grand Prix: any map each round but never the same twice, distinct slots for identical drivers, locked totals',()=>{
 let setup=startSetup('gp','cove',entries), result;const raced=[];
 for(let i=0;i<GP_ROUNDS;i++){
  setup.roundId=i+1;raced.push(setup.track);assert.equal(setup.index,i);
  const racers=setup.entries.map(e=>({...e,finished:70,progress:100}));
  const order=[racers.find(r=>r.slot===1),racers.find(r=>r.slot===0),racers.find(r=>r.slot===2)];
  result=roundStandings(setup,{racers,order},players);
  assert.equal(result.totals[1],15*(i+1));
  assert.equal(result.totals[0],12*(i+1));
  assert.equal(result.final,i===GP_ROUNDS-1);
  const free=compatibleTracks('gp',setup.played);
  assert.equal(free.length,TRACKS.length-i-1);assert.ok(!free.some(id=>raced.includes(id)));
  if(!result.final)setup=nextCupSetup(setup,result,players,i===1?'cove':free.at(-1)); // round 2 asks for one that was already raced
 }
 assert.equal(new Set(raced).size,GP_ROUNDS);
 assert.equal(cupOrder(result.rows,result.totals)[0].slot,1);
 assert.equal(nextCupSetup(setup,result,players,'city'),null);
});
test('drift battle only includes humans and ranks banked points, not the fastest time',()=>{
 const setup=startSetup('drift','lakeside',entries);setup.roundId=1;
 assert.equal(setup.entries.length,2);
 const a={...setup.entries[0],finished:65,netDrift:1000,progress:100,laps:[20,20,25],place:1},
 b={...setup.entries[1],finished:80,netDrift:2400,progress:100};
 assert.deepEqual(driftOrder([a,b]).map(r=>r.slot),[1,0]);
 const result=roundStandings(setup,{racers:[a,b]},players);
 assert.equal(result.rows[0].score,2400);
 assert.equal(result.rows[0].place,1);
 assert.equal(claimRaceReward({player:a,lapLimit:3},'online',2),108);
 assert.equal(roundStandings(setup,{racers:[a,b]},[players[0]]).rows.length,1);
});
test('host and guest synchronize start, score, results and the next GP round without duplicate results',()=>{
 const calls={host:0,guest:0}, events=side=>({change(){},start(){},go(){},round(){calls[side]++;}});
 const host=new Lobby({},events('host')),guest=new Lobby({},events('guest'));
 host.isHost=true;host.id='host';host.players=players;guest.id='guest';
 host.hostId=guest.hostId='host';
 const line={peer:'guest',open:true,send(m){guest.fromHost(structuredClone(m));},fast(b){guest.packet(guest.link,new DataView(b.slice().buffer));return true;},seq:0,slow:1};
 guest.link={open:true,send(m){host.fromGuest(line,structuredClone(m));},fast(b){host.packet(line,new DataView(b.slice().buffer));return true;},seq:0,slow:1};host.links.set('guest',line);
 const start=startSetup('gp','lakeside',entries);
 host.start(start);assert.equal(guest.setup.roundId,host.setup.roundId);
 const setup=host.setup;
 function world(id){return {time:1,onlineDrift:true,racers:setup.entries.map(e=>({...e,car:new Car(),progress:100,finished:70,laps:[20,20,30],driftScore:e.owner===id?{score:3000}:null}))};}
 host.attach(world('host'));guest.attach(world('guest'));
 host.loaded();guest.loaded();assert(host.going&&guest.going);
 guest.tick();assert.equal(host.race.racers.find(r=>r.owner==='guest').netDrift,3000);
 host.tick();assert.equal(guest.race.racers.find(r=>r.owner==='host').netDrift,3000);
 host.race.order=host.race.racers;
 const result=roundStandings(setup,host.race,players);
 host.publishRound(result);host.publishRound(result);
 assert.equal(calls.host,1);assert.equal(calls.guest,1);
 host.start(nextCupSetup(setup,result,players,'city'));
 assert.equal(host.setup.index,1);assert.equal(guest.setup.index,1);
 assert.equal(guest.roundResult,null);assert.equal(host.going,false);
 guest.fromHost({type:'go',roundId:setup.roundId});assert.equal(guest.going,false);
 clearTimeout(host.readyTimer);
});
