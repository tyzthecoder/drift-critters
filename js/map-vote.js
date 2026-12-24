// The host owns the ballot: what can be chosen, who voted for what, the clock and the result. Guests only ask.
// Everybody may choose from every map that goes with the mode, or leave it to chance.
export const VOTE_SECONDS = 30;  // to look round and vote
export const FINAL_SECONDS = 4;  // once everybody has voted: the last chance to change your mind
export const REVEAL_SECONDS = 3.4; // showing off the winner before the race loads
export const RANDOM_MAP = 'random';

export const voteChoices = (ids) => [...new Set(ids)];
const pick = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

// votes per choice, only from people who are still here
export function countVotes(options, ballots, players) {
  const counts = new Map([RANDOM_MAP, ...options].map((id) => [id, 0]));
  for (const { id } of players) { const choice = ballots[id]; if (counts.has(choice)) counts.set(choice, counts.get(choice) + 1); }
  return counts;
}

// The choices a light runs over before it stops on the winner, the winner last. Only what somebody voted for, and
// nothing at all when everybody wanted the same: then there is nothing to wait for.
export function revealRun(winner, options, ballots, players) {
  const voted = [...countVotes(options, ballots, players)].filter(([, n]) => n > 0).map(([id]) => id);
  if (voted.length < 2 || !voted.includes(winner)) return [];
  const round = [...voted.filter((id) => id !== winner), winner];
  return Array.from({ length: Math.ceil(8 / round.length) }, () => round).flat();
}

// winner: the choice that won, 'random' too. track: the map that everybody loads.
export function voteResult(options, ballots, players, random = Math.random) {
  const counts = countVotes(options, ballots, players), most = Math.max(...counts.values());
  const tied = [...counts].filter(([, n]) => n === most).map(([id]) => id);
  const winner = most === 0 ? RANDOM_MAP : pick(tied, random);
  return { winner, track: winner === RANDOM_MAP ? pick(options, random) : winner, votes: most, tie: most > 0 && tied.length > 1 };
}
