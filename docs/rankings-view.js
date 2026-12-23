import { $, el } from './dom.js';
import { fix, num, sgn } from './format.mjs';
import { selectTeams, withAtsRanks } from './rankings.mjs';
import { hideTip, toggleTip } from './tooltip.js';

const columns = [
  { key: 'rk', label: 'Rk', cls: 'c-rank', dir: 1, format: (r) => String(r.rk) },
  { key: 'team', label: 'Team', cls: 'c-team', dir: 1 },
  { key: 'conf', label: 'Conf', dir: 1, format: (r) => r.conf },
  { key: 'record', label: 'W-L', dir: -1, format: (r) => r.record },
  {
    key: 'adjem',
    label: 'AdjEM',
    dir: -1,
    num: true,
    format: (r) => sgn(r.adjem, 2),
    shade: true,
    title: 'Expected margin vs an average D1 team on a neutral floor',
  },
  {
    key: 'adjo',
    label: 'AdjO',
    dir: -1,
    num: true,
    rank: 'adjo_rk',
    format: (r) => num(r.adjo, 1),
    title: 'Expected points scored vs an average D1 team',
  },
  {
    key: 'adjd',
    label: 'AdjD',
    dir: 1,
    num: true,
    rank: 'adjd_rk',
    format: (r) => num(r.adjd, 1),
    title: 'Expected points allowed vs an average D1 team (lower is better)',
  },
  {
    key: 'adjtot',
    label: 'AdjTot',
    dir: -1,
    num: true,
    rank: 'adjtot_rk',
    format: (r) => num(r.adjtot, 1),
    title: 'Expected game total vs an average team',
  },
  {
    key: 'sos',
    label: 'SOS',
    dir: -1,
    num: true,
    rank: 'sos_rk',
    format: (r) => sgn(r.sos, 2),
    title: 'Mean AdjEM of D1 opponents',
  },
  {
    key: 'ncsos',
    label: 'NCSOS',
    dir: -1,
    num: true,
    rank: 'ncsos_rk',
    format: (r) => sgn(r.ncsos, 2),
    title: 'Mean AdjEM of non-conference D1 opponents',
  },
  {
    key: 'luck',
    label: 'Luck',
    dir: -1,
    num: true,
    rank: 'luck_rk',
    format: (r) => sgn(r.luck, 3),
    title: '(Wins - line-implied wins) per game',
  },
  {
    key: 'ats',
    label: 'ATS +/-',
    dir: -1,
    num: true,
    rank: 'ats_rk',
    format: (r) => sgn(r.ats, 1),
    title: 'Average margin vs the spread',
  },
  {
    key: 'swing',
    label: 'Swing',
    dir: -1,
    num: true,
    rank: 'swing_rk',
    format: (r) => num(r.swing, 1),
    title: 'SD of performance vs the line (ranked with 5+ lined finals)',
  },
  {
    key: 'lined',
    label: 'Lines',
    dir: -1,
    num: true,
    format: (r) => String(r.lined),
    title: 'Completed games with a spread and total',
  },
];
function buildHead(onSort) {
  const cells = [];
  for (const column of columns) {
    const th = el('th', {
      className: [column.cls, column.num ? 'num' : '', 'sortable'].filter(Boolean).join(' '),
      text: column.label,
      title: column.title,
      tabIndex: 0,
      attrs: { scope: 'col' },
    });
    th.dataset.key = column.key;
    const go = () => onSort(column);
    th.addEventListener('click', go);
    th.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        go();
      }
    });
    cells.push(th);
    if (column.rank) cells.push(el('th', { className: 'rk', attrs: { 'aria-hidden': 'true' } }));
  }
  $('rank-head').replaceChildren(...cells);
}

function swingLines(row) {
  return [
    row.team,
    `Swings \u00B1${fix(row.swing, 1)} pts vs the line (#${row.swing_rk}).`,
    `Best: ${sgn(row.best, 1)} ${row.best_vs}. Worst: ${sgn(row.worst, 1)} ${row.worst_vs}.`,
  ];
}

function rowFor(row, maxMargin) {
  const tds = [];
  for (const column of columns) {
    let td;
    if (column.key === 'team') {
      const children = [el('span', { className: 'team-name', text: row.team, title: row.team })];
      if (row.hitmiss === 1) {
        const button = el('button', {
          className: 'bolt',
          type: 'button',
          text: '\u26A1',
          attrs: { 'aria-label': `Swing details for ${row.team}`, 'aria-expanded': 'false' },
        });
        button.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleTip(button, swingLines(row));
        });
        children.push(button);
      }
      td = el('th', { className: column.cls, attrs: { scope: 'row' } }, children);
    } else {
      td = el('td', {
        className: [column.cls, column.num ? 'num' : ''].filter(Boolean).join(' '),
        text: column.format(row),
      });
    }
    if (column.shade) {
      td.classList.add('em');
      const a = Math.min(1, Math.abs(row.adjem) / maxMargin) * 0.42;
      td.style.backgroundColor = `rgba(var(${row.adjem >= 0 ? '--pos-rgb' : '--neg-rgb'}), ${a.toFixed(3)})`;
    }
    if (column.key === 'ats' && row.ats) td.classList.add(row.ats > 0 ? 'pos' : 'neg');
    tds.push(td);
    if (column.rank)
      tds.push(
        el('td', { className: 'rk', text: row[column.rank] == null ? '' : String(row[column.rank]) }),
      );
  }
  return el('tr', {}, tds);
}

export function initRankings(rows, openTab) {
  const ratings = withAtsRanks(rows);
  const maxMargin = Math.max(...rows.map((row) => Math.abs(row.adjem))) || 1;
  const state = { key: 'rk', direction: 1 };

  function renderRows() {
    const list = selectTeams(ratings, {
      ...state,
      search: $('q').value,
      conference: $('conf').value,
      onlySwing: $('onlyswing').checked,
    });
    for (const th of $('rank-head').children) {
      if (!th.dataset.key) continue;
      if (th.dataset.key === state.key)
        th.setAttribute('aria-sort', state.direction > 0 ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
    }
    hideTip();
    $('rank-body').replaceChildren(...list.map((row) => rowFor(row, maxMargin)));
    $('count').textContent =
      list.length === ratings.length
        ? `${list.length} teams`
        : `${list.length} of ${ratings.length} teams`;
  }

  const confs = [...new Set(rows.map((r) => r.conf))].sort();
  $('conf').append(...confs.map((c) => el('option', { value: c, text: c })));
  $('q').addEventListener('input', renderRows);
  $('conf').addEventListener('change', renderRows);
  $('onlyswing').addEventListener('change', renderRows);

  buildHead((column) => {
    state.direction = state.key === column.key ? -state.direction : column.dir;
    state.key = column.key;
    renderRows();
  });
  renderRows();
  return function showConferenceTeams(conf) {
    $('q').value = '';
    $('onlyswing').checked = false;
    $('conf').value = conf;
    renderRows();
    openTab('teams');
    $('rank-wrap').scrollTo(0, 0);
    $('conf').focus({ preventScroll: true });
  };
}
