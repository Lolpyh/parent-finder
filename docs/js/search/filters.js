/**
 * The filter settings and the checks that decide whether a veteran passes them.
 * No page drawing here: the page and the tests both use this module.
 *
 * Filters object:
 * {
 *   inheritance: scope filters, checked against the veteran + its parents (stars 1-9)
 *   mainParent:  scope filters, checked against the veteran's own sparks (stars 1-3)
 *   general:     everything else (search text, scenario, minimums, characters...)
 *   sort:        { key, descending, preferredStarsTiebreak }   see search.js
 * }
 *
 * Scope filters: { blue: [rule], pink: [rule], green: [rule], white: [rule], preferred: [preference] }
 *   rule:       { sparkId, minStars, maxStars, join }
 *               sparkId is a spark id, ANY_SPARK (blue/pink only) or null (row not filled in yet)
 *               join ("and"/"or") says how the row combines with the row above it
 *   preference: { sparkId, priority }   only sorts, never filters out (see search.js)
 */

import { SPARK_KIND, WHITE_SPARK_KINDS } from "../data/game-constants.js";

/** Rule value meaning "any spark of this colour". */
export const ANY_SPARK = "any";

export const FILTER_SCOPES = ["inheritance", "mainParent"];
export const RULE_KINDS = ["blue", "pink", "green", "white"];

/** Which spark kinds each rule list looks at. */
const SPARK_KINDS_OF_RULE_KIND = {
  blue: [SPARK_KIND.BLUE],
  pink: [SPARK_KIND.PINK],
  green: [SPARK_KIND.GREEN],
  white: WHITE_SPARK_KINDS,
};

export function createEmptyScopeFilters() {
  return {
    blue: [],
    pink: [],
    green: [],
    white: [],
    preferred: [],
  };
}

export function createDefaultFilters() {
  return {
    inheritance: createEmptyScopeFilters(),
    mainParent: createEmptyScopeFilters(),
    general: {
      searchText: "",
      scenarioIds: [],         // empty = any scenario
      favouriteIcons: [],      // icon values 0-14, or null for "no icon"; empty = any
      memoTags: [],            // memo tags (see memoTag), "" for "no memo"; empty = any
      mainParentInclude: [],   // character ids the veteran must be one of
      mainParentExclude: [],   // character ids the veteran must not be (like your trainee)
      parentsInclude: [],      // at least one of the veteran's parents is one of these
      parentsExclude: [],      // neither of the veteran's parents is one of these
      minWins: 0,
      minG1Wins: 0,
      minRankScore: 0,
      minWhiteSparkCount: 0,   // different white sparks, inheritance scope
      minTotalStars: {         // star sums, inheritance scope
        blue: 0,
        pink: 0,
        green: 0,
        white: 0,
      },
    },
    sort: {
      key: "g1Wins",
      descending: true,
      preferredStarsTiebreak: false,
    },
  };
}

/** A new rule row covering every star count. */
export function createRule(sparkId, maxStars) {
  return {
    sparkId,
    minStars: 1,
    maxStars,
    join: "and",
  };
}

/** The highest priority number in a preferred list: newly picked skills get it. */
export function highestPriorityInUse(preferences) {
  let highest = 0;
  for (const preference of preferences) {
    highest = Math.max(highest, preference.priority);
  }
  return highest;
}

/**
 * Does one rule row match a veteran's stars?
 * @param {Map<number, number>} starsBySpark spark id -> stars, in the scope being checked
 * @param {object} rule
 * @param {string} ruleKind "blue", "pink", "green" or "white"
 * @param {Map<number, object>} sparks spark table from the database
 */
export function ruleMatches(starsBySpark, rule, ruleKind, sparks) {
  const minStars = rule.minStars || 0;
  const maxStars = rule.maxStars || Infinity;

  if (rule.sparkId === null || rule.sparkId === undefined) {
    return true;   // row not filled in yet: ignore it
  }

  if (rule.sparkId === ANY_SPARK) {
    const wantedKinds = SPARK_KINDS_OF_RULE_KIND[ruleKind];
    for (const [sparkId, stars] of starsBySpark) {
      const spark = sparks.get(sparkId);
      const isWantedKind = spark && wantedKinds.includes(spark.kind);
      if (isWantedKind && stars >= minStars && stars <= maxStars) {
        return true;
      }
    }
    return false;
  }

  const stars = starsBySpark.get(rule.sparkId) || 0;
  return stars >= minStars && stars <= maxStars;
}

/**
 * Check a list of rule rows. Rows joined with OR form a group, and every
 * group must pass:  A, OR B, AND C, OR D   means   (A or B) and (C or D).
 * An empty list passes.
 */
export function rulesPass(starsBySpark, rules, ruleKind, sparks) {
  const ruleGroups = groupRulesByOr(rules);
  return ruleGroups.every((group) =>
    group.some((rule) => ruleMatches(starsBySpark, rule, ruleKind, sparks)));
}

