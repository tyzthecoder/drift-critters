// Online cups use a stable grid-slot ID, not character IDs (friends may pick
// the same driver). The host publishes one immutable result for each round.
import { CUPS, TRACKS } from './tracks.js?v=20261222-driftcoins';
import { POINTS } from './race.js?v=20261222-driftcoins';
export const ONLINE_MODES = ['single','gp','drift'];
export const modeName = mode => ({single:'Single race',gp:'Grand Prix',drift:'Drift Challenge'})[mode] ?? 'Single race';
export const driftPoints = racer => Math.max(0,Math.floor(racer.driftScore?.score ?? racer.netDrift ?? 0));
export const driftOrder = (racers,players) => {
  const active=players ? new Set(players.map(p=>p.id)) : null;
  return racers.filter(r=>!active || active.has(r.owner)).slice().sort((a,b)=>driftPoints(b)-driftPoints(a) || (a.finished??Infinity)-(b.finished??Infinity) || b.progress-a.progress || a.slot-b.slot);
};
export function startSetup(mode,track,cupId,entries) {
  mode=ONLINE_MODES.includes(mode)?mode:'single';
  const cup=CUPS.find(c=>c.id===cupId)??CUPS[0];
  const lineup=entries.filter(e=>mode!=='drift'||e.owner!=='bot').map((e,slot)=>({...e,slot}));
  return {mode,track:mode==='gp'?cup.tracks[0]:(TRACKS.some(t=>t.id===track)?track:TRACKS[0].id),entries:lineup,
    ...(mode==='gp'?{cup:cup.id,index:0,totals:{}}:{})};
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
  const final=!cup || setup.index===CUPS.find(c=>c.id===setup.cup).tracks.length-1;
  return {roundId:setup.roundId,rows,totals,final};
}
export function cupOrder(rows,totals) {
  return rows.slice().sort((a,b)=>(totals[b.slot]??0)-(totals[a.slot]??0) || a.place-b.place);
}
export function nextCupSetup(setup,result,players) {
  if(setup.mode!=='gp'||result.final||result.roundId!==setup.roundId)return null;
  const cup=CUPS.find(c=>c.id===setup.cup), active=new Set(players.map(p=>p.id));
  const entries=cupOrder(result.rows,result.totals).map(row=>{
    const e=setup.entries.find(e=>e.slot===row.slot);
    return {...e,owner:active.has(e.owner)?e.owner:'bot'};
  });
  return {...setup,index:setup.index+1,track:cup.tracks[setup.index+1],totals:result.totals,entries};
}
