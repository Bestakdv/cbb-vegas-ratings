import { formatNumber, formatSignedNumber } from './format.mjs';

const signedPoints = (value) => formatSignedNumber(value, 2);
const points = (value) => formatNumber(value, 1);

const metrics = [
  { label: 'Overall', key: 'adjem', rankKey: 'rk', abbreviation: 'AdjEM', format: signedPoints },
  { label: 'Offense', key: 'adjo', rankKey: 'adjo_rk', abbreviation: 'AdjO', format: points },
  { label: 'Defense', key: 'adjd', rankKey: 'adjd_rk', abbreviation: 'AdjD', format: points },
  { label: 'Schedule', key: 'sos', rankKey: 'sos_rk', abbreviation: 'SOS', format: signedPoints },
];

export function rankPercentile(rank, teamCount) {
  if (!Number.isInteger(rank) || rank < 1 || rank > teamCount || teamCount < 2) return null;
  return Math.round((100 * (teamCount - rank)) / (teamCount - 1));
}

function teamMetric(team, metric, teamCount) {
  const value = team[metric.key];
  if (!Number.isFinite(value)) return { value: '-', rank: null, percentile: null };

  // The published ranks already account for defensive direction and rounded ties.
  const rank = team[metric.rankKey];
  const percentile = rankPercentile(rank, teamCount);
  return {
    value: metric.format(value),
    rank: percentile == null ? null : rank,
    percentile,
  };
}

export function comparisonRows(teamA, teamB, teamCount) {
  return metrics.map((metric) => ({
    label: metric.label,
    abbreviation: metric.abbreviation,
    left: teamMetric(teamA, metric, teamCount),
    right: teamMetric(teamB, metric, teamCount),
  }));
}
