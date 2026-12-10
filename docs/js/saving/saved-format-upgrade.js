/**
 * Converts filters and view settings saved by the first version of the page
 * (December 2026, short field names like "inh", "g", "p") into today's format.
 *
 * Saved filters live in the browser and in exported settings files, and
 * presets are worth keeping, so old ones are converted when they are read.
 * New-format objects pass through unchanged.
 */

import { ANY_SPARK } from "../search/filters.js";
import { isPlainObject } from "../shared/helpers.js";

const OLD_SORT_KEYS = {
  g1: "g1Wins",
  score: "rankScore",
  prefStars: "preferredStars",
  whiteInh: "whiteSparks",
  blueInh: "blueStarsInheritance",
  pinkInh: "pinkStarsInheritance",
  blueMain: "blueStarsMainParent",
  pinkMain: "pinkStarsMainParent",
  starsInh: "allStarsInheritance",
  wins: "wins",
  stats: "totalStats",
  created: "created",
  name: "name",
};

const OLD_CARD_FOCUS = {
  inh: "inheritance",
  main: "mainParent",
  p1: "parent1",
  p2: "parent2",
};

function listOrEmpty(value) {
  return Array.isArray(value) ? value : [];
}

/** Old rows stored the spark as `g`: a number, a number as text, "any" or "" (empty row). */
function upgradeSparkId(oldValue) {
  if (oldValue === "any") {
    return ANY_SPARK;
  }
  if (oldValue === "" || oldValue === null || oldValue === undefined) {
    return null;
  }
  const sparkId = Number(oldValue);
  return Number.isFinite(sparkId) ? sparkId : null;
}

function upgradeRule(oldRule) {
  return {
    sparkId: upgradeSparkId(oldRule.g),
    minStars: oldRule.min || 1,
    maxStars: oldRule.max || null,
    join: oldRule.op === "or" ? "or" : "and",
  };
}

function upgradeScope(oldScope) {
  const scope = isPlainObject(oldScope) ? oldScope : {};
  return {
    blue: listOrEmpty(scope.blue).map(upgradeRule),
    pink: listOrEmpty(scope.pink).map(upgradeRule),
    green: listOrEmpty(scope.green).map(upgradeRule),
    white: listOrEmpty(scope.white).map(upgradeRule),
    preferred: listOrEmpty(scope.pref).map((oldPreference) => ({
      sparkId: upgradeSparkId(oldPreference.g),
      priority: oldPreference.p || 0,
    })),
  };
}

function upgradeGeneral(oldGeneral) {
  const general = isPlainObject(oldGeneral) ? oldGeneral : {};
  const totals = isPlainObject(general.tot) ? general.tot : {};
  return {
    searchText: general.text || "",
    scenarioIds: listOrEmpty(general.scen),
    favouriteIcons: listOrEmpty(general.icons),
    mainParentInclude: listOrEmpty(general.charsIn),
    mainParentExclude: listOrEmpty(general.charsOut),
    parentsInclude: listOrEmpty(general.gpIn),
    parentsExclude: listOrEmpty(general.gpOut),
    minWins: general.minWins || 0,
    minG1Wins: general.minG1 || 0,
    minRankScore: general.minScore || 0,
    minWhiteSparkCount: general.minWhiteCount || 0,
    minTotalStars: {
      blue: totals.blue || 0,
      pink: totals.pink || 0,
      green: totals.green || 0,
      white: totals.white || 0,
    },
  };
}

function upgradeSort(oldSort) {
  const sort = isPlainObject(oldSort) ? oldSort : {};
  return {
    key: OLD_SORT_KEYS[sort.key] || "g1Wins",
    descending: sort.dir !== "asc",
    preferredStarsTiebreak: Boolean(sort.starTiebreak),
  };
}

/** Old filters had the scopes under "inh" and "main". */
function isOldFilters(savedFilters) {
  return isPlainObject(savedFilters) && ("inh" in savedFilters || "gen" in savedFilters);
}

/** Convert saved filters (a preset or the last used filters) if they are in the old format. */
export function upgradeSavedFilters(savedFilters) {
  if (!isOldFilters(savedFilters)) {
    return savedFilters;
  }
  return {
    inheritance: upgradeScope(savedFilters.inh),
    mainParent: upgradeScope(savedFilters.main),
    general: upgradeGeneral(savedFilters.gen),
    sort: upgradeSort(savedFilters.sort),
  };
}

/** Convert saved view settings if they are in the old format. */
export function upgradeSavedView(savedView) {
  if (!isPlainObject(savedView) || !("focus" in savedView || "charsOpen" in savedView)) {
    return savedView;
  }
  return {
    cardFocus: OLD_CARD_FOCUS[savedView.focus] || "inheritance",
    filtersOpen: savedView.filtersOpen !== false,
    charactersOpen: savedView.charsOpen !== false,
    presetName: savedView.preset || "",
    hideRaceSparks: Boolean(savedView.hideRaces),
    skillSetPriority: savedView.setPrio || 0,
  };
}
