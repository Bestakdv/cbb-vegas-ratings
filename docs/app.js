// CBB Vegas Ratings dashboard. Reads data/ratings.json, fit.json and slate.json.
// All data is rendered with textContent, never innerHTML.
'use strict';

const MINUS = '\u2212';
const $ = (id) => document.getElementById(id);

// el('td', {className: 'num', text: '1.0'}, [children])
function el(tag, props = {}, kids = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'text') n.textContent = v;
    else if (k === 'attrs') for (const [a, av] of Object.entries(v)) n.setAttribute(a, av);
    else n[k] = v;
  }
  for (const c of kids) if (c != null) n.append(c);
  return n;
}

const fix = (v, d) => (v == null || isNaN(v) ? '-' : Math.abs(v).toFixed(d));
const num = (v, d) => (v == null || isNaN(v) ? '-' : (v < 0 ? MINUS : '') + fix(v, d));
const sgn = (v, d) => {
  if (v == null || isNaN(v)) return '-';
  const s = Math.abs(v).toFixed(d);
  return (+s === 0 ? '' : v > 0 ? '+' : MINUS) + s;
};
const int = (v) => Number(v).toLocaleString('en-US');
const fmtDate = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const fmtDay = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

// standard normal CDF (same erf approximation as the pipeline)
function Phi(x) {
  const v = x / Math.SQRT2, t = 1 / (1 + 0.3275911 * Math.abs(v));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-v * v);
  return 0.5 * (1 + (v >= 0 ? y : -y));
}

