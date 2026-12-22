import test from 'node:test';
import assert from 'node:assert/strict';
import {voteChoices,voteWinner} from '../js/map-vote.js';
globalThis.location??={search:''};
const {Lobby}=await import('../js/online.js');
const players=[{id:'host',protocol:3},{id:'guest',protocol:3},{id:'third',protocol:3}];
const opts=['a','b','c','d'];
test('unique options, majority, disconnected players, tie and no vote fallback',()=>{
 assert.deepEqual(voteChoices(['a','a','b','c','d'],()=>0),['a','b','c']);
 assert.equal(voteWinner(opts,{host:'a',guest:'b',third:'b'},players,()=>0),'b');
 assert.equal(voteWinner(opts,{host:'a',guest:'b',third:'b'},players.slice(0,1),()=>0),'a');
 assert.equal(voteWinner(opts,{host:'a',guest:'b'},players,()=>.99),'b');
 assert.equal(voteWinner(opts,{},players,()=>.99),'d');
});
test('host syncs ballot, rejects forged/stale votes, locks majority once everyone votes',()=>{
 const events={change(){},go(){},start(){},voted(){}};
 const host=new Lobby({},events),guest=new Lobby({},events);
 host.isHost=true;host.id='host';host.players=players;guest.id='guest';host.send=m=>guest.fromHost(m);
 guest.link={send:m=>host.fromGuest({peer:'guest'},m)};
 assert(host.beginVote(opts));assert.equal(guest.vote.id,host.vote.id);assert(!host.beginVote(opts));
 const [a,b]=host.vote.options;
 host.acceptVote('fake',host.vote.id,b);host.acceptVote('third',-1,b);host.acceptVote('third',host.vote.id,'absent');
 assert.equal(Object.keys(host.vote.ballots).length,0);
 host.castVote(a);guest.castVote(b);assert.equal(guest.vote.ballots.guest,b);
 host.acceptVote('third',host.vote.id,b);assert.equal(host.vote.winner,b);assert.equal(guest.vote.winner,b);
 host.castVote(a);assert.equal(host.vote.winner,b);
 host.close();guest.close();
});
test('old client is blocked until refresh, solo vote completes immediately and timeout picks a candidate',()=>{
 const host=new Lobby({}, {change(){},voted(){}});host.isHost=true;host.id='host';host.players=[players[0],{id:'old',protocol:2}];
 assert(!host.beginVote(opts));host.players=[players[0]];assert(host.beginVote(opts));const pick=host.vote.options[0];host.castVote(pick);assert.equal(host.vote.winner,pick);host.close();
 assert(host.beginVote(opts));host.finishVote();assert(host.vote.options.includes(host.vote.winner));host.close();
});
