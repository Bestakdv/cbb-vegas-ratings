# CBB Vegas Ratings

**Power ratings for all 365 NCAA Division I men's basketball teams, reverse-engineered from betting markets.**

**Live dashboard: [bestakdv.github.io/cbb-vegas-ratings](https://bestakdv.github.io/cbb-vegas-ratings/)**

This project estimates team strength from market spreads and totals. The dashboard ranks teams and conferences, projects matchups and refreshes daily. Final scores determine records and performance against the market. They never enter the strength fit.

[![Daily refresh](https://github.com/Bestakdv/cbb-vegas-ratings/actions/workflows/refresh.yml/badge.svg)](https://github.com/Bestakdv/cbb-vegas-ratings/actions/workflows/refresh.yml) ![Teams](https://img.shields.io/badge/teams-365-blue) ![Games](https://img.shields.io/badge/lined%20games-1%2C400%2B-blue) ![Fit](https://img.shields.io/badge/spread%20fit-1.73%20pts%20RMSE-orange)

## Highlights

- **Built a full data pipeline** that pulls D1 games and available spreads and totals from ESPN's public API, 12 requests in parallel.
- **Formulated team strength as a weighted ridge regression** with roughly 1,300 parameters (offense and defense for every team that appears, a league average and a home-court term) and solved it with a hand-written Cholesky decomposition in plain JavaScript (Node). No numerical libraries.
- **Measured market fit** across 1,418 lined games as of Dec 2, 2026. The ratings reproduced spreads with a 1.73-point RMSE and totals with a 3.32-point RMSE.
- **Recovers known structure from the data alone,** for example a home-court advantage of about 3.4 points, in line with standard college basketball estimates.
- **Measured consistency against the spread** and added filters for consistent and inconsistent teams.
- **Shipped a live dashboard** on GitHub Pages with sortable team rankings, [conference rankings](https://bestakdv.github.io/cbb-vegas-ratings/#conferences), a matchup predictor, a daily slate and a [projected March Madness bracket](https://bestakdv.github.io/cbb-vegas-ratings/#bracket). GitHub Actions refreshes the dashboard daily and saves a weekly snapshot.

## How it works

```mermaid
flowchart LR
    A[ESPN scoreboard API<br/>every D1 game] --> B[ESPN summary API<br/>spread + total]
    B --> C[fetch_and_fit.mjs<br/>implied scores, ridge fit,<br/>team stats]
    C --> D[build.py<br/>ranks, consistency flags,<br/>slate projections]
    D --> E[GitHub Pages dashboard]
    E --> G[Conference rankings<br/>average team AdjEM]
    D --> F[data/YYYY-MM-DD/<br/>weekly snapshot commit]
```

### 1. Turn lines into implied scores

The pipeline reads the first odds entry in each ESPN game summary. A game enters the fit when that entry has both a spread and a total. The dashboard reports the provider names ESPN supplies for those entries. Unnamed providers count as Unspecified. The fit still uses the top-level spread and total, which can change before tipoff.

### Opening and closing lines

Each refresh updates [the 2026–27 line archive](data/lines-2026.jsonl) with one JSON object per ESPN event ID. The filename uses the season's starting year. Each row includes the game date, teams and IDs, neutral-site flag, game status, sportsbook and UTC collection time. The timestamp records when the batch was collected. ESPN's historical quotes do not establish when each price was posted.

The archive reads the home spread and over total from ESPN's explicit `open` and `close` fields. Before a game is final, ESPN's `close` values go into `current_spread` and `current_total` only. For finals, each change equals closing minus opening. A move from -2 to -5 gives a spread change of -3, toward the home team. Missing values stay null. Refreshes retain complete finals and retry incomplete records. The archive keeps endpoints only, so it cannot reconstruct intermediate price changes.

The header shows the game date and when ESPN collection finished, in Eastern time. The December 23 data predates collection tracking, so its saved time comes from the original data commit. Older snapshots can lack both fields. The Node pipeline writes the UTC collection time and provider counts to `refresh_raw.txt`. The builder checks them against the raw fit before adding them to `fit.json`.

For example, a home favorite of six points with a total of 150 implies a 78–72 score. With home spread *s* (negative for a home favorite) and total *T*, the two scores are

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

### 3. Rank teams by AdjEM

Select a team name to open its profile without losing your filters. The chart shows Vegas-implied AdjEM, offense, defense and national rank on saved dates plus the current refresh. Lower defensive ratings and smaller rank numbers plot higher. Tap a point, use the arrow keys or expand the historical table for exact values. The dates are irregular and the connecting lines do not represent additional observations.

The refresh builds `docs/data/history.json` from earlier dated snapshots in the same season. Profiles load that file on demand. The latest point comes directly from the current rankings, so a Saturday refresh appears only once. Records and performance against the spread are shown separately from the strength fit.

The team filters work together. Strength uses national rank, even within a conference. Market performance groups teams by positive, zero or negative average ATS margin among teams with at least one lined final.

Open **Biggest movers** above the team rankings to see the five largest qualifying gains and losses in national AdjEM. The lists use the Momentum cutoff and stay national as you filter the table. Select a team to see its rating history.

Momentum compares current AdjEM with the latest earlier Saturday snapshot. A change of at least +0.50 points is Rising, a change of -0.50 or less is Falling, and smaller changes are Stable. The Change column shows the difference. The refresh writes the comparison date and ratings to `docs/data/baseline.json`. If a Saturday is missing, it checks the preceding Saturday. Without a match, the team stays unclassified.

Teams rank from highest to lowest AdjEM. Records count all finals. The Lines column counts only completed games with a spread and total, the same games used for Luck, ATS and the Inconsistent column.

| Metric | Definition |
| --- | --- |
| **AdjEM** | `O - D`: expected margin against an average D1 team on a neutral floor |
| **AdjO / AdjD** | Expected points scored / allowed against an average D1 team |
| **AdjTot** | Expected game total against an average team, a stand-in for tempo (lines alone can't separate pace from efficiency) |
| **SOS / NCSOS** | Mean AdjEM of D1 opponents, all games / non-conference only |
| **Luck** | (actual wins − wins implied by spreads) / games, using a normal model with an 11-point standard deviation |
| **ATS +/-** | Average margin by which a team beat or missed its spread |
| **Inconsistent** | Sample standard deviation of final margin plus the team's own spread, in points. Among teams with at least five lined finals, the top 15% by rank are Inconsistent 🎢 and the rest are Consistent. Teams with fewer games appear only under All teams |

### 4. Rank conferences by average AdjEM

The dashboard groups all rated teams by conference and averages their published AdjEM values. Each team counts once, regardless of how many games it has played. For example, +8, +4 and −3 average to +3. The highest average ranks first. The table and chart use the same order, with exact ties sorted alphabetically before display rounding.

Select a conference in the table to see all its teams with their national ranks. Team filters never change the conference averages.

### 5. Predict any matchup

The Matchup tab compares AdjEM, offense, defense and schedule strength alongside the projection. Each bar shows the percentage of other Division I teams ranked below that team, rounded to the nearest percent. The calculation uses published national ranks, so lower AdjD ranks better and tied display values can have different ranks. Changing the venue affects the projection only.

```
team_A_points = AdjO[A] + AdjD[B] - mu ± h/2
win_prob      = Phi(margin / 11)
```

Add half the home-court advantage to the home team's score and subtract half from the visitor's. On a neutral floor the adjustment is zero. `Phi` is the standard normal cumulative distribution function.

The [slate](https://bestakdv.github.io/cbb-vegas-ratings/#games) shows opening spreads and totals below the market prices captured at refresh time. [Line Movement](https://bestakdv.github.io/cbb-vegas-ratings/#movement) compares openers with closing prices for completed games. Filter by team or date and sort by the size of either change. Some extreme changes may reflect reversed opening spreads in ESPN's data.

The refresh prices already contribute to the fit. Spread and total RMSE measure how closely the model reproduces the market across the fitted games. Testing future accuracy requires games held out of the fit.

### 6. Project March Madness

The bracket asks who would make the field if the season ended on the dashboard date. It follows the [2027 NCAA tournament format](https://www.ncaa.org/championships/march-madness/expansion-what-to-know/). The browser builds the draw from the latest ratings and fit on page load. The existing daily refresh supplies both files.

- The highest-rated team in each conference takes a projected automatic bid. The next 44 teams by AdjEM earn at-large bids.
- The lowest 12 teams in each group play six Opening Round games per group. Each pair shares a seed slot based on its higher-ranked team.
- The remaining 64 slots fill four regions in alternating order by seed. The draw favors placements that separate conference opponents in early rounds.
- Neutral-court favorites advance. The higher-ranked team breaks a pick'em. Select any game to open the matchup predictor. Percentages describe a single game, so a projected champion still has to win every game on its path.

This is a power-rating projection. It does not model selection committee votes, postseason eligibility, conference tournament outcomes or geographic constraints.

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
| `scripts/fetch_and_fit.mjs` | Runs the Node pipeline and writes pipe-delimited `fit_raw.txt`, `ratings_raw.txt` and `slate_raw.txt` |
| `scripts/espn.mjs`, `scripts/model.mjs`, `scripts/ratings.mjs` | Fetch and normalize ESPN games, fit ratings and compute team statistics |
| `docs/probability.mjs` | Shared win probability calculation for Luck and the matchup predictor |
| `pipeline.js` | Legacy browser implementation retained for reference. New builds embed the active source files in JSON metadata |
| `scripts/publish_data.py` | Copies the three outputs to the dashboard and saves Saturday or manually requested snapshots |
| `build.py` | Validates the Node output, computes ranks and consistency flags, projects the day's games and writes `ratings.json`, `fit.json` and `slate.json` (each `{rows, meta}`) |
| `data/YYYY-MM-DD/` | Weekly snapshots, saved by the Saturday refresh |
| `docs/` | The dashboard (static HTML, CSS and vanilla JS with d3), served by GitHub Pages. `docs/data/` holds the latest refresh |
| `.github/workflows/refresh.yml` | The daily GitHub Actions job |

## Running it

Locally (Node 20+ and Python 3, no packages to install):

```bash
node scripts/fetch_and_fit.mjs && python build.py
```

The Node script fetches games and fits the model. It stops if a scoreboard request fails, no usable lines are available or more than 10% of game summary requests fail. The Python builder rejects malformed rating rows, fewer than 300 teams or duplicate team names.

To preview the dashboard with the committed data, run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` from the repository root and open [localhost](http://127.0.0.1:8000/). To preview a fresh fit, copy all three generated JSON files into `docs/data/` together.

An external cron job triggers the [refresh workflow](.github/workflows/refresh.yml) daily via `workflow_dispatch`. It commits changes to `docs/data/` and the season line archive and saves a dated snapshot in `data/YYYY-MM-DD/` on Saturdays. You can also run it manually from the Actions tab.

Run both test suites offline from the repository root. They check the pipeline against fixed game inputs, verify projections against saved snapshots and cover dashboard sorting, filters, bracket advancement and snapshot publication.

```bash
node --test
python -m unittest discover -s test
```

## Limitations and next steps

- **Early-season noise:** most teams have under ten lined games in December, so ratings and especially consistency rankings move a lot week to week.
- **No pace split:** totals mix tempo and efficiency, so AdjTot is a proxy rather than true possessions.
- **Market coverage** is limited to one odds entry per game. The model does not average across sportsbooks.
- **Next:** use the weekly snapshots to measure how well each week's ratings predict the next week's closing lines, analyze opening-to-closing movement, and use the ratings as a baseline feature for a separate game-prediction model aimed at prediction markets.

## Tech

JavaScript (Node 20, Fetch API, concurrency, linear algebra from scratch) · Python 3 (standard library) · REST APIs · weighted ridge regression · GitHub Actions · GitHub Pages · d3 · Git-based data versioning

## License

MIT, see [LICENSE](LICENSE).
