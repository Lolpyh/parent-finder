/**
 * Loading the veteran file: the file picker, drag and drop onto the page,
 * and the welcome screen shown before any veterans are loaded.
 */

import { setVeteranFile } from "../data/collection.js";
import { GAME_DATA } from "../data/generated/game-data.js";
import { parseVeteranDump, VeteranFileError } from "../data/veteran-parser.js";
import { askForFile, createElement } from "../shared/dom.js";
import { redrawEverything, state } from "./state.js";
import { removeOldSavedVeterans, save, STORAGE_KEY } from "./storage.js";

const JSON_FILE_TYPES = ".json,application/json";

/** Open the file picker and load the chosen veteran file. */
export function chooseVeteranFile() {
  askForFile(JSON_FILE_TYPES, loadVeteranFile);
}

/** Show a message under the "Choose JSON file" button (only there on the welcome screen). */
function showLoadStatus(message, isError) {
  const statusLine = document.getElementById("load-status");
  if (!statusLine) {
    return;
  }
  statusLine.textContent = message;
  statusLine.classList.toggle("load-status-error", isError);
}

/** Date and time as "2026-12-11 14:05". */
function currentTimeText() {
  return new Date().toISOString().slice(0, 16).replace("T", " ");
}

/**
 * Read a veteran file, save it in the browser and show it.
 * Problems with the file are shown on the page; nothing changes then.
 * @param {File} file
 */
export async function loadVeteranFile(file) {
  showLoadStatus(`Reading ${file.name}…`, false);

  let fileText;
  try {
    fileText = await file.text();
  } catch (error) {
    showLoadStatus("Could not read the file: " + error.message, true);
    return;
  }

  let rawDump;
  try {
    rawDump = JSON.parse(fileText);
  } catch (error) {
    showLoadStatus("That file is not valid JSON: " + error.message, true);
    return;
  }

  let parsed;
  try {
    parsed = parseVeteranDump(rawDump, GAME_DATA);
  } catch (error) {
    if (!(error instanceof VeteranFileError)) {
      throw error;   // a bug, not a problem with the file: let it show as a page error
    }
    showLoadStatus(error.message, true);
    return;
  }

  const veteranFile = {
    fileName: file.name,
    loadedAt: currentTimeText(),
    veterans: parsed.veterans,
  };
  const messages = parsed.warnings.slice();
  const wasSaved = save(STORAGE_KEY.VETERANS, veteranFile);
  if (!wasSaved) {
    messages.push("The browser did not let the page save the data, so you need to load the file again next time.");
  }
  removeOldSavedVeterans();

  state.cardFocusOverrides.clear();
  setVeteranFile(veteranFile);
  redrawEverything();
  if (messages.length > 0) {
    alert(`Loaded ${parsed.veterans.length} veterans.\n\n` + messages.join("\n"));
  }
}

/** Let the user drop a veteran file anywhere on the page. */
export function enableDragAndDrop() {
  document.addEventListener("dragover", onDragOver);
  document.addEventListener("dragleave", onDragLeave);
  document.addEventListener("drop", onDrop);
}

function onDragOver(event) {
  event.preventDefault();   // needed, or the browser opens the file itself
  document.body.classList.add("file-dragged-over");
}

function onDragLeave(event) {
  const leftTheWindow = event.relatedTarget === null;
  if (leftTheWindow) {
    document.body.classList.remove("file-dragged-over");
  }
}

function onDrop(event) {
  event.preventDefault();
  document.body.classList.remove("file-dragged-over");
  const files = event.dataTransfer ? event.dataTransfer.files : null;
  if (files && files[0]) {
    loadVeteranFile(files[0]);
  }
}

/**
 * The first screen, before any veterans are loaded.
 * @param {boolean} hadOldSave the browser has veterans from the page's first
 *   version, which cannot be read any more
 */
export function welcomeScreen(hadOldSave) {
  return createElement("section", { class: "welcome" },
    createElement("h2", null, "Load your veterans"),
    hadOldSave
      ? createElement("p", { class: "welcome-notice" },
        "The page was updated and needs your veteran file once more. Your presets and settings are kept.")
      : null,
    createElement("p", null,
      "Choose your veteran export file (", createElement("code", null, "trained_chara_data.json"),
      "), or drag it onto this page. It is read in your browser only: nothing is uploaded anywhere."),
    createElement("p", null,
      "No file yet? Run UmaDump and take ", createElement("code", null, "trained_chara_data.json"),
      " from its output."),
    createElement("p", null,
      "The page remembers the data in this browser. Load a new file whenever your veterans change."),
    createElement("button", { class: "primary large-button", onclick: chooseVeteranFile }, "Choose JSON file…"),
    createElement("div", { id: "load-status", class: "load-status" }));
}
