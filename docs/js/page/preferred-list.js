/**
 * The "Preferred White Factors" part of a filter panel: skills that only sort
 * the results (see search.js), with priority groups P0, P1... and the skill
 * set buttons that add a whole group of skills at once.
 */

import { collection, ownerCount } from "../data/collection.js";
import { filtersChanged, saveFiltersAndView, state } from "../saving/state.js";
import { highestPriorityInUse } from "../search/filters.js";
import { isCustomSkillSet, SKILL_SETS, skillSetSparkIds, STYLE_SET_COUNT } from "../search/skill-sets.js";
import { createElement } from "../shared/dom.js";
import { wholeNumberBetween } from "../shared/helpers.js";
import { skillTagChips, skillTagLabels, sparkDot } from "../widgets/controls.js";
import { searchDropdown } from "../widgets/search-dropdown.js";
import { openSkillBrowser } from "./skill-browser.js";

const HIGHEST_PRIORITY_NUMBER = 9;

/**
 * Search list entries for sparks that at least one veteran has in this scope,
 * with their style and distance tags and how many veterans have them.
 */
export function sparkItems(sparkList, scope) {
  const items = [];
  for (const spark of sparkList) {
    const count = ownerCount(spark.id, scope);
    if (count === 0) {
      continue;
    }
    items.push({
      id: spark.id,
      name: spark.name,
      kind: spark.kind,
      detail: skillTagLabels(spark, ["style", "distance"]).join(", "),
      count,
    });
  }
  return items;
}

/**
 * Add the skills of a set to the preferred list, at the priority chosen next to
 * the set buttons. Only skills that some veteran has in this scope are added.
 */
function addSkillSetToPreferred(scope, setKey) {
  const preferences = state.filters[scope].preferred;
  const alreadyListed = new Set(preferences.map((preference) => preference.sparkId));
  for (const sparkId of skillSetSparkIds(setKey)) {
    if (!alreadyListed.has(sparkId) && ownerCount(sparkId, scope) > 0) {
      preferences.push({ sparkId, priority: state.view.skillSetPriority });
    }
  }
  filtersChanged({ redrawPanels: true });
}

/** @param {string} scope "inheritance" or "mainParent" */
export function preferredSection(scope) {
  const preferences = state.filters[scope].preferred;
  const isListed = (sparkId) => preferences.some((preference) => preference.sparkId === sparkId);

  function addPreference(item) {
    if (isListed(item.id)) {
      return;
    }
    preferences.push({ sparkId: item.id, priority: highestPriorityInUse(preferences) });
    filtersChanged({ redrawPanels: true });
  }

  function clearList() {
    if (confirm("Clear the preferred list?")) {
      preferences.length = 0;
      filtersChanged({ redrawPanels: true });
    }
  }

  return createElement("div", { class: "rule-section preferred-section" },
    createElement("div", { class: "rule-section-heading" },
      "Preferred White Factors",
      createElement("span", { class: "hint-text" }, "sort only: priority group, then match count"),
      createElement("span", { class: "push-right" }),
      preferences.length > 0 ? createElement("button", { class: "quiet small", onclick: clearList }, "Clear") : null),
    searchDropdown(sparkItems(collection.whiteSparks, scope), {
      placeholder: "Find white factors to prefer…",
      keepOpenAfterPick: true,
      isTaken: isListed,
      onPick: addPreference,
    }),
    skillSetTools(),
    createElement("div", { class: "skill-set-row" },
      SKILL_SETS.slice(0, STYLE_SET_COUNT).map((skillSet) => skillSetButton(scope, skillSet))),
    createElement("div", { class: "skill-set-row" },
      SKILL_SETS.slice(STYLE_SET_COUNT).map((skillSet) => skillSetButton(scope, skillSet))),
    preferences.map((preference, index) => preferenceRow(scope, preference, index)));
}

/** "Skill sets  add at P[0]  ✎ Edit sets" */
function skillSetTools() {
  function onPriorityTyped(event) {
    state.view.skillSetPriority = wholeNumberBetween(event.target.value, 0, HIGHEST_PRIORITY_NUMBER);
    saveFiltersAndView();
  }
  return createElement("div", { class: "skill-set-tools" },
    createElement("span", { class: "skill-set-tools-label" }, "Skill sets"),
    createElement("label", { class: "priority-input" }, "add at ",
      createElement("b", null, "P"),
      createElement("input", {
        type: "number", min: 0, max: HIGHEST_PRIORITY_NUMBER,
        value: state.view.skillSetPriority,
        title: "Priority given to skills added from a set",
        oninput: onPriorityTyped,
      })),
    createElement("span", { class: "push-right" }),
    createElement("button", {
      class: "quiet small",
      title: "Choose which skills each set contains",
      onclick: () => openSkillBrowser({ mode: "editSets", setKey: "end" }),
    }, "✎ Edit sets"));
}

function skillSetButton(scope, skillSet) {
  const sparkIds = skillSetSparkIds(skillSet.key);
  const usableCount = sparkIds.filter((sparkId) => ownerCount(sparkId, scope) > 0).length;
  const isCustom = isCustomSkillSet(skillSet.key);
  const tooltip = `Add the ${skillSet.label} skill set to preferred at P${state.view.skillSetPriority}: ` +
    `${usableCount} of its ${sparkIds.length} skills are in your veterans` +
    (isCustom ? " (custom set)" : " (default set)");

  return createElement("button", {
    class: isCustom ? "small skill-set-button custom-skill-set" : "small skill-set-button",
    title: tooltip,
    onclick: () => addSkillSetToPreferred(scope, skillSet.key),
  },
  skillSet.label,
  createElement("span", { class: "chip-count" }, usableCount));
}

/** One preferred skill: name, tags, how many have it, priority box and remove button. */
function preferenceRow(scope, preference, index) {
  const preferences = state.filters[scope].preferred;
  const spark = collection.database.sparks.get(preference.sparkId);
  const ownerCountTooltip = scope === "mainParent"
    ? "veterans with this spark on main"
    : "veterans with this spark in main or parents";

  function onPriorityTyped(event) {
    preference.priority = wholeNumberBetween(event.target.value, 0, HIGHEST_PRIORITY_NUMBER);
    filtersChanged({ redrawPanels: false });
  }

  function removePreference() {
    preferences.splice(index, 1);
    filtersChanged({ redrawPanels: true });
  }

  return createElement("div", { class: "preference-row" },
    createElement("span", { class: "preference-name" },
      sparkDot(spark ? spark.kind : "skill"),
      createElement("span", { class: "preference-name-text" }, spark ? spark.name : "#" + preference.sparkId),
      spark ? skillTagChips(spark, ["style", "distance"]) : null),
    createElement("span", { class: "owner-count", title: ownerCountTooltip },
      ownerCount(preference.sparkId, scope) + " have"),
    createElement("label", { class: "priority-input" },
      createElement("b", null, "P"),
      createElement("input", {
        type: "number", min: 0, max: HIGHEST_PRIORITY_NUMBER,
        value: preference.priority,
        title: "Priority group: P0 counts before P1, and so on",
        oninput: onPriorityTyped,
      })),
    createElement("button", { class: "quiet danger small", title: "Remove", onclick: removePreference }, "✕"));
}
