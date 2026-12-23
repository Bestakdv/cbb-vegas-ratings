import { $, el } from './dom.js';
import { formatSignedNumber } from './format.mjs';
import { rankConferences } from './rankings.mjs?v=4';
import { showTip, hideTip } from './tooltip.js';

export function initConferences(rows, showConferenceTeams) {
  const data = rankConferences(rows);
  renderConferenceTable(data, showConferenceTeams);
  if (window.d3) initConferenceChart(data, window.d3);
}

function barPath(x0, x1, y, height) {
  const radius = Math.min(4, Math.abs(x1 - x0), height / 2);
  const end = x1 >= x0 ? x1 - radius : x1 + radius;
  return `M${x0},${y}H${end}Q${x1},${y} ${x1},${y + radius}V${y + height - radius}Q${x1},${y + height} ${end},${y + height}H${x0}Z`;
}

function renderConferenceTable(data, showConferenceTeams) {
  const tbody = $('conf-table').tBodies[0];
  tbody.replaceChildren(
    ...data.map((conference, i) => {
      const button = el('button', { type: 'button', text: conference.conf });
      button.addEventListener('click', () => showConferenceTeams(conference.conf));
      return el('tr', {}, [
        el('td', { className: 'num', text: i + 1 }),
        el('th', { attrs: { scope: 'row' } }, [button]),
        el('td', { className: 'num em', text: formatSignedNumber(conference.avg, 2) }),
        el('td', { className: 'num', text: conference.n }),
        el('td', {
          text: `${conference.best.team} (${formatSignedNumber(conference.best.adjem, 2)})`,
        }),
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
  const tooltipLines = (conference) => [
    conference.conf,
    `Avg AdjEM ${formatSignedNumber(conference.avg, 2)} across ${conference.n} teams`,
    `Best: ${conference.best.team} ${formatSignedNumber(conference.best.adjem, 2)}`,
  ];
  let lastWidth = 0;
  const draw = () => {
    const width = Math.round(host.clientWidth);
    if (!width || width === lastWidth) return;
    lastWidth = width;
    const rowHeight = 20;
    const barHeight = 12;
    const margin = { top: 22, right: 16, bottom: 6, left: 94 };
    const height = margin.top + data.length * rowHeight + margin.bottom;
    // Always include zero so positive and negative margins share a baseline.
    const minimum = Math.min(
      0,
      d3.min(data, (conference) => conference.avg),
    );
    const maximum = Math.max(
      0,
      d3.max(data, (conference) => conference.avg),
    );
    const x = d3
      .scaleLinear()
      .domain([minimum, maximum])
      .nice()
      .range([margin.left, width - margin.right]);
    const svg = d3
      .create('svg')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('role', 'img')
      .attr(
        'aria-label',
        `Average AdjEM by conference. Highest: ${data[0].conf} ${formatSignedNumber(data[0].avg, 2)}. Lowest: ${data[data.length - 1].conf} ${formatSignedNumber(data[data.length - 1].avg, 2)}.`,
      );
    const grid = svg.append('g').attr('class', 'grid');
    for (const t of x.ticks(Math.max(3, Math.floor(width / 90)))) {
      grid
        .append('line')
        .attr('x1', x(t))
        .attr('x2', x(t))
        .attr('y1', margin.top - 4)
        .attr('y2', height - margin.bottom);
      grid
        .append('text')
        .attr('x', x(t))
        .attr('y', margin.top - 9)
        .attr('text-anchor', 'middle')
        .text(formatSignedNumber(t, 0));
    }
    const rowsGroup = svg
      .append('g')
      .selectAll('g')
      .data(data)
      .join('g')
      .attr('class', 'row')
      .attr('transform', (conference, i) => `translate(0,${margin.top + i * rowHeight})`);
    rowsGroup
      .append('text')
      .attr('x', 16)
      .attr('y', rowHeight / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .text((conference, i) => i + 1);
    rowsGroup
      .append('text')
      .attr('class', 'ylab')
      .attr('x', margin.left - 8)
      .attr('y', rowHeight / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .text((conference) => conference.conf);
    rowsGroup
      .append('path')
      .attr('class', 'bar')
      .attr('d', (conference) =>
        barPath(x(0), x(conference.avg), (rowHeight - barHeight) / 2, barHeight),
      );
    rowsGroup
      .append('rect')
      .attr('class', 'hit')
      .attr('x', 0)
      .attr('y', 0)
      .attr('width', width)
      .attr('height', rowHeight)
      .on('pointerenter pointermove', function (event, conference) {
        this.parentNode.classList.add('on');
        showTip(tooltipLines(conference), event.clientX, event.clientY);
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
      .attr('y1', margin.top - 4)
      .attr('y2', height - margin.bottom);
    host.replaceChildren(svg.node());
  };
  // The first resize notification arrives when the chart becomes visible.
  new ResizeObserver(draw).observe(host);
}
