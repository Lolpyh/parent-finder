/**
 * The skill browser: a window listing white skill sparks with filters for
 * style, distance, ground and effect. Two modes:
 *   addToFilters  add skills to the preferred or required lists
 *   editSets      change which skills a skill set contains
 */

import { collection, ownerCount, skillTagsOfSpark } from "../data/collection.js";
import { DISTANCE_TAGS, EFFECT_TAGS, GROUND_TAGS, MAX_STARS, SKILL_TAG_INFO, STYLE_TAGS } from "../data/game-constants.js";
import { filtersChanged, redrawFilterPanels, state } from "../saving/state.js";
import { createRule, highestPriorityInUse } from "../search/filters.js";
import {
  isCustomSkillSet, resetSkillSet, saveCustomSkillSet, SKILL_SETS, skillSetByKey, skillSetSparkIds,
} from "../search/skill-sets.js";
import { createElement, debounce, replaceContent } from "../shared/dom.js";
import { toggleInList, wholeNumberBetween } from "../shared/helpers.js";
import { skillTagChips, toggleChip } from "../widgets/controls.js";

const SEARCH_DELAY_MS = 120;
const HIGHEST_PRIORITY_NUMBER = 9;
// In a tag filter, this value stands for "skills with no tag of this kind" ("No style").
const NO_TAG = 0;

/** What the browser shows. Kept between openings, except what openSkillBrowser resets. */
const browser = {
  mode: "addToFilters",
  setKey: "end",              // set being edited (editSets mode)
  onlyThisSet: false,         // editSets mode: list only the set's skills
  searchText: "",
  styleTags: [],              // chosen tag filters; NO_TAG = skills without such a tag
  distanceTags: [],
  groundTags: [],
  effectTags: [],
  targetScope: "inheritance", // which panel's lists the buttons add to (addToFilters mode)
  priority: 0,                // priority for skills added to the preferred list
  sortBy: "inheritance",      // "name", "mainParent" or "inheritance" (owner counts)
  ownedOnly: true,            // only skills some veteran has
};

/**
 * Open the skill browser.
 * @param {object} options
 *   mode         "addToFilters" (default) or "editSets"
 *   setKey       set to edit first
 *   styleTags    style tags to filter by at the start
 *   targetScope  "inheritance" or "mainParent"
 */
export function openSkillBrowser(options) {
  browser.mode = options.mode || "addToFilters";
  if (options.setKey) {
    browser.setKey = options.setKey;
  }
  if (options.targetScope) {
    browser.targetScope = options.targetScope;
  }
  browser.styleTags = options.styleTags ? options.styleTags.slice() : [];
  browser.distanceTags = [];
  browser.groundTags = [];
  browser.effectTags = [];
  browser.searchText = "";
  // when editing sets, every skill is a candidate, not just the ones you own
  browser.ownedOnly = browser.mode !== "editSets";
  browser.priority = highestPriorityInUse(state.filters[browser.targetScope].preferred);
  drawSkillBrowser();
  document.addEventListener("keydown", closeOnEscape);
}

export function closeSkillBrowser() {
  document.getElementById("dialog-root").replaceChildren();
  document.removeEventListener("keydown", closeOnEscape);
}

function closeOnEscape(event) {
  if (event.key === "Escape") {
    closeSkillBrowser();
  }
}

// ------------------------------------------------------------ which skills are listed

/**
 * Does a skill pass one tag filter row (style, distance or ground)?
 * Nothing chosen = pass. NO_TAG chosen = skills without any tag of the row also pass.
 */
function passesTagRow(skillTags, chosenTags, rowTags) {
  if (chosenTags.length === 0) {
    return true;
  }
  const hasNoTagOfRow = !skillTags.some((tag) => rowTags.includes(tag));
  if (chosenTags.includes(NO_TAG) && hasNoTagOfRow) {
    return true;
  }
  return skillTags.some((tag) => chosenTags.includes(tag));
}

