/**
 * What the user has chosen (filters, view settings, presets, icon names) and
 * saving it in the browser.
 *
 * Redrawing: the drawing functions live in modules that import this one. So that
 * modules do not import each other in a circle, app.js hands the drawing
 * functions to this module at start-up (registerRedrawFunctions), and the rest
 * of the page asks for a redraw through filtersChanged() and the redraw functions.
 */

import { createDefaultFilters } from "../search/filters.js";
import { deepCopy, isPlainObject, mergeWithDefaults } from "../shared/helpers.js";
import { upgradeSavedFilters, upgradeSavedView } from "./saved-format-upgrade.js";
import { loadSaved, save, STORAGE_KEY } from "./storage.js";

/** How many result cards are shown before the "Show more" button. */
export const RESULTS_PER_PAGE = 40;

const DEFAULT_VIEW = {
  cardFocus: "inheritance",   // sparks the cards show: inheritance, mainParent, parent1 or parent2
  filtersOpen: true,
  charactersOpen: true,
  presetName: "",             // the preset chosen in the menu
  hideRaceSparks: false,
  skillSetPriority: 0,        // priority given to skills added with a skill set button
};

export const state = {
  filters: createDefaultFilters(),
  view: deepCopy(DEFAULT_VIEW),
  visibleResultCount: RESULTS_PER_PAGE,
  presets: {},                     // preset name -> filters
  iconNames: {},                   // favourite icon value -> your own name for it
  cardFocusOverrides: new Map(),   // veteran id -> focus picked on that one card (not saved)
};

export function loadStateFromStorage() {
  const saved = loadSaved(STORAGE_KEY.FILTERS_AND_VIEW, {});
  // the first version of the page saved the view settings as "ui"
  const savedView = saved.view || saved.ui;
  state.filters = filtersFromSaved(saved.filters);
  state.view = mergeWithDefaults(DEFAULT_VIEW, upgradeSavedView(savedView));
  state.presets = presetsFromSaved(loadSaved(STORAGE_KEY.PRESETS, {}));
  state.iconNames = loadSaved(STORAGE_KEY.ICON_NAMES, {});
}

/** Saved or imported filters in today's format, with missing settings at their default. */
export function filtersFromSaved(savedFilters) {
  return mergeWithDefaults(createDefaultFilters(), upgradeSavedFilters(savedFilters));
}

/** Presets from storage or a settings file: { name: filters }. Broken entries are dropped. */
export function presetsFromSaved(savedPresets) {
  const presets = {};
  if (!isPlainObject(savedPresets)) {
    return presets;
  }
  for (const [name, savedFilters] of Object.entries(savedPresets)) {
    if (isPlainObject(savedFilters)) {
      presets[name] = filtersFromSaved(savedFilters);
    }
  }
  return presets;
}

export function saveFiltersAndView() {
  save(STORAGE_KEY.FILTERS_AND_VIEW, { filters: state.filters, view: state.view });
}

export function savePresets() {
  save(STORAGE_KEY.PRESETS, state.presets);
}

export function saveIconNames() {
  save(STORAGE_KEY.ICON_NAMES, state.iconNames);
}

/** Use another set of filters (a preset, or the defaults). */
export function replaceFilters(newFilters, presetName) {
  state.filters = newFilters;
  state.view.presetName = presetName;
  redrawHeader();
  filtersChanged({ redrawPanels: true });
}

// ------------------------------------------------------------ redrawing

let redrawFunctions = null;

/**
 * Called once by app.js.
 * @param {{header: Function, characterFilter: Function, filterPanels: Function, results: Function}} functions
 */
export function registerRedrawFunctions(functions) {
  redrawFunctions = functions;
}

export function redrawHeader() {
  redrawFunctions.header();
}

/** The include/exclude panel and the three filter panels. */
export function redrawFilterPanels() {
  redrawFunctions.characterFilter();
  redrawFunctions.filterPanels();
}

export function redrawResults() {
  redrawFunctions.results();
}

export function redrawEverything() {
  redrawHeader();
  redrawFilterPanels();
  redrawResults();
}

/**
 * Call after any filter change: saves the filters, goes back to the first page
 * of results and redraws them.
 * @param {{redrawPanels: boolean}} options redrawPanels: rows were added or
 *   removed (or a choice changed what a panel shows), so the panels are drawn again
 */
export function filtersChanged({ redrawPanels }) {
  state.visibleResultCount = RESULTS_PER_PAGE;
  saveFiltersAndView();
  if (redrawPanels) {
    redrawFilterPanels();
  }
  redrawResults();
}
