/**
 * The "General criteria" panel: training scenario, favourite icon, memo,
 * minimums and total star counts.
 */

import { collection } from "../data/collection.js";
import { GAME_DATA } from "../data/generated/game-data.js";
import { filtersChanged, redrawFilterPanels, redrawResults, saveIconNames, state } from "../saving/state.js";
import { memoTag } from "../search/filters.js";
import { createElement } from "../shared/dom.js";
import { toggleInList } from "../shared/helpers.js";
import { numberField, toggleChip } from "../widgets/controls.js";
import { favouriteIconImage, favouriteIconNumber } from "../widgets/images.js";
import { searchDropdown } from "../widgets/search-dropdown.js";

const NO_MEMO_NAME = "No memo";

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

    createElement("h3", { class: "panel-subheading" }, "In-game memo",
      createElement("span", { class: "hint-text" }, "any of these")),
    memoPicker(general),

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

/**
 * The memo tags of the loaded veterans, for the memo picker.
 * @returns {Map<string, {name: string, count: number}>} tag -> shown name and veteran count.
 *   The shown name is the memo as written on the first veteran with that tag.
 */
function memoTagsInUse() {
  const tags = new Map();
  for (const veteran of collection.database.veterans) {
    const tag = memoTag(veteran.source.memo);
    const existing = tags.get(tag);
    if (existing) {
      existing.count += 1;
    } else {
      tags.set(tag, { name: memoTagName(tag, veteran.source.memo), count: 1 });
    }
  }
  return tags;
}

/** What a memo tag is called on the page: the memo as written, or "No memo". */
function memoTagName(tag, writtenMemo) {
  if (tag === "") {
    return NO_MEMO_NAME;
  }
  return writtenMemo.trim();
}

/** Memo tags for the search list: "No memo" first, the rest in name order (CM9 before CM10). */
function memoDropdownItems(tagsInUse) {
  const items = [];
  for (const [tag, tagInfo] of tagsInUse) {
    items.push({ id: tag, name: tagInfo.name, count: tagInfo.count });
  }
  function noMemoFirstThenByName(first, second) {
    if (first.id === "") {
      return -1;
    }
    if (second.id === "") {
      return 1;
    }
    return first.name.localeCompare(second.name, undefined, { numeric: true, sensitivity: "base" });
  }
  return items.sort(noMemoFirstThenByName);
}

/** Chosen memo tags as removable chips, plus a search list to add more. */
function memoPicker(general) {
  const tagsInUse = memoTagsInUse();

  function addTag(item) {
    if (!general.memoTags.includes(item.id)) {
      general.memoTags.push(item.id);
    }
    filtersChanged({ redrawPanels: true });
  }

  function chosenChip(tag) {
    // A tag chosen earlier may be missing from a newer veteran file: show the tag itself.
    const tagInfo = tagsInUse.get(tag);
    const name = tagInfo ? tagInfo.name : tag;
    function removeTag() {
      toggleInList(general.memoTags, tag);
      filtersChanged({ redrawPanels: true });
    }
    return createElement("span", { class: "chosen-memo" },
      name,
      createElement("button", { title: "Remove", onclick: removeTag }, "✕"));
  }

  return createElement("div", { class: "memo-picker" },
    general.memoTags.map(chosenChip),
    createElement("div", { class: "memo-picker-add" },
      searchDropdown(memoDropdownItems(tagsInUse), {
        placeholder: "+ Add memo",
        isTaken: (tag) => general.memoTags.includes(tag),
        onPick: addTag,
      })));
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
