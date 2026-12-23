import { el } from './dom.js';
import { formatDate, formatNumber, formatSignedNumber } from './format.mjs';
import { projectedSeeds, teamHistory } from './history.mjs';
import { mountHistory } from './history-chart.js';
import { hideTip } from './tooltip.js';

function stat(label, value, detail) {
  return el('div', { className: 'profile-stat' }, [
    el('dt', { text: label }),
    el('dd', { text: value }),
    detail && el('dd', { className: 'stat-detail', text: detail }),
  ]);
}

function profileSummary(team, rows, seeds, hasBracket) {
  const conferenceRank =
    rows.filter((row) => row.conf === team.conf && row.rk < team.rk).length + 1;
  const bid = seeds.get(team.team);
  const projection = bid
    ? 'Projected No. ' +
      bid.seed +
      ' seed · ' +
      bid.region +
      (bid.automatic ? ' · Automatic bid' : ' · At-large bid')
    : 'Outside the projected field';
  return el('section', {}, [
    el('p', {
      className: 'profile-meta',
      text: team.record + ' · #' + conferenceRank + ' in ' + team.conf,
    }),
    el('dl', { className: 'profile-stats' }, [
      stat('AdjEM', formatSignedNumber(team.adjem, 2), '#' + team.rk + ' nationally'),
      stat('Offense', formatNumber(team.adjo, 1), '#' + team.adjo_rk + ' AdjO'),
      stat('Defense', formatNumber(team.adjd, 1), '#' + team.adjd_rk + ' AdjD'),
      stat('Schedule', formatSignedNumber(team.sos, 2), '#' + team.sos_rk + ' SOS'),
    ]),
    hasBracket && el('p', { className: 'profile-seed', text: projection }),
  ]);
}

function marketResults(team) {
  const section = el('section', {}, [el('h3', { text: 'Against the spread' })]);
  if (!team.lined) {
    section.append(el('p', { text: 'No completed games with lines yet.' }));
    return section;
  }
  const consistency =
    team.swing_rk == null ? 'Unranked' : team.hitmiss ? 'Inconsistent' : 'Consistent';
  section.append(
    el('dl', { className: 'profile-stats' }, [
      stat(
        'Avg margin',
        formatSignedNumber(team.ats, 1),
        team.lined + (team.lined === 1 ? ' game' : ' games'),
      ),
      stat('Deviation', formatNumber(team.swing, 1), consistency),
      stat('Best', formatSignedNumber(team.best, 1), team.best_vs),
      stat('Worst', formatSignedNumber(team.worst, 1), team.worst_vs),
    ]),
  );
  return section;
}

async function loadHistory() {
  const response = await fetch('data/history.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('History request failed with HTTP ' + response.status);
  return response.json();
}

export function initProfiles(rows, through, bracket) {
  // Cached HTML from before profiles shipped may omit the stylesheet.
  if (!document.querySelector('link[href="profile.css"]')) {
    document.head.append(el('link', { rel: 'stylesheet', href: 'profile.css' }));
  }
  const seeds = projectedSeeds(bracket);
  const dialog = el('dialog', {
    className: 'team-profile',
    attrs: { 'aria-labelledby': 'profile-title' },
  });
  document.body.append(dialog);
  let historyRequest;
  let disconnectChart;
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    disconnectChart?.();
    disconnectChart = null;
  });

  return async function openProfile(team) {
    hideTip();
    disconnectChart?.();
    disconnectChart = null;
    const close = el('button', { type: 'button', text: 'Close', className: 'profile-close' });
    close.addEventListener('click', () => dialog.close());
    const history = el('div', { text: 'Loading ratings…' });
    dialog.replaceChildren(
      el('div', { className: 'profile-header' }, [
        el('div', {}, [
          el('div', { className: 'profile-date', text: 'Through ' + formatDate(through) }),
          el('h2', { id: 'profile-title', text: team.team }),
        ]),
        close,
      ]),
      profileSummary(team, rows, seeds, Boolean(bracket)),
      el('section', {}, [el('h3', { text: 'Vegas-implied rating history' }), history]),
      marketResults(team),
    );
    dialog.showModal();
    dialog.scrollTop = 0;

    // Load the archive only on demand. A slow response may outlive this profile.
    try {
      historyRequest ??= loadHistory();
      const archive = await historyRequest;
      if (!dialog.open || !history.isConnected) return;
      disconnectChart = mountHistory(history, teamHistory(archive, team, through));
    } catch (error) {
      historyRequest = null;
      history.textContent = 'History unavailable. Reopen this profile to retry.';
      console.warn('Unable to show rating history', error);
    }
  };
}
