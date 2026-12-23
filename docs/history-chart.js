import { el } from './dom.js';
import { formatDate, formatNumber, formatSignedNumber } from './format.mjs';

const metrics = [
  { key: 'adjem', label: 'AdjEM', format: (value) => formatSignedNumber(value, 2) },
  { key: 'adjo', label: 'AdjO', format: (value) => formatNumber(value, 1) },
  { key: 'adjd', label: 'AdjD', format: (value) => formatNumber(value, 1), lower: true },
  { key: 'rk', label: 'Rank', format: (value) => '#' + value, lower: true },
];

function svgElement(tag, attributes, text = '') {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.textContent = text;
  return node;
}

function historyTable(points) {
  const headings = ['Date', ...metrics.map((metric) => metric.label)];
  const rows = points.map((point) =>
    el('tr', {}, [
      el('th', { text: formatDate(point.date), attrs: { scope: 'row' } }),
      ...metrics.map((metric) => el('td', { text: metric.format(point[metric.key]) })),
    ]),
  );
  return el('details', {}, [
    el('summary', { text: 'View historical values' }),
    el('div', { className: 'table-wrap' }, [
      el('table', { attrs: { 'aria-label': 'Historical ratings' } }, [
        el('thead', {}, [
          el(
            'tr',
            {},
            headings.map((text) => el('th', { text, attrs: { scope: 'col' } })),
          ),
        ]),
        el('tbody', {}, rows),
      ]),
    ]),
  ]);
}

function drawChart(host, points, metric) {
  const width = host.clientWidth;
  const left = 54;
  const right = width - 12;
  const top = 14;
  const bottom = 146;
  const values = points.map((point) => point[metric.key]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const dates = points.map((point) => Date.parse(point.date));
  // Horizontal distance represents elapsed time, including gaps between snapshots.
  const positions = dates.map(
    (date) => left + ((right - left) * (date - dates[0])) / (dates.at(-1) - dates[0]),
  );
  const y = (value) => {
    if (high === low) return (bottom + top) / 2;
    const fraction = (value - low) / (high - low);
    return top + (bottom - top) * (metric.lower ? fraction : 1 - fraction);
  };
  const svg = svgElement('svg', { width: '100%', height: 178, 'aria-hidden': true });
  const middle = (low + high) / 2;
  const ticks = new Set([low, high]);
  if (high - low >= 2) ticks.add(metric.key === 'rk' ? Math.round(middle) : middle);
  for (const value of ticks) {
    svg.append(
      svgElement('line', {
        x1: left,
        x2: right,
        y1: y(value),
        y2: y(value),
        stroke: 'var(--grid)',
      }),
      svgElement(
        'text',
        { x: left - 7, y: y(value) + 4, 'text-anchor': 'end' },
        metric.format(value),
      ),
    );
  }
  svg.append(
    svgElement('text', { x: left, y: 170 }, formatDate(points[0].date)),
    svgElement('text', { x: right, y: 170, 'text-anchor': 'end' }, formatDate(points.at(-1).date)),
    svgElement('polyline', {
      points: values.map((value, i) => positions[i] + ',' + y(value)).join(' '),
      fill: 'none',
      stroke: 'var(--accent)',
      'stroke-width': 2.5,
    }),
  );
  const dots = values.map((value, i) =>
    svgElement('circle', {
      cx: positions[i],
      cy: y(value),
      r: 4,
      fill: 'var(--accent)',
      stroke: 'var(--surface)',
    }),
  );
  svg.append(...dots);
  const readout = el('div', { className: 'chart-readout' });
  const control = el(
    'div',
    {
      className: 'history-plot',
      tabIndex: 0,
      attrs: {
        role: 'slider',
        'aria-label': metric.label + ' by date',
        'aria-valuemin': 1,
        'aria-valuemax': points.length,
      },
    },
    [svg],
  );
  let selected = points.length - 1;
  function select(index) {
    dots[selected].setAttribute('r', 4);
    selected = Math.max(0, Math.min(index, points.length - 1));
    dots[selected].setAttribute('r', 7);
    const label =
      formatDate(points[selected].date) +
      ' · ' +
      metric.label +
      ' ' +
      metric.format(values[selected]);
    readout.textContent = label;
    control.setAttribute('aria-valuenow', selected + 1);
    control.setAttribute('aria-valuetext', label);
  }
  function inspect(event) {
    const x = event.clientX - svg.getBoundingClientRect().left;
    select(
      positions.reduce(
        (best, pos, i) => (Math.abs(pos - x) < Math.abs(positions[best] - x) ? i : best),
        0,
      ),
    );
  }
  control.addEventListener('pointermove', inspect);
  control.addEventListener('pointerdown', inspect);
  control.addEventListener('keydown', (event) => {
    const index = {
      ArrowLeft: selected - 1,
      ArrowDown: selected - 1,
      ArrowRight: selected + 1,
      ArrowUp: selected + 1,
      Home: 0,
      End: points.length - 1,
    }[event.key];
    if (index == null) return;
    event.preventDefault();
    select(index);
  });
  select(selected);
  host.replaceChildren(readout, control);
}

export function mountHistory(host, points) {
  if (points.length < 2) {
    host.textContent = 'No earlier ratings are available for this team.';
    return;
  }
  const plot = el('div');
  const direction = el('p', { className: 'note' });
  let current = metrics[0];
  const buttons = metrics.map((metric) => {
    const button = el('button', { type: 'button', text: metric.label });
    button.addEventListener('click', () => {
      current = metric;
      render();
    });
    return button;
  });
  function render() {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', metrics[i] === current));
    direction.textContent =
      (current.lower ? 'Lower' : 'Higher') +
      ' is better. Tap a point or use the arrow keys to explore.';
    drawChart(plot, points, current);
  }
  host.replaceChildren(
    el(
      'div',
      { className: 'history-options', attrs: { role: 'group', 'aria-label': 'Chart metric' } },
      buttons,
    ),
    plot,
    direction,
    historyTable(points),
  );
  let width = plot.clientWidth;
  const observer = new ResizeObserver(() => {
    if (!plot.isConnected || !plot.clientWidth || plot.clientWidth === width) return;
    width = plot.clientWidth;
    render();
  });
  observer.observe(plot);
  render();
  return () => observer.disconnect();
}
