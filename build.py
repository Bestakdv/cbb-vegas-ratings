"""Validate the Node pipeline's raw files and build dashboard data."""

import json
import math
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MIN_TEAMS = 300
MIN_SWING_GAMES = 5
SWING_FRACTION = 0.15
MARGIN_SD = 11

# Column order is the wire format shared with the Node pipeline.
RATING_FIELDS = (
    "team", "abbr", "conf", "record", "adjem", "adjo", "adjd", "adjtot",
    "sos", "ncsos", "ats", "luck", "lined", "swing", "best", "best_vs",
    "worst", "worst_vs",
)
RANK_FIELDS = ("adjem", "adjo", "adjd", "adjtot", "sos", "ncsos", "luck")
OUTPUT_FIELDS = (
    "rk", "team", "abbr", "conf", "record", "adjem", "adjo", "adjo_rk",
    "adjd", "adjd_rk", "adjtot", "adjtot_rk", "sos", "sos_rk", "ncsos",
    "ncsos_rk", "luck", "luck_rk", "ats", "lined", "swing", "swing_rk",
    "hitmiss", "swing_games", "best", "best_vs", "worst", "worst_vs",
)


def parse_fit(text):
    mu, hca, spread, total, lined, games, teams, through = text.strip().split("|")
    return {
        "mu": float(mu),
        "hca": float(hca),
        "rmse_spread": float(spread),
        "rmse_total": float(total),
        "games_lined": int(lined),
        "games_all": int(games),
        "teams": int(teams),
        "through": through,
    }


def parse_ratings(text):
    rows = []
    for number, line in enumerate(text.splitlines(), start=1):
        fields = line.split("|")
        if len(fields) != len(RATING_FIELDS):
            raise ValueError(f"ratings line {number}: expected 18 fields, got {len(fields)}")
        row = dict(zip(RATING_FIELDS, fields))
        for key in (*RANK_FIELDS, "ats"):
            row[key] = float(row[key])
        for key in ("swing", "best", "worst"):
            row[key] = float(row[key]) if row[key] else None
        row["lined"] = int(row["lined"])
        rows.append(row)

    if len(rows) < MIN_TEAMS:
        raise ValueError(f"only {len(rows)} teams: refusing to publish")
    if len({row["team"] for row in rows}) != len(rows):
        raise ValueError("duplicate team names")
    return rows


def rank_teams(rows):
    """Assign ranks in place. Stable ties use input order, then AdjEM for Swing."""
    for key in RANK_FIELDS:
        ordered = sorted(rows, key=lambda row: row[key], reverse=key != "adjd")
        rank_key = "rk" if key == "adjem" else f"{key}_rk"
        for rank, row in enumerate(ordered, start=1):
            row[rank_key] = rank
    rows.sort(key=lambda row: row["rk"])

    eligible = [
        row for row in rows
        if row["lined"] >= MIN_SWING_GAMES and row["swing"] is not None
    ]
    eligible.sort(key=lambda row: row["swing"], reverse=True)
    count = max(1, round(SWING_FRACTION * len(eligible))) if eligible else 0
    for row in rows:
        row["swing_games"] = row["lined"]
        row["swing_rk"] = None
        row["hitmiss"] = 0
    for rank, row in enumerate(eligible, start=1):
        row["swing_rk"] = rank
        row["hitmiss"] = int(rank <= count)
    return {
        "swing_cut": eligible[count - 1]["swing"] if count else None,
        "swing_flagged": count,
    }


def project_game(home, away, neutral, line, total, fit):
    edge = 0 if neutral else fit["hca"] / 2
    home_points = home["adjo"] + away["adjd"] - fit["mu"] + edge
    away_points = away["adjo"] + home["adjd"] - fit["mu"] - edge
    margin = home_points - away_points
    probability = 0.5 * (1 + math.erf((margin / MARGIN_SD) / math.sqrt(2)))
    separator = " vs " if neutral else " at "
    return {
        "game": away["team"] + separator + home["team"],
        "away": away["team"],
        "home": home["team"],
        "line": line,
        "total": total,
        "rating_line": round(-margin, 1),
        "rating_total": round(home_points + away_points, 1),
        "proj": f"{round(home_points)}-{round(away_points)}",
        "home_win_pct": round(100 * probability, 1),
        "gap": round(-margin - line, 1),
    }


