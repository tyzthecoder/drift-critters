// Replay v1: compact 10 Hz snapshots. Public data contains only the car's motion.
// 20 bytes/sample; 30 minute maximum; no profile secret, input history or account data.
export const REPLAY_RATE = 10;
export const MAX_REPLAY_SECONDS = 1800;
const STRIDE = 20;
const TRICK_BYTE = 89;
export const MAX_REPLAY_TEXT = Math.ceil((MAX_REPLAY_SECONDS * REPLAY_RATE + 2) * STRIDE / 3) * 4;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const quant = (n, scale, lo, hi) => clamp(Math.round(n * scale), lo, hi);

export function encodeReplay(frames, time) {
  if (!Number.isFinite(time) || time <= 0 || time > MAX_REPLAY_SECONDS || !Array.isArray(frames) ||
      Math.abs(frames.length - time * 20) > 3) return null;
  const count = Math.ceil(time * REPLAY_RATE) + 1;
  const bytes = new Uint8Array(count * STRIDE), v = new DataView(bytes.buffer);
  for (let i = 0; i < count; i++) {
    const f = frames[Math.min(i * 2, frames.length - 1)], at = i * STRIDE;
    if (!f || f.length < 10 || f.slice(0,10).some(n => !Number.isFinite(n)) || f.slice(0,3).some(n => Math.abs(n) > 1300)) return null;
    for (let j=0;j<3;j++) v.setInt16(at+2*j,quant(f[j],25,-32768,32767),true);
    for (let j=3;j<7;j++) v.setInt16(at+2*j,quant(f[j],1000,-1000,1000),true);
    v.setUint16(at+14,quant(f[8],10,0,1000),true);
    v.setInt8(at+16,quant(f[7],100,-100,100));
    // in the air nobody sees the slide angle, so that byte says which trick is going on: 90 and up, minus = to the right
    const trick = f[12] === 0 && f[15] ? Math.sign(f[15]) * (TRICK_BYTE + Math.abs(f[15])) : 0;
    v.setInt8(at+17,trick || quant(f[11] ?? 0,40,-TRICK_BYTE,TRICK_BYTE));
    v.setUint8(at+18,(f[9] > 0 ? 1 : f[9] < 0 ? 2 : 0) | (f[10] ? 4 : 0) | (f[12] === 0 ? 0 : 8) | (f[13] ? 16 : 0));
    v.setUint8(at+19,quant(f[14] ?? 0,1,0,3));
  }
  let raw = '';
  for (let i=0;i<bytes.length;i+=8192) raw += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(raw);
}

// Shared validation on the client and API. This detects corrupt recordings and
// implausible motion, not cheating by a modified client.
export function decodeReplay(encoded, time, rescues = 0) {
  if (typeof encoded !== 'string' || !encoded.length || encoded.length > MAX_REPLAY_TEXT ||
      !Number.isFinite(time) || time <= 0 || time > MAX_REPLAY_SECONDS ||
      !Number.isInteger(rescues) || rescues < 0 || rescues > 100) throw Error('Invalid replay');
  let raw;
  try { raw = atob(encoded); } catch { throw Error('Invalid replay encoding'); }
  const count = raw.length / STRIDE;
  if (!Number.isInteger(count) || count < 2 || Math.abs(count - (Math.ceil(time * REPLAY_RATE) + 1)) > 1) throw Error('Invalid replay duration');
  const v = new DataView(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer);
  const frames = [];
  let jumps = 0;
  for (let i=0;i<count;i++) {
    const at=i*STRIDE, f=[];
    for(let j=0;j<7;j++) f.push(v.getInt16(at+2*j,true)/(j<3?25:1000));
    const norm = Math.hypot(...f.slice(3));
    const steer=v.getInt8(at+16)/100, speed=v.getUint16(at+14,true)/10, flags=v.getUint8(at+18), tier=v.getUint8(at+19);
    if (f.slice(0,3).some(n=>Math.abs(n)>1300) || norm<.95 || norm>1.05 || Math.abs(steer)>1 || speed>100 || flags>31 || (flags&3)===3 || tier>3) throw Error('Invalid replay frame');
    if (i && Math.hypot(...f.slice(0,3).map((x,j)=>x-frames[i-1][j]))>13 && ++jumps>rescues*4) throw Error('Invalid replay motion');
    const turned=v.getInt8(at+17), trick=!(flags&8) && Math.abs(turned)>TRICK_BYTE ? turned-Math.sign(turned)*TRICK_BYTE : 0;
    f.push(steer,speed,flags&1?1:flags&2?-1:0,flags&4?1:0,trick?0:turned/40,flags&8?1:0,flags&16?1:0,tier);
    if (trick) f.push(trick);
    frames.push(f);
  }
  return frames;
}

export function replaySample(frames, time, rate = REPLAY_RATE, duration = (frames.length-1)/rate) {
  const t=clamp(time,0,duration), at=t*rate;
  const last=frames.length-1, i=Math.min(Math.floor(at), last), j=Math.min(i+1,last);
  // Last sample is the actual finish pose, even when the clock ends between samples.
  const fraction=j===last && j>i && duration>i/rate ? (t-i/rate)/(duration-i/rate) : at-i;
  return {a:frames[i],b:frames[j],i,j,alpha:clamp(t===duration?1:fraction,0,1)};
}


// Legacy recordings store the boost flag and the preceding drift charge.
// Recover the release tier from that charge; new recordings store the active
// tier directly while not drifting, within the same validated 20-byte format.
export function replayBoostTier(frames, index, rate = REPLAY_RATE) {
  const current = frames[index];
  if (!current?.[10]) return 0;
  for (let i=index;i>=Math.max(0,index-Math.ceil(rate*3));i--) {
    const f=frames[i], tier=clamp(Math.round(f[14] || 0),0,3);
    if (f[10] && !f[9] && tier) return tier;
    if (!f[10]) return f[9] ? tier : 0;
  }
  return 0;
}