function passesSearchText(spark) {
  const words = browser.searchText.toLowerCase().split(/\s+/).filter(Boolean);
  const name = spark.name.toLowerCase();
  return words.every((word) => name.includes(word));
}

function skillPassesBrowserFilters(spark) {
  const tags = skillTagsOfSpark(spark);
  if (browser.ownedOnly && ownerCount(spark.id, "inheritance") === 0) {
    return false;
  }
  if (!passesSearchText(spark)) {
    return false;
  }
  if (!passesTagRow(tags, browser.styleTags, STYLE_TAGS)) {
    return false;
  }
  if (!passesTagRow(tags, browser.distanceTags, DISTANCE_TAGS)) {
    return false;
  }
  if (!passesTagRow(tags, browser.groundTags, GROUND_TAGS)) {
    return false;
  }
  const passesEffects = browser.effectTags.length === 0 || tags.some((tag) => browser.effectTags.includes(tag));
  return passesEffects;
}

function compareListedSkills(first, second) {
  if (browser.sortBy !== "name") {
    const countDifference = ownerCount(second.id, browser.sortBy) - ownerCount(first.id, browser.sortBy);
    if (countDifference !== 0) {
      return countDifference;
    }
  }
  return first.name.localeCompare(second.name);
}

function listedSkills() {
  let skills = collection.skillSparks.filter(skillPassesBrowserFilters);
  if (browser.mode === "editSets" && browser.onlyThisSet) {
    const setSparkIds = skillSetSparkIds(browser.setKey);
    skills = skills.filter((spark) => setSparkIds.includes(spark.id));
  }
  return skills.sort(compareListedSkills);
}

// ------------------------------------------------------------ drawing

/** Draw the window again, keeping the scroll position and the typing position in the search box. */
function redrawKeepingPlace() {
  const activeElement = document.activeElement;
  const wasTypingInSearch = activeElement && activeElement.classList.contains("skill-search");
  const cursorPosition = wasTypingInSearch ? activeElement.selectionStart : 0;
  const scrollArea = document.querySelector(".dialog-body");
  const scrollTop = scrollArea ? scrollArea.scrollTop : 0;

  drawSkillBrowser();

  const newScrollArea = document.querySelector(".dialog-body");
  if (newScrollArea) {
    newScrollArea.scrollTop = scrollTop;
  }
  if (wasTypingInSearch) {
    const searchBox = document.querySelector(".skill-search");
    searchBox.focus();
    searchBox.setSelectionRange(cursorPosition, cursorPosition);
  }
}

function drawSkillBrowser() {
  const isEditingSets = browser.mode === "editSets";
  const skills = listedSkills();

  function closeOnBackdropClick(event) {
    if (event.target === backdrop) {
      closeSkillBrowser();
    }
  }

  const dialog = createElement("section", { class: "dialog", role: "dialog", "aria-modal": "true" },
    createElement("header", { class: "dialog-header" },
      createElement("h2", null, isEditingSets ? "Skill sets" : "Skill browser – white skill sparks"),
      createElement("button", { onclick: closeSkillBrowser }, "Close")),
    createElement("div", { class: "dialog-filters" },
      modeLine(),
      searchLine(),
      tagFilterLine("Style", STYLE_TAGS, browser.styleTags, "No style"),
      tagFilterLine("Distance", DISTANCE_TAGS, browser.distanceTags, "No distance"),
      tagFilterLine("Ground", GROUND_TAGS, browser.groundTags, "No ground"),
      tagFilterLine("Effect", EFFECT_TAGS, browser.effectTags, null),
      isEditingSets ? setInfoLine() : targetLine()),
    createElement("div", { class: "dialog-body" }, skillTable(skills)),
    createElement("footer", { class: "dialog-footer" },
      `${skills.length} skills shown.`,
      isEditingSets ? editSetsFooterButtons(skills) : addToFiltersFooterButtons(skills)));

  const backdrop = createElement("div", { class: "dialog-backdrop", onmousedown: closeOnBackdropClick }, dialog);
  replaceContent(document.getElementById("dialog-root"), backdrop);
}

