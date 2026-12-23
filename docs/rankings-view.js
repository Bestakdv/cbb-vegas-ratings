import { $, el } from './dom.js';
import { formatDate, formatAbsoluteValue, formatNumber, formatSignedNumber } from './format.mjs';
import {
  MOMENTUM_THRESHOLD,
  biggestMovers,
  ratingChange,
  consistencyFor,
  selectTeams,
  withAtsRanks,
} from './rankings.mjs?v=4';
import { hideTip, toggleTip } from './tooltip.js';

const columns = [
  {
    key: 'rk',
    label: 'Rk',
    className: 'c-rank',
    initialDirection: 1,
    format: (row) => String(row.rk),
  },
  { key: 'team', label: 'Team', className: 'c-team', initialDirection: 1 },
  { key: 'conf', label: 'Conf', initialDirection: 1, format: (row) => row.conf },
  { key: 'record', label: 'W-L', initialDirection: -1, format: (row) => row.record },
  {
    key: 'adjem',
    label: 'AdjEM',
    initialDirection: -1,
    numeric: true,
    format: (row) => formatSignedNumber(row.adjem, 2),
    shade: true,
    title: 'Expected margin vs an average D1 team on a neutral floor',
  },
  {
    key: 'change',
    label: 'Change',
    initialDirection: -1,
    numeric: true,
    format: (row) => formatSignedNumber(row.change, 2),
    title: 'Change in AdjEM since the comparison snapshot',
  },
  {
    key: 'adjo',
    label: 'AdjO',
    initialDirection: -1,
    numeric: true,
    rank: 'adjo_rk',
    format: (row) => formatNumber(row.adjo, 1),
    title: 'Expected points scored vs an average D1 team',
  },
  {
    key: 'adjd',
    label: 'AdjD',
    initialDirection: 1,
    numeric: true,
    rank: 'adjd_rk',
    format: (row) => formatNumber(row.adjd, 1),
    title: 'Expected points allowed vs an average D1 team (lower is better)',
  },
  {
    key: 'adjtot',
    label: 'AdjTot',
    initialDirection: -1,
    numeric: true,
    rank: 'adjtot_rk',
    format: (row) => formatNumber(row.adjtot, 1),
    title: 'Expected game total vs an average team',
  },
  {
    key: 'sos',
    label: 'SOS',
    initialDirection: -1,
    numeric: true,
    rank: 'sos_rk',
    format: (row) => formatSignedNumber(row.sos, 2),
    title: 'Mean AdjEM of D1 opponents',
  },
  {
    key: 'ncsos',
    label: 'NCSOS',
    initialDirection: -1,
    numeric: true,
    rank: 'ncsos_rk',
    format: (row) => formatSignedNumber(row.ncsos, 2),
    title: 'Mean AdjEM of non-conference D1 opponents',
  },
  {
    key: 'luck',
    label: 'Luck',
    initialDirection: -1,
    numeric: true,
    rank: 'luck_rk',
    format: (row) => formatSignedNumber(row.luck, 3),
    title: '(Wins - line-implied wins) per game',
  },
  {
    key: 'ats',
    label: 'ATS +/-',
    initialDirection: -1,
    numeric: true,
    rank: 'ats_rk',
    format: (row) => formatSignedNumber(row.ats, 1),
    title: 'Average margin vs the spread',
  },
  {
    key: 'swing',
    label: 'Inconsistent',
    initialDirection: -1,
    numeric: true,
    rank: 'swing_rk',
    format: (row) => formatNumber(row.swing, 1),
    title:
      'Standard deviation of margin against the spread in points. Higher values mean less consistency.',
  },
  {
    key: 'lined',
    label: 'Lines',
    initialDirection: -1,
    numeric: true,
    format: (row) => String(row.lined),
    title: 'Completed games with a spread and total',
  },
];

