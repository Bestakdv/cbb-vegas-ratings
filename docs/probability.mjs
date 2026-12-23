// Normal margin model shared by the matchup predictor and market-based Luck.
const MARGIN_SD = 11;

export function winProbability(margin) {
  const v = margin / MARGIN_SD / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * Math.abs(v));
  // Abramowitz and Stegun 7.1.26, evaluated in Horner form.
  const polynomial = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t
    - 0.284496736) * t + 0.254829592) * t;
  const erf = 1 - polynomial * Math.exp(-v * v);
  return 0.5 * (1 + (v >= 0 ? erf : -erf));
}
