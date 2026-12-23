import { winProbability } from './probability.mjs';

export function projectMatchup(a, b, fit, site = 'n') {
  const edge = site === 'a' ? fit.hca / 2 : site === 'b' ? -fit.hca / 2 : 0;
  const pa = a.adjo + b.adjd - fit.mu + edge;
  const pb = b.adjo + a.adjd - fit.mu - edge;
  const margin = pa - pb;
  return { pa, pb, margin, even: Math.abs(margin) < 0.05, pct: 100 * winProbability(Math.abs(margin)) };
}
