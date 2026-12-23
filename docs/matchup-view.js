import { comparisonRows } from './comparison.mjs';
import { $, el } from './dom.js';
import { MINUS } from './format.mjs';
import { projectMatchup } from './matchup.mjs';

function teamHeading(team) {
  return el('th', { attrs: { scope: 'col' } }, [
    team.team,
    el('span', { className: 'comparison-detail', text: team.record }),
  ]);
}

function metricCell({ value, rank, percentile }) {
  const cell = el('td', {}, [el('strong', { text: value })]);
  if (percentile == null) return cell;

  const fill = el('span');
  fill.style.width = percentile + '%';
  cell.append(
    el('span', { className: 'comparison-detail', text: `#${rank} \u00b7 ${percentile}%` }),
    el('span', { className: 'comparison-track', attrs: { 'aria-hidden': 'true' } }, [fill]),
  );
  return cell;
}

function renderComparison(table, teamA, teamB, teamCount) {
  const headings = el('tr', {}, [
    el('th', { text: 'Metric', attrs: { scope: 'col' } }),
    teamHeading(teamA),
    teamHeading(teamB),
  ]);
  const rows = comparisonRows(teamA, teamB, teamCount).map(({ label, abbreviation, left, right }) =>
    el('tr', {}, [
      el('th', { attrs: { scope: 'row' } }, [
        label,
        el('span', { className: 'comparison-detail', text: abbreviation }),
      ]),
      metricCell(left),
      metricCell(right),
    ]),
  );
  table.replaceChildren(
    el('caption', { text: 'Team comparison' }),
    el('thead', {}, [headings]),
    el('tbody', {}, rows),
  );
}

export function initMatchup(rows, fit, openTab) {
  const comparison = el('table', {
    className: 'matchup-comparison',
    attrs: { 'aria-describedby': 'comparison-scale' },
  });
  $('pred').after(
    comparison,
    el('p', {
      id: 'comparison-scale',
      className: 'note',
      text: 'Bars show the percentage of other D1 teams ranked below each team. Longer is better. Lower AdjD means stronger defense.',
    }),
  );
  const byName = new Map(rows.map((r) => [r.team, r]));
  const names = [...byName.keys()].sort((a, b) => a.localeCompare(b));
  for (const id of ['ta', 'tb']) {
    $(id).append(...names.map((name) => el('option', { value: name, text: name })));
  }
  $('ta').value = rows[0].team;
  $('tb').value = rows[1].team;

  function update({ teamsChanged = false } = {}) {
    const teamA = byName.get($('ta').value);
    const teamB = byName.get($('tb').value);
    if (teamsChanged) renderComparison(comparison, teamA, teamB, rows.length);
    const site = document.querySelector('input[name="site"]:checked').value;
    $('site-a').textContent = `${teamA.team} home`;
    $('site-b').textContent = `${teamB.team} home`;
    const { pa, pb, margin, pct, even } = projectMatchup(teamA, teamB, fit, site);
    const favorite = margin >= 0 ? teamA : teamB;
    const spread = Math.abs(margin).toFixed(1);
    const scoreBox = (team, points, isFavorite) =>
      el('div', { className: 'team' + (isFavorite && !even ? ' fav' : '') }, [
        el('div', { className: 'nm', text: team.team, title: team.team }),
        el('div', { className: 'pts', text: points.toFixed(1) }),
      ]);
    const summary = el('dl', {}, [
      el('dt', { text: 'Favorite' }),
      el('dd', {
        text: even
          ? 'Pick\u2019em'
          : `${favorite.team} by ${spread} (${favorite.team} ${MINUS}${spread})`,
      }),
      el('dt', { text: 'Total' }),
      el('dd', { text: (pa + pb).toFixed(1) }),
      el('dt', { text: 'Win chance' }),
      el('dd', { text: even ? '50.0% each' : `${favorite.team} ${pct.toFixed(1)}%` }),
    ]);
    $('pred').replaceChildren(
      el('div', { className: 'scores' }, [
        scoreBox(teamA, pa, favorite === teamA),
        scoreBox(teamB, pb, favorite === teamB),
      ]),
      summary,
    );
  }

  function updateTeams() {
    update({ teamsChanged: true });
  }

  $('ta').addEventListener('change', updateTeams);
  $('tb').addEventListener('change', updateTeams);
  $('site').addEventListener('change', () => update());
  updateTeams();
  return (a, b) => {
    $('ta').value = a.team;
    $('tb').value = b.team;
    document.querySelector('input[name="site"][value="n"]').checked = true;
    updateTeams();
    openTab('matchup', true);
  };
}