function filterLine(label, ...contents) {
  return createElement("div", { class: "dialog-filter-line" },
    createElement("span", { class: "dialog-filter-label" }, label),
    contents);
}

function modeLine() {
  const isEditingSets = browser.mode === "editSets";
  function switchMode(newMode) {
    browser.mode = newMode;
    browser.ownedOnly = newMode !== "editSets";
    redrawKeepingPlace();
  }
  function setChoiceButton(skillSet) {
    let buttonClass = browser.setKey === skillSet.key ? "selected" : "";
    if (isCustomSkillSet(skillSet.key)) {
      buttonClass += " custom-skill-set";
    }
    function chooseSet() {
      browser.setKey = skillSet.key;
      redrawKeepingPlace();
    }
    return createElement("button", { class: buttonClass, onclick: chooseSet }, skillSet.label);
  }
  return filterLine("Mode",
    createElement("div", { class: "button-group" },
      createElement("button", {
        class: isEditingSets ? null : "selected",
        onclick: () => switchMode("addToFilters"),
      }, "Add to filters"),
      createElement("button", {
        class: isEditingSets ? "selected" : null,
        onclick: () => switchMode("editSets"),
      }, "Edit skill sets")),
    isEditingSets ? createElement("div", { class: "button-group" }, SKILL_SETS.map(setChoiceButton)) : null);
}

function applySearchText(event) {
  browser.searchText = event.target.value;
  redrawKeepingPlace();
}

function searchLine() {
  function onOwnedOnlyToggled(event) {
    browser.ownedOnly = event.target.checked;
    redrawKeepingPlace();
  }
  return filterLine("Search",
    createElement("input", {
      type: "text",
      class: "skill-search",
      placeholder: "Skill name…",
      value: browser.searchText,
      oninput: debounce(applySearchText, SEARCH_DELAY_MS),
    }),
    createElement("label", { class: "checkbox-label" },
      createElement("input", { type: "checkbox", checked: browser.ownedOnly, onchange: onOwnedOnlyToggled }),
      "Only skills my veterans have"));
}

/**
 * A row of tag chips that filter the list.
 * @param {string} label
 * @param {number[]} rowTags tags offered in this row
 * @param {number[]} chosenTags the browser's chosen tags for this row, changed in place
 * @param {string|null} noTagLabel label of the "no tag" chip, null for none
 */
function tagFilterLine(label, rowTags, chosenTags, noTagLabel) {
  function tagChip(tag, chipLabel, tooltip) {
    function toggle() {
      toggleInList(chosenTags, tag);
      redrawKeepingPlace();
    }
    return toggleChip(chipLabel, null, chosenTags.includes(tag), toggle, tooltip);
  }
  const chips = rowTags.map((tag) => tagChip(tag, SKILL_TAG_INFO[tag].label));
  if (noTagLabel) {
    chips.push(tagChip(NO_TAG, noTagLabel, `Skills without any ${label.toLowerCase()} tag`));
  }
  return filterLine(label, chips);
}

function targetLine() {
  function targetButton(scope, buttonLabel) {
    function chooseTarget() {
      browser.targetScope = scope;
      redrawKeepingPlace();
    }
    const buttonClass = browser.targetScope === scope ? "selected" : null;
    return createElement("button", { class: buttonClass, onclick: chooseTarget }, buttonLabel);
  }
  function onPriorityTyped(event) {
    browser.priority = wholeNumberBetween(event.target.value, 0, HIGHEST_PRIORITY_NUMBER);
  }
  return filterLine("Target",
    createElement("div", { class: "button-group" },
      targetButton("inheritance", "Inheritance"),
      targetButton("mainParent", "Main parent")),
    createElement("label", { class: "hint-text" }, "Priority for new preferred: ",
      createElement("input", {
        type: "number", class: "priority-box", min: 0, max: HIGHEST_PRIORITY_NUMBER,
        value: browser.priority, oninput: onPriorityTyped,
      })));
}

