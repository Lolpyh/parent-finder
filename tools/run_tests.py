"""Run tests.html (engine) and uitest.html (UI) in headless Chrome/Edge and report.

Usage: python run_tests.py      (exit code 1 if anything fails)
"""

import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stamp_versions  # noqa: E402

HERE = Path(__file__).resolve().parent.parent
BROWSERS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]


def find_browser():
    for b in BROWSERS:
        if os.path.exists(b):
            return b
    sys.exit("No Chrome or Edge found.")


# Virtual milliseconds per page. loadtest reads a real file: in virtual time that
# "takes" long while the page idles, so it gets a big budget (real run < 1 s).
BUDGET = {"tests/loadtest.html": 60000}


def run_page(browser, page, profile):
    url = (HERE / page).as_uri()
    try:
        out = subprocess.run(
            [browser, "--headless=new", "--disable-gpu", f"--user-data-dir={profile}",
             f"--virtual-time-budget={BUDGET.get(page, 8000)}", "--dump-dom", url],
            capture_output=True, text=True, encoding="utf-8", timeout=120,
        ).stdout
    except subprocess.TimeoutExpired:
        return False, [f"{page}: browser timed out"]
    m = re.search(r'<pre id="out"[^>]*>(.*?)</pre>', out, re.S)
    if not m:
        return False, [f"{page}: no test output found (did the page crash?)"]
    text = m.group(1).replace("&gt;", ">").replace("&lt;", "<").replace("&amp;", "&")
    lines = text.splitlines()
    ok = not any(l.startswith(("FAIL", "EXCEPTION", "JS ERROR")) for l in lines) and lines and "RESULT" in lines[-1]
    return ok, lines


def main():
    browser = find_browser()
    all_ok = True
    with tempfile.TemporaryDirectory() as profile:
        for page in ("tests/tests.html", "tests/uitest.html", "tests/loadtest.html"):
            ok, lines = run_page(browser, page, profile)
            all_ok &= ok
            bad = [l for l in lines if not l.startswith("PASS")]
            passed = sum(1 for l in lines if l.startswith("PASS"))
            print(f"{'OK  ' if ok else 'FAIL'} {page}: {passed} passed")
            for l in bad:
                print("     " + l)
    if stamp_versions.is_current():
        print("OK   docs/index.html asset versions are current")
    else:
        all_ok = False
        print("FAIL docs/index.html asset versions are out of date: run python tools/stamp_versions.py")
    sys.exit(0 if all_ok else 1)


if __name__ == "__main__":
    main()
