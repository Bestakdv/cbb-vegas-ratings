import { $, el } from './dom.js';
import { formatDate, formatInteger, formatNumber, formatSignedNumber } from './format.mjs';

function movementRow(game) {
  const number = value => el('td', { className: 'num', text: formatNumber(value, 1) });
  const change = value => el('td', { className: 'num em', text: formatSignedNumber(value, 1) });
  return el('tr', {}, [
    el('td', { text: `${game.away} ${game.neutral ? 'vs' : 'at'} ${game.home}` }),
    el('td', { text: formatDate(game.date) }),
    number(game.open_spread), number(game.close_spread), change(game.spread_change),
    number(game.open_total), number(game.close_total), change(game.total_change),
    el('td', { text: game.provider || 'Unspecified' }),
  ]);
}

export function initMovement(lines) {
  const games = lines.filter(game => game.spread_change != null || game.total_change != null)
    .sort((a, b) => b.date.localeCompare(a.date));
  const team = $('movement-team');
  const date = $('movement-date');
  const sort = $('movement-sort');
  const more = $('movement-more');
  const body = $('movement-body');
  const wrap = $('movement-wrap');
  for (const day of new Set(games.map(game => game.date))) {
    date.append(el('option', { value: day, text: formatDate(day) }));
  }

  let matches;
  function showMore() {
    const start = body.childElementCount;
    body.append(...matches.slice(start, start + 100).map(movementRow));
    more.hidden = body.childElementCount === matches.length;
    $('movement-count').textContent = matches.length
      ? `Showing ${formatInteger(body.childElementCount)} of ${formatInteger(matches.length)} completed games`
      : 'No completed games match these filters.';
  }

  function filter() {
    const query = team.value.trim().toLowerCase();
    matches = games.filter(game => (!date.value || game.date === date.value)
      && (game.home.toLowerCase().includes(query) || game.away.toLowerCase().includes(query)));
    if (sort.value !== 'date') {
      const magnitude = game => game[sort.value] == null ? -1 : Math.abs(game[sort.value]);
      matches.sort((a, b) => magnitude(b) - magnitude(a));
    }
    body.replaceChildren();
    wrap.hidden = !matches.length;
    wrap.scrollTop = 0;
    showMore();
  }

  team.addEventListener('input', filter);
  date.addEventListener('change', filter);
  sort.addEventListener('change', filter);
  more.addEventListener('click', showMore);
  filter();
}
