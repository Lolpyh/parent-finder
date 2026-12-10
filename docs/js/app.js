/**
 * Starting the page: read what is saved in the browser, connect the drawing
 * functions and draw everything.
 *
 * main.js calls startApp() for the real page. The test pages call it with their
 * own options, so they use their own saved data and a test veteran file.
 */

import { setVeteranFile } from "./data/collection.js";
import { GAME_DATA } from "./data/generated/game-data.js";
import { parseVeteranDump } from "./data/veteran-parser.js";
import { drawCharacterFilter } from "./page/character-filter.js";
import { drawFilterPanels } from "./page/filter-panels.js";
import { drawPageHeader } from "./page/page-header.js";
import { drawResults } from "./page/results.js";
import {
  loadStateFromStorage, redrawEverything, redrawFilterPanels, registerRedrawFunctions, saveFiltersAndView, state,
} from "./saving/state.js";
import { DEFAULT_STORAGE_PREFIX, loadSaved, setStoragePrefix, STORAGE_KEY } from "./saving/storage.js";
import { enableDragAndDrop } from "./saving/veteran-file.js";
import { loadCustomSkillSets } from "./search/skill-sets.js";
import { createElement } from "./shared/dom.js";
import { isPlainObject } from "./shared/helpers.js";

/**
 * Start the page.
 * @param {object} [options]
 * @param {string} [options.storagePrefix] prefix of the saved keys (test pages use their own)
 * @param {object} [options.veteranDump] a veteran file to use instead of the saved one (test pages)
 */
export function startApp(options = {}) {
  showScriptErrorsOnPage();
  setStoragePrefix(options.storagePrefix || DEFAULT_STORAGE_PREFIX);
  loadStateFromStorage();
  loadCustomSkillSets();

  if (options.veteranDump) {
    useTestVeteranDump(options.veteranDump);
  } else {
    useSavedVeteranFile();
  }

  registerRedrawFunctions({
    header: drawPageHeader,
    characterFilter: drawCharacterFilter,
    filterPanels: drawFilterPanels,
    results: drawResults,
  });
  connectSectionToggle("character-filter-toggle", "charactersOpen");
  connectSectionToggle("filter-panels-toggle", "filtersOpen");
  enableDragAndDrop();
  redrawEverything();
}

/** Use the veterans saved in the browser, if there are any (and they look right). */
function useSavedVeteranFile() {
  const savedFile = loadSaved(STORAGE_KEY.VETERANS, null);
  const looksRight = isPlainObject(savedFile) && Array.isArray(savedFile.veterans);
  if (looksRight) {
    setVeteranFile(savedFile);
  }
}

function useTestVeteranDump(veteranDump) {
  const parsed = parseVeteranDump(veteranDump, GAME_DATA);
  setVeteranFile({
    fileName: "test data",
    loadedAt: "test",
    veterans: parsed.veterans,
  });
}

/**
 * Make a section title button open and close its section.
 * @param {string} buttonId id of the button in index.html
 * @param {string} viewSetting the state.view setting that remembers whether it is open
 */
function connectSectionToggle(buttonId, viewSetting) {
  function toggleSection() {
    state.view[viewSetting] = !state.view[viewSetting];
    saveFiltersAndView();
    redrawFilterPanels();
  }
  document.getElementById(buttonId).addEventListener("click", toggleSection);
}

/**
 * Show script errors as a red box at the top of the page. Without this a bug
 * would only show as a half-drawn page, with the message hidden in the
 * browser's developer console.
 */
function showScriptErrorsOnPage() {
  function showError(message) {
    const errorBox = createElement("div", { class: "script-error" },
      "Something went wrong in the page: " + message + ". Try reloading the page (Ctrl+F5).");
    document.body.prepend(errorBox);
  }
  function onError(event) {
    showError(event.message);
  }
  function onUnhandledRejection(event) {
    const reason = event.reason;
    const message = reason && reason.message ? reason.message : String(reason);
    showError(message);
  }
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onUnhandledRejection);
}