function setInfoLine() {
  const skillSet = skillSetByKey(browser.setKey);
  const isCustom = isCustomSkillSet(browser.setKey);
  const setSize = skillSetSparkIds(browser.setKey).length;
  const defaultTagLabel = SKILL_TAG_INFO[skillSet.tag].label;

  function resetToDefault() {
    if (!confirm(`Reset the ${skillSet.label} set to the default skills?`)) {
      return;
    }
    resetSkillSet(browser.setKey);
    afterSetChanged();
  }
  function toggleOnlyThisSet() {
    browser.styleTags = [];
    browser.distanceTags = [];
    browser.groundTags = [];
    browser.effectTags = [];
    browser.searchText = "";
    browser.onlyThisSet = !browser.onlyThisSet;
    redrawKeepingPlace();
  }

  return filterLine("Set",
    createElement("b", null, `${skillSet.label}: ${setSize} skills`),
    isCustom
      ? createElement("span", { class: "custom-set-note" }, "custom")
      : createElement("span", { class: "hint-text" }, `default (game tag ${defaultTagLabel})`),
    isCustom ? createElement("button", { class: "small", onclick: resetToDefault }, "Reset to default") : null,
    createElement("button", { class: "small", title: "Show only the skills in this set", onclick: toggleOnlyThisSet },
      browser.onlyThisSet ? "Show all skills" : "Show only this set"));
}

// ------------------------------------------------------------ table

function skillTable(skills) {
  function sortableHeading(label, sortKey, extraClass) {
    function sortByThis() {
      browser.sortBy = sortKey;
      redrawKeepingPlace();
    }
    const arrow = browser.sortBy === sortKey ? " ▾" : "";
    return createElement("th", { class: extraClass ? "sortable " + extraClass : "sortable", onclick: sortByThis }, label + arrow);
  }
  return createElement("table", { class: "skill-table" },
    createElement("thead", null,
      createElement("tr", null,
        sortableHeading("Skill", "name"),
        createElement("th", null, "Tags"),
        sortableHeading("Main", "mainParent", "number-column"),
        sortableHeading("Inh.", "inheritance", "number-column"),
        createElement("th", null, ""))),
    createElement("tbody", null, skills.map(skillRow)));
}

function skillRow(spark) {
  const isEditingSets = browser.mode === "editSets";
  const isMarked = isEditingSets
    ? skillSetSparkIds(browser.setKey).includes(spark.id)
    : isPreferred(spark.id) || isRequired(spark.id);
  let rowClass = isMarked ? "in-list" : "";
  if (ownerCount(spark.id, "inheritance") === 0) {
    rowClass += " not-owned";
  }
  return createElement("tr", { class: rowClass },
    createElement("td", null, spark.name),
    createElement("td", null, skillTagChips(spark)),
    createElement("td", { class: "number-column", title: "veterans with this spark on main" },
      ownerCount(spark.id, "mainParent")),
    createElement("td", { class: "number-column", title: "veterans with this spark in main or parents" },
      ownerCount(spark.id, "inheritance")),
    createElement("td", { class: "row-actions" }, isEditingSets ? setMembershipButton(spark) : filterButtons(spark)));
}

// ------------------------------------------------------------ add to filters mode

function targetFilters() {
  return state.filters[browser.targetScope];
}

function isPreferred(sparkId) {
  return targetFilters().preferred.some((preference) => preference.sparkId === sparkId);
}

function isRequired(sparkId) {
  return targetFilters().white.some((rule) => rule.sparkId === sparkId);
}

function afterFiltersChanged() {
  filtersChanged({ redrawPanels: true });
  redrawKeepingPlace();
}