def build_slate(text, rows, fit):
    teams = {row["team"]: row for row in rows}
    games = []
    for line in text.splitlines():
        if not line.strip():
            continue
        home, away, neutral, spread, total = line.split("|")
        if home not in teams or away not in teams:
            continue
        games.append(project_game(
            teams[home], teams[away], neutral == "1", float(spread), float(total), fit
        ))

    def strongest_team(game):
        return max(teams[game["home"]]["adjem"], teams[game["away"]]["adjem"])

    return sorted(games, key=strongest_team, reverse=True)


def source_entry(filename, language):
    return {
        "label": filename,
        "value": (ROOT / filename).read_text(encoding="utf-8"),
        "type": "code",
        "lang": language,
    }


def read_refresh(directory, raw_fit, games_lined):
    path = directory / "refresh_raw.txt"
    if not path.exists():
        return None

    refresh = json.loads(path.read_text(encoding="utf-8"))
    # An older sidecar can survive a rerun with identical rounded fit statistics.
    if (
        not isinstance(refresh, dict)
        or path.stat().st_mtime_ns < (directory / "fit_raw.txt").stat().st_mtime_ns
        or refresh.get("fit") != raw_fit
    ):
        raise ValueError("refresh metadata does not match the raw fit")
    timestamp = refresh.get("collected_at", "")
    if not isinstance(timestamp, str) or not timestamp.endswith("Z"):
        raise ValueError("expected a UTC collection timestamp")
    datetime.fromisoformat(timestamp[:-1] + "+00:00")
    providers = refresh.get("providers")
    if not isinstance(providers, dict) or any(
        not name.strip() or type(count) is not int or count <= 0
        for name, count in providers.items()
    ) or sum(providers.values()) != games_lined:
        raise ValueError("provider counts do not match lined games")
    return {"collected_at": timestamp, "providers": providers}


def build(directory=ROOT):
    def read(name):
        return (directory / name).read_text(encoding="utf-8")

    raw_fit = read("fit_raw.txt").strip()
    fit = parse_fit(raw_fit)
    refresh = read_refresh(directory, raw_fit, fit["games_lined"])
    if refresh:
        fit["refresh"] = refresh
    rows = parse_ratings(read("ratings_raw.txt"))
    if fit["teams"] != len(rows):
        raise ValueError("team count differs between fit and ratings")
    fit.update(rank_teams(rows))
    ratings = [{key: row[key] for key in OUTPUT_FIELDS} for row in rows]
    raw_slate = read("slate_raw.txt") if (directory / "slate_raw.txt").exists() else ""
    slate = build_slate(raw_slate, rows, fit)

    source = {
        "label": "Line source",
        "value": f"ESPN pickcenter, first odds entry per game through {fit['through']}",
    }
    pipeline = [
        source_entry(filename, "javascript")
        for filename in (
            "scripts/fetch_and_fit.mjs", "scripts/espn.mjs", "scripts/model.mjs",
            "scripts/ratings.mjs", "docs/probability.mjs",
        )
    ]
    builder = source_entry("build.py", "python")
    metadata = [source, {"label": "Games with lines", "value": str(fit["games_lined"])}, *pipeline]
    outputs = {
        "ratings.json": {"rows": ratings, "meta": [*metadata, builder]},
        "fit.json": {"rows": [fit], "meta": metadata},
        "slate.json": {"rows": slate, "meta": [source, builder]},
    }
    # Validate all three payloads before replacing any output, including NaN checks.
    encoded = {
        name: json.dumps(payload, ensure_ascii=False, allow_nan=False)
        for name, payload in outputs.items()
    }
    for name, content in encoded.items():
        (directory / name).write_text(content, encoding="utf-8")
    print(
        f"ok: {len(rows)} teams, {len(slate)} games on {fit['through']}, "
        f"#1 {rows[0]['team']} {rows[0]['adjem']:+.2f}, {fit['swing_flagged']} flagged"
    )


if __name__ == "__main__":
    try:
        build()
    except (OSError, ValueError) as error:
        raise SystemExit(str(error)) from error
