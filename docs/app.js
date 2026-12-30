// CBB Vegas Ratings dashboard.
// All data is rendered with textContent, never innerHTML.
import { $, el } from './dom.js';
import { coverageLabel, providerLabel, refreshLabel } from './freshness.mjs';
import { initMatchup } from './matchup-view.js?v=5';
import { initRankings } from './rankings-view.js?v=5';
import { initConferences } from './conferences.js?v=4';
import {
  formatDate,
  formatDay,
  formatInteger,
  formatLine,
  formatNumber,
  formatSignedNumber,
} from './format.mjs';
import { hideTip } from './tooltip.js';
import { initBracket } from './bracket-view.js?v=4';
import { initProfiles } from './profile.js';
import { initTabs } from './tabs.js';
import { initMovement } from './movement.js';

function renderHeader(fit, rows) {
  const [leader, runnerUp] = rows;
  $('summary').textContent =
    `${leader.team} is No. 1 at ${formatSignedNumber(leader.adjem, 2)}, ${(leader.adjem - runnerUp.adjem).toFixed(2)} points ahead of ${runnerUp.team}. ` +
    `${fit.swing_flagged} teams are flagged as inconsistent against the spread.`;
  $('through').textContent = `Through ${formatDate(fit.through)}. ${fit.teams} D1 teams.`;
  $('through').append(el('br'), refreshLabel(fit.refresh));
  const providers = $('line-providers');
  if (providers) providers.textContent = providerLabel(fit);
  const kpis = [
    [
      'Games with lines',
      formatInteger(fit.games_lined),
      `of ${formatInteger(fit.games_all)} · ${coverageLabel(fit)}`,
    ],
    ['Home-court edge', `${formatSignedNumber(fit.hca, 2)} pts`, 'fit from the lines alone'],
    ['Average team score', formatNumber(fit.mu, 1), 'points per team per game'],
    [
      'Spread fit RMSE',
      `${formatNumber(fit.rmse_spread, 2)} pts`,
      `totals: ${formatNumber(fit.rmse_total, 2)} pts`,
    ],
  ];
  $('kpis').replaceChildren(
    ...kpis.map(([label, value, detail]) =>
      el('div', { className: 'kpi' }, [
        el('div', { className: 'label', text: label }),
        el('div', { className: 'value', text: value }),
        el('div', { className: 'sub', text: detail }),
      ]),
    ),
  );
}

function renderSlate(rows, fit, openings = []) {
  $('h-slate').textContent = `Slate for ${formatDay(fit.through)}`;
  if (!rows.length) {
    $('slate-wrap').hidden = true;
    $('slate-note').textContent = 'No lined games on this date yet.';
    return;
  }
  $('slate-note').textContent =
    `${rows.length} lined D1 games, sorted by the better team's AdjEM. Market prices are from the dashboard refresh. ` +
    (openings.length ? 'Opening prices appear below them when available. ' : '') +
    'A negative Ratings - line means the ratings favor the home team more than the market does.';
  $('slate-body').replaceChildren(
    ...rows.map((game) => {
      const opening = openings.find(row => row.home === game.home && row.away === game.away);
      const spread = el('td', { text: formatLine(game.home, game.away, game.line) });
      const total = el('td', { className: 'num', text: formatNumber(game.total, 1) });
      if (opening?.open_spread != null) {
        spread.append(el('div', { className: 'opener', text: `Open ${formatLine(game.home, game.away, opening.open_spread)}` }));
      }
      if (opening?.open_total != null) {
        total.append(el('div', { className: 'opener', text: `Open ${formatNumber(opening.open_total, 1)}` }));
      }
      const [homePoints, awayPoints] = String(game.proj).split('-');
      const gap = el('td', { className: 'num', text: formatSignedNumber(game.gap, 1) });
      return el('tr', {}, [
        el('td', { text: game.game }),
        spread,
        el('td', { text: formatLine(game.home, game.away, game.rating_line) }),
        gap,
        total,
        el('td', { className: 'num', text: formatNumber(game.rating_total, 1) }),
        el('td', { text: `${game.home} ${homePoints}, ${game.away} ${awayPoints}` }),
        el('td', { className: 'num', text: `${formatNumber(game.home_win_pct, 1)}%` }),
      ]);
    }),
  );
}

const openTab = initTabs(hideTip);

async function loadRows(name) {
  const response = await fetch('data/' + name + '.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(name + '.json: HTTP ' + response.status);
  const { rows } = await response.json();
  if (!Array.isArray(rows)) throw new Error(name + '.json: missing rows');
  return rows;
}

async function loadBaseline() {
  try {
    const response = await fetch('data/baseline.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.warn('Momentum unavailable', error);
    return null;
  }
}

async function main() {
  try {
    const [rows, [fit], slate, baseline] = await Promise.all([
      loadRows('ratings'),
      loadRows('fit'),
      loadRows('slate'),
      loadBaseline(),
    ]);
    renderHeader(fit, rows);
    const compareTeams = initMatchup(rows, fit, openTab);
    const bracket = initBracket(rows, fit, compareTeams);
    const openProfile = initProfiles(rows, fit.through, bracket);
    const showConferenceTeams = initRankings(
      rows,
      openTab,
      baseline?.date < fit.through ? baseline : null,
      openProfile,
      fit.through,
    );
    renderSlate(slate, fit);
    initConferences(rows, showConferenceTeams);
    if ($('panel-movement')) {
      loadRows('lines').then(lines => {
        const season = lines.filter(game => game.date <= fit.through);
        renderSlate(slate, fit, season.filter(game => game.date === fit.through));
        initMovement(season);
      }).catch(error => {
        $('movement-count').textContent = 'Line history is unavailable for this refresh.';
        console.warn('Line history unavailable', error);
      });
    }
  } catch (err) {
    $('through').textContent = 'Ratings unavailable';
    $('load-error').hidden = false;
    $('load-error').textContent = `Could not load the ratings data (${err.message}).`;
    console.error(err);
  }
}
main();
