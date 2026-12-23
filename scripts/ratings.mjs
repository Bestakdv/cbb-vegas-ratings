import { winProbability } from '../docs/probability.mjs';

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function teamStats({ games, teams }, model) {
  const stats = Object.create(null);
  for (const id of model.d1) {
    stats[id] = {
      opponents: [], nonConference: [], performances: [],
      wins: 0, losses: 0, linedWins: 0, expectedWins: 0,
      best: null, worst: null,
    };
  }

  function record(game, team, opponent, home) {
    const row = stats[team];
    if (!row) return;
    // Schedule strength includes unfinished games against D1 opponents.
    if (teams[opponent].conf) {
      const rating = model.efficiency(opponent);
      row.opponents.push(rating);
      if (teams[team].conf !== teams[opponent].conf) row.nonConference.push(rating);
    }
    if (!game.final) return;
    const margin = home ? game.margin : -game.margin;
    if (margin > 0) row.wins++;
    else row.losses++;
    if (game.spread == null) return;

    const line = home ? game.spread : -game.spread;
    const value = margin + line;
    const label = (home || game.neutral ? 'vs ' : 'at ') + teams[opponent].name;
    row.performances.push(value);
    row.expectedWins += winProbability(-line);
    if (margin > 0) row.linedWins++;
    if (!row.best || value > row.best.value) row.best = { value, label };
    if (!row.worst || value < row.worst.value) row.worst = { value, label };
  }

  for (const game of games) {
    record(game, game.home, game.away, true);
    record(game, game.away, game.home, false);
  }
  return stats;
}

function formatTeam(id, team, stats, model) {
  const { performances, best, worst } = stats;
  const count = performances.length;
  const ats = average(performances);
  const luck = count ? (stats.linedWins - stats.expectedWins) / count : 0;
  const swing = count > 1
    ? Math.sqrt(performances.reduce((sum, value) => sum + (value - ats) ** 2, 0) / (count - 1))
    : null;
  const { mu, offense, defense, efficiency } = model;
  return [
    team.name, team.abbr, team.conf, `${stats.wins}-${stats.losses}`,
    efficiency(id).toFixed(2),
    (mu + offense(id)).toFixed(1),
    (mu + defense(id)).toFixed(1),
    (2 * mu + offense(id) + defense(id)).toFixed(1),
    average(stats.opponents).toFixed(2), average(stats.nonConference).toFixed(2),
    ats.toFixed(1), luck.toFixed(3), count, swing?.toFixed(1),
    best?.value.toFixed(1), best?.label, worst?.value.toFixed(1), worst?.label,
  ].join('|');
}

// Field order and precision are part of the pipe-delimited contract with build.py.
export function formatOutputs(season, model) {
  const { games, teams, through } = season;
  const stats = teamStats(season, model);
  const fit = [
    model.mu.toFixed(2), model.hca.toFixed(2),
    model.rmseSpread.toFixed(2), model.rmseTotal.toFixed(2),
    model.gamesLined, games.length, model.d1.length, through,
  ];
  const ratings = model.d1.map(id => formatTeam(id, teams[id], stats[id], model));
  const slate = games
    .filter(game => game.date === through && game.spread != null && stats[game.home] && stats[game.away])
    .map(game => [
      teams[game.home].name, teams[game.away].name, Number(game.neutral), game.spread, game.total,
    ].join('|'));
  return { fit: fit.join('|'), ratings: ratings.join('\n'), slate: slate.join('\n') };
}
