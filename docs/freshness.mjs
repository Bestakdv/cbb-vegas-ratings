import { formatInteger } from './format.mjs';

const easternTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  timeZoneName: 'short',
});

export function refreshLabel(refresh) {
  const timestamp = refresh?.collected_at ?? refresh?.saved_at;
  if (
    typeof timestamp !== 'string' ||
    !timestamp.endsWith('Z') ||
    !Number.isFinite(Date.parse(timestamp))
  ) {
    return 'Refresh time unavailable';
  }
  const label = refresh.collected_at ? 'ESPN data collected' : 'Snapshot saved';
  return label + ' ' + easternTime.format(new Date(timestamp));
}

export function coverageLabel(fit) {
  if (!fit.games_all) return 'Coverage unavailable';
  return ((100 * fit.games_lined) / fit.games_all).toFixed(1) + '% coverage';
}

export function providerLabel(fit) {
  const counts = Object.entries(fit.refresh?.providers ?? {});
  if (
    !counts.length ||
    counts.some(([name, count]) => !name.trim() || !Number.isInteger(count) || count <= 0) ||
    counts.reduce((sum, [, count]) => sum + count, 0) !== fit.games_lined
  ) {
    return 'Sportsbook details unavailable for this refresh.';
  }
  const labels = counts
    .sort(([first, a], [second, b]) => b - a || first.localeCompare(second))
    .map(([name, count]) => name + ' (' + formatInteger(count) + ')');
  return 'Lined games by provider reported by ESPN: ' + labels.join(', ') + '.';
}
