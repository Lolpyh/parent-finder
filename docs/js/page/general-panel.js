/**
 * The "General criteria" panel: training scenario, favourite icon, minimums
 * and total star counts.
 */

import { collection } from "../data/collection.js";
import { GAME_DATA } from "../data/generated/game-data.js";
import { filtersChanged, redrawFilterPanels, redrawResults, saveIconNames, state } from "../saving/state.js";
import { createElement } from "../shared/dom.js";
import { toggleInList } from "../shared/helpers.js";
import { numberField, toggleChip } from "../widgets/controls.js";
import { favouriteIconImage, favouriteIconNumber } from "../widgets/images.js";

export function generalCriteriaPanel() {
  const general = state.filters.general;
  const onNumberChanged = () => filtersChanged({ redrawPanels: false });

  return createElement("section", { class: "panel", id: "general-panel" },
    createElement("h2", null, "General criteria"),

    createElement("h3", { class: "panel-subheading" }, "Training scenario"),
    scenarioChips(general),

    createElement("h3", { class: "panel-subheading" }, "In-game favourite icon",
      createElement("button", {
        class: "quiet small",
        title: "Give the icons your own names (optional)",
        onclick: nameFavouriteIcons,
      }, "✎ name icons")),
    favouriteIconChips(general),

    createElement("h3", { class: "panel-subheading" }, "Minimums"),
    createElement("div", { class: "two-columns" },
      numberField("Min G1 wins", general, "minG1Wins", onNumberChanged),
      numberField("Min wins", general, "minWins", onNumberChanged),
      numberField("Min rank score", general, "minRankScore", onNumberChanged),
      numberField("Min white spark count", general, "minWhiteSparkCount", onNumberChanged)),

    createElement("h3", { class: "panel-subheading" }, "Total star count (inheritance)"),
    createElement("div", { class: "two-columns" },
      numberField("Total Blue ★", general.minTotalStars, "blue", onNumberChanged, "blue"),
      numberField("Total Pink ★", general.minTotalStars, "pink", onNumberChanged, "pink"),
      numberField("Total Green ★", general.minTotalStars, "green", onNumberChanged, "green"),
      numberField("Total White ★", general.minTotalStars, "white", onNumberChanged)));
}

/** How many loaded veterans have each value. Keys keep their type (null stays null). */
function countVeteransBy(valueOf) {
  const counts = new Map();
  for (const veteran of collection.database.veterans) {
    const value = valueOf(veteran.source);
    counts.set(value, (counts.get(value) || 0) + 1);
  }
  return counts;
}

function scenarioChips(general) {
  const scenarioCounts = countVeteransBy((veteran) => veteran.scenarioId);
  const scenarioIds = [...scenarioCounts.keys()].sort((first, second) => first - second);

  function scenarioChip(scenarioId) {
    const name = GAME_DATA.scenarios[scenarioId] || "Scenario " + scenarioId;
    const isOn = general.scenarioIds.includes(scenarioId);
    function toggle() {
      toggleInList(general.scenarioIds, scenarioId);
      filtersChanged({ redrawPanels: true });
    }
    return toggleChip(name, scenarioCounts.get(scenarioId), isOn, toggle);
  }

  return createElement("div", { class: "chip-list" }, scenarioIds.map(scenarioChip));
}

/** Favourite icon values in use; "no icon" (null) first. */
function iconValuesInUse(iconCounts) {
  const values = [...iconCounts.keys()];
  const noIconFirst = (value) => (value === null ? -1 : value);
  return values.sort((first, second) => noIconFirst(first) - noIconFirst(second));
}

function favouriteIconChips(general) {
  const iconCounts = countVeteransBy((veteran) => veteran.favouriteIcon);

  function iconChip(iconValue) {
    const isOn = general.favouriteIcons.includes(iconValue);
    let label;
    let tooltip;
    if (iconValue === null) {
      label = "No icon";
      tooltip = "Veterans without an icon";
    } else {
      label = state.iconNames[iconValue] || null;
      tooltip = "Favourite icon " + favouriteIconNumber(iconValue);
      if (label) {
        tooltip += ": " + label;
      }
    }
    function toggle() {
      toggleInList(general.favouriteIcons, iconValue);
      filtersChanged({ redrawPanels: true });
    }
    return toggleChip(
      [favouriteIconImage(iconValue), label ? createElement("span", null, label) : null],
      iconCounts.get(iconValue), isOn, toggle, tooltip);
  }

  return createElement("div", { class: "chip-list favourite-icon-chips" }, iconValuesInUse(iconCounts).map(iconChip));
}

/** Ask a name for each favourite icon in use. Cancel stops asking. */
function nameFavouriteIcons() {
  const iconCounts = countVeteransBy((veteran) => veteran.favouriteIcon);
  for (const iconValue of iconValuesInUse(iconCounts)) {
    if (iconValue === null) {
      continue;
    }
    const currentName = state.iconNames[iconValue] || "";
    const typedName = prompt(`Name for favourite icon ${favouriteIconNumber(iconValue)} (empty = icon only):`, currentName);
    if (typedName === null) {
      break;
    }
    if (typedName.trim()) {
      state.iconNames[iconValue] = typedName.trim();
    } else {
      delete state.iconNames[iconValue];
    }
  }
  saveIconNames();
  redrawFilterPanels();
  redrawResults();
}
