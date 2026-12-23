export const MINUS = '\u2212';
export const fix = (v, d) => (v == null || isNaN(v) ? '-' : Math.abs(v).toFixed(d));
export const num = (v, d) => (v == null || isNaN(v) ? '-' : (v < 0 ? MINUS : '') + fix(v, d));
export const sgn = (v, d) => {
  if (v == null || isNaN(v)) return '-';
  const s = Math.abs(v).toFixed(d);
  return (+s === 0 ? '' : v > 0 ? '+' : MINUS) + s;
};
export const int = (v) => Number(v).toLocaleString('en-US');
export const fmtDate = (iso) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
export const fmtDay = (iso) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

export function lineText(home, away, sp) {
  if (Math.abs(sp) < 0.05) return 'Pick';
  return sp < 0 ? `${home} ${MINUS}${fix(sp, 1)}` : `${away} ${MINUS}${fix(sp, 1)}`;
}
