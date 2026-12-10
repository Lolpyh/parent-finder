/**
 * Collects test results and writes them into <pre id="test-output">, where
 * tools/run_tests.py reads them. One line per check: "PASS name" or
 * "FAIL name  got=... want=...", and a last line starting with "RESULT".
 */

export class TestReport {
  constructor() {
    this.lines = [];
    this.failCount = 0;
  }

  /** Compare two values (also lists and objects) and record PASS or FAIL. */
  check(name, actual, expected) {
    const actualText = JSON.stringify(actual);
    const expectedText = JSON.stringify(expected);
    if (actualText === expectedText) {
      this.lines.push("PASS " + name);
      return;
    }
    this.failCount++;
    this.lines.push(`FAIL ${name}  got=${actualText} want=${expectedText}`);
  }

  /** Record an error that stopped the tests. */
  addException(error) {
    this.failCount++;
    this.lines.push("EXCEPTION " + error.message + "\n" + error.stack);
  }

  /** Add a line that is shown but is not a check. */
  note(text) {
    this.lines.push("(note) " + text);
  }

  /** Write everything to the page. A script error box on the page counts as a failure. */
  finish() {
    const scriptError = document.querySelector(".script-error");
    if (scriptError) {
      this.failCount++;
      this.lines.push("JS ERROR " + scriptError.textContent);
    }
    this.lines.push("RESULT fails=" + this.failCount);
    document.getElementById("test-output").textContent = this.lines.join("\n");
  }
}

/** Remove everything a test page saved under its own storage prefix. */
export function clearSavedData(storagePrefix) {
  const keys = Object.keys(localStorage);
  for (const key of keys) {
    if (key.startsWith(storagePrefix)) {
      localStorage.removeItem(key);
    }
  }
}

/** Wait a number of milliseconds (in virtual time, so instant in run_tests.py). */
export function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Wait until `isReady()` is true, checking every 25 ms, for at most `maxTries` checks. */
export async function waitUntil(isReady, maxTries = 2000) {
  for (let tryNumber = 0; tryNumber < maxTries; tryNumber++) {
    if (isReady()) {
      return;
    }
    await wait(25);
  }
}
