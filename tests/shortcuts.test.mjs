import test from 'node:test';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { TRACKS } from '../js/tracks.js';
import { Race } from '../js/race.js';
import { DIFFICULTIES } from '../js/roster.js';

const pen = new Proxy({}, {get: (_, k) => k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({addColorStop(){}}) : () => {}});
globalThis.document ??= {createElement(){return {getContext(){return pen;}};}};
const track = new Track(TRACKS.find(t => t.id === 'lakeside'));
function raceAt(s) {
  const race = new Race(track, [{player:true}], DIFFICULTIES[1]);
  const r = race.player;
  race.time = 10;
  r.progress = s;
  r.checkpoint = Math.floor(s / (track.length / track.checkpoints));
  r.car.placeAt(track.main.point(s,0,0.3),track.main.sample(s).heading);
  return race;
}
test('a real short grass crossing between Lakeside hairpin legs rejoins without a reset', () => {
  const start = 676, end = 751, race = raceAt(start), r = race.player;
  const a = track.main.point(start), b = track.main.point(end);
  const steps = Math.ceil(a.distanceTo(b)/0.3), dt = 0.025;
  r.car.velocity.set((b.x-a.x)/(steps*dt),0,(b.z-a.z)/(steps*dt));
  for(let k=0;k<=steps;k++){
    const p = a.clone().lerp(b,k/steps);
    const ground = track.raycastDown(p.x,20,p.z,100);
    r.car.position.set(p.x,ground.y+0.3,p.z);
    r.car.surface = ground.surface;
    race.follow(r,dt);
  }
  assert.ok(Math.abs(r.progress-end)<3, 'rejoined at '+r.progress);
  assert.equal(race.stats.rescues,0);
  assert.equal(r.lostFor,0);
});
test('teleporting across the same hairpin or to a remote road still cannot earn progress', () => {
  for(const end of [751,400]){
    const race = raceAt(676), r=race.player;
    race.follow(r,1/60);
    r.car.placeAt(track.main.point(end,0,0.3),0);
    for(let k=0;k<130;k++)race.follow(r,1/60);
    assert.ok(r.progress<=676);
    assert.equal(race.stats.rescues,1);
  }
});
test('all authored shortcuts retain connected progress through their full length and edges', () => {
  for(const plan of TRACKS){
    const t=plan.id==='lakeside'?track:new Track(plan), c=t.shortcut;
    if(!c)continue;
    for(const offset of [-c.half*0.8,0,c.half*0.8]){
      let s=c.from-8;
      for(let at=-8;at<=c.length+8;at+=0.5){
        const p=at<0?t.main.point(c.from+at):at>c.length?t.main.point(c.to+at-c.length):c.point(at,offset);
        const spot=t.locate(p.x,p.z,s);
        assert.ok(spot?.ok,plan.id+' shortcut '+at+' offset '+offset);
        s+=t.gap(s,spot.s);
      }
      assert.ok(Math.abs(t.gap(s,c.to+8))<2,plan.id+' exit');
    }
  }
});

test('Lakeside left bend has a clear dry barrier opening, with the rest of the rail and bridge intact', () => {
  for(const s of [513,516,519]){
    for(let d=-track.main.edge-6;d<=-track.main.edge+0.5;d+=0.25){
      const p=track.main.point(s,d);
      const ground=track.raycastDown(p.x,10,p.z,30);
      assert.ok(ground.y>track.water+0.2);
      p.y=ground.y+0.35;
      assert.equal(track.pushOut(p,0.8),null,'blocked gap at '+s+' '+d);
    }
  }
  assert.ok(!track.spots.chevron_l.some(p=>track.barrierGap(track.main.nearest(p),-1)));
  for(const s of [533,548,580]){
    const offset=track.main.sample(s).bridge?track.main.half+0.5:track.main.edge+1.6;
    const p=track.main.point(s,-offset+0.3,0.3);
    assert.ok(track.pushOut(p,0.8),'missing protective wall at '+s);
  }
});

test('Lakeside shortcut flags and both collision posts are removed without affecting other tracks', () => {
  const old = new Track({...track.plan, shortcut:{...track.plan.shortcut, flags:true}});
  const walls = t => new Set([...t.walls.values()].flat()).size;
  assert.equal(walls(old)-walls(track),2);
  assert.equal(old.shortcut.length,track.shortcut.length);
  assert.equal(old.shortcut.span,track.shortcut.span);
  assert.ok(TRACKS.filter(t=>t.id!=='lakeside').every(t=>t.shortcut?.flags!==false));
});
