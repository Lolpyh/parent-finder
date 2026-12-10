/**
 * The bar at the top: title, loaded file, search box, presets and tools.
 */

import { collection, hasVeterans } from "../data/collection.js";
import { exportSettings, importSettings } from "../saving/settings-file.js";
import {
  filtersChanged, filtersFromSaved, redrawHeader, replaceFilters, saveFiltersAndView, savePresets, state,
} from "../saving/state.js";
import { chooseVeteranFile } from "../saving/veteran-file.js";
import { createDefaultFilters } from "../search/filters.js";
import { createElement, debounce, replaceContent } from "../shared/dom.js";
import { deepCopy } from "../shared/helpers.js";
import { openSkillBrowser } from "./skill-browser.js";

const SEARCH_DELAY_MS = 150;

export function drawPageHeader() {
  const header = document.getElementById("page-header");
  if (!hasVeterans()) {
    replaceContent(header,
      createElement("h1", null, "Parent Finder"),
      createElement("span", { class: "loaded-file-info" }, "No veterans loaded"),
      loadFileButton());
    return;
  }
  replaceContent(header,
    createElement("h1", null, "Parent Finder"),
    loadedFileInfo(),
    loadFileButton(),
    searchBox(),
    presetControls(),
    createElement("button", { onclick: () => openSkillBrowser({}) }, "Skill browser"),
    createElement("button", { class: "danger", onclick: resetFilters }, "Reset filters"));
}

function loadedFileInfo() {
  const veteranFile = collection.veteranFile;
  const veteranCount = collection.database.veterans.length;
  return createElement("span", { class: "loaded-file-info", title: "Loaded " + veteranFile.loadedAt },
    `${veteranCount} veterans · ${veteranFile.fileName}`);
}

function loadFileButton() {
  return createElement("button", {
    class: "small",
    title: "Load a new veteran JSON (replaces the current one)",
    onclick: chooseVeteranFile,
  }, "Load JSON…");
}

function applySearchText(event) {
  state.filters.general.searchText = event.target.value;
  filtersChanged({ redrawPanels: false });
}

function searchBox() {
  return createElement("div", { class: "header-search" },
    createElement("input", {
      type: "search",
      placeholder: "Search name, outfit, memo or spark…",
      value: state.filters.general.searchText,
      oninput: debounce(applySearchText, SEARCH_DELAY_MS),
    }));
}

function presetControls() {
  const presetNames = Object.keys(state.presets).sort();
  const presetMenu = createElement("select", { onchange: onPresetChosen },
    createElement("option", { value: "" }, "Presets…"),
    presetNames.map((name) => createElement("option", { value: name, selected: name === state.view.presetName }, name)));

  return createElement("div", { class: "preset-controls" },
    presetMenu,
    createElement("button", { title: "Save current filters as a preset", onclick: savePreset }, "Save"),
    createElement("button", { class: "quiet", title: "Delete the selected preset", onclick: deletePreset }, "Delete"),
    createElement("button", {
      class: "quiet",
      title: "Download presets, skill sets and icon names as a file",
      onclick: exportSettings,
    }, "Export"),
    createElement("button", {
      class: "quiet",
      title: "Load presets, skill sets and icon names from an exported file",
      onclick: importSettings,
    }, "Import"));
}

function onPresetChosen(event) {
  const presetName = event.target.value;
  const preset = state.presets[presetName];
  if (!preset) {
    return;
  }
  replaceFilters(filtersFromSaved(deepCopy(preset)), presetName);
}

function savePreset() {
  const typedName = prompt("Preset name:", state.view.presetName || "");
  const presetName = (typedName || "").trim();
  if (!presetName) {
    return;
  }
  const overwritesAnother = state.presets[presetName] && presetName !== state.view.presetName;
  if (overwritesAnother && !confirm(`Overwrite preset "${presetName}"?`)) {
    return;
  }
  state.presets[presetName] = deepCopy(state.filters);
  savePresets();
  state.view.presetName = presetName;
  saveFiltersAndView();
  redrawHeader();
}

function deletePreset() {
  const presetName = state.view.presetName;
  if (!presetName || !state.presets[presetName]) {
    return;
  }
  if (!confirm(`Delete preset "${presetName}"?`)) {
    return;
  }
  delete state.presets[presetName];
  savePresets();
  state.view.presetName = "";
  saveFiltersAndView();
  redrawHeader();
}

function resetFilters() {
  replaceFilters(createDefaultFilters(), "");
}
