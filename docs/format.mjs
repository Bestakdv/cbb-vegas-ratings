export const MINUS = '\u2212';

export function formatAbsoluteValue(value, digits) {
  return value == null || Number.isNaN(Number(value)) ? '-' : Math.abs(value).toFixed(digits);
}

export function formatNumber(value, digits) {
  const magnitude = formatAbsoluteValue(value, digits);
  return value < 0 ? MINUS + magnitude : magnitude;
}

export function formatSignedNumber(value, digits) {
  const magnitude = formatAbsoluteValue(value, digits);
  // Suppress both signs when a small margin rounds to zero at the displayed precision.
  if (magnitude === '-' || Number(magnitude) === 0) return magnitude;
  return (value > 0 ? '+' : MINUS) + magnitude;
}

export function formatInteger(value) {
  return Number(value).toLocaleString('en-US');
}

// Parse calendar dates at local noon so UTC conversion cannot move a slate to yesterday.
function formatCalendarDate(isoDate, options) {
  return new Date(isoDate + 'T12:00:00').toLocaleDateString('en-US', options);
}

export function formatDate(isoDate) {
  return formatCalendarDate(isoDate, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDay(isoDate) {
  return formatCalendarDate(isoDate, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatLine(home, away, homeSpread) {
  if (Math.abs(homeSpread) < 0.05) return 'Pick';
  const favorite = homeSpread < 0 ? home : away;
  return `${favorite} ${MINUS}${formatAbsoluteValue(homeSpread, 1)}`;
}
