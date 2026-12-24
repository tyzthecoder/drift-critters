// Online cups use a stable grid-slot ID, not character IDs (friends may pick
// the same driver). The host publishes one immutable result for each round.
import { TRACKS } from './tracks.js?v=20261228-clubhouse';
import { cleanTracks, POINTS } from './championship.js?v=20261228-clubhouse';
// A Grand Prix is this many races. Before each one everybody votes, for any map that hasn't been raced yet in it.
export const GP_ROUNDS = 4;
export const ONLINE_MODES = ['single','gp','drift'];
export const modeName = mode => ({single:'Single race',gp:'Grand Prix',drift:'Drift Challenge'})[mode] ?? 'Single race';
export const driftPoints = racer => Math.max(0,Math.floor(racer.driftScore?.score ?? racer.netDrift ?? 0));
export const driftOrder = (racers,players) => {
  const active=players ? new Set(players.map(p=>p.id)) : null;
  return racers.filter(r=>!active || active.has(r.owner)).slice().sort((a,b)=>driftPoints(b)-driftPoints(a) || (a.finished??Infinity)-(b.finished??Infinity) || b.progress-a.progress || a.slot-b.slot);
};
// every map a mode can be raced on. played: the ones already raced in this Grand Prix
export const compatibleTracks = (mode, played = []) => TRACKS.map(t => t.id).filter(id => mode !== 'gp' || !played.includes(id));
// cup: { cup: its id, tracks } = a fixed list of maps instead of a vote before every race
export function startSetup(mode,track,entries,shortcuts=true,cup=null) {
  mode=ONLINE_MODES.includes(mode)?mode:'single';
  track=TRACKS.some(t=>t.id===track)?track:TRACKS[0].id;
  const lineup=entries.filter(e=>mode!=='drift'||e.owner!=='bot').map((e,slot)=>({...e,slot}));
  return {mode,track,shortcuts,entries:lineup,...(mode==='gp'?{index:0,rounds:cup?cup.tracks.length:GP_ROUNDS,played:[track],totals:{},history:[],...(cup?{cup:cup.cup,tracks:cleanTracks(cup.tracks)}:{})}:{})};
}
export function roundStandings(setup,race,players) {
  const drift=setup.mode==='drift', cup=setup.mode==='gp';
  const ordered=drift?driftOrder(race.racers,players):race.order;
  const totals={...(setup.totals??{})};
  const rows=ordered.map((r,i)=>{
    const points=cup?(POINTS[i]??0):0;
    if(cup)totals[r.slot]=(totals[r.slot]??0)+points;
    return {slot:r.slot,place:i+1,time:r.finished,score:drift?driftPoints(r):0,points};
  });
  const final=!cup || setup.index>=setup.rounds-1;
  return {roundId:setup.roundId,rows,totals,final};
}
export function cupOrder(rows,totals) {
  return rows.slice().sort((a,b)=>(totals[b.slot]??0)-(totals[a.slot]??0) || a.place-b.place);
}
// track: the map that won the vote for the next round
export function nextCupSetup(setup,result,players,track) {
  if(setup.mode!=='gp'||result.final||result.roundId!==setup.roundId)return null;
  const free=compatibleTracks('gp',setup.played);
  if(setup.tracks?.length)track=setup.tracks[setup.index+1];
  else if(!free.includes(track))track=free[0]; // never the same map twice in one championship
  const active=new Set(players.map(p=>p.id));
  const entries=cupOrder(result.rows,result.totals).map(row=>{
    const e=setup.entries.find(e=>e.slot===row.slot);
    return {...e,owner:active.has(e.owner)?e.owner:'bot'};
  });
  return {...setup,index:setup.index+1,track,played:[...setup.played,track],totals:result.totals,history:[...(setup.history??[]),result.rows.map(r=>r.slot)],entries};
}
