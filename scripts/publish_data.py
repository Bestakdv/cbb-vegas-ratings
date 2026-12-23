"""Prepare the site data and optional dated snapshot for the refresh commit."""

import json
import os
from datetime import date
from pathlib import Path
from shutil import copyfile

FILES = ("ratings.json", "fit.json", "slate.json")


def publish(root, snapshot=False):
    def first_row(name):
        return json.loads((root / name).read_text(encoding="utf-8"))["rows"][0]

    through = date.fromisoformat(first_row("fit.json")["through"])
    leader = first_row("ratings.json")
    destinations = [root / "docs" / "data"]
    save_snapshot = snapshot or through.isoweekday() == 6
    if save_snapshot:
        destinations.append(root / "data" / through.isoformat())

    for directory in destinations:
        directory.mkdir(parents=True, exist_ok=True)
        for filename in FILES:
            copyfile(root / filename, directory / filename)

    return {
        "kind": "Weekly" if save_snapshot else "Daily",
        "date": through.isoformat(),
        "top": f"{leader['team']} {leader['adjem']:+.2f}",
    }


if __name__ == "__main__":
    output_path = Path(os.environ["GITHUB_OUTPUT"])
    outputs = publish(Path.cwd(), snapshot=os.environ.get("SNAPSHOT") == "true")
    with output_path.open("a", encoding="utf-8") as stream:
        for key, value in outputs.items():
            print(f"{key}={value}", file=stream)
