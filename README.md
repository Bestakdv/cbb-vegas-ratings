# CBB Vegas Ratings

**Power ratings for all 365 NCAA Division I men's basketball teams, reverse-engineered from betting markets.**

**Live dashboard: [bestakdv.github.io/cbb-vegas-ratings](https://bestakdv.github.io/cbb-vegas-ratings/)**

KenPom and EvanMiya rate teams from box scores. This project takes the opposite approach: it treats every Vegas closing line as an expert forecast and solves for the team strengths that best explain the whole market at once. The result is a KenPom-style table (adjusted offense, defense, margin, tempo proxy, strength of schedule, luck) built without a single box score, plus a matchup predictor and a daily automated refresh.

[![Daily refresh](https://github.com/Bestakdv/cbb-vegas-ratings/actions/workflows/refresh.yml/badge.svg)](https://github.com/Bestakdv/cbb-vegas-ratings/actions/workflows/refresh.yml) ![Teams](https://img.shields.io/badge/teams-365-blue) ![Games](https://img.shields.io/badge/lined%20games-1%2C400%2B-blue) ![Fit](https://img.shields.io/badge/spread%20fit-1.73%20pts%20RMSE-orange)

## Highlights

- **Built a full data pipeline** that pulls every D1 game of the season (about 1,800 so far) and its closing DraftKings spread and total from ESPN's public API, 12 requests in parallel, in under a minute.
- **Formulated team strength as a weighted ridge regression** with roughly 1,300 parameters (offense and defense for every team that appears, a league average and a home-court term) and solved it with a hand-written Cholesky decomposition in plain JavaScript (Node). No numerical libraries.
- **Reproduces the betting market closely:** the fitted ratings rebuild the actual closing spreads with a 1.73-point RMSE and totals with 3.32 points, across 1,418 lined games (as of Dec 2, 2026).
- **Recovers known structure from the data alone,** for example a home-court advantage of about 3.4 points, in line with standard college basketball estimates.
- **Designed a "Swing" metric** that measures how inconsistent each team is relative to market expectations, and flags the most hit-or-miss teams.
- **Shipped it as a live dashboard** on GitHub Pages (sortable rankings, matchup predictor, conference chart, daily slate) that refreshes itself every day through a GitHub Actions workflow and commits a weekly snapshot to this repo, building a dated history of every team's rating.

## How it works

```mermaid
flowchart LR
    A[ESPN scoreboard API<br/>every D1 game] --> B[ESPN summary API<br/>closing spread + total]
    B --> C[fetch_and_fit.mjs<br/>implied scores, ridge fit,<br/>team stats]
    C --> D[build.py<br/>ranks, swing flags,<br/>slate projections]
    D --> E[GitHub Pages dashboard]
    D --> F[data/YYYY-MM-DD/<br/>weekly snapshot commit]
```

### 1. Turn lines into implied scores

A spread and a total together pin down the score the market expects. For a home spread *s* (negative means the home team is favored) and total *T*:

```
home_implied = (T - s) / 2
away_implied = (T + s) / 2
```

Every lined game therefore gives two observations.

### 2. Fit offense and defense for every team

Each implied score is modeled as

```
points = mu + O[team] + D[opponent] ± h/2
```

where `mu` is the league-average score, `O` is offensive strength, `D` is defensive weakness (points allowed above average), and `h` is home-court advantage (zero at neutral sites). All terms are estimated jointly by weighted least squares:

- **Ridge penalty** (lambda = 0.1) on team terms keeps teams with few lined games from swinging to extremes.
- **Recency weighting** ramps linearly from 0.55 for opening-week lines to 1.0 for the latest ones, since the market learns as the season goes.
- **Solver:** the normal equations are formed directly and solved with Cholesky decomposition, then team terms are re-centered so the average D1 team is exactly zero.

Because every team is rated against every opponent at once, schedule strength is handled automatically, the same way adjusted efficiency works in KenPom.

### 3. Derive the table

| Metric | Definition |
| --- | --- |
| **AdjEM** | `O - D`: expected margin against an average D1 team on a neutral floor |
| **AdjO / AdjD** | Expected points scored / allowed against an average D1 team |
| **AdjTot** | Expected game total against an average team, a stand-in for tempo (lines alone can't separate pace from efficiency) |
| **SOS / NCSOS** | Mean AdjEM of D1 opponents, all games / non-conference only |
| **Luck** | (actual wins - wins implied by each closing line) / games, using a normal model with an 11-point standard deviation |
| **ATS +/-** | Average margin by which a team beat or missed its closing spread |
| **Swing** | Standard deviation of (final margin + own closing spread): how much a team's performance bounces around market expectations. The top 15% (min. 5 games) are flagged as hit-or-miss |

### 4. Predict any matchup

```
team_A_points = AdjO[A] + AdjD[B] - mu ± h/2
win_prob      = Phi(margin / 11)
```

## Sample output (Dec 2, 2026)

| Rank | Team | Conf | AdjEM | AdjO | AdjD |
| ---: | --- | --- | ---: | ---: | ---: |
| 1 | Duke | ACC | +27.80 | 89.6 | 61.8 |
| 2 | Illinois | Big Ten | +26.60 | 97.2 | 70.6 |
| 3 | Florida | SEC | +26.58 | 89.8 | 63.2 |
| 4 | Houston | Big 12 | +26.24 | 83.6 | 57.3 |
| 5 | UConn | Big East | +24.71 | 84.1 | 59.4 |

Full weekly snapshots are in [`data/`](data/).

## Repository layout

| Path | Purpose |
| --- | --- |
| `scripts/fetch_and_fit.mjs` | Data collection, regression and per-team stats (Node 20, no dependencies). Writes pipe-delimited `fit_raw.txt`, `ratings_raw.txt` and `slate_raw.txt` |
| `pipeline.js` | Legacy browser version of the same pipeline, kept for reference |
| `build.py` | Validates that output, computes ranks and swing flags, projects the day's games and writes `ratings.json`, `fit.json` and `slate.json` (each `{rows, meta}`, with the generating code embedded in `meta` for reproducibility) |
| `data/YYYY-MM-DD/` | Weekly snapshots, saved by the Saturday refresh |
| `docs/` | The dashboard (static HTML, CSS and vanilla JS with d3), served by GitHub Pages. `docs/data/` holds the latest refresh |
| `.github/workflows/refresh.yml` | The daily GitHub Actions job |

## Running it

Locally (Node 20+ and Python 3, no packages to install):

```bash
node scripts/fetch_and_fit.mjs && python build.py
```

The first command pulls every game and line and fits the model (under a minute); the second writes `ratings.json`, `fit.json` and `slate.json`. `build.py` refuses to write output if the data looks incomplete (fewer than 300 teams, malformed rows or duplicate names), and the fetch script stops if more than 10% of requests fail. To preview the dashboard with fresh data, copy the three files into `docs/data/` and run `python -m http.server` from `docs/`.

On GitHub, the [refresh workflow](.github/workflows/refresh.yml) runs every day at 11:31 AM Eastern (and on demand from the Actions tab), after the previous day's games are final and once most of the day's lines are posted. It runs the same two commands, copies the JSON into `docs/data/` and commits it, which redeploys the dashboard. On Saturdays it also saves a dated snapshot in `data/YYYY-MM-DD/`.

## Limitations and next steps

- **Early-season noise:** most teams have under ten lined games in December, so ratings and especially Swing move a lot week to week.
- **No pace split:** totals mix tempo and efficiency, so AdjTot is a proxy rather than true possessions.
- **Single book:** lines come from one sportsbook via ESPN. Averaging several books would reduce noise.
- **Next:** use the weekly snapshots to measure how well each week's ratings predict the next week's closing lines, add opening-vs-closing line movement, and use the ratings as a baseline feature for a separate game-prediction model aimed at prediction markets.

## Tech

JavaScript (Node 20, Fetch API, concurrency, linear algebra from scratch) · Python 3 (standard library) · REST APIs · weighted ridge regression · GitHub Actions · GitHub Pages · d3 · Git-based data versioning

## License

MIT, see [LICENSE](LICENSE).
