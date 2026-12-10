/**
 * Small reusable controls: toggle chips, number fields, the AND/OR switch,
 * skill tag labels and spark colour dots.
 */

import { skillTagsOfSpark } from "../data/collection.js";
import { SKILL_TAG_INFO } from "../data/game-constants.js";
import { createElement } from "../shared/dom.js";

/**
 * A rounded on/off button with an optional grey count, like "URA Finale 15".
 * @param {string|Node|Array} label
 * @param {number|null} count
 * @param {boolean} isOn
 * @param {Function} onClick
 * @param {string} [title] tooltip
 */
export function toggleChip(label, count, isOn, onClick, title) {
  return createElement("button", {
    class: isOn ? "toggle-chip selected" : "toggle-chip",
    onclick: onClick,
    title,
  },
  label,
  count !== null && count !== undefined ? createElement("span", { class: "chip-count" }, count) : null);
}

/**
 * A labelled number box bound to one setting: typing updates settings[key].
 * @param {string} labelText
 * @param {object} settings the object holding the value
 * @param {string} key
 * @param {Function} onChange
 * @param {string} [colour] "blue", "pink" or "green" for a coloured label
 */
export function numberField(labelText, settings, key, onChange, colour) {
  function onInput(event) {
    const number = parseInt(event.target.value, 10) || 0;
    settings[key] = Math.max(0, number);
    onChange();
  }
  return createElement("div", { class: "number-field" },
    createElement("label", { class: colour ? "label-" + colour : null }, labelText,
      createElement("input", { type: "number", min: 0, value: settings[key] || 0, oninput: onInput })));
}

/**
 * The AND / OR switch of a rule row: how the row combines with the row above.
 * @param {object} rule its `join` is set to "and" or "or"
 * @param {Function} onChange
 */
export function andOrToggle(rule, onChange) {
  function joinButton(join) {
    const isSelected = rule.join === join;
    function select() {
      rule.join = join;
      onChange();
    }
    return createElement("button", { class: isSelected ? "selected" : null, onclick: select }, join.toUpperCase());
  }
  return createElement("span", { class: "and-or-toggle" }, joinButton("and"), joinButton("or"));
}

/**
 * Labels for a skill spark's tags, like "End Closer" or "Mile".
 * @param {object} spark
 * @param {string[]} [onlyGroups] tag groups to show ("style", "distance"...); all when left out
 */
export function skillTagChips(spark, onlyGroups) {
  const chips = [];
  for (const tag of skillTagsOfSpark(spark)) {
    const tagInfo = SKILL_TAG_INFO[tag];
    if (!tagInfo) {
      continue;
    }
    if (onlyGroups && !onlyGroups.includes(tagInfo.group)) {
      continue;
    }
    chips.push(createElement("span", { class: "skill-tag skill-tag-" + tagInfo.group }, tagInfo.label));
  }
  return chips;
}

/**
 * Tag names of a skill spark, like ["End Closer", "Mid race", "Speed"].
 * @param {object} spark
 * @param {string[]} [onlyGroups] tag groups to include; all when left out
 */
export function skillTagLabels(spark, onlyGroups) {
  const labels = [];
  for (const tag of skillTagsOfSpark(spark)) {
    const tagInfo = SKILL_TAG_INFO[tag];
    if (!tagInfo) {
      continue;
    }
    if (onlyGroups && !onlyGroups.includes(tagInfo.group)) {
      continue;
    }
    labels.push(tagInfo.label);
  }
  return labels;
}

/** A small dot in the colour of a spark kind. */
export function sparkDot(sparkKind) {
  return createElement("span", { class: "spark-dot spark-dot-" + sparkKind });
}
