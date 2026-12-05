"""Zip the docs folder into dist/ParentFinder.zip for sharing.

Usage: python tools/package.py
The zip holds one folder, ParentFinder/, with index.html, README.txt and assets/.
Nothing personal goes in: veteran data is loaded by each user in their browser.
"""

import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stamp_versions  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "docs"
OUT = ROOT / "dist" / "ParentFinder.zip"
REQUIRED = ["index.html", "README.txt", "assets/master.js", "assets/app.js", "assets/engine.js",
            "assets/loader.js", "assets/style.css", "assets/img/index.js"]


def main():
    missing = [p for p in REQUIRED if not (SITE / p).exists()]
    if missing:
        raise SystemExit(f"Missing from docs/: {', '.join(missing)}")
    if stamp_versions.stamp():
        print("Updated asset versions in index.html")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    # .nojekyll is only for GitHub Pages
    files = sorted(p for p in SITE.rglob("*") if p.is_file() and p.name != ".nojekyll")
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        for p in files:
            z.write(p, Path("ParentFinder") / p.relative_to(SITE))
    print(f"{len(files)} files -> {OUT} ({OUT.stat().st_size / 1024:.0f} KiB)")


if __name__ == "__main__":
    main()
