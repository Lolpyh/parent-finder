/**
 * The results area: count, the toolbar (focus, sorting, display options),
 * the explanation line and the result cards.
 */

import { collection, hasVeterans } from "../data/collection.js";
import { filtersChanged, redrawResults, RESULTS_PER_PAGE, saveFiltersAndView, state } from "../saving/state.js";
import { hasOldSavedVeterans } from "../saving/storage.js";
import { welcomeScreen } from "../saving/veteran-file.js";
import { FILTER_SCOPES, sparksToHighlight } from "../search/filters.js";
import { DEFAULT_SORT_KEY, searchVeterans, SORT_OPTIONS } from "../search/search.js";
import { createElement, replaceContent } from "../shared/dom.js";
import { veteranCard } from "./veteran-card.js";

const CARD_FOCUS_CHOICES = [
  { scope: "inheritance", label: "All sparks" },
  { scope: "mainParent", label: "Main" },
  { scope: "parent1", label: "Parent 1" },
  { scope: "parent2", label: "Parent 2" },
];

export function drawResults() {
  const resultsArea = document.getElementById("results");
  if (!hasVeterans()) {
    replaceContent(resultsArea, welcomeScreen(hasOldSavedVeterans()));
    return;
  }

  const filters = state.filters;
  const results = searchVeterans(collection.database, filters);
  const highlights = sparksToHighlight(filters);
  const preferredTotals = countPreferredByPriority(filters);
  const shownResults = results.slice(0, state.visibleResultCount);
  const hiddenCount = results.length - shownResults.length;

  replaceContent(resultsArea,
    createElement("div", { class: "results-heading" },
      createElement("h2", null, "Results"),
      createElement("span", { class: "result-count" }, `${results.length} of ${collection.database.veterans.length} veterans`)),
    toolbar(filters),
    createElement("p", { class: "results-explanation" },
      sortExplanation(filters, preferredTotals.length > 0),
      " Gold border = required filter, P# = preferred priority, ",
      createElement("span", { class: "main-parent-stars" }, "(n★)"),
      " = stars on the main parent."),
    createElement("div", { class: "result-cards" },
      shownResults.length > 0
        ? shownResults.map((result) => veteranCard(result, highlights, preferredTotals))
        : createElement("p", { class: "no-results" }, "No veterans match these filters.")),
    hiddenCount > 0 ? showMoreButton(hiddenCount) : null);
}

/** How many preferred skills each priority group has, both lists together. Index = priority. */
function countPreferredByPriority(filters) {
  const totals = [];
  for (const scope of FILTER_SCOPES) {
    for (const preference of filters[scope].preferred) {
      totals[preference.priority] = (totals[preference.priority] || 0) + 1;
    }
  }
  return totals;
}

function sortExplanation(filters, hasPreferred) {
  const sortOption = SORT_OPTIONS[filters.sort.key] || SORT_OPTIONS[DEFAULT_SORT_KEY];
  const sortName = sortOption.label.toLowerCase();
  const direction = filters.sort.descending ? "(descending)." : "(ascending).";
  if (!hasPreferred) {
    return `Sorted by ${sortName} ${direction}`;
  }
  if (filters.sort.preferredStarsTiebreak) {
    return `Sorted by preferred matches and their stars (P0 matches, P0 stars, then P1…), then ${sortName} ${direction}`;
  }
  return `Sorted by preferred matches (P0, then P1…), then ${sortName} ${direction}`;
}

function toolbar(filters) {
  return createElement("div", { class: "results-toolbar" },
    createElement("div", { class: "toolbar-group" },
      createElement("span", { class: "toolbar-label" }, "Default focus"),
      focusChoice()),
    createElement("div", { class: "toolbar-group" },
      createElement("span", { class: "toolbar-label" }, "Sort by"),
      sortControls(filters.sort)),
    checkbox("Tiebreak by preferred stars", filters.sort.preferredStarsTiebreak, onTiebreakToggled,
      "Within each priority group, more matched stars rank higher"),
    checkbox("Hide race sparks", state.view.hideRaceSparks, onHideRacesToggled));
}

function focusChoice() {
  function focusButton(choice) {
    function chooseFocus() {
      state.view.cardFocus = choice.scope;
      state.cardFocusOverrides.clear();
      saveFiltersAndView();
      redrawResults();
    }
    const isSelected = state.view.cardFocus === choice.scope;
    return createElement("button", { class: isSelected ? "selected" : null, onclick: chooseFocus }, choice.label);
  }
  return createElement("div", { class: "button-group" }, CARD_FOCUS_CHOICES.map(focusButton));
}

function sortControls(sortSettings) {
  function onSortChosen(event) {
    sortSettings.key = event.target.value;
    filtersChanged({ redrawPanels: false });
  }
  function toggleDirection() {
    sortSettings.descending = !sortSettings.descending;
    filtersChanged({ redrawPanels: false });
  }
  const sortMenu = createElement("select", { onchange: onSortChosen },
    Object.entries(SORT_OPTIONS).map(([key, option]) =>
      createElement("option", { value: key, selected: sortSettings.key === key }, option.label)));

  return createElement("div", { class: "sort-controls" },
    sortMenu,
    createElement("button", { title: "Toggle ascending / descending", onclick: toggleDirection },
      sortSettings.descending ? "↓" : "↑"));
}

function checkbox(labelText, isChecked, onToggle, tooltip) {
  return createElement("label", { class: "checkbox-label", title: tooltip },
    createElement("input", { type: "checkbox", checked: isChecked, onchange: onToggle }),
    labelText);
}

function onTiebreakToggled(event) {
  state.filters.sort.preferredStarsTiebreak = event.target.checked;
  filtersChanged({ redrawPanels: false });
}

function onHideRacesToggled(event) {
  state.view.hideRaceSparks = event.target.checked;
  saveFiltersAndView();
  redrawResults();
}

function showMoreButton(hiddenCount) {
  function showMore() {
    state.visibleResultCount += RESULTS_PER_PAGE;
    redrawResults();
  }
  return createElement("div", { class: "show-more" },
    createElement("button", { onclick: showMore }, `Show more (${hiddenCount} left)`));
}