function renderHeader(onSort) {
  const cells = [];
  for (const column of columns) {
    const th = el('th', {
      className: [column.className, column.numeric ? 'num' : '', 'sortable']
        .filter(Boolean)
        .join(' '),
      text: column.label,
      title: column.title,
      tabIndex: 0,
      attrs: { scope: 'col' },
    });
    th.dataset.key = column.key;
    const handleSort = () => onSort(column);
    th.addEventListener('click', handleSort);
    th.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handleSort();
      }
    });
    cells.push(th);
    if (column.rank) cells.push(el('th', { className: 'rk', attrs: { 'aria-hidden': 'true' } }));
  }
  $('rank-head').replaceChildren(...cells);
}

function inconsistencyDetails(row) {
  return [
    row.team,
    `🎢 Inconsistent (#${row.swing_rk})`,
    `Standard deviation against the spread: ${formatAbsoluteValue(row.swing, 1)} points.`,
    `Best: ${formatSignedNumber(row.best, 1)} ${row.best_vs}. Worst: ${formatSignedNumber(row.worst, 1)} ${row.worst_vs}.`,
  ];
}

function rowFor(row, maxMargin, openProfile) {
  const cells = [];
  for (const column of columns) {
    let td;
    if (column.key === 'team') {
      const name = el(openProfile ? 'button' : 'span', {
        className: 'team-name',
        text: row.team,
        title: row.team,
      });
      if (openProfile) {
        name.type = 'button';
        name.setAttribute('aria-haspopup', 'dialog');
        name.addEventListener('click', () => openProfile(row));
      }
      const children = [name];
      if (consistencyFor(row) === 'inconsistent') {
        const button = el('button', {
          className: 'inconsistency-marker',
          type: 'button',
          text: '🎢',
          attrs: {
            'aria-label': `Inconsistent against the spread. Show details for ${row.team}`,
            'aria-expanded': 'false',
          },
        });
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          toggleTip(button, inconsistencyDetails(row));
        });
        children.push(button);
      }
      td = el('th', { className: column.className, attrs: { scope: 'row' } }, children);
    } else {
      td = el('td', {
        className: [column.className, column.numeric ? 'num' : ''].filter(Boolean).join(' '),
        text: column.format(row),
      });
    }
    if (column.shade) {
      td.classList.add('em');
      const opacity = Math.min(1, Math.abs(row.adjem) / maxMargin) * 0.42;
      td.style.backgroundColor = `rgba(var(${row.adjem >= 0 ? '--pos-rgb' : '--neg-rgb'}), ${opacity.toFixed(3)})`;
    }
    if (column.key === 'ats' && row.ats) td.classList.add(row.ats > 0 ? 'pos' : 'neg');
    cells.push(td);
    if (column.rank) {
      cells.push(
        el('td', {
          className: 'rk',
          text: row[column.rank] == null ? '' : String(row[column.rank]),
        }),
      );
    }
  }
  return el('tr', {}, cells);
}

function moverChange(row) {
  return el('strong', {
    className: row.change > 0 ? 'pos' : 'neg',
    text: formatSignedNumber(row.change, 2),
  });
}

function moverGroup(title, teams, openProfile) {
  const group = el('section', {}, [el('h3', { text: title })]);
  if (!teams.length) {
    group.append(el('p', { className: 'note', text: 'No teams reached the cutoff.' }));
    return group;
  }

  const headings = ['Rank', 'Team', 'AdjEM', 'Change'];
  const header = el(
    'tr',
    {},
    headings.map((text) => el('th', { text, attrs: { scope: 'col' } })),
  );
  const body = el('tbody');
  for (const team of teams) {
    const button = el('button', {
      type: 'button',
      text: team.team,
      attrs: { 'aria-haspopup': 'dialog' },
    });
    button.addEventListener('click', () => openProfile(team));
    body.append(
      el('tr', {}, [
        el('td', { text: '#' + team.rk }),
        el('th', { attrs: { scope: 'row' } }, [button]),
        el('td', { text: formatSignedNumber(team.adjem, 2) }),
        el('td', {}, [moverChange(team)]),
      ]),
    );
  }
  group.append(el('table', { attrs: { 'aria-label': title } }, [el('thead', {}, [header]), body]));
  return group;
}

