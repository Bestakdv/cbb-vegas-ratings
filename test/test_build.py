"""Offline regression tests for ranking and publishing the dashboard."""

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import build


class BuilderTests(unittest.TestCase):
    def test_slate_matches_published_snapshot(self):
        snapshot = build.ROOT / "data" / "2026-12-19"

        def rows(name):
            return json.loads((snapshot / name).read_text(encoding="utf-8"))["rows"]

        expected = rows("slate.json")
        raw = "\n".join(
            "|".join(map(str, (
                game["home"], game["away"], int(" vs " in game["game"]),
                game["line"], game["total"],
            )))
            for game in reversed(expected)
        )
        # Input order can differ for tied teams, so check projections and sorting separately.
        games = build.build_slate(raw, rows("ratings.json"), rows("fit.json")[0])
        self.assertCountEqual(games, expected)
        strength = {row["team"]: row["adjem"] for row in rows("ratings.json")}
        keys = [max(strength[g["home"]], strength[g["away"]]) for g in games]
        self.assertEqual(keys, sorted(keys, reverse=True))

    def test_rank_direction_and_swing_ties(self):
        rows = [
            {**dict.fromkeys(build.RANK_FIELDS, i), "lined": 5, "swing": 10}
            for i in range(6)
        ]
        rows[-1]["lined"] = 4
        self.assertEqual(build.rank_teams(rows), {"swing_cut": 10, "swing_flagged": 1})
        self.assertEqual(rows[0]["rk"], 1)
        self.assertEqual(rows[-1]["adjd_rk"], 1)
        self.assertIsNone(rows[0]["swing_rk"])
        self.assertEqual([row["hitmiss"] for row in rows], [0, 1, 0, 0, 0, 0])

    def test_invalid_ratings(self):
        with self.assertRaisesRegex(ValueError, "18 fields"):
            build.parse_ratings("missing|fields")
        with self.assertRaisesRegex(ValueError, "only 0 teams"):
            build.parse_ratings("")
        with self.assertRaisesRegex(ValueError, "duplicate"):
            build.parse_ratings(self.rating(1) * 300)

    @staticmethod
    def rating(index):
        return f"Team {index}|T|ACC|0-0|0|70|70|140|0|0|0|0|0|||||\n"

    def test_early_season_and_failed_build(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "fit_raw.txt").write_text("70|3|1|2|1|1|300|2026-10-30")
            (root / "ratings_raw.txt").write_text("".join(self.rating(i) for i in range(300)))
            build.build(root)
            fit = json.loads((root / "fit.json").read_text(encoding="utf-8"))["rows"][0]
            self.assertIsNone(fit["swing_cut"])
            self.assertEqual(fit["swing_flagged"], 0)
            self.assertEqual(json.loads((root / "slate.json").read_text(encoding="utf-8"))["rows"], [])

            previous = {path: path.read_bytes() for path in root.glob("*.json")}
            (root / "fit_raw.txt").write_text("71|3|1|2|1|1|300|2026-10-31")
            (root / "slate_raw.txt").write_text("Team 1|Team 2|0|NaN|140")
            with self.assertRaises(ValueError):
                build.build(root)
            for path, data in previous.items():
                self.assertEqual(path.read_bytes(), data)

    def test_refresh_metadata_must_match_the_fit(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            raw = "70|3|1|2|1|1|300|2026-10-30"
            (root / "fit_raw.txt").write_text(raw)
            self.assertIsNone(build.read_refresh(root, raw, 1))
            refresh = {"collected_at": "2026-10-31T01:00:00Z", "providers": {"Book": 1}}
            path = root / "refresh_raw.txt"
            path.write_text(json.dumps({"fit": raw, **refresh}))
            self.assertEqual(build.read_refresh(root, raw, 1), refresh)
            with self.assertRaisesRegex(ValueError, "raw fit"):
                build.read_refresh(root, "different", 1)
            with self.assertRaisesRegex(ValueError, "provider counts"):
                build.read_refresh(root, raw, 2)
