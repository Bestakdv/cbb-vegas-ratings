// Keep the feed order for tied ATS margins, independent of table sorting.
export function withAtsRanks(rows) {
  const ordered = [...rows].sort((a, b) => b.ats - a.ats);
  const ranks = new Map(ordered.map((row, index) => [row.team, index + 1]));
  return rows.map((row) => ({ ...row, ats_rk: ranks.get(row.team) }));
}

function recordScore(record) {
  const [wins, losses] = record.split('-').map(Number);
  const games = wins + losses;
  // The small wins bonus favors longer records at equal win percentages.
  return games ? wins / games + wins / 10000 : 0;
}

// Use the published rank and flag because rounded values can tie at the cutoff.
export function consistencyFor(row) {
  if (row.swing_rk == null) return null;
  return row.hitmiss === 1 ? 'inconsistent' : 'consistent';
}

export const MOMENTUM_THRESHOLD = 0.5;

export function ratingChange(row, baseline) {
  const previous = baseline?.ratings?.[row.team];
  // Ratings are published to hundredths. Compare at that precision near the cutoff.
  return Number.isFinite(previous) ? Math.round((row.adjem - previous) * 100) / 100 : null;
}

function momentumFor(change) {
  if (!Number.isFinite(change)) return null;
  if (change >= MOMENTUM_THRESHOLD) return 'rising';
  if (change <= -MOMENTUM_THRESHOLD) return 'falling';
  return 'stable';
}

export function biggestMovers(rows) {
  const byMagnitude = (first, second) =>
    Math.abs(second.change) - Math.abs(first.change) || first.rk - second.rk;
  const leaders = (direction) =>
    rows
      .filter((row) => momentumFor(row.change) === direction)
      .sort(byMagnitude)
      .slice(0, 5);

  return { risers: leaders('rising'), fallers: leaders('falling') };
}

function marketPerformance(row) {
  if (!row.lined || row.ats == null) return null;
  if (row.ats > 0) return 'over';
  if (row.ats < 0) return 'under';
  return 'even';
}

export function selectTeams(rows, filters) {
  const { key, direction, search, conference, consistency, strength, momentum, market } = filters;
  // Keep rank cutoffs national even when other filters narrow the list.
  const inStrengthGroup =
    strength === 'bottom100'
      ? (row) => row.rk > rows.length - 100
      : (row) => !strength || row.rk <= Number(strength);
  const query = search.trim().toLowerCase();
  const filtered = rows.filter(
    (row) =>
      inStrengthGroup(row) &&
      (!conference || row.conf === conference) &&
      (!momentum || momentumFor(row.change) === momentum) &&
      (!market || marketPerformance(row) === market) &&
      (!consistency || consistencyFor(row) === consistency) &&
      (!query || row.team.toLowerCase().includes(query) || row.abbr?.toLowerCase().includes(query)),
  );

  const value = key === 'record' ? (row) => recordScore(row.record) : (row) => row[key];
  return filtered.sort((a, b) => {
    const left = value(a);
    const right = value(b);
    // Missing values always follow numbers in both directions.
    if (left == null && right == null) return a.rk - b.rk;
    if (left == null) return 1;
    if (right == null) return -1;
    const difference = typeof left === 'string' ? left.localeCompare(right) : left - right;
    return difference * direction || a.rk - b.rk;
  });
}

export function rankConferences(rows) {
  const conferences = new Map();
  for (const team of rows) {
    const stats = conferences.get(team.conf) || { conf: team.conf, n: 0, sum: 0, best: team };
    stats.n++;
    stats.sum += team.adjem;
    if (team.adjem > stats.best.adjem) stats.best = team;
    conferences.set(team.conf, stats);
  }
  return [...conferences.values()]
    .map(({ conf, n, sum, best }) => ({ conf, n, avg: sum / n, best }))
    .sort((a, b) => b.avg - a.avg || a.conf.localeCompare(b.conf));
}