/** Split rule rows into OR groups. The first row's join is ignored. */
function groupRulesByOr(rules) {
  const ruleGroups = [];
  for (const rule of rules) {
    const startsNewGroup = ruleGroups.length === 0 || rule.join !== "or";
    if (startsNewGroup) {
      ruleGroups.push([rule]);
    } else {
      ruleGroups[ruleGroups.length - 1].push(rule);
    }
  }
  return ruleGroups;
}

function scopePasses(veteran, scope, scopeFilters, sparks) {
  const starsBySpark = veteran.starsByScope[scope];
  for (const ruleKind of RULE_KINDS) {
    if (!rulesPass(starsBySpark, scopeFilters[ruleKind], ruleKind, sparks)) {
      return false;
    }
  }
  return true;
}

function searchTextMatches(veteran, searchText) {
  const words = searchText.toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((word) => veteran.searchText.includes(word));
}

/**
 * The in-game memo as a filter tag. The whole memo is one tag, so players can
 * make as many tags as they like in the game. Letter case and extra spaces are
 * ignored: "Leo 26" and "leo  26" are the same tag. No memo gives "".
 */
export function memoTag(memo) {
  const memoText = memo || "";
  return memoText.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Empty list = no restriction; otherwise the value must be in it. */
function allowedByList(list, value) {
  return list.length === 0 || list.includes(value);
}

function charactersPass(veteran, general) {
  if (!allowedByList(general.mainParentInclude, veteran.characterId)) {
    return false;
  }
  if (general.mainParentExclude.includes(veteran.characterId)) {
    return false;
  }
  const parentIds = veteran.parentCharacterIds;
  const hasIncludedParent = parentIds.some((characterId) => general.parentsInclude.includes(characterId));
  if (general.parentsInclude.length > 0 && !hasIncludedParent) {
    return false;
  }
  const hasExcludedParent = parentIds.some((characterId) => general.parentsExclude.includes(characterId));
  return !hasExcludedParent;
}

function minimumsPass(veteran, general) {
  const source = veteran.source;
  const inheritanceTotals = veteran.totalsByScope.inheritance;
  if (source.wins < general.minWins) {
    return false;
  }
  if (source.g1Wins < general.minG1Wins) {
    return false;
  }
  if (source.rankScore < general.minRankScore) {
    return false;
  }
  if (inheritanceTotals.whiteSparkCount < general.minWhiteSparkCount) {
    return false;
  }
  for (const colour of ["blue", "pink", "green", "white"]) {
    if (inheritanceTotals[colour] < general.minTotalStars[colour]) {
      return false;
    }
  }
  return true;
}

function generalCriteriaPass(veteran, general) {
  const source = veteran.source;
  if (!searchTextMatches(veteran, general.searchText)) {
    return false;
  }
  if (!allowedByList(general.scenarioIds, source.scenarioId)) {
    return false;
  }
  if (!allowedByList(general.favouriteIcons, source.favouriteIcon)) {
    return false;
  }
  if (!allowedByList(general.memoTags, memoTag(source.memo))) {
    return false;
  }
  if (!charactersPass(veteran, general)) {
    return false;
  }
  return minimumsPass(veteran, general);
}

/** Does a veteran pass every filter? (Preferred skills never filter out.) */
export function veteranPassesFilters(veteran, filters, sparks) {
  if (!generalCriteriaPass(veteran, filters.general)) {
    return false;
  }
  for (const scope of FILTER_SCOPES) {
    if (!scopePasses(veteran, scope, filters[scope], sparks)) {
      return false;
    }
  }
  return true;
}

/**
 * Which sparks the filters mention, for highlighting them on the cards.
 * @returns {{required: Set<number>, requiredAnyKinds: Set<string>, priorityBySpark: Map<number, number>}}
 *   required:          sparks named by a rule row
 *   requiredAnyKinds:  spark kinds with an "Any" row (every blue or pink spark counts)
 *   priorityBySpark:   preferred sparks and their best (lowest) priority
 */
export function sparksToHighlight(filters) {
  const required = new Set();
  const requiredAnyKinds = new Set();
  const priorityBySpark = new Map();

  for (const scope of FILTER_SCOPES) {
    const scopeFilters = filters[scope];
    for (const ruleKind of RULE_KINDS) {
      for (const rule of scopeFilters[ruleKind]) {
        if (rule.sparkId === ANY_SPARK) {
          SPARK_KINDS_OF_RULE_KIND[ruleKind].forEach((kind) => requiredAnyKinds.add(kind));
        } else if (rule.sparkId !== null) {
          required.add(rule.sparkId);
        }
      }
    }
    for (const preference of scopeFilters.preferred) {
      const earlierPriority = priorityBySpark.get(preference.sparkId);
      if (earlierPriority === undefined || preference.priority < earlierPriority) {
        priorityBySpark.set(preference.sparkId, preference.priority);
      }
    }
  }
  return { required, requiredAnyKinds, priorityBySpark };
}
