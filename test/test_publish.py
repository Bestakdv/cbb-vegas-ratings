import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.publish_data import publish


class PublishTests(unittest.TestCase):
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
