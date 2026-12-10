/**
 * The "Property filters" area: the inheritance and main parent panels with
 * their blue / pink / green / white rule rows, and the general criteria panel.
 */

import { collection, hasVeterans } from "../data/collection.js";
import { MAX_STARS } from "../data/game-constants.js";
import { filtersChanged, state } from "../saving/state.js";
import { ANY_SPARK, createRule } from "../search/filters.js";
import { createElement, replaceContent } from "../shared/dom.js";
import { andOrToggle } from "../widgets/controls.js";
import { searchDropdown } from "../widgets/search-dropdown.js";
import { starRange } from "../widgets/star-range.js";
import { generalCriteriaPanel } from "./general-panel.js";
import { preferredSection, sparkItems } from "./preferred-list.js";

const PANEL_INFO = {
  inheritance: {
    elementId: "inheritance-panel",
    title: "Inheritance factors",
    hint: "Veteran + its two parents, stars summed (1–9). This is what counts when you use the veteran as a parent. " +
      "Rows are required together; OR accepts either adjacent row.",
  },
  mainParent: {
    elementId: "main-parent-panel",
    title: "Main parent factors",
    hint: "The veteran's own sparks only (1–3). When the veteran is a grandparent, only these pass on.",
  },
};

const RULE_SECTION_INFO = {
  blue: { title: "Blue Factors (Stats)", addLabel: "Add Blue Factor" },
  pink: { title: "Pink Factors (Aptitude)", addLabel: "Add Pink Factor" },
  green: { title: "Green Factors (Unique)", addLabel: "Add Green Factor" },
  white: { title: "White Factors – Required (Skills/Races)", addLabel: "Add White Factor" },
};

export function drawFilterPanels() {
  const area = document.getElementById("filter-panels");
  const toggleButton = document.getElementById("filter-panels-toggle");
  if (!hasVeterans()) {
    area.replaceChildren();
    toggleButton.hidden = true;
    return;
  }
  toggleButton.hidden = false;
  toggleButton.classList.toggle("collapsed", !state.view.filtersOpen);
  area.hidden = !state.view.filtersOpen;

  // The panels are rebuilt from scratch: keep the page from jumping.
  const scrollPosition = window.scrollY;
  replaceContent(area,
    scopePanel("inheritance"),
    scopePanel("mainParent"),
    generalCriteriaPanel());
  window.scrollTo(0, scrollPosition);
}

function scopePanel(scope) {
  const panelInfo = PANEL_INFO[scope];
  return createElement("section", { class: "panel", id: panelInfo.elementId },
    createElement("h2", null, panelInfo.title),
    createElement("p", { class: "panel-hint" }, panelInfo.hint),
    ruleSection(scope, "blue"),
    ruleSection(scope, "pink"),
    ruleSection(scope, "green"),
    ruleSection(scope, "white"),
    preferredSection(scope));
}

function requirementCountText(count) {
  if (count === 0) {
    return "No requirements";
  }
  return count === 1 ? "1 requirement" : count + " requirements";
}

/** One colour's rule rows and its "Add ... Factor" button. */
function ruleSection(scope, ruleKind) {
  const sectionInfo = RULE_SECTION_INFO[ruleKind];
  const rules = state.filters[scope][ruleKind];

  function addRule() {
    // Blue and pink rows start as "Any"; green and white rows wait for a spark to be picked.
    const startsAsAny = ruleKind === "blue" || ruleKind === "pink";
    rules.push(createRule(startsAsAny ? ANY_SPARK : null, MAX_STARS[scope]));
    filtersChanged({ redrawPanels: true });
    if (!startsAsAny) {
      focusLastRuleSearchBox(scope, ruleKind);
    }
  }

  return createElement("div", { class: "rule-section rule-section-" + ruleKind },
    createElement("div", { class: "rule-section-heading" },
      sectionInfo.title,
      createElement("span", { class: "hint-text" }, requirementCountText(rules.length))),
    rules.map((rule, index) => ruleRow(scope, ruleKind, index)),
    createElement("div", { class: "add-rule" },
      createElement("button", { onclick: addRule },
        createElement("span", { class: "add-rule-plus" }, "+"),
        sectionInfo.addLabel)));
}

function focusLastRuleSearchBox(scope, ruleKind) {
  const selector = `#${PANEL_INFO[scope].elementId} .rule-section-${ruleKind} .rule-row input[type=text]`;
  const searchBoxes = document.querySelectorAll(selector);
  const lastBox = searchBoxes[searchBoxes.length - 1];
  if (lastBox) {
    lastBox.focus();
  }
}

/** One rule row: AND/OR switch, spark choice, remove button and star range. */
function ruleRow(scope, ruleKind, index) {
  const rules = state.filters[scope][ruleKind];
  const rule = rules[index];

  function removeRule() {
    rules.splice(index, 1);
    filtersChanged({ redrawPanels: true });
  }

  const isFirstRow = index === 0;
  return createElement("div", { class: "rule-row" },
    createElement("div", { class: "rule-row-top" },
      isFirstRow
        ? createElement("span", { class: "first-rule-label" }, "MATCH")
        : andOrToggle(rule, () => filtersChanged({ redrawPanels: true })),
      sparkChooser(scope, ruleKind, rule),
      createElement("button", { class: "quiet danger small", title: "Remove", onclick: removeRule }, "✕")),
    starRange(MAX_STARS[scope], rule, ruleKind, () => filtersChanged({ redrawPanels: false })));
}

/**
 * Blue and pink have few sparks: a plain menu with "Any" first.
 * Green and white have hundreds: a search box.
 */
function sparkChooser(scope, ruleKind, rule) {
  if (ruleKind === "blue" || ruleKind === "pink") {
    return colourSparkMenu(ruleKind, rule);
  }
  const sparkList = ruleKind === "green" ? collection.greenSparks : collection.whiteSparks;
  const currentSpark = collection.database.sparks.get(rule.sparkId);

  function pickSpark(item) {
    rule.sparkId = item.id;
    filtersChanged({ redrawPanels: true });
  }

  return searchDropdown(sparkItems(sparkList, scope), {
    placeholder: ruleKind === "green" ? "Find unique spark…" : "Find skill / race spark…",
    shownText: currentSpark ? currentSpark.name : "",
    onPick: pickSpark,
  });
}

function colourSparkMenu(ruleKind, rule) {
  const sparkList = ruleKind === "blue" ? collection.blueSparks : collection.pinkSparks;

  function onSparkChosen(event) {
    const chosenValue = event.target.value;
    rule.sparkId = chosenValue === ANY_SPARK ? ANY_SPARK : Number(chosenValue);
    filtersChanged({ redrawPanels: false });
  }

  return createElement("select", { onchange: onSparkChosen },
    createElement("option", { value: ANY_SPARK, selected: rule.sparkId === ANY_SPARK }, "Any"),
    sparkList.map((spark) =>
      createElement("option", { value: spark.id, selected: rule.sparkId === spark.id }, spark.name)));
}
