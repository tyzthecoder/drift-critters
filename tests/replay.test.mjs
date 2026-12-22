import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeReplay,decodeReplay,replaySample,REPLAY_RATE,MAX_REPLAY_TEXT } from '../js/replay.js';

const pose=(i)=>[i*.1,1,-5,0,0,0,1,-.6,27.3,-1,1,-.3,1,0,3];
test('replay round trip preserves motion and final pose in compact data',()=>{
  const frames=Array.from({length:41},(_,i)=>pose(i));
  const data=encodeReplay(frames,2), out=decodeReplay(data,2);
  assert.equal(out.length,21);assert.ok(data.length<600);
  assert.deepEqual(out[0],pose(0));assert.ok(Math.abs(out.at(-1)[0]-4)<.04);
  const midway=replaySample(out,.15);assert.ok(Math.abs(midway.alpha-.5)<.0001);
  assert.equal(replaySample(out,2,REPLAY_RATE,2).b[0],4);
});
test('finish pose is reachable when final sample falls between ticks',()=>{
  const frames=Array.from({length:42},(_,i)=>pose(i));
  const out=decodeReplay(encodeReplay(frames,2.065),2.065);
  const s=replaySample(out,2.065,REPLAY_RATE,2.065);
  assert.equal(s.alpha,1);assert.equal(s.b,out.at(-1));
});
test('malformed, overlong, inconsistent or implausible motion is rejected',()=>{
  const frames=Array.from({length:41},(_,i)=>pose(i));
  const data=encodeReplay(frames,2);
  assert.throws(()=>decodeReplay(data,5));
  assert.throws(()=>decodeReplay('%%%!',2));
  assert.throws(()=>decodeReplay('A'.repeat(MAX_REPLAY_TEXT+1),2));
  assert.equal(encodeReplay(frames,3000),null);
  frames[20][0]=500;
  assert.throws(()=>decodeReplay(encodeReplay(frames,2),2));
});
test('tricks travel in recordings without any extra data, and older recordings still play',()=>{
  const frames=Array.from({length:41},(_,i)=>[i*.1,1,-5,0,0,0,1,0,27.3,0,0,0,i>8&&i<24?0:1,0,0,...(i>10&&i<20?[-3]:[])]);
  const out=decodeReplay(encodeReplay(frames,2),2);
  assert.equal(out[7][15],-3);assert.equal(out[7][11],0);assert.equal(out[2][15],undefined);assert.equal(out[11][15],undefined);
});
