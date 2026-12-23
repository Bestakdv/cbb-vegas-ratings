// Legacy browser reference. Production refreshes run scripts/fetch_and_fit.mjs.
// This file stays self-contained for use in the original browser console workflow.
// CBB Vegas-implied ratings pipeline. Run in a browser tab at
// https://site.api.espn.com/ . Starts in the background; poll window.__cbb.phase until 'done',
// then read window.__cbb.out.fit / .ratings / .slate (pipe-delimited text).
window.__cbb = { phase: 'scoreboard', done: 0, total: 0, err: 0 };
(async () => {
  const S = window.__cbb;
  try {
    const B = 'https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/';
    const CONF = {
      1: 'AmEast',
      2: 'ACC',
      3: 'A-10',
      4: 'Big East',
      5: 'Big Sky',
      6: 'Big South',
      7: 'Big Ten',
      8: 'Big 12',
      9: 'Big West',
      10: 'CAA',
      11: 'CUSA',
      12: 'Ivy',
      13: 'MAAC',
      14: 'MAC',
      16: 'MEAC',
      18: 'MVC',
      19: 'NEC',
      20: 'OVC',
      21: 'Pac-12',
      22: 'Patriot',
      23: 'SEC',
      24: 'SoCon',
      25: 'Southland',
      26: 'SWAC',
      27: 'Sun Belt',
      29: 'WCC',
      30: 'WAC',
      44: 'MWC',
      45: 'Horizon',
      46: 'ASUN',
      49: 'Summit',
      62: 'American',
    };
    const et = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
    const ymd = (d) =>
      d.getFullYear() +
      String(d.getMonth() + 1).padStart(2, '0') +
      String(d.getDate()).padStart(2, '0');
    const start = new Date(2026, 9, 30);
    const dates = [];
    for (
      let d = new Date(start);
      d <= et;
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
    )
      dates.push(ymd(d));
    const todayStr = ymd(et);
    const dayIdx = (s) =>
      Math.round((new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6)) - start) / 864e5);

    // 1. every D1 game and its result
    const T = {},
      evs = [];
    for (const d of dates) {
      const j = await fetch(B + `scoreboard?dates=${d}&groups=50&limit=500`).then((r) => r.json());
      for (const e of j.events) {
        const c = e.competitions[0];
        const h = c.competitors.find((x) => x.homeAway == 'home'),
          a = c.competitors.find((x) => x.homeAway == 'away');
        for (const x of [h, a])
          T[x.team.id] = {
            name: (x.team.shortDisplayName || x.team.displayName).replace(/\|/g, ' '),
            abbr: x.team.abbreviation,
            conf: CONF[x.team.conferenceId] || null,
          };
        evs.push({
          id: e.id,
          d,
          h: h.team.id,
          a: a.team.id,
          n: c.neutralSite ? 1 : 0,
          hs: +h.score,
          as: +a.score,
          st: e.status.type.name,
        });
      }
    }
    // 2. Home spread and total from the first ESPN odds entry, when available.
    S.phase = 'lines';
    S.total = evs.length;
    let i = 0;
    const work = async () => {
      while (i < evs.length) {
        const e = evs[i++];
        try {
          const s = await fetch(B + `summary?event=${e.id}`).then((r) => r.json());
          const p = (s.pickcenter || [])[0];
          if (p && p.spread != null && p.overUnder != null) {
            e.sp = +p.spread;
            e.ou = +p.overUnder;
          }
          const hc = s.header && s.header.competitions && s.header.competitions[0];
          if (hc && hc.neutralSite) e.n = 1;
        } catch (err) {
          S.err++;
        }
        S.done++;
      }
    };
    await Promise.all(Array.from({ length: 12 }, work));

    // 3. fit: implied home = (ou - sp)/2, away = (ou + sp)/2 ; pts = mu + O[team] + D[opp] +/- hca/2
    S.phase = 'fit';
    const isD1 = (k) => !!(T[k] && T[k].conf);
    const G = evs.filter((e) => e.sp != null && !isNaN(e.sp) && !isNaN(e.ou));
    const ids = Object.keys(T),
      idx = {};
    ids.forEach((k, n) => (idx[k] = n));
    const N = ids.length;
    const tmax = Math.max(...G.map((e) => dayIdx(e.d)));
    const lam = 0.1,
      decay = 0.45;
    const P = 2 * N + 2,
      MU = 2 * N,
      H = 2 * N + 1;
    const M = Array.from({ length: P }, () => new Float64Array(P)),
      b = new Float64Array(P);
    const add = (v, y, w) => {
      for (const [p, vp] of v) {
        b[p] += w * vp * y;
        for (const [q, vq] of v) M[p][q] += w * vp * vq;
      }
    };
    G.forEach((e) => {
      const w = 1 - decay + decay * (dayIdx(e.d) / tmax),
        h = idx[e.h],
        a = idx[e.a],
        sg = e.n ? 0 : 0.5;
      add(
        [
          [h, 1],
          [N + a, 1],
          [MU, 1],
          [H, sg],
        ],
        (e.ou - e.sp) / 2,
        w,
      );
      add(
        [
          [a, 1],
          [N + h, 1],
          [MU, 1],
          [H, -sg],
        ],
        (e.ou + e.sp) / 2,
        w,
      );
    });
    for (let k = 0; k < 2 * N; k++) M[k][k] += lam;
    M[H][H] += 1e-6;
    const L = Array.from({ length: P }, () => new Float64Array(P));
    for (let r = 0; r < P; r++) {
      const Lr = L[r];
      for (let c = 0; c <= r; c++) {
        let s = M[r][c];
        const Lc = L[c];
        for (let k = 0; k < c; k++) s -= Lr[k] * Lc[k];
        if (r === c) Lr[r] = Math.sqrt(s);
        else Lr[c] = s / Lc[c];
      }
    }
    const z = new Float64Array(P);
    for (let r = 0; r < P; r++) {
      let s = b[r];
      for (let k = 0; k < r; k++) s -= L[r][k] * z[k];
      z[r] = s / L[r][r];
    }
    const x = new Float64Array(P);
    for (let r = P - 1; r >= 0; r--) {
      let s = z[r];
      for (let k = r + 1; k < P; k++) s -= L[k][r] * x[k];
      x[r] = s / L[r][r];
    }
    const d1 = ids.filter(isD1);
    const mO = d1.reduce((s, k) => s + x[idx[k]], 0) / d1.length,
      mD = d1.reduce((s, k) => s + x[N + idx[k]], 0) / d1.length;
    const O = (k) => x[idx[k]] - mO,
      D = (k) => x[N + idx[k]] - mD,
      mu = x[MU] + mO + mD,
      hca = x[H],
      em = (k) => O(k) - D(k);
    let se = 0,
      te = 0;
    G.forEach((e) => {
      const s = e.n ? 0 : hca / 2;
      const ph = mu + O(e.h) + D(e.a) + s,
        pa = mu + O(e.a) + D(e.h) - s;
      se += (pa - ph - e.sp) ** 2;
      te += (ph + pa - e.ou) ** 2;
    });

    // 4. per-team stats: record, SOS, ATS, luck, swing
    const erf = (v) => {
      const t = 1 / (1 + 0.3275911 * Math.abs(v));
      const y =
        1 -
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
          0.254829592) *
          t *
          Math.exp(-v * v);
      return v >= 0 ? y : -y;
    };
    const Phi = (v) => 0.5 * (1 + erf(v / Math.SQRT2));
    const st = {};
    const S0 = (k) => (st[k] = st[k] || { opp: [], nc: [], perf: [], w: 0, l: 0, xw: 0, lw: 0 });
    evs.forEach((e) => {
      for (const [me, op, home] of [
        [e.h, e.a, 1],
        [e.a, e.h, 0],
      ]) {
        if (!isD1(me)) continue;
        const s = S0(me);
        if (isD1(op)) {
          s.opp.push(em(op));
          if (T[me].conf !== T[op].conf) s.nc.push(em(op));
        }
        if (e.st !== 'STATUS_FINAL') continue;
        const mm = (home ? 1 : -1) * (e.hs - e.as);
        if (mm > 0) s.w++;
        else s.l++;
        if (e.sp != null) {
          const line = home ? e.sp : -e.sp;
          s.perf.push([mm + line, (home || e.n ? 'vs ' : 'at ') + T[op].name]);
          s.xw += Phi(-line / 11);
          if (mm > 0) s.lw++;
        }
      }
    });
    const avg = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0);
    const rows = d1.map((k) => {
      const s = S0(k),
        pv = s.perf.map((p) => p[0]),
        n = pv.length,
        m = avg(pv);
      const sd = n > 1 ? Math.sqrt(pv.reduce((p, q) => p + (q - m) ** 2, 0) / (n - 1)) : null;
      const best = s.perf.reduce((p, q) => (!p || q[0] > p[0] ? q : p), null),
        worst = s.perf.reduce((p, q) => (!p || q[0] < p[0] ? q : p), null);
      return [
        T[k].name,
        T[k].abbr,
        T[k].conf,
        s.w + '-' + s.l,
        em(k).toFixed(2),
        (mu + O(k)).toFixed(1),
        (mu + D(k)).toFixed(1),
        (2 * mu + O(k) + D(k)).toFixed(1),
        avg(s.opp).toFixed(2),
        avg(s.nc).toFixed(2),
        m.toFixed(1),
        (n ? (s.lw - s.xw) / n : 0).toFixed(3),
        n,
        sd == null ? '' : sd.toFixed(1),
        best ? best[0].toFixed(1) : '',
        best ? best[1] : '',
        worst ? worst[0].toFixed(1) : '',
        worst ? worst[1] : '',
      ].join('|');
    });
    const slate = evs
      .filter((e) => e.d === todayStr && e.sp != null && isD1(e.h) && isD1(e.a))
      .map((e) => [T[e.h].name, T[e.a].name, e.n, e.sp, e.ou].join('|'));
    const iso = todayStr.slice(0, 4) + '-' + todayStr.slice(4, 6) + '-' + todayStr.slice(6);
    S.out = {
      fit: [
        mu.toFixed(2),
        hca.toFixed(2),
        Math.sqrt(se / G.length).toFixed(2),
        Math.sqrt(te / G.length).toFixed(2),
        G.length,
        evs.length,
        d1.length,
        iso,
      ].join('|'),
      ratings: rows.join('\n'),
      slate: slate.join('\n'),
    };
    S.phase = 'done';
  } catch (err) {
    S.phase = 'error';
    S.error = String((err && err.stack) || err);
  }
})();
('started');
