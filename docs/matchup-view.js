import { $, el } from './dom.js';
import { MINUS } from './format.mjs';
import { projectMatchup } from './matchup.mjs';

export function initMatchup(rows, fit, openTab) {
  const byName = new Map(rows.map((r) => [r.team, r]));
  const names = [...byName.keys()].sort((a, b) => a.localeCompare(b));
  for (const id of ['ta', 'tb']) {
    $(id).append(...names.map((name) => el('option', { value: name, text: name })));
  }
  $('ta').value = rows[0].team;
  $('tb').value = rows[1].team;

  function update() {
    const teamA = byName.get($('ta').value);
    const teamB = byName.get($('tb').value);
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

  $('ta').addEventListener('change', update);
  $('tb').addEventListener('change', update);
  $('site').addEventListener('change', update);
  update();
  return (a, b) => {
    $('ta').value = a.team;
    $('tb').value = b.team;
    document.querySelector('input[name="site"][value="n"]').checked = true;
    update();
    openTab('matchup', true);
  };
}
