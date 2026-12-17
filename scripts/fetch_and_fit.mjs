// CBB Vegas-implied ratings pipeline, standalone Node 20 version of pipeline.js.
// Usage: node scripts/fetch_and_fit.mjs
// Fetches every D1 game since Oct 30 and its closing DraftKings spread and total from ESPN,
// fits the weighted ridge regression and writes fit_raw.txt, ratings_raw.txt and slate_raw.txt
// to the repo root in the exact formats build.py expects. The math is identical to pipeline.js.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const B = 'https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const CONCURRENCY = 12;
const log = (...a) => console.error(...a);

// GET JSON with a browser User-Agent; one retry after a short pause on any failure.
async function getJSON(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (err) {
      if (attempt >= 1) throw new Error(`${url}: ${err.message}`);
      await new Promise((res) => setTimeout(res, 1500));
    }
  }
}

// Run fn over items with a fixed number of workers; results keep input order.
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

const CONF = {1:'AmEast',2:'ACC',3:'A-10',4:'Big East',5:'Big Sky',6:'Big South',7:'Big Ten',8:'Big 12',9:'Big West',10:'CAA',11:'CUSA',12:'Ivy',13:'MAAC',14:'MAC',16:'MEAC',18:'MVC',19:'NEC',20:'OVC',21:'Pac-12',22:'Patriot',23:'SEC',24:'SoCon',25:'Southland',26:'SWAC',27:'Sun Belt',29:'WCC',30:'WAC',44:'MWC',45:'Horizon',46:'ASUN',49:'Summit',62:'American'};
const et = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
const ymd = (d) => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
const start = new Date(2026, 9, 30);
const dates = [];
for (let d = new Date(start); d <= et; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) dates.push(ymd(d));
const todayStr = ymd(et);
const dayIdx = (s) => Math.round((new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6)) - start) / 864e5);

// 1. every D1 game and its result (fetched in parallel, processed in date order like pipeline.js)
log(`scoreboards: ${dates.length} dates through ${todayStr}`);
const boards = await pool(dates, CONCURRENCY, (d) => getJSON(B + `scoreboard?dates=${d}&groups=50&limit=500`));
const T = {}, evs = [];
dates.forEach((d, k) => {
  for (const e of boards[k].events || []) {
    const c = e.competitions[0];
    const h = c.competitors.find((x) => x.homeAway == 'home'), a = c.competitors.find((x) => x.homeAway == 'away');
    for (const x of [h, a]) T[x.team.id] = { name: (x.team.shortDisplayName || x.team.displayName).replace(/\|/g, ' '), abbr: x.team.abbreviation, conf: CONF[x.team.conferenceId] || null };
    evs.push({ id: e.id, d, h: h.team.id, a: a.team.id, n: c.neutralSite ? 1 : 0, hs: +h.score, as: +a.score, st: e.status.type.name });
  }
});

// 2. closing DraftKings spread (home side) and total
log(`summaries: ${evs.length} games`);
let done = 0, errs = 0;
await pool(evs, CONCURRENCY, async (e) => {
  try {
    const s = await getJSON(B + `summary?event=${e.id}`);
    const p = (s.pickcenter || [])[0];
    if (p && p.spread != null && p.overUnder != null) { e.sp = +p.spread; e.ou = +p.overUnder; }
    const hc = s.header && s.header.competitions && s.header.competitions[0];
    if (hc && hc.neutralSite) e.n = 1;
  } catch (err) { errs++; if (errs <= 5) log(`  failed: ${err.message}`); }
  if (++done % 250 === 0) log(`  ${done}/${evs.length}`);
});
log(`summaries done: ${evs.length - errs} ok, ${errs} failed`);

