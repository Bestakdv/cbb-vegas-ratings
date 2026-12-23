import { $, el } from './dom.js';

const tip = $('tip');
let tipOwner = null;
export function showTip(lines, x, y, owner) {
  if (tipOwner && tipOwner !== owner) hideTip();
  owner?.setAttribute('aria-expanded', 'true');
  tip.replaceChildren(...lines.map((l, i) => el(i === 0 ? 'strong' : 'div', { text: l })));
  tip.hidden = false;
  tipOwner = owner || null;
  const r = tip.getBoundingClientRect(),
    pad = 8;
  let left = x + 12,
    top = y + 12;
  if (left + r.width > innerWidth - pad) left = Math.max(pad, x - r.width - 12);
  if (top + r.height > innerHeight - pad) top = Math.max(pad, y - r.height - 12);
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
}
export function hideTip() {
  tip.hidden = true;
  tipOwner?.setAttribute('aria-expanded', 'false');
  tipOwner = null;
}
document.addEventListener('pointerdown', (e) => {
  if (tipOwner && !tipOwner.contains(e.target)) hideTip();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideTip();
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
