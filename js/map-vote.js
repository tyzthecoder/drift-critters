// The host owns ballot IDs, choices, timing and tie-breaking.
export const VOTE_SECONDS = 15;
export function voteChoices(ids, random=Math.random) {
  const pool=[...new Set(ids)], picks=[];
  while(pool.length && picks.length<3) picks.push(pool.splice(Math.min(pool.length-1,Math.floor(random()*pool.length)),1)[0]);
  return picks;
}
export function voteWinner(options, ballots, players, random=Math.random) {
  const counts=options.map(id=>players.filter(p=>ballots[p.id]===id).length);
  const max=Math.max(...counts), tied=options.filter((_,i)=>counts[i]===max);
  return tied[Math.min(tied.length-1,Math.floor(random()*tied.length))];
}
