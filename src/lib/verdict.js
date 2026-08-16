/**
 * The clerk's verdict on a group basket.
 *
 * The old version rolled a random compatibility score and picked one of three canned
 * lines, so Gary said the same thing every time regardless of what the group had chosen.
 * This builds both the pick and the reasoning out of the actual data: who voted for what,
 * how the winner compares to the rest of the basket, and what the basket says about the
 * group's taste.
 */

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const bold = (movie) => `**${movie.title}**`;
const score = (movie) => (movie.vote_average || 0).toFixed(1);

/** The genre the basket leans on, if it leans at all. */
function genreProfile(basket) {
  const counts = {};
  basket.forEach(movie => (movie.genre_names || []).forEach(g => {
    counts[g] = (counts[g] || 0) + 1;
  }));
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return {
    top: ranked[0] ? { genre: ranked[0][0], count: ranked[0][1] } : null,
    distinct: ranked.length,
    names: ranked.map(([g]) => g),
  };
}

/** One sentence on how the vote landed. */
function outcomeLine({ outcome, winner, topVotes, memberCount, tiedCount, profile, basket }) {
  switch (outcome) {
    case 'unanimous':
      return `All ${topVotes} of you picked ${bold(winner)}. A unanimous vote in a video store — I need to sit down.`;
    case 'majority':
      return `${topVotes} of ${memberCount} for ${bold(winner)}. That's a majority, so it's decided.`;
    case 'plurality':
      return `${bold(winner)} takes it with ${topVotes} of ${memberCount}. That's a plurality, not a mandate — somebody's going to be bitter.`;
    case 'tie':
      return `${tiedCount}-way tie at ${plural(topVotes, 'vote')}. I broke it with the ratings, so ${bold(winner)} wins at ${score(winner)}.`;
    case 'no-votes':
    default:
      return profile.top && profile.top.count > 1
        ? `Nobody voted. *sigh* Your basket is ${profile.top.count} of ${basket.length} ${profile.top.genre.toLowerCase()}, so I picked the best of those: ${bold(winner)}.`
        : `Nobody voted, so I picked. ${bold(winner)} — best-rated thing you tossed in. You're welcome.`;
  }
}

/** One sentence on how the winner stacks up against everything else in the basket. */
function comparisonLine({ winner, basket, tally }) {
  if (basket.length < 2) return null;

  const byScore = [...basket].sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
  const best = byScore[0];
  const worst = byScore[byScore.length - 1];

  if (best.id === winner.id) {
    return `It's the best-rated tape in the basket at ${score(winner)}, so nobody gets to complain later.`;
  }

  if (worst.id === winner.id) {
    return `For the record, it's the *worst*-rated tape in there — ${score(winner)}, against ${score(best)} for ${bold(best)}. Democracy.`;
  }

  // A near-miss is the most interesting thing left to say.
  const ranked = Object.entries(tally).sort((a, b) => b[1] - a[1]);
  if (ranked.length > 1 && ranked[0][1] - ranked[1][1] === 1) {
    const runnerUp = basket.find(m => String(m.id) === String(ranked[1][0]));
    if (runnerUp && runnerUp.id !== winner.id) {
      return `${bold(runnerUp)} lost by a single vote. Whoever's sulking about it gets to pick next time.`;
    }
  }

  const years = basket.map(m => m.release_year).filter(Boolean);
  if (winner.release_year && years.length > 1) {
    const oldest = Math.min(...years);
    const newest = Math.max(...years);
    if (winner.release_year === oldest && newest - oldest >= 15) {
      return `Also the oldest thing in the basket by ${newest - oldest} years. Finally, some taste.`;
    }
    if (winner.release_year === newest && newest - oldest >= 15) {
      return `Newest tape in the basket, obviously. Nobody ever picks the old stuff.`;
    }
  }

  return `${score(winner)} out of 10, if that means anything to you.`;
}

/** One sentence on what the basket says about the group. */
function tasteLine({ profile, basket, memberCount }) {
  if (!profile.top || basket.length < 3) return null;

  if (profile.top.count / basket.length >= 0.6) {
    return `And a basket that's mostly ${profile.top.genre.toLowerCase()} isn't a group decision, it's a theme night.`;
  }
  if (profile.distinct >= 4 && memberCount > 1) {
    const [a, b, c] = profile.names;
    return `${a.toLowerCase()}, ${b.toLowerCase()} and ${c.toLowerCase()} in one basket — you people have nothing in common.`;
  }
  return null;
}

/**
 * Decide the group's tape and explain the decision.
 * `members` is the live roster; votes from people who've left are ignored.
 */
export function decideForGroup({ basket = [], votes = {}, members = [] }) {
  if (!basket.length) return null;

  const present = new Set(members.map(m => m.id));
  const liveVotes = Object.entries(votes).filter(([memberId]) => present.has(memberId));

  const tally = {};
  liveVotes.forEach(([, movieId]) => { tally[movieId] = (tally[movieId] || 0) + 1; });

  const memberCount = Math.max(1, present.size);
  const voteCount = liveVotes.length;
  const profile = genreProfile(basket);
  const byId = (id) => basket.find(m => String(m.id) === String(id));

  let winner;
  let outcome;
  let topVotes = 0;
  let tiedCount = 0;

  if (!voteCount) {
    // No signal from the room, so play to whatever the basket is mostly made of.
    const pool = profile.top
      ? basket.filter(m => (m.genre_names || []).includes(profile.top.genre))
      : basket;
    winner = [...(pool.length ? pool : basket)].sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0))[0];
    outcome = 'no-votes';
  } else {
    const ranked = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    topVotes = ranked[0][1];
    const tied = ranked.filter(([, v]) => v === topVotes).map(([id]) => byId(id)).filter(Boolean);

    if (tied.length > 1) {
      tiedCount = tied.length;
      winner = [...tied].sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0))[0];
      outcome = 'tie';
    } else {
      winner = byId(ranked[0][0]);
      outcome = topVotes === memberCount ? 'unanimous'
        : topVotes / memberCount > 0.5 ? 'majority'
        : 'plurality';
    }
  }

  if (!winner) return null;

  const remark = [
    outcomeLine({ outcome, winner, topVotes, memberCount, tiedCount, profile, basket }),
    comparisonLine({ winner, basket, tally }),
    tasteLine({ profile, basket, memberCount }),
  ].filter(Boolean).slice(0, 3).join(' ');

  // Who actually backed the winner — the panel credits them by name.
  const backers = liveVotes
    .filter(([, movieId]) => String(movieId) === String(winner.id))
    .map(([memberId]) => members.find(m => m.id === memberId)?.name)
    .filter(Boolean);

  return {
    movie: winner,
    tally,
    voteCount,
    memberCount,
    outcome,
    backers,
    remark,
    decidedAt: Date.now(),
  };
}
