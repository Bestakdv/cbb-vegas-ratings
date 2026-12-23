import { $, el } from './dom.js';

import { sgn } from './format.mjs';
import { rankConferences } from './rankings.mjs';
import { showTip, hideTip } from './tooltip.js';

export function initConferences(rows, showConferenceTeams) {
  const data = rankConferences(rows);
  renderConferenceTable(data, showConferenceTeams);
  if (window.d3) initConferenceChart(data, window.d3);
}

function barPath(x0, x1, y, h) {
  const r = Math.min(4, Math.abs(x1 - x0), h / 2);
  const end = x1 >= x0 ? x1 - r : x1 + r;
  return `M${x0},${y}H${end}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${end},${y + h}H${x0}Z`;
}

function renderConferenceTable(data, showConferenceTeams) {
  const tbody = $('conf-table').tBodies[0];
  tbody.replaceChildren(
    ...data.map((d, i) => {
      const button = el('button', { type: 'button', text: d.conf });
      button.addEventListener('click', () => showConferenceTeams(d.conf));
      return el('tr', {}, [
        el('td', { className: 'num', text: i + 1 }),
        el('th', { attrs: { scope: 'row' } }, [button]),
        el('td', { className: 'num em', text: sgn(d.avg, 2) }),
        el('td', { className: 'num', text: d.n }),
        el('td', { text: `${d.best.team} (${sgn(d.best.adjem, 2)})` }),
      ]);
    }),
  );
}

function initConferenceChart(data, d3) {
  const host = $('conf-chart');
  const toggle = $('conf-toggle');
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    host.hidden = !host.hidden;
    $('conf-wrap').hidden = !host.hidden;
    toggle.textContent = host.hidden ? 'Show chart' : 'Show table';
  });
  const lines = (d) => [
    d.conf,
    `Avg AdjEM ${sgn(d.avg, 2)} across ${d.n} teams`,
    `Best: ${d.best.team} ${sgn(d.best.adjem, 2)}`,
  ];
  let lastWidth = 0;
  const draw = () => {
    const width = Math.round(host.clientWidth);
    if (!width || width === lastWidth) return;
    lastWidth = width;
    const rowHeight = 20,
      barHeight = 12,
      margin = { t: 22, r: 16, b: 6, l: 94 };
    const height = margin.t + data.length * rowHeight + margin.b;
    const lo = Math.min(
        0,
        d3.min(data, (d) => d.avg),
      ),
      hi = Math.max(
        0,
        d3.max(data, (d) => d.avg),
      );
    const x = d3
      .scaleLinear()
      .domain([lo, hi])
      .nice()
      .range([margin.l, width - margin.r]);
    const svg = d3
      .create('svg')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('role', 'img')
      .attr(
        'aria-label',
        `Average AdjEM by conference. Highest: ${data[0].conf} ${sgn(data[0].avg, 2)}. Lowest: ${data[data.length - 1].conf} ${sgn(data[data.length - 1].avg, 2)}.`,
      );
    const g = svg.append('g').attr('class', 'grid');
    for (const t of x.ticks(Math.max(3, Math.floor(width / 90)))) {
      g.append('line')
        .attr('x1', x(t))
        .attr('x2', x(t))
        .attr('y1', margin.t - 4)
        .attr('y2', height - margin.b);
      g.append('text')
        .attr('x', x(t))
        .attr('y', margin.t - 9)
        .attr('text-anchor', 'middle')
        .text(sgn(t, 0));
    }
    const rowsGroup = svg
      .append('g')
      .selectAll('g')
      .data(data)
      .join('g')
      .attr('class', 'row')
      .attr('transform', (d, i) => `translate(0,${margin.t + i * rowHeight})`);
    rowsGroup
      .append('text')
      .attr('x', 16)
      .attr('y', rowHeight / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .text((d, i) => i + 1);
    rowsGroup
      .append('text')
      .attr('class', 'ylab')
      .attr('x', margin.l - 8)
      .attr('y', rowHeight / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .text((d) => d.conf);
    rowsGroup
      .append('path')
      .attr('class', 'bar')
      .attr('d', (d) => barPath(x(0), x(d.avg), (rowHeight - barHeight) / 2, barHeight));
    rowsGroup
      .append('rect')
      .attr('class', 'hit')
      .attr('x', 0)
      .attr('y', 0)
      .attr('width', width)
      .attr('height', rowHeight)
      .on('pointerenter pointermove', function (e, d) {
        this.parentNode.classList.add('on');
        showTip(lines(d), e.clientX, e.clientY);
      })
      .on('pointerleave', function () {
        this.parentNode.classList.remove('on');
        hideTip();
      });
    svg
      .append('line')
      .attr('class', 'zero')
      .attr('x1', x(0))
      .attr('x2', x(0))
      .attr('y1', margin.t - 4)
      .attr('y2', height - margin.b);
    host.replaceChildren(svg.node());
  };
  // The first resize notification arrives when the chart becomes visible.
  new ResizeObserver(draw).observe(host);
}
