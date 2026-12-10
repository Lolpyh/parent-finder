/**
 * The search: keep the veterans that pass the filters (filters.js) and sort
 * them: preferred skills first, then the chosen sort.
 *
 * Preferred skills (the "Preferred White Factors" lists) never filter anything
 * out. Each one has a priority group: P0, P1, P2... A veteran ranks higher the
 * more P0 skills it has; ties are settled by P1, then P2 and so on.
 *
 * With "Tiebreak by preferred stars" on, the stars of each priority group count
 * right after that group's match count: P0 matches, then P0 stars, then P1
 * matches, then P1 stars... So the P0 skills decide first, like on uma.moe.
 * Only after all groups does the chosen sort (G1 wins, rank score...) decide.
 */

import { FILTER_SCOPES, veteranPassesFilters } from "./filters.js";

/** Sort choices for the "Sort by" menu. valueOf gets one search result. */
export const SORT_OPTIONS = {
  g1Wins: { label: "G1 wins", valueOf: (result) => result.veteran.source.g1Wins },
  rankScore: { label: "Rank score", valueOf: (result) => result.veteran.source.rankScore },
  preferredStars: { label: "Preferred stars", valueOf: (result) => result.preferred.totalStars },
  whiteSparks: { label: "White sparks", valueOf: (result) => result.veteran.totalsByScope.inheritance.whiteSparkCount },
  blueStarsInheritance: { label: "Blue stars (inheritance)", valueOf: (result) => result.veteran.totalsByScope.inheritance.blue },
  pinkStarsInheritance: { label: "Pink stars (inheritance)", valueOf: (result) => result.veteran.totalsByScope.inheritance.pink },
  blueStarsMainParent: { label: "Blue stars (main)", valueOf: (result) => result.veteran.totalsByScope.mainParent.blue },
  pinkStarsMainParent: { label: "Pink stars (main)", valueOf: (result) => result.veteran.totalsByScope.mainParent.pink },
  allStarsInheritance: { label: "All stars (inheritance)", valueOf: allInheritanceStars },
  wins: { label: "Wins", valueOf: (result) => result.veteran.source.wins },
  totalStats: { label: "Total stats", valueOf: (result) => result.veteran.statTotal },
  created: { label: "Created", valueOf: (result) => result.veteran.source.createdAt },
  name: { label: "Name", valueOf: (result) => result.veteran.name + " " + result.veteran.outfit },
};

export const DEFAULT_SORT_KEY = "g1Wins";

function allInheritanceStars(result) {
  const totals = result.veteran.totalsByScope.inheritance;
  return totals.blue + totals.pink + totals.green + totals.white;
}

/**
 * How well a veteran matches the preferred lists. A spark counts as a match
 * with 1 star or more. The inheritance and main parent lists are added together.
 * @returns {{countByPriority: number[], starsByPriority: number[], totalStars: number}}
 *   index = priority group: countByPriority[0] is the number of P0 matches
 */
export function scorePreferredMatches(veteran, filters) {
  const countByPriority = [];
  const starsByPriority = [];
  let totalStars = 0;

  for (const scope of FILTER_SCOPES) {
    const starsBySpark = veteran.starsByScope[scope];
    for (const preference of filters[scope].preferred) {
      const stars = starsBySpark.get(preference.sparkId) || 0;
      if (stars === 0) {
        continue;
      }
      const priority = preference.priority;
      countByPriority[priority] = (countByPriority[priority] || 0) + 1;
      starsByPriority[priority] = (starsByPriority[priority] || 0) + stars;
      totalStars += stars;
    }
  }
  return { countByPriority, starsByPriority, totalStars };
}

/**
 * Compare two preferred scores: negative when `first` should come first.
 * Goes through the priority groups from P0 up; see the top of this file.
 */
function comparePreferred(first, second, useStarTiebreak) {
  const groupCount = Math.max(first.countByPriority.length, second.countByPriority.length);
  for (let priority = 0; priority < groupCount; priority++) {
    const countDifference = (second.countByPriority[priority] || 0) - (first.countByPriority[priority] || 0);
    if (countDifference !== 0) {
      return countDifference;
    }
    if (useStarTiebreak) {
      const starDifference = (second.starsByPriority[priority] || 0) - (first.starsByPriority[priority] || 0);
      if (starDifference !== 0) {
        return starDifference;
      }
    }
  }
  return 0;
}

/** Compare numbers, or text alphabetically. */
function compareValues(first, second) {
  if (typeof first === "string" || typeof second === "string") {
    return String(first).localeCompare(String(second));
  }
  return first - second;
}

/**
 * Compare two search results for Array.sort: preferred matches first, then the
 * chosen sort, and finally the veteran id so the order never jumps around.
 */
export function compareResults(first, second, sortSettings) {
  const preferredOrder = comparePreferred(first.preferred, second.preferred, sortSettings.preferredStarsTiebreak);
  if (preferredOrder !== 0) {
    return preferredOrder;
  }

  const sortOption = SORT_OPTIONS[sortSettings.key] || SORT_OPTIONS[DEFAULT_SORT_KEY];
  const valueOrder = compareValues(sortOption.valueOf(first), sortOption.valueOf(second));
  if (valueOrder !== 0) {
    return sortSettings.descending ? -valueOrder : valueOrder;
  }
  return first.veteran.id - second.veteran.id;
}

/**
 * @param {object} database from veteran-database.js
 * @param {object} filters see filters.js
 * @returns {{veteran: object, preferred: object}[]} sorted search results
 */
export function searchVeterans(database, filters) {
  const results = [];
  for (const veteran of database.veterans) {
    if (!veteranPassesFilters(veteran, filters, database.sparks)) {
      continue;
    }
    results.push({
      veteran,
      preferred: scorePreferredMatches(veteran, filters),
    });
  }
  results.sort((first, second) => compareResults(first, second, filters.sort));
  return results;
}
