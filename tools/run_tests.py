"""Run the test pages in headless Chrome (or Edge) and report the results.

Usage: python tools/run_tests.py      (exit code 1 if anything fails)

Each test page writes its results into <pre id="test-output">: one line per
check (PASS / FAIL), and a last line starting with RESULT. The browser runs the
page and prints the finished page (--dump-dom); this script reads that output.

The pages are served by a small local web server (see serve.py), because
browsers do not load JavaScript modules from file:// addresses.

The tests need tests/fixture.js (your own veterans): run tests/make_fixture.py first.
"""

import html
import os
import re
import subprocess
import sys
import tempfile

import stamp_versions
import serve
from project_paths import TEST_FIXTURE_FILE

BROWSER_PATHS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]

TEST_PAGES = [
    "tests/engine-tests.html",
    "tests/ui-tests.html",
    "tests/file-loading-tests.html",
]

# The browser runs pages in "virtual time": timers run instantly, and the page
# gets this many virtual milliseconds. file-loading-tests reads real files, which
# takes a while in virtual time, so it gets a bigger budget (real run < 1 s).
DEFAULT_TIME_BUDGET_MS = 8000
TIME_BUDGET_MS = {"tests/file-loading-tests.html": 60000}
BROWSER_TIMEOUT_SECONDS = 120

OUTPUT_PATTERN = re.compile(r'<pre id="test-output"[^>]*>(.*?)</pre>', re.DOTALL)
FAILURE_PREFIXES = ("FAIL", "EXCEPTION", "JS ERROR")


def find_browser():
    for path in BROWSER_PATHS:
        if os.path.exists(path):
            return path
    sys.exit("No Chrome or Edge found.")


def run_page(browser, page_url, page, profile_folder):
    """Run one test page. Returns (passed, output lines)."""
    time_budget = TIME_BUDGET_MS.get(page, DEFAULT_TIME_BUDGET_MS)
    command = [
        browser, "--headless=new", "--disable-gpu",
        f"--user-data-dir={profile_folder}",
        f"--virtual-time-budget={time_budget}",
        "--dump-dom", page_url,
    ]
    try:
        finished_page = subprocess.run(
            command, capture_output=True, text=True, encoding="utf-8",
            timeout=BROWSER_TIMEOUT_SECONDS,
        ).stdout
    except subprocess.TimeoutExpired:
        return False, [f"{page}: the browser timed out"]

    match = OUTPUT_PATTERN.search(finished_page)
    if not match:
        return False, [f"{page}: no test output found (did the page fail to load?)"]
    lines = html.unescape(match[1]).splitlines()
    if not lines or not lines[-1].startswith("RESULT"):
        return False, lines + ["The tests did not finish in time."]
    any_failure = any(line.startswith(FAILURE_PREFIXES) for line in lines)
    return not any_failure, lines


def main():
    if not TEST_FIXTURE_FILE.exists():
        sys.exit(f"{TEST_FIXTURE_FILE} is missing: run python tests/make_fixture.py first.")
    browser = find_browser()
    server, base_url = serve.start_in_background()
    all_passed = True
    try:
        with tempfile.TemporaryDirectory() as profile_folder:
            for page in TEST_PAGES:
                passed, lines = run_page(browser, f"{base_url}/{page}", page, profile_folder)
                all_passed = all_passed and passed
                pass_count = sum(1 for line in lines if line.startswith("PASS"))
                status = "OK  " if passed else "FAIL"
                print(f"{status} {page}: {pass_count} passed")
                for line in lines:
                    if not line.startswith("PASS"):
                        print("     " + line)
    finally:
        server.shutdown()

    if stamp_versions.is_current():
        print("OK   docs/index.html file versions are current")
    else:
        all_passed = False
        print("FAIL docs/index.html file versions are out of date: run python tools/stamp_versions.py")
    sys.exit(0 if all_passed else 1)


if __name__ == "__main__":
    main()
