// standard normal CDF (same erf approximation as the pipeline)
function Phi(x) {
  const v = x / Math.SQRT2, t = 1 / (1 + 0.3275911 * Math.abs(v));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-v * v);
  return 0.5 * (1 + (v >= 0 ? y : -y));
}

export function projectMatchup(a, b, fit, site = 'n') {
  const edge = site === 'a' ? fit.hca / 2 : site === 'b' ? -fit.hca / 2 : 0;
  const pa = a.adjo + b.adjd - fit.mu + edge;
  const pb = b.adjo + a.adjd - fit.mu - edge;
  const margin = pa - pb;
  return { pa, pb, margin, even: Math.abs(margin) < 0.05, pct: 100 * Phi(Math.abs(margin) / 11) };
}