function filterButtons(spark) {
  const scopeName = browser.targetScope === "inheritance" ? "inheritance" : "main";
  const preferred = isPreferred(spark.id);
  const required = isRequired(spark.id);

  function togglePreferred() {
    const filters = targetFilters();
    if (preferred) {
      filters.preferred = filters.preferred.filter((preference) => preference.sparkId !== spark.id);
    } else {
      filters.preferred.push({ sparkId: spark.id, priority: browser.priority });
    }
    afterFiltersChanged();
  }
  function toggleRequired() {
    const filters = targetFilters();
    if (required) {
      filters.white = filters.white.filter((rule) => rule.sparkId !== spark.id);
    } else {
      filters.white.push(createRule(spark.id, MAX_STARS[browser.targetScope]));
    }
    afterFiltersChanged();
  }

  return [
    createElement("button", {
      class: preferred ? "small selected" : "small",
      title: preferred ? "Remove from preferred" : `Add to preferred (${scopeName})`,
      onclick: togglePreferred,
    }, preferred ? "✓ Preferred" : "+ Preferred"),
    createElement("button", {
      class: required ? "small selected" : "small",
      title: required ? "Remove from required" : "Add as required (1★ or more)",
      onclick: toggleRequired,
    }, required ? "✓ Required" : "+ Required"),
  ];
}

function addToFiltersFooterButtons(skills) {
  function addAllShown() {
    const preferences = targetFilters().preferred;
    let addedCount = 0;
    for (const spark of skills) {
      if (!isPreferred(spark.id)) {
        preferences.push({ sparkId: spark.id, priority: browser.priority });
        addedCount++;
      }
    }
    if (addedCount > 0) {
      afterFiltersChanged();
    }
  }
  function removeAllShown() {
    const shownIds = new Set(skills.map((spark) => spark.id));
    const filters = targetFilters();
    filters.preferred = filters.preferred.filter((preference) => !shownIds.has(preference.sparkId));
    afterFiltersChanged();
  }
  return [
    createElement("button", { class: "primary", onclick: addAllShown }, `Add all shown to preferred (P${browser.priority})`),
    createElement("button", { onclick: removeAllShown }, "Remove shown from preferred"),
    createElement("span", { class: "push-right" }),
    createElement("span", { class: "hint-text" },
      "Style tags come from the game data: general skills that also suit a style have no style tag."),
  ];
}

// ------------------------------------------------------------ edit sets mode

function afterSetChanged() {
  redrawFilterPanels();   // the set buttons show the set sizes
  redrawKeepingPlace();
}

/** Change the edited set: `change` gets the set as a Set of spark ids to add to or delete from. */
function changeEditedSet(change) {
  const sparkIds = new Set(skillSetSparkIds(browser.setKey));
  change(sparkIds);
  saveCustomSkillSet(browser.setKey, [...sparkIds]);
  afterSetChanged();
}

function setMembershipButton(spark) {
  const isInSet = skillSetSparkIds(browser.setKey).includes(spark.id);
  function toggleMembership() {
    changeEditedSet((sparkIds) => {
      if (isInSet) {
        sparkIds.delete(spark.id);
      } else {
        sparkIds.add(spark.id);
      }
    });
  }
  return createElement("button", { class: isInSet ? "small selected" : "small", onclick: toggleMembership },
    isInSet ? "✓ In set" : "+ Add to set");
}

function editSetsFooterButtons(skills) {
  function addAllShown() {
    changeEditedSet((sparkIds) => skills.forEach((spark) => sparkIds.add(spark.id)));
  }
  function removeAllShown() {
    changeEditedSet((sparkIds) => skills.forEach((spark) => sparkIds.delete(spark.id)));
  }
  return [
    createElement("button", { class: "primary", onclick: addAllShown }, "Add all shown to set"),
    createElement("button", { onclick: removeAllShown }, "Remove shown from set"),
    createElement("span", { class: "push-right" }),
    createElement("span", { class: "hint-text" }, "Sets are saved in this browser. Export saves them to a file."),
  ];
}