/* ---------- shared tooltip ---------- */
const tip = $('tip');
let tipOwner = null;
function showTip(lines, x, y, owner) {
  tip.replaceChildren(...lines.map((l, i) => el(i === 0 ? 'strong' : 'div', { text: l })));
  tip.hidden = false;
  tipOwner = owner || null;
  const r = tip.getBoundingClientRect(), pad = 8;
  let left = x + 12, top = y + 12;
  if (left + r.width > innerWidth - pad) left = Math.max(pad, x - r.width - 12);
  if (top + r.height > innerHeight - pad) top = Math.max(pad, y - r.height - 12);
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
}
function hideTip() {
  tip.hidden = true;
  if (tipOwner && tipOwner.setAttribute) tipOwner.setAttribute('aria-expanded', 'false');
  tipOwner = null;
}
document.addEventListener('pointerdown', (e) => { if (tipOwner && !tipOwner.contains(e.target)) hideTip(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
addEventListener('scroll', () => { if (tipOwner) hideTip(); }, { passive: true, capture: true });

/* ---------- header + KPIs ---------- */
function renderHeader(fit, rows) {
  const [a, b] = rows;
  $('summary').textContent = `${a.team} is No. 1 at ${sgn(a.adjem, 2)}, ${(a.adjem - b.adjem).toFixed(2)} points ahead of ${b.team}. ` +
    `${fit.swing_flagged} teams are flagged as hit-or-miss.`;
  $('through').textContent = `Through ${fmtDate(fit.through)}. ${fit.teams} D1 teams.`;
  const kpis = [
    ['Games with lines', int(fit.games_lined), `of ${int(fit.games_all)} games since Oct 30`],
    ['Home-court edge', `${sgn(fit.hca, 2)} pts`, 'fit from the lines alone'],
    ['Average team score', num(fit.mu, 1), 'points per team per game'],
    ['Spread fit RMSE', `${num(fit.rmse_spread, 2)} pts`, `totals: ${num(fit.rmse_total, 2)} pts`],
  ];
  $('kpis').replaceChildren(...kpis.map(([l, v, s]) =>
    el('div', { className: 'kpi' }, [el('div', { className: 'label', text: l }), el('div', { className: 'value', text: v }), el('div', { className: 'sub', text: s })])));
}

/* ---------- rankings table ---------- */
const COLS = [
  { key: 'rk', label: 'Rk', cls: 'c-rank', dir: 1, f: (r) => String(r.rk) },
  { key: 'team', label: 'Team', cls: 'c-team', dir: 1 },
  { key: 'conf', label: 'Conf', dir: 1, f: (r) => r.conf },
  { key: 'record', label: 'W-L', dir: -1, sort: (r) => { const [w, l] = r.record.split('-').map(Number); return w + l ? w / (w + l) + w / 1e4 : 0; }, f: (r) => r.record },
  { key: 'adjem', label: 'AdjEM', dir: -1, num: true, f: (r) => sgn(r.adjem, 2), shade: true, title: 'Expected margin vs an average D1 team on a neutral floor' },
  { key: 'adjo', label: 'AdjO', dir: -1, num: true, rank: 'adjo_rk', f: (r) => num(r.adjo, 1), title: 'Expected points scored vs an average D1 team' },
  { key: 'adjd', label: 'AdjD', dir: 1, num: true, rank: 'adjd_rk', f: (r) => num(r.adjd, 1), title: 'Expected points allowed vs an average D1 team (lower is better)' },
  { key: 'adjtot', label: 'AdjTot', dir: -1, num: true, rank: 'adjtot_rk', f: (r) => num(r.adjtot, 1), title: 'Expected game total vs an average team' },
  { key: 'sos', label: 'SOS', dir: -1, num: true, rank: 'sos_rk', f: (r) => sgn(r.sos, 2), title: 'Mean AdjEM of D1 opponents' },
  { key: 'ncsos', label: 'NCSOS', dir: -1, num: true, rank: 'ncsos_rk', f: (r) => sgn(r.ncsos, 2), title: 'Mean AdjEM of non-conference D1 opponents' },
  { key: 'luck', label: 'Luck', dir: -1, num: true, rank: 'luck_rk', f: (r) => sgn(r.luck, 3), title: '(Wins - line-implied wins) per game' },
  { key: 'ats', label: 'ATS +/-', dir: -1, num: true, rank: 'ats_rk', f: (r) => sgn(r.ats, 1), title: 'Average margin vs the spread' },
  { key: 'swing', label: 'Swing', dir: -1, num: true, rank: 'swing_rk', f: (r) => num(r.swing, 1), title: 'SD of performance vs the line (ranked with 5+ lined finals)' },
  { key: 'lined', label: 'Lines', dir: -1, num: true, f: (r) => String(r.lined), title: 'Completed games with a spread and total' },
];
const state = { key: 'rk', dir: 1 };
let RATINGS = [], EM_MAX = 1;

function buildHead() {
  const cells = [];
  for (const c of COLS) {
    const th = el('th', { className: [c.cls, c.num ? 'num' : '', 'sortable'].filter(Boolean).join(' '), text: c.label, title: c.title, tabIndex: 0, attrs: { scope: 'col' } });
    th.dataset.key = c.key;
    const go = () => {
      if (state.key === c.key) state.dir = -state.dir; else { state.key = c.key; state.dir = c.dir; }
      renderRows();
    };
    th.addEventListener('click', go);
    th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    cells.push(th);
    if (c.rank) cells.push(el('th', { className: 'rk', attrs: { 'aria-hidden': 'true' } }));
  }
  $('rank-head').replaceChildren(...cells);
}

function swingLines(r) {
  return [r.team,
    `Swings \u00B1${fix(r.swing, 1)} pts vs the line (#${r.swing_rk}).`,
    `Best: ${sgn(r.best, 1)} ${r.best_vs}. Worst: ${sgn(r.worst, 1)} ${r.worst_vs}.`];
}

function rowFor(r) {
  const tds = [];
  for (const c of COLS) {
    let td;
    if (c.key === 'team') {
      const kids = [el('span', { className: 'team-name', text: r.team, title: r.team })];
      if (r.hitmiss === 1) {
        const b = el('button', { className: 'bolt', type: 'button', text: '\u26A1', attrs: { 'aria-label': `Swing details for ${r.team}`, 'aria-expanded': 'false' } });
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (tipOwner === b) { hideTip(); return; }
          hideTip();
          const rc = b.getBoundingClientRect();
          showTip(swingLines(r), rc.left, rc.bottom - 6, b);
          b.setAttribute('aria-expanded', 'true');
        });
        kids.push(b);
      }
      td = el('th', { className: c.cls, attrs: { scope: 'row' } }, kids);
    } else {
      td = el('td', { className: [c.cls, c.num ? 'num' : ''].filter(Boolean).join(' '), text: c.f(r) });
    }
    if (c.shade) {
      td.classList.add('em');
      const a = Math.min(1, Math.abs(r.adjem) / EM_MAX) * 0.42;
      td.style.backgroundColor = `rgba(var(${r.adjem >= 0 ? '--pos-rgb' : '--neg-rgb'}), ${a.toFixed(3)})`;
    }
    if (c.key === 'ats' && r.ats) td.classList.add(r.ats > 0 ? 'pos' : 'neg');
    tds.push(td);
    if (c.rank) tds.push(el('td', { className: 'rk', text: r[c.rank] == null ? '' : String(r[c.rank]) }));
  }
  return el('tr', {}, tds);
}

function renderRows() {
  const c = COLS.find((x) => x.key === state.key);
  const val = c.sort || ((r) => r[c.key]);
  const q = $('q').value.trim().toLowerCase();
  const conf = $('conf').value, swing = $('onlyswing').checked;
  const list = RATINGS.filter((r) =>
    (!q || r.team.toLowerCase().includes(q) || (r.abbr || '').toLowerCase().includes(q)) &&
    (!conf || r.conf === conf) && (!swing || r.hitmiss === 1));
  list.sort((a, b) => {
    const x = val(a), y = val(b);
    if (x == null && y == null) return a.rk - b.rk;
    if (x == null) return 1;
    if (y == null) return -1;
    const d = typeof x === 'string' ? x.localeCompare(y) : x - y;
    return d ? d * state.dir : a.rk - b.rk;
  });
  for (const th of $('rank-head').children) {
    if (!th.dataset.key) continue;
    if (th.dataset.key === state.key) th.setAttribute('aria-sort', state.dir > 0 ? 'ascending' : 'descending');
    else th.removeAttribute('aria-sort');
  }
  hideTip();
  $('rank-body').replaceChildren(...list.map(rowFor));
  $('count').textContent = list.length === RATINGS.length ? `${list.length} teams` : `${list.length} of ${RATINGS.length} teams`;
}

function initRankings(rows) {
  RATINGS = rows;
  EM_MAX = Math.max(...rows.map((r) => Math.abs(r.adjem)));
  // ATS has no rank in the data: rank it here (higher is better)
  [...rows].sort((a, b) => b.ats - a.ats).forEach((r, i) => (r.ats_rk = i + 1));
  const confs = [...new Set(rows.map((r) => r.conf))].sort();
  $('conf').append(...confs.map((c) => el('option', { value: c, text: c })));
  $('q').addEventListener('input', renderRows);
  $('conf').addEventListener('change', renderRows);
  $('onlyswing').addEventListener('change', renderRows);
  buildHead();
  renderRows();
}

/* ---------- matchup predictor ---------- */
function initMatchup(rows, fit) {
  const byName = new Map(rows.map((r) => [r.team, r]));
  const names = rows.map((r) => r.team).sort((a, b) => a.localeCompare(b));
  for (const id of ['ta', 'tb']) $(id).append(...names.map((n) => el('option', { value: n, text: n })));
  $('ta').value = rows[0].team;
  $('tb').value = rows[1].team;
  const update = () => {
    const A = byName.get($('ta').value), B = byName.get($('tb').value);
    const site = document.querySelector('input[name="site"]:checked').value;
    $('site-a').textContent = `${A.team} home`;
    $('site-b').textContent = `${B.team} home`;
    const edge = site === 'a' ? fit.hca / 2 : site === 'b' ? -fit.hca / 2 : 0;
    const pa = A.adjo + B.adjd - fit.mu + edge, pb = B.adjo + A.adjd - fit.mu - edge;
    const m = pa - pb, fav = m >= 0 ? A : B;
    const pct = 100 * Phi(Math.abs(m) / 11);
    const even = Math.abs(m) < 0.05;
    const box = (t, p, isFav) => el('div', { className: 'team' + (isFav && !even ? ' fav' : '') }, [
      el('div', { className: 'nm', text: t.team, title: t.team }), el('div', { className: 'pts', text: p.toFixed(1) })]);
    const dl = el('dl', {}, [
      el('dt', { text: 'Favorite' }), el('dd', { text: even ? 'Pick\u2019em' : `${fav.team} by ${Math.abs(m).toFixed(1)} (${fav.team} ${MINUS}${Math.abs(m).toFixed(1)})` }),
      el('dt', { text: 'Total' }), el('dd', { text: (pa + pb).toFixed(1) }),
      el('dt', { text: 'Win chance' }), el('dd', { text: even ? '50.0% each' : `${fav.team} ${pct.toFixed(1)}%` }),
    ]);
    $('pred').replaceChildren(el('div', { className: 'scores' }, [box(A, pa, fav === A), box(B, pb, fav === B)]), dl);
  };
  $('ta').addEventListener('change', update);
  $('tb').addEventListener('change', update);
  $('site').addEventListener('change', update);
  update();
}

/* ---------- conference rankings ---------- */
function rankConferences(rows) {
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

function barPath(x0, x1, y, h) {
  const r = Math.min(4, Math.abs(x1 - x0), h / 2);
  if (x1 >= x0) return `M${x0},${y}H${x1 - r}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${x1 - r},${y + h}H${x0}Z`;
  return `M${x0},${y}H${x1 + r}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${x1 + r},${y + h}H${x0}Z`;
}

function showConferenceTeams(conf) {
  $('q').value = '';
  $('onlyswing').checked = false;
  $('conf').value = conf;
  renderRows();
  $('rank-wrap').scrollTo(0, 0);
  $('conf').focus({ preventScroll: true });
  $('teams').scrollIntoView();
}

function renderConferenceTable(data) {
  const tbody = $('conf-table').tBodies[0];
  tbody.replaceChildren(...data.map((d, i) => {
    const button = el('button', { type: 'button', text: d.conf });
    button.addEventListener('click', () => showConferenceTeams(d.conf));
    return el('tr', {}, [
      el('td', { className: 'num', text: i + 1 }),
      el('th', { attrs: { scope: 'row' } }, [button]),
      el('td', { className: 'num em', text: sgn(d.avg, 2) }),
      el('td', { className: 'num', text: d.n }),
      el('td', { text: `${d.best.team} (${sgn(d.best.adjem, 2)})` }),
    ]);
  }));
}

function initConferenceChart(data) {
  const host = $('conf-chart');
  const toggle = $('conf-toggle');
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    host.hidden = !host.hidden;
    $('conf-wrap').hidden = !host.hidden;
    toggle.textContent = host.hidden ? 'Show chart' : 'Show table';
  });
  const lines = (d) => [d.conf, `Avg AdjEM ${sgn(d.avg, 2)} across ${d.n} teams`, `Best: ${d.best.team} ${sgn(d.best.adjem, 2)}`];
  let lastW = 0;
  const draw = () => {
    const W = Math.round(host.clientWidth);
    if (!W || W === lastW) return;
    lastW = W;
    const rowH = 20, barH = 12, M = { t: 22, r: 16, b: 6, l: 94 };
    const H = M.t + data.length * rowH + M.b;
    const lo = Math.min(0, d3.min(data, (d) => d.avg)), hi = Math.max(0, d3.max(data, (d) => d.avg));
    const x = d3.scaleLinear().domain([lo, hi]).nice().range([M.l, W - M.r]);
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
      .attr('aria-label', `Average AdjEM by conference. Highest: ${data[0].conf} ${sgn(data[0].avg, 2)}. Lowest: ${data[data.length - 1].conf} ${sgn(data[data.length - 1].avg, 2)}.`);
    const g = svg.append('g').attr('class', 'grid');
    for (const t of x.ticks(Math.max(3, Math.floor(W / 90)))) {
      g.append('line').attr('x1', x(t)).attr('x2', x(t)).attr('y1', M.t - 4).attr('y2', H - M.b);
      g.append('text').attr('x', x(t)).attr('y', M.t - 9).attr('text-anchor', 'middle').text(sgn(t, 0));
    }
    const rowsG = svg.append('g').selectAll('g').data(data).join('g').attr('class', 'row')
      .attr('transform', (d, i) => `translate(0,${M.t + i * rowH})`);
    rowsG.append('text').attr('x', 16).attr('y', rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((d, i) => i + 1);
    rowsG.append('text').attr('class', 'ylab').attr('x', M.l - 8).attr('y', rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((d) => d.conf);
    rowsG.append('path').attr('class', 'bar').attr('d', (d) => barPath(x(0), x(d.avg), (rowH - barH) / 2, barH));
    rowsG.append('rect').attr('class', 'hit').attr('x', 0).attr('y', 0).attr('width', W).attr('height', rowH)
      .on('pointerenter pointermove', function (e, d) { this.parentNode.classList.add('on'); showTip(lines(d), e.clientX, e.clientY); })
      .on('pointerleave', function () { this.parentNode.classList.remove('on'); hideTip(); });
    svg.append('line').attr('class', 'zero').attr('x1', x(0)).attr('x2', x(0)).attr('y1', M.t - 4).attr('y2', H - M.b);
    host.replaceChildren(svg.node());
  };
  // The first resize notification arrives when the chart becomes visible.
  new ResizeObserver(draw).observe(host);
}

/* ---------- slate ---------- */
function lineText(home, away, sp) {
  if (Math.abs(sp) < 0.05) return 'Pick';
  return sp < 0 ? `${home} ${MINUS}${fix(sp, 1)}` : `${away} ${MINUS}${fix(sp, 1)}`;
}

function renderSlate(rows, fit) {
  $('h-slate').textContent = `Slate for ${fmtDay(fit.through)}`;
  if (!rows.length) {
    $('slate-wrap').hidden = true;
    $('slate-note').textContent = 'No lined games on this date yet.';
    return;
  }
  $('slate-note').textContent = `${rows.length} lined D1 games, sorted by the better team's AdjEM. Lines are home spreads at refresh time; negative Ratings - line means the ratings like the home team more than the market does.`;
  $('slate-body').replaceChildren(...rows.map((g) => {
    const [hp, ap] = String(g.proj).split('-');
    const gap = el('td', { className: 'num', text: sgn(g.gap, 1) });
    return el('tr', {}, [
      el('td', { text: g.game }),
      el('td', { text: lineText(g.home, g.away, g.line) }),
      el('td', { text: lineText(g.home, g.away, g.rating_line) }),
      gap,
      el('td', { className: 'num', text: num(g.total, 1) }),
      el('td', { className: 'num', text: num(g.rating_total, 1) }),
      el('td', { text: `${g.home} ${hp}, ${g.away} ${ap}` }),
      el('td', { className: 'num', text: `${num(g.home_win_pct, 1)}%` }),
    ]);
  }));
}

/* ---------- boot ---------- */
async function main() {
  try {
    const get = (n) => fetch(`data/${n}.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(`${n}.json: HTTP ${r.status}`); return r.json(); });
    const [ratings, fitj, slate] = await Promise.all([get('ratings'), get('fit'), get('slate')]);
    const fit = fitj.rows[0], rows = ratings.rows;
    renderHeader(fit, rows);
    initRankings(rows);
    initMatchup(rows, fit);
    renderSlate(slate.rows, fit);
    const conferences = rankConferences(rows);
    renderConferenceTable(conferences);
    if (window.d3) initConferenceChart(conferences);
  } catch (err) {
    $('summary').textContent = `Could not load the ratings data (${err.message}).`;
    console.error(err);
  }
}
main();
