/**
 * One result card: the veteran's picture, numbers, stats and aptitudes, its
 * family tree (veteran and two parents) and the spark rows.
 */

import {
  APTITUDE_COLUMNS, APTITUDE_LETTERS, GOOD_APTITUDE_FROM, rankName, SKILL_TAG_INFO, STAT_COLUMNS,
} from "../data/game-constants.js";
import { GAME_DATA } from "../data/generated/game-data.js";
import { state } from "../saving/state.js";
import { createElement } from "../shared/dom.js";
import { characterAvatar, favouriteIconImage, favouriteIconNumber } from "../widgets/images.js";
import { sparkRows } from "./spark-rows.js";

/**
 * @param {object} result a search result { veteran, preferred }
 * @param {object} highlights from sparksToHighlight() in filters.js
 * @param {number[]} preferredTotals how many preferred skills each priority group has
 */
export function veteranCard(result, highlights, preferredTotals) {
  const veteran = result.veteran;
  // Each card can show another scope than the default focus, until the next search.
  const scope = state.cardFocusOverrides.get(veteran.id) || state.view.cardFocus;

  function showScope(newScope) {
    state.cardFocusOverrides.set(veteran.id, newScope);
    card.replaceWith(veteranCard(result, highlights, preferredTotals));
  }

  const card = createElement("article", { class: "veteran-card" },
    createElement("div", { class: "card-head" },
      characterAvatar(veteran.cardId, veteran.name, "large"),
      identity(veteran),
      numberBadges(veteran),
      statsGrid(veteran.source.stats),
      aptitudeGrid(veteran.source.aptitudes),
      iconAndMemo(veteran.source),
      createElement("span", { class: "push-right" }),
      preferredSummary(result.preferred, preferredTotals)),
    createElement("div", { class: "card-body" },
      familyTree(veteran, scope, showScope),
      createElement("div", null,
        createElement("div", { class: "spark-rows" }, sparkRows(veteran, scope, highlights)),
        learnedSkills(veteran.source.learnedSkills))));
  return card;
}

function identity(veteran) {
  const scenarioName = GAME_DATA.scenarios[veteran.source.scenarioId] || "";
  const createdDate = veteran.source.createdAt.slice(0, 10);
  return createElement("div", { class: "card-identity" },
    createElement("div", { class: "card-name" }, veteran.name),
    createElement("div", { class: "card-outfit" }, veteran.outfit),
    createElement("div", { class: "card-scenario" }, `${scenarioName} · ${createdDate}`));
}

function numberBadge(value, label, tooltip, extraClass) {
  return createElement("div", { class: extraClass ? "number-badge " + extraClass : "number-badge", title: tooltip },
    createElement("b", null, value),
    createElement("span", null, label));
}

function numberBadges(veteran) {
  const source = veteran.source;
  const rank = rankName(source.rank);
  return [
    numberBadge(rank, source.rankScore.toLocaleString("en-US"), "Rank " + rank, "rank-badge"),
    numberBadge(source.g1Wins, "G1 wins"),
    numberBadge(veteran.totalsByScope.inheritance.whiteSparkCount, "white", "White sparks on the veteran and its parents"),
  ];
}

function statsGrid(stats) {
  return createElement("div", { class: "stats-grid" },
    STAT_COLUMNS.map((column) => createElement("span", { class: "grid-heading" }, column.label)),
    STAT_COLUMNS.map((column) => createElement("span", null, stats[column.key])));
}

function aptitudeLetter(grade) {
  const letter = APTITUDE_LETTERS[grade] || "?";
  // C and better get the letter's own colour, the rest stay grey
  const colourClass = grade >= GOOD_APTITUDE_FROM ? "aptitude-" + letter : "aptitude-low";
  return createElement("span", { class: "aptitude-letter " + colourClass }, letter);
}

function aptitudeGrid(aptitudes) {
  return createElement("div", { class: "aptitude-grid" },
    APTITUDE_COLUMNS.map((column) => createElement("span", { class: "grid-heading" }, column.label)),
    APTITUDE_COLUMNS.map((column) => aptitudeLetter(aptitudes[column.key])));
}

function iconAndMemo(source) {
  const icon = source.favouriteIcon;
  return createElement("div", { class: "card-notes" },
    icon !== null
      ? createElement("span", { class: "card-icon", title: "Favourite icon " + favouriteIconNumber(icon) },
        favouriteIconImage(icon),
        state.iconNames[icon] || null)
      : null,
    source.memo ? createElement("div", { class: "card-memo" }, "✎ " + source.memo) : null);
}

/**
 * "P0 3/4 ★10  P1 5/12 ★9": matches out of the listed skills per priority
 * group, and the matched stars.
 */
function preferredSummary(preferred, preferredTotals) {
  if (preferredTotals.length === 0) {
    return null;
  }
  const parts = [];
  preferredTotals.forEach((listedCount, priority) => {
    if (!listedCount) {
      return;
    }
    const matchCount = preferred.countByPriority[priority] || 0;
    const matchedStars = preferred.starsByPriority[priority] || 0;
    const groupClass = matchCount ? "preferred-group" : "preferred-group no-matches";
    parts.push(createElement("span", { class: groupClass },
      `P${priority} ${matchCount}/${listedCount} ★${matchedStars}`));
  });
  return createElement("div", {
    class: "preferred-summary",
    title: "Preferred matches per priority group, and their stars",
  }, parts);
}

/** The buttons that choose whose sparks the card shows. */
function familyTree(veteran, scope, showScope) {
  function memberButton(memberScope, role, member) {
    return createElement("button", {
      class: scope === memberScope ? "family-member selected" : "family-member",
      onclick: () => showScope(memberScope),
    },
    characterAvatar(member.cardId, member.name, "medium"),
    createElement("span", { class: "family-member-text" },
      createElement("span", { class: "family-member-role" }, role),
      createElement("span", { class: "family-member-name" }, member.name),
      createElement("span", { class: "family-member-outfit" }, member.outfit || "")));
  }

  return createElement("div", { class: "family-tree" },
    createElement("button", {
      class: scope === "inheritance" ? "all-sparks-button selected" : "all-sparks-button",
      onclick: () => showScope("inheritance"),
    }, "All sparks (inheritance)"),
    memberButton("mainParent", "Main", veteran),
    createElement("div", { class: "family-parents" },
      memberButton("parent1", "Parent 1", veteran.parents[0]),
      memberButton("parent2", "Parent 2", veteran.parents[1])));
}

/** "Straightaway Spurt Lv2", with the skill's tags as a tooltip. */
function learnedSkillLabel(learned) {
  const skill = GAME_DATA.skills[learned.skillId];
  if (!skill) {
    return createElement("span", null, "#" + learned.skillId);
  }
  const tagLabels = [];
  for (const tag of skill.tags) {
    if (SKILL_TAG_INFO[tag]) {
      tagLabels.push(SKILL_TAG_INFO[tag].label);
    }
  }
  const levelText = learned.level > 1 ? " Lv" + learned.level : "";
  return createElement("span", { title: tagLabels.join(", ") }, skill.name + levelText);
}

function learnedSkills(skills) {
  return createElement("details", { class: "learned-skills" },
    createElement("summary", null, `Learned skills (${skills.length})`),
    createElement("div", { class: "chip-list" }, skills.map(learnedSkillLabel)));
}
