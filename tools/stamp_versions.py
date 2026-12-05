"""Add a content hash to every asset link in docs/index.html (cache busting).

Usage: python tools/stamp_versions.py          rewrite index.html
       python tools/stamp_versions.py --check  only report, exit 1 if out of date

GitHub Pages lets browsers cache files for about 10 minutes. Without this, a
visitor could get a new index.html with an old app.js right after an update.
With it, each link is like assets/app.js?v=1a2b3c4d: when the file changes the
hash changes, the URL is new, and the browser has to fetch it.
build_master.py, fetch_images.py and package.py run this; run_tests.py checks it.
"""

import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
INDEX = DOCS / "index.html"
# src="assets/x.js" or href="assets/x.css", with or without an old ?v=...
LINK = re.compile(r'(src|href)="(assets/[^"?]+)(\?v=[^"]*)?"')


def file_hash(rel):
    return hashlib.sha1((DOCS / rel).read_bytes()).hexdigest()[:8]


def stamped():
    """Return (current text, text with fresh hashes)."""
    text = INDEX.read_text(encoding="utf-8")
    new = LINK.sub(lambda m: f'{m[1]}="{m[2]}?v={file_hash(m[2])}"', text)
    return text, new


def stamp():
    """Rewrite index.html if a hash changed. Returns True if it was rewritten."""
    text, new = stamped()
    if new == text:
        return False
    INDEX.write_text(new, encoding="utf-8", newline="\n")
    return True


def is_current():
    text, new = stamped()
    return text == new


if __name__ == "__main__":
    if "--check" in sys.argv:
        ok = is_current()
        print("index.html asset versions are current" if ok
              else "index.html asset versions are out of date: run python tools/stamp_versions.py")
        sys.exit(0 if ok else 1)
    print("index.html updated" if stamp() else "index.html already current")
