import { $, el } from './dom.js';

const tip = $('tip');
let tipOwner = null;
const VIEWPORT_PADDING = 8;
const POINTER_OFFSET = 12;

export function showTip(lines, x, y, owner) {
  if (tipOwner && tipOwner !== owner) hideTip();
  owner?.setAttribute('aria-expanded', 'true');
  tip.replaceChildren(...lines.map((line, i) => el(i === 0 ? 'strong' : 'div', { text: line })));
  tip.hidden = false;
  tipOwner = owner || null;
  const tooltipBounds = tip.getBoundingClientRect();
  let left = x + POINTER_OFFSET;
  let top = y + POINTER_OFFSET;
  if (left + tooltipBounds.width > innerWidth - VIEWPORT_PADDING)
    left = Math.max(VIEWPORT_PADDING, x - tooltipBounds.width - POINTER_OFFSET);
  if (top + tooltipBounds.height > innerHeight - VIEWPORT_PADDING)
    top = Math.max(VIEWPORT_PADDING, y - tooltipBounds.height - POINTER_OFFSET);
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
}

export function hideTip() {
  tip.hidden = true;
  tipOwner?.setAttribute('aria-expanded', 'false');
  tipOwner = null;
}

document.addEventListener('pointerdown', (event) => {
  if (tipOwner && !tipOwner.contains(event.target)) hideTip();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') hideTip();
});
addEventListener(
  'scroll',
  () => {
    if (tipOwner) hideTip();
  },
  { passive: true, capture: true },
);

export function toggleTip(owner, lines) {
  if (owner === tipOwner) return hideTip();
  const { left, bottom } = owner.getBoundingClientRect();
  showTip(lines, left, bottom - 6, owner);
}
