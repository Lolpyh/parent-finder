/**
 * The spark rows of a result card: blue, pink, green, scenario, skills, races
 * and other sparks, with the filtered and preferred sparks highlighted.
 */

import { collection } from "../data/collection.js";
import { PINK_SPARK_ORDER, SPARK_KIND } from "../data/game-constants.js";
import { state } from "../saving/state.js";
import { createElement } from "../shared/dom.js";
import { skillTagLabels } from "../widgets/controls.js";

/** Display rows in card order. `kind` is the spark kind shown in the row. */
const SPARK_ROWS = [
  { kind: SPARK_KIND.BLUE, label: null },
  { kind: SPARK_KIND.PINK, label: null },
  { kind: SPARK_KIND.GREEN, label: null },
  { kind: SPARK_KIND.SCENARIO, label: "Scenario" },
  { kind: SPARK_KIND.SKILL, label: "Skills", showCount: true },
  { kind: SPARK_KIND.RACE, label: "Races", showCount: true },
  { kind: SPARK_KIND.OTHER, label: "Other" },
];

/** Sort order inside a row: blue by game order, pink by PINK_SPARK_ORDER, the rest by stars, then name. */
function compareSparksInRow(kind) {
  if (kind === SPARK_KIND.BLUE) {
    return (first, second) => first.spark.id - second.spark.id;
  }
  if (kind === SPARK_KIND.PINK) {
    return (first, second) => PINK_SPARK_ORDER.indexOf(first.spark.id) - PINK_SPARK_ORDER.indexOf(second.spark.id);
  }
  return function byStarsThenName(first, second) {
    if (first.stars !== second.stars) {
      return second.stars - first.stars;
    }
    return first.spark.name.localeCompare(second.spark.name);
  };
}

/**
 * @param {object} veteran a database veteran
 * @param {string} scope which sparks to show: inheritance, mainParent, parent1 or parent2
 * @param {object} highlights from sparksToHighlight() in filters.js
 * @returns {HTMLElement[]} the rows
 */
export function sparkRows(veteran, scope, highlights) {
  const sparksByKind = groupSparksByKind(veteran.starsByScope[scope]);
  const rows = [];
  for (const rowInfo of SPARK_ROWS) {
    const entries = sparksByKind.get(rowInfo.kind) || [];
    if (entries.length === 0) {
      continue;
    }
    if (rowInfo.kind === SPARK_KIND.RACE && state.view.hideRaceSparks) {
      continue;
    }
    entries.sort(compareSparksInRow(rowInfo.kind));
    let label = rowInfo.label;
    if (label && rowInfo.showCount) {
      label += ` (${entries.length})`;
    }
    rows.push(createElement("div", { class: "spark-row spark-row-" + rowInfo.kind },
      label ? createElement("span", { class: "spark-row-label" }, label) : null,
      entries.map((entry) => sparkChip(entry, veteran, scope, highlights))));
  }
  if (rows.length === 0) {
    rows.push(createElement("div", { class: "no-sparks" }, "No sparks recorded."));
  }
  return rows;
}

/** kind -> [{ spark, stars }] */
function groupSparksByKind(starsBySpark) {
  const sparksByKind = new Map();
  for (const [sparkId, stars] of starsBySpark) {
    const spark = collection.database.sparks.get(sparkId);
    if (!spark) {
      continue;
    }
    if (!sparksByKind.has(spark.kind)) {
      sparksByKind.set(spark.kind, []);
    }
    sparksByKind.get(spark.kind).push({ spark, stars });
  }
  return sparksByKind;
}

/**
 * One spark: "3 ★ Speed", with a gold border when a filter rule asks for it,
 * a priority badge (P0...) when it is preferred, and in the inheritance view
 * the main parent's share in orange, like "(2★)".
 */
function sparkChip(entry, veteran, scope, highlights) {
  const { spark, stars } = entry;
  const isRequired = highlights.required.has(spark.id) || highlights.requiredAnyKinds.has(spark.kind);
  const priority = highlights.priorityBySpark.get(spark.id);
  const isPreferred = priority !== undefined;
  const mainParentStars = scope === "inheritance" ? veteran.starsByScope.mainParent.get(spark.id) || 0 : 0;

  let chipClass = "spark-chip spark-chip-" + spark.kind;
  if (isRequired) {
    chipClass += " required-match";
  } else if (isPreferred) {
    chipClass += " preferred-match";
  }

  const tooltipParts = [spark.name];
  const tagLabels = skillTagLabels(spark);
  if (tagLabels.length > 0) {
    tooltipParts.push(tagLabels.join(", "));
  }
  if (scope === "inheritance") {
    tooltipParts.push(`main ${mainParentStars}★ of ${stars}★`);
  }

  return createElement("span", { class: chipClass, title: tooltipParts.join(" · ") },
    isPreferred ? createElement("span", { class: "priority-badge" }, "P" + priority) : null,
    `${stars} ★ ${spark.name}`,
    mainParentStars > 0
      ? createElement("span", { class: "main-parent-stars", title: "stars on the main parent" }, `(${mainParentStars}★)`)
      : null);
}