// 3. fit: implied home = (ou - sp)/2, away = (ou + sp)/2 ; pts = mu + O[team] + D[opp] +/- hca/2
const isD1 = (k) => !!(T[k] && T[k].conf);
const G = evs.filter((e) => e.sp != null && !isNaN(e.sp) && !isNaN(e.ou));
if (!G.length || errs > 0.1 * evs.length) { log(`refusing to fit: ${G.length} lined games, ${errs} failed requests`); process.exit(1); }
const ids = Object.keys(T), idx = {}; ids.forEach((k, n) => (idx[k] = n)); const N = ids.length;
const tmax = Math.max(...G.map((e) => dayIdx(e.d)));
const lam = 0.1, decay = 0.45;
const P = 2 * N + 2, MU = 2 * N, H = 2 * N + 1;
const M = Array.from({ length: P }, () => new Float64Array(P)), b = new Float64Array(P);
const add = (v, y, w) => { for (const [p, vp] of v) { b[p] += w * vp * y; for (const [q, vq] of v) M[p][q] += w * vp * vq; } };
G.forEach((e) => {
  const w = (1 - decay) + decay * (dayIdx(e.d) / tmax), h = idx[e.h], a = idx[e.a], sg = e.n ? 0 : 0.5;
  add([[h, 1], [N + a, 1], [MU, 1], [H, sg]], (e.ou - e.sp) / 2, w);
  add([[a, 1], [N + h, 1], [MU, 1], [H, -sg]], (e.ou + e.sp) / 2, w);
});
for (let k = 0; k < 2 * N; k++) M[k][k] += lam;
M[H][H] += 1e-6;
const L = Array.from({ length: P }, () => new Float64Array(P));
for (let r = 0; r < P; r++) { const Lr = L[r]; for (let c = 0; c <= r; c++) { let s = M[r][c]; const Lc = L[c]; for (let k = 0; k < c; k++) s -= Lr[k] * Lc[k]; if (r === c) Lr[r] = Math.sqrt(s); else Lr[c] = s / Lc[c]; } }
const z = new Float64Array(P); for (let r = 0; r < P; r++) { let s = b[r]; for (let k = 0; k < r; k++) s -= L[r][k] * z[k]; z[r] = s / L[r][r]; }
const x = new Float64Array(P); for (let r = P - 1; r >= 0; r--) { let s = z[r]; for (let k = r + 1; k < P; k++) s -= L[k][r] * x[k]; x[r] = s / L[r][r]; }
const d1 = ids.filter(isD1);
const mO = d1.reduce((s, k) => s + x[idx[k]], 0) / d1.length, mD = d1.reduce((s, k) => s + x[N + idx[k]], 0) / d1.length;
const O = (k) => x[idx[k]] - mO, D = (k) => x[N + idx[k]] - mD, mu = x[MU] + mO + mD, hca = x[H], em = (k) => O(k) - D(k);
let se = 0, te = 0;
G.forEach((e) => { const s = e.n ? 0 : hca / 2; const ph = mu + O(e.h) + D(e.a) + s, pa = mu + O(e.a) + D(e.h) - s; se += (pa - ph - e.sp) ** 2; te += (ph + pa - e.ou) ** 2; });

// 4. per-team stats: record, SOS, ATS, luck, swing
const erf = (v) => { const t = 1 / (1 + 0.3275911 * Math.abs(v)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-v * v); return v >= 0 ? y : -y; };
const Phi = (v) => 0.5 * (1 + erf(v / Math.SQRT2));
const st = {}; const S0 = (k) => (st[k] = st[k] || { opp: [], nc: [], perf: [], w: 0, l: 0, xw: 0, lw: 0 });
evs.forEach((e) => {
  for (const [me, op, home] of [[e.h, e.a, 1], [e.a, e.h, 0]]) {
    if (!isD1(me)) continue; const s = S0(me);
    if (isD1(op)) { s.opp.push(em(op)); if (T[me].conf !== T[op].conf) s.nc.push(em(op)); }
    if (e.st !== 'STATUS_FINAL') continue;
    const mm = (home ? 1 : -1) * (e.hs - e.as); if (mm > 0) s.w++; else s.l++;
    if (e.sp != null) { const line = home ? e.sp : -e.sp; s.perf.push([mm + line, (home || e.n ? 'vs ' : 'at ') + T[op].name]); s.xw += Phi(-line / 11); if (mm > 0) s.lw++; }
  }
});
const avg = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0);
const rows = d1.map((k) => {
  const s = S0(k), pv = s.perf.map((p) => p[0]), n = pv.length, m = avg(pv);
  const sd = n > 1 ? Math.sqrt(pv.reduce((p, q) => p + (q - m) ** 2, 0) / (n - 1)) : null;
  const best = s.perf.reduce((p, q) => (!p || q[0] > p[0] ? q : p), null), worst = s.perf.reduce((p, q) => (!p || q[0] < p[0] ? q : p), null);
  return [T[k].name, T[k].abbr, T[k].conf, s.w + '-' + s.l, em(k).toFixed(2), (mu + O(k)).toFixed(1), (mu + D(k)).toFixed(1), (2 * mu + O(k) + D(k)).toFixed(1),
    avg(s.opp).toFixed(2), avg(s.nc).toFixed(2), m.toFixed(1), (n ? (s.lw - s.xw) / n : 0).toFixed(3), n,
    sd == null ? '' : sd.toFixed(1), best ? best[0].toFixed(1) : '', best ? best[1] : '', worst ? worst[0].toFixed(1) : '', worst ? worst[1] : ''].join('|');
});
const slate = evs.filter((e) => e.d === todayStr && e.sp != null && isD1(e.h) && isD1(e.a)).map((e) => [T[e.h].name, T[e.a].name, e.n, e.sp, e.ou].join('|'));
const iso = todayStr.slice(0, 4) + '-' + todayStr.slice(4, 6) + '-' + todayStr.slice(6);
const out = {
  fit: [mu.toFixed(2), hca.toFixed(2), Math.sqrt(se / G.length).toFixed(2), Math.sqrt(te / G.length).toFixed(2), G.length, evs.length, d1.length, iso].join('|'),
  ratings: rows.join('\n'),
  slate: slate.join('\n'),
};
writeFileSync(join(ROOT, 'fit_raw.txt'), out.fit);
writeFileSync(join(ROOT, 'ratings_raw.txt'), out.ratings);
writeFileSync(join(ROOT, 'slate_raw.txt'), out.slate);
log(`fit: ${out.fit}`);
log(`wrote fit_raw.txt, ratings_raw.txt (${rows.length} teams), slate_raw.txt (${slate.length} games)`);
