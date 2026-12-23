export function teamHistory(history, team, through) {
  // The live row always wins when a refresh and a snapshot share a date.
  const points = [];
  for (const date of Object.keys(history).sort()) {
    const row = history[date]?.[team.team];
    if (date < through && row) points.push({ date, ...row });
  }
  points.push({ date: through, adjem: team.adjem, adjo: team.adjo, adjd: team.adjd, rk: team.rk });
  return points;
}

export function projectedSeeds(bracket) {
  const seeds = new Map();
  if (!bracket) return seeds;
  // Include both Opening Round entrants, even if one is projected to lose.
  const firstRound = bracket.regions.flatMap((region) => region.rounds[0]);
  for (const game of [...bracket.opening, ...firstRound]) {
    for (const team of game.teams) seeds.set(team.team, team);
  }
  return seeds;
}
