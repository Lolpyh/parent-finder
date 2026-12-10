/**
 * Tests for loading a veteran file: the page starts empty, and the test
 * "drops" files onto it like a user dragging them from a folder.
 */

import { startApp } from "../docs/js/app.js";
import { TEST_VETERAN_DUMP } from "./fixture.js";
import { clearSavedData, TestReport, waitUntil } from "./test-report.js";

const TEST_STORAGE_PREFIX = "umaFinder.loadtest.";
const MAX_SAVED_SIZE = 2_000_000;   // characters; browsers allow about 5 MB per site

const report = new TestReport();
clearSavedData(TEST_STORAGE_PREFIX);
// Warnings after loading come as alert boxes: show them in the test output instead.
window.alert = (message) => report.note("alert: " + message.split("\n")[0]);

startApp({ storagePrefix: TEST_STORAGE_PREFIX });

/** Drop a file with the given name and text onto the page. */
function dropFile(fileName, fileText) {
  const transfer = new DataTransfer();
  transfer.items.add(new File([fileText], fileName, { type: "application/json" }));
  const dropEvent = new DragEvent("drop", { dataTransfer: transfer, bubbles: true, cancelable: true });
  document.dispatchEvent(dropEvent);
}

function loadStatusText() {
  const statusLine = document.querySelector(".load-status");
  return statusLine ? statusLine.textContent : "";
}

/** Reading a file is real work: wait until the "Reading..." message is replaced. */
function readingFinished() {
  return !loadStatusText().startsWith("Reading");
}

async function runAllTests() {
  try {
    report.check("starts with the welcome screen", Boolean(document.querySelector(".welcome")), true);

    dropFile("notes.json", "{not json");
    await waitUntil(readingFinished);
    report.check("message for a broken file", loadStatusText().startsWith("That file is not valid JSON"), true);

    dropFile("other.json", JSON.stringify({ hello: [1, 2, 3] }));
    await waitUntil(readingFinished);
    report.check("message for a file without veterans", loadStatusText().startsWith("This file has no veterans"), true);

    dropFile("trained_chara_data.json", JSON.stringify(TEST_VETERAN_DUMP));
    await waitUntil(() => document.querySelector(".result-count"));
    const resultCount = document.querySelector(".result-count");
    report.check("veterans loaded", resultCount && parseInt(resultCount.textContent, 10), TEST_VETERAN_DUMP.length);
    report.check("header shows the file name",
      document.querySelector("#page-header .loaded-file-info").textContent.includes("trained_chara_data.json"), true);

    const saved = JSON.parse(localStorage.getItem(TEST_STORAGE_PREFIX + "veterans2"));
    report.check("veterans saved in the browser", saved && saved.veterans.length, TEST_VETERAN_DUMP.length);
    report.check("saved data is small enough", JSON.stringify(saved).length < MAX_SAVED_SIZE, true);
  } catch (error) {
    report.addException(error);
  }
  report.finish();
}

runAllTests();