function renderMovers(host, ratings, since, through, openProfile) {
  const { risers, fallers } = biggestMovers(ratings);
  const preview = [risers[0], fallers[0]]
    .filter(Boolean)
    .map((team) => el('span', {}, [team.team + ' ', moverChange(team)]));
  host.replaceChildren(
    el('summary', {}, [
      el('strong', { text: 'Biggest movers' }),
      el('span', { className: 'movers-date', text: 'Since ' + formatDate(since) }),
      el('span', { className: 'movers-preview' }, preview),
    ]),
    el('p', {
      className: 'note',
      text: `National AdjEM changes of at least ${MOMENTUM_THRESHOLD} points through ${formatDate(through)}. Team filters do not apply.`,
    }),
    el('div', { className: 'movers-groups' }, [
      moverGroup('Risers', risers, openProfile),
      moverGroup('Fallers', fallers, openProfile),
    ]),
  );
  host.hidden = false;
}

export function initRankings(rows, openTab, baseline, openProfile, through) {
  // A cached page may still have the previous checkbox instead of the dropdown.
  const consistency = $('consistency');
  const legacyCheckbox = $('onlyswing');
  const strength = $('strength');
  const momentum = $('momentum');
  const market = $('market');
  const ratings = withAtsRanks(rows).map((row) => ({
    ...row,
    change: ratingChange(row, baseline),
  }));
  const hasMomentum = ratings.some((row) => Number.isFinite(row.change));
  // Keep the national lists independent of table sorting and filtering.
  const movers = $('movers');
  if (movers && hasMomentum) renderMovers(movers, ratings, baseline.date, through, openProfile);
  if (momentum) {
    momentum.disabled = !hasMomentum;
    if (!hasMomentum) momentum.value = '';
  }
  const note = $('momentum-note');
  if (note) {
    note.textContent = hasMomentum
      ? `AdjEM since ${formatDate(baseline.date)} · Rising or falling by ${MOMENTUM_THRESHOLD}+ points`
      : 'No prior weekly snapshot for comparison.';
  }
  const maxMargin = Math.max(...rows.map((row) => Math.abs(row.adjem))) || 1;
  const state = { key: 'rk', direction: 1 };

  function renderRows() {
    const list = selectTeams(ratings, {
      ...state,
      search: $('q').value,
      conference: $('conf').value,
      strength: strength?.value,
      momentum: momentum?.value,
      market: market?.value,
      consistency: consistency?.value ?? (legacyCheckbox?.checked ? 'inconsistent' : ''),
    });
    for (const th of $('rank-head').children) {
      if (!th.dataset.key) continue;
      if (th.dataset.key === state.key) {
        th.setAttribute('aria-sort', state.direction > 0 ? 'ascending' : 'descending');
      } else {
        th.removeAttribute('aria-sort');
      }
    }
    hideTip();
    $('rank-body').replaceChildren(...list.map((row) => rowFor(row, maxMargin, openProfile)));
    $('count').textContent =
      list.length === ratings.length
        ? `${list.length} teams`
        : `${list.length} of ${ratings.length} teams`;
  }

  const confs = [...new Set(rows.map((row) => row.conf))].sort();
  $('conf').append(...confs.map((c) => el('option', { value: c, text: c })));
  $('q').addEventListener('input', renderRows);
  const filters = [$('conf'), consistency, strength, momentum, market].filter(Boolean);
  for (const filter of filters) filter.addEventListener('change', renderRows);
  legacyCheckbox?.addEventListener('change', renderRows);

  function resetFilters(conference = '') {
    $('q').value = '';
    for (const filter of filters) filter.value = '';
    if (legacyCheckbox) legacyCheckbox.checked = false;
    $('conf').value = conference;
    renderRows();
  }
  $('clear-filters')?.addEventListener('click', () => resetFilters());

  renderHeader((column) => {
    state.direction = state.key === column.key ? -state.direction : column.initialDirection;
    state.key = column.key;
    renderRows();
  });
  renderRows();
  return function showConferenceTeams(conf) {
    resetFilters(conf);
    openTab('teams');
    $('rank-wrap').scrollTo(0, 0);
    $('conf').focus({ preventScroll: true });
  };
}
