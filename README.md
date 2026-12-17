# cbb-vegas-ratings

KenPom-style men's college basketball ratings rebuilt only from Vegas lines.
Every closing DraftKings spread and total (via ESPN) becomes two implied team scores,
and a weighted ridge regression solves for each team's offense, defense and the
market's home-court edge. Also tracks each team's "swing": how much its results
bounce around the closing line from game to game.

Dashboard: https://claude.ai/artifact/6w1MEknCEWvf4RLoaBMV6Z

## Files
- `pipeline.js`: runs in a browser tab on site.api.espn.com (the API is not reachable from
  the cloud shell). Pulls every D1 game and line for the season, fits the ratings and
  leaves pipe-delimited output in `window.__cbb.out`.
- `build.py`: turns that output (`fit_raw.txt`, `ratings_raw.txt`, `slate_raw.txt`) into the
  dashboard's data files `ratings.json`, `fit.json`, `slate.json`.
- `data/YYYY-MM-DD/`: the published data files from each weekly refresh.

## Weekly refresh
A scheduled task runs Saturdays at 12:31 AM ET on Alex's PC (Claude desktop app's built-in
browser): run pipeline.js, save the raw output, `python3 build.py`, upload the three JSON
files to the dashboard, copy them into `data/<date>/` and commit.

## Model
- Implied scores: home = (total - spread) / 2, away = (total + spread) / 2
- Each score = league average + offense(team) + defense(opponent) ± home edge / 2 (0 at neutral sites)
- Ridge penalty 0.1 on team terms; lines weighted 0.55 (season start) to 1.0 (latest)
- AdjEM = offense - defense: expected margin vs an average D1 team on a neutral floor
- Swing = standard deviation of (final margin + own closing spread); top 15% with 5+ lined games get the ⚡ flag
