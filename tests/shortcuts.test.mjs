import test from 'node:test';
import assert from 'node:assert/strict';
import { Track } from '../js/track.js';
import { TRACKS } from '../js/tracks.js';
import { Race } from '../js/race.js';
import { DIFFICULTIES } from '../js/roster.js';

const pen = new Proxy({}, {get: (_, k) => k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({addColorStop(){}}) : () => {}});
globalThis.document ??= {createElement(){return {getContext(){return pen;}};}};
// Lakeside as it was with its old dirt track along the lake: these tests are about the invisible grass corridor beside it
const LAKE = {...TRACKS.find(t => t.id === 'lakeside'), routes: [], shortcut: { width: 6, flags: false, points: [[-44, -36], [-62, -46], [-80, -52], [-96, -54], [-104, -46]] }};
const track = new Track(LAKE);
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
    assert.ok(r.progress<=676.01, "progress "+r.progress);
    assert.equal(race.stats.rescues,0);
    assert.equal(r.laps.length,0);
    race.respawn(r);
    assert.equal(race.stats.rescues,1);
  }
});
test('all authored shortcuts retain connected progress through their full length and edges', () => {
  for(const plan of TRACKS){
    const t=new Track(plan);
    for(const c of t.cuts) for(const offset of [-c.half*0.8,-c.half*0.5,0,c.half*0.5,c.half*0.8]){
      let s=c.from-8;
      for(let at=-8;at<=c.length+8;at+=0.5){
        const p=at<0?t.main.point(c.from+at):at>c.length?t.main.point(c.to+at-c.length):c.point(at,offset);
        const spot=t.locate(p.x,p.z,s);
        assert.ok(spot?.ok,plan.id+' shortcut '+at+' offset '+offset);
        s+=t.gap(s,spot.s);
        const lip=c.ramps.some(r=>Math.abs(at-r.to)<2); // the front of a jump, below you as you fly over it
        if(at>=0&&at<=c.length&&!lip&&Math.abs(offset)<=c.half*0.5){p.y=(t.raycastDown(p.x,p.y+1,p.z,4)?.y??-99)+.4;assert.equal(t.pushOut(p,.8),null,plan.id+' something in the way at '+at+' offset '+offset);}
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

test('the flags at a shortcut are only for show: nobody crashes into them', () => {
  const old = new Track({...track.plan, shortcut:{...track.plan.shortcut, flags:true}});
  const walls = t => new Set([...t.walls.values()].flat()).size;
  assert.equal(walls(old)-walls(track),0);
  assert.equal(old.shortcut.length,track.shortcut.length);
  assert.equal(old.shortcut.span,track.shortcut.span);
  assert.ok(TRACKS.every(t=>(t.routes??[]).every(r=>r.flags!==false)));
});

test('off-map dry grass never auto-resets a human, and valid track resumes lap progress', () => {
  const race=raceAt(200), r=race.player;
  race.follow(r,1/60);
  r.car.position.set(250,track.groundHeight(250,250)+0.3,250);
  r.car.surface=track.offroad;
  for(let i=0;i<1200;i++)race.follow(r,1/60);
  assert.equal(race.stats.rescues,0);
  assert.ok(Math.abs(r.progress-200)<0.01);
  assert.ok(r.lostFor>19);
  r.car.placeAt(track.main.point(205,0,0.3),track.main.sample(205).heading);
  race.follow(r,1/60);
  assert.ok(r.progress>203&&r.progress<207);
  assert.equal(r.lostFor,0);
});
test('lost bots and players in water still recover', () => {
  const botRace=raceAt(200), b=botRace.player;
  b.autopilot=true;
  b.car.position.set(250,track.groundHeight(250,250)+0.3,250);
  for(let i=0;i<130;i++)botRace.follow(b,1/60);
  assert.equal(botRace.stats.rescues,1);
  const race=raceAt(200), r=race.player;
  r.car.position.y=track.water-1;
  race.follow(r,1/60);
  assert.equal(race.stats.rescues,1);
});

test('Lakeside grass finish corridor registers several shortcut approaches and exactly one lap', () => {
  for(const start of [645,650,670,690,710]){
    const race=raceAt(start), r=race.player, c=track.shortcut;
    const a=c.point(track.cutAt(start-c.from)), b=track.main.point(track.length+4);
    const n=Math.ceil(a.distanceTo(b)/0.25), dt=0.025;
    r.car.placeAt(a,c.sample(track.cutAt(start-c.from)).heading);
    r.car.velocity.set((b.x-a.x)/(n*dt),0,(b.z-a.z)/(n*dt));
    for(let k=0;k<=n;k++){
      const p=a.clone().lerp(b,k/n), ground=track.raycastDown(p.x,20,p.z,100);
      assert.ok(ground.y>track.water);
      r.car.position.set(p.x,ground.y+0.3,p.z);
      r.car.surface=ground.surface;
      assert.equal(track.pushOut(r.car.position,0.8),null,'blocked finish approach '+start);
      race.time+=dt;
      race.follow(r,dt);
    }
    assert.ok(Math.abs(r.progress-track.length-4)<3,'progress '+r.progress+' from '+start);
    assert.equal(r.laps.length,1);
    assert.equal(race.stats.rescues,0);
    for(let k=0;k<120;k++)race.follow(r,dt);
    assert.equal(r.laps.length,1,'stationary at finish cannot grant laps');
  }
});
test('the grass checkpoint route is not a driving surface or a shortcut from elsewhere on the course', () => {
  const corridor=track.progressRoutes[0];
  assert.ok(corridor.progressOnly);
  assert.ok(!track.ribbons.includes(corridor));
  assert.ok(corridor.from+corridor.span<track.length);
  const p=corridor.point(corridor.length/2);
  const ground=track.raycastDown(p.x,20,p.z,100);
  assert.equal(ground.surface,'grass');
  const race=raceAt(250), r=race.player;
  race.follow(r,1/60);
  const end=track.main.point(track.length+4,0,0.3);
  r.car.placeAt(end,0);
  for(let k=0;k<180;k++)race.follow(r,1/60);
  assert.ok(Math.abs(r.progress-250)<0.01);
  assert.equal(r.laps.length,0);
});

test('three consecutive Lakeside laps with the grass shortcut finish exactly once each', () => {
  const race=raceAt(-8), r=race.player, length=track.length, cut=track.shortcut;
  race.time=0; r.checkpoint=0;
  const driveTo = (point) => {
    const ground=track.raycastDown(point.x,25,point.z,40);
    point.y=ground.y+.3;
    r.car.velocity.copy(point).sub(r.car.position).multiplyScalar(30);
    r.car.position.copy(point); r.car.surface=ground.surface;
    race.time+=1/30; race.follow(r,1/30);
  };
  const line = (a,b) => {
    const n=Math.ceil(a.distanceTo(b)/.35);
    for(let i=1;i<=n;i++)driveTo(a.clone().lerp(b,i/n));
  };
  for(let lap=0;lap<3;lap++){
    for(let s=lap===0?-8:18;s<=cut.from;s+=.7)driveTo(track.main.point(s));
    const merge=track.cutAt(670-cut.from);
    for(let s=0;s<=merge;s+=.5)driveTo(cut.point(s));
    const end=track.main.point(length+4,lap%2?12:-12);
    line(r.car.position.clone(),end);
    line(end,track.main.point(length+18));
    assert.equal(r.laps.length,lap+1,'lap '+(lap+1)+' at '+r.progress);
  }
  assert.equal(r.finished,r.lapStart);
  assert.deepEqual(race.events.filter(e=>e.type==='lap'||e.type==='finish').map(e=>[e.type,e.lap]),[['lap',1],['lap',2],['finish',3]]);
});

test('physical finish crossing restores a nearby missed final projection, but not a remote skip',()=>{
  const length=track.length;
  for(const start of [length-50,250]){
    const race=raceAt(start),r=race.player;
    const a=track.main.point(length-1,10), b=track.main.point(length+1,10);
    const place = p => {
      const ground=track.raycastDown(p.x,20,p.z,30);
      r.car.position.set(p.x,ground.y+.3,p.z);r.car.surface=ground.surface;
    };
    place(a);race.follow(r,.1);
    r.car.velocity.copy(b).sub(a).multiplyScalar(10);
    place(b);race.time+=.1;race.follow(r,.1);
    assert.equal(r.laps.length,start>500?1:0);
    if(start<500)assert.ok(race.events.some(e=>e.type==='checkpointMissed'));
    for(let i=0;i<100;i++)race.follow(r,.1);
    assert.equal(r.laps.length,start>500?1:0);
    place(a);race.follow(r,.1); // backwards across the line
    assert.equal(r.laps.length,start>500?1:0);
  }
});

test('all four City Cup tracks gain barriers without blocking the road, shortcuts or jumps',()=>{
  const city=TRACKS.filter(p=>p.theme==='city');
  assert.equal(city.length,4);
  for(const plan of city){
    const old=new Track({...plan,cityBarriers:false}), updated=new Track(plan);
    const count=t=>t.barrierSpots.length;
    assert.ok(count(updated)>count(old),plan.id+' has more barriers');
    for(const ribbon of [updated.main,...updated.cuts]){
      for(let s=0;s<ribbon.length;s+=1){
        if(ribbon.ramps.some(r=>Math.abs(s-r.to)<2))continue;
        const p=ribbon.point(s,0,.4);
        assert.ok(!updated.pushOut(p.clone(),.8)||old.pushOut(p.clone(),.8),plan.id+' clear route '+s);
      }
    }
  }
});
