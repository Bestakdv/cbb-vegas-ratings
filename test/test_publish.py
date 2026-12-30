import json
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.publish_data import publish, publish_baseline, publish_history, publish_lines


class PublishTests(unittest.TestCase):
    def test_lines_keep_slate_openers_and_only_show_changes_for_finals(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "data").mkdir()
            (root / "docs/data").mkdir(parents=True)
            game = {
                "home": "A", "away": "B", "neutral": True, "provider": "Book",
                "open_spread": 0, "open_total": 145, "close_spread": -2, "close_total": 145,
                "spread_change": -2, "total_change": 0,
            }
            archive = root / "data/lines-2026.jsonl"
            archive.write_text("\n".join(json.dumps(dict(game, date=day, status=status))
                                         for day, status in [
                                             ("2026-12-31", "STATUS_FINAL"),
                                             ("2027-01-01", "STATUS_SCHEDULED"),
                                             ("2027-01-02", "STATUS_FINAL"),
                                         ]), encoding="utf-8")
            publish_lines(root, date(2027, 1, 1))
            final, pending = json.loads((root / "docs/data/lines.json").read_bytes())["rows"]
            self.assertEqual(final["spread_change"], -2)
            self.assertEqual(final["total_change"], 0)
            self.assertEqual(pending["open_spread"], 0)
            self.assertNotIn("close_spread", pending)
            self.assertNotIn("total_change", pending)

    def test_snapshot_uses_the_fit_date_or_manual_override(self):
        for date, manual, expected in [
            ("2026-12-18", False, "Daily"),
            ("2026-12-19", False, "Weekly"),
            ("2026-12-20", True, "Weekly"),
        ]:
            with self.subTest(date=date), TemporaryDirectory() as temp:
                root = Path(temp)
                files = {
                    "fit.json": {"rows": [{"through": date}]},
                    "ratings.json": {"rows": [{"team": "Illinois", "adjem": 28.3}]},
                    "slate.json": {"rows": []},
                }
                for name, data in files.items():
                    (root / name).write_text(json.dumps(data), encoding="utf-8")

                outputs = publish(root, snapshot=manual)
                self.assertEqual(outputs, {
                    "date": date, "kind": expected, "top": "Illinois +28.30",
                })
                snapshot = root / "data" / date
                self.assertEqual(snapshot.exists(), expected == "Weekly")
                for name in files:
                    content = (root / name).read_bytes()
                    self.assertEqual((root / "docs" / "data" / name).read_bytes(), content)
                    if expected == "Weekly":
                        self.assertEqual((snapshot / name).read_bytes(), content)

    def test_momentum_uses_only_prior_saturdays_and_expires_stale_data(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            output = root / "docs" / "data" / "baseline.json"
            output.parent.mkdir(parents=True)
            for day in ("2026-12-12", "2026-12-17", "2026-12-19"):
                path = root / "data" / day / "ratings.json"
                path.parent.mkdir(parents=True)
                path.write_text(json.dumps({"rows": [{"team": "Duke", "adjem": 25}]}))

            def baseline(through):
                publish_baseline(root, date.fromisoformat(through))
                return json.loads(output.read_text(encoding="utf-8"))

            self.assertEqual(baseline("2026-12-19")["date"], "2026-12-12")
            self.assertEqual(baseline("2026-12-22"), {
                "date": "2026-12-19", "ratings": {"Duke": 25},
            })
            self.assertEqual(baseline("2026-12-29")["date"], "2026-12-19")
            self.assertIsNone(baseline("2027-01-05"))

    def test_history_only_exports_earlier_current_season_ratings(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            output = root / "docs" / "data" / "history.json"
            output.parent.mkdir(parents=True)
            ratings = {"adjem": 11, "adjo": 80, "adjd": 69, "rk": 20}
            for day in ("2026-03-01", "2026-12-17", "2026-12-19", "2026-12-22"):
                path = root / "data" / day / "ratings.json"
                path.parent.mkdir(parents=True)
                path.write_text(json.dumps({"rows": [{"team": "Example", "ats": 3, **ratings}]}))

            publish_history(root, date(2026, 12, 19))
            self.assertEqual(json.loads(output.read_text()), {"2026-12-17": {"Example": ratings}})
            publish_history(root, date(2027, 1, 2))
            self.assertEqual(len(json.loads(output.read_text())), 3)
