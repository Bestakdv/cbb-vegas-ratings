"""Turn the browser pipeline's pipe-delimited output into the dashboard's three data files.
Inputs in this folder: fit_raw.txt, ratings_raw.txt, slate_raw.txt (slate may be empty), pipeline.js.
Outputs: ratings.json, fit.json, slate.json, each {rows, meta}."""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
rd = lambda n: open(os.path.join(HERE, n), encoding='utf-8').read().strip()

mu, hca, rmse_s, rmse_t, n_lined, n_all, n_teams, through = rd('fit_raw.txt').split('|')
mu, hca = float(mu), float(hca)

rows = []
for line in rd('ratings_raw.txt').splitlines():
    p = line.split('|')
    if len(p) != 18:
        sys.exit(f'bad ratings line ({len(p)} fields): {line}')
    f = lambda v: float(v) if v != '' else None
    rows.append(dict(team=p[0], abbr=p[1], conf=p[2], record=p[3], adjem=f(p[4]), adjo=f(p[5]), adjd=f(p[6]),
                     adjtot=f(p[7]), sos=f(p[8]), ncsos=f(p[9]), ats=f(p[10]), luck=f(p[11]), lined=int(p[12]),
                     swing=f(p[13]), best=f(p[14]), best_vs=p[15], worst=f(p[16]), worst_vs=p[17]))
if len(rows) < 300:
    sys.exit(f'only {len(rows)} teams: refusing to publish')
if len({r['team'] for r in rows}) != len(rows):
    sys.exit('duplicate team names')

def rank(key, reverse=True):
    for i, r in enumerate(sorted(rows, key=lambda r: r[key], reverse=reverse)):
        r[key + '_rk'] = i + 1
for k in ('adjem', 'adjo', 'adjtot', 'sos', 'ncsos', 'luck'):
    rank(k)
rank('adjd', reverse=False)
rows.sort(key=lambda r: r['adjem_rk'])

elig = sorted([r for r in rows if r['lined'] >= 5 and r['swing'] is not None], key=lambda r: -r['swing'])
cut = max(1, round(0.15 * len(elig)))
for r in rows:
    r['swing_rk'] = None
for i, r in enumerate(elig):
    r['swing_rk'] = i + 1
for r in rows:
    r['hitmiss'] = 1 if (r['swing_rk'] is not None and r['swing_rk'] <= cut) else 0
    r['swing_games'] = r['lined']

order = ['adjem_rk', 'team', 'abbr', 'conf', 'record', 'adjem', 'adjo', 'adjo_rk', 'adjd', 'adjd_rk', 'adjtot', 'adjtot_rk',
         'sos', 'sos_rk', 'ncsos', 'ncsos_rk', 'luck', 'luck_rk', 'ats', 'lined', 'swing', 'swing_rk', 'hitmiss',
         'swing_games', 'best', 'best_vs', 'worst', 'worst_vs']
out_rows = [{('rk' if k == 'adjem_rk' else k): r[k] for k in order} for r in rows]

meta = [
    {"label": "Line source", "value": f"ESPN pickcenter, DraftKings closing spread and total for every D1 game Oct 30 - {through}"},
    {"label": "Games with lines", "value": n_lined},
    {"label": "pipeline.js", "value": rd('pipeline.js'), "type": "code", "lang": "javascript"},
    {"label": "build.py", "value": open(os.path.abspath(__file__), encoding='utf-8').read(), "type": "code", "lang": "python"},
]
dump = lambda n, obj: json.dump(obj, open(os.path.join(HERE, n), 'w', encoding='utf-8'), ensure_ascii=False)
dump('ratings.json', {"rows": out_rows, "meta": meta})
dump('fit.json', {"rows": [dict(mu=mu, hca=hca, rmse_spread=float(rmse_s), rmse_total=float(rmse_t), games_lined=int(n_lined),
                                 games_all=int(n_all), teams=int(n_teams), through=through,
                                 swing_cut=elig[cut - 1]['swing'], swing_flagged=cut)], "meta": meta[:3]})

by = {r['team']: r for r in rows}
Phi = lambda z: 0.5 * (1 + math.erf(z / math.sqrt(2)))
slate = []
raw = rd('slate_raw.txt') if os.path.exists(os.path.join(HERE, 'slate_raw.txt')) else ''
for line in raw.splitlines():
    if not line.strip():
        continue
    h, a, n, sp, ou = line.split('|')
    if h not in by or a not in by:
        continue
    H, A, sp, ou = by[h], by[a], float(sp), float(ou)
    edge = 0 if n == '1' else hca / 2
    hp, ap = H['adjo'] + A['adjd'] - mu + edge, A['adjo'] + H['adjd'] - mu - edge
    m = hp - ap
    slate.append(dict(game=f"{a} at {h}" if n != '1' else f"{a} vs {h}", away=a, home=h, line=sp, total=ou,
                      rating_line=round(-m, 1), rating_total=round(hp + ap, 1), proj=f"{round(hp)}-{round(ap)}",
                      home_win_pct=round(100 * Phi(m / 11), 1), gap=round(-m - sp, 1),
                      _k=max(H['adjem'], A['adjem'])))
slate.sort(key=lambda s: -s.pop('_k') if '_k' in s else 0)
dump('slate.json', {"rows": slate, "meta": [meta[0], meta[3]]})
print(f'ok: {len(out_rows)} teams, {len(slate)} games on {through}, #1 {out_rows[0]["team"]} {out_rows[0]["adjem"]:+.2f}, '
      f'{cut} flagged (swing >= {elig[cut - 1]["swing"]})')
