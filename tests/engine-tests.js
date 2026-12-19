/**
 * Tests for the search itself, without the page: filters, sorting, reading the
 * veteran file and converting old saved settings.
 */

import { GAME_DATA } from "../docs/js/data/generated/game-data.js";
import { buildDatabase } from "../docs/js/data/veteran-database.js";
import { parseVeteranDump } from "../docs/js/data/veteran-parser.js";
import { upgradeSavedFilters, upgradeSavedView } from "../docs/js/saving/saved-format-upgrade.js";
import { filtersFromSaved, presetsFromSaved } from "../docs/js/saving/state.js";
import { ANY_SPARK, createDefaultFilters, createRule, memoTag } from "../docs/js/search/filters.js";
import { searchVeterans } from "../docs/js/search/search.js";
import { TEST_VETERAN_DUMP } from "./fixture.js";
import { TestReport } from "./test-report.js";

const report = new TestReport();

// ------------------------------------------------------------ made-up test data

// Sparks: 1 Speed and 2 Stamina (blue), 24 End Closer (pink), 2000 Skill X and 2001 Skill Y (white)
const SPEED = 1;
const STAMINA = 2;
const END_CLOSER = 24;
const SKILL_X = 2000;
const SKILL_Y = 2001;

const TEST_GAME_DATA = {
  factors: {
    101: [SPEED, 1], 103: [SPEED, 3],
    202: [STAMINA, 2], 203: [STAMINA, 3],
    2401: [END_CLOSER, 1], 2402: [END_CLOSER, 2],
    200001: [SKILL_X, 1], 200003: [SKILL_X, 3],
    200101: [SKILL_Y, 1],
  },
  sparks: {
    [SPEED]: { name: "Speed", kind: "blue" },
    [STAMINA]: { name: "Stamina", kind: "blue" },
    [END_CLOSER]: { name: "End Closer", kind: "pink" },
    [SKILL_X]: { name: "Skill X", kind: "skill", skillId: 9 },
    [SKILL_Y]: { name: "Skill Y", kind: "skill", skillId: 10 },
  },
  skills: {},
  cards: {
    1: { outfit: "", characterId: 1 },
    2: { outfit: "", characterId: 2 },
  },
  characters: { 1: "A", 2: "B" },
  scenarios: {},
  g1SaddleIds: [],
};

/** A compact veteran (the form veteran-parser.js makes) with only the fields given filled in. */
function makeVeteran(fields) {
  const stat = fields.stat;
  return {
    id: fields.id,
    cardId: fields.cardId,
    stats: { speed: stat, stamina: stat, power: stat, guts: stat, wit: stat },
    aptitudes: {},
    rank: 1,
    rankScore: fields.rankScore,
    scenarioId: fields.scenarioId,
    favouriteIcon: fields.favouriteIcon,
    memo: fields.memo,
    wins: fields.wins,
    g1Wins: fields.g1Wins,
    createdAt: fields.createdAt,
    factorIds: fields.factorIds,
    parentCardIds: fields.parentCardIds,
    learnedSkills: [],
  };
}

const TEST_VETERANS = [
  // 1: own sparks Speed 3, End Closer 2, Skill X 3; parents Stamina 3 / Speed 1 (both character 2)
  makeVeteran({
    id: 1, cardId: 1, stat: 1, rankScore: 100, scenarioId: 1, favouriteIcon: 2, memo: "gp end",
    wins: 5, g1Wins: 1, createdAt: "a",
    factorIds: { mainParent: [103, 2402, 200003], parent1: [203], parent2: [101] },
    parentCardIds: [2, 2],
  }),
  // 2: own sparks Stamina 2, End Closer 1; parents Stamina 3 + Skill X 1 / Skill Y 1 (both character 1)
  makeVeteran({
    id: 2, cardId: 2, stat: 2, rankScore: 200, scenarioId: 2, favouriteIcon: 0, memo: "",
    wins: 1, g1Wins: 0, createdAt: "b",
    factorIds: { mainParent: [202, 2401], parent1: [203, 200001], parent2: [200101] },
    parentCardIds: [1, 1],
  }),
  // 3: own spark Speed 1, no parent sparks
  makeVeteran({
    id: 3, cardId: 1, stat: 3, rankScore: 300, scenarioId: 1, favouriteIcon: 2, memo: "",
    wins: 9, g1Wins: 3, createdAt: "c",
    factorIds: { mainParent: [101], parent1: [], parent2: [] },
    parentCardIds: [0, 0],
  }),
];

const testDatabase = buildDatabase(TEST_GAME_DATA, TEST_VETERANS);

/** Ids of the veterans the filters find, in result order. */
function foundIds(filters) {
  return searchVeterans(testDatabase, filters).map((result) => result.veteran.id);
}

/** Default filters, but sorted by rank score (most checks below were written for that order). */
function filtersByRankScore() {
  const filters = createDefaultFilters();
  filters.sort.key = "rankScore";
  return filters;
}

/** A rule row: spark, star range and how it joins the row above. */
function rule(sparkId, minStars, maxStars, join = "and") {
  const newRule = createRule(sparkId, maxStars);
  newRule.minStars = minStars;
  newRule.join = join;
  return newRule;
}

// ------------------------------------------------------------ the tests

function testRulesAndSorting() {
  report.check("default sort G1 wins, most first", foundIds(createDefaultFilters()), [3, 1, 2]);
  report.check("sort by rank score", foundIds(filtersByRankScore()), [3, 2, 1]);

  let filters = filtersByRankScore();
  filters.inheritance.blue.push(rule(SPEED, 4, 9));   // veteran 1: 3 + 1
  report.check("inheritance Speed 4+", foundIds(filters), [1]);

  filters = filtersByRankScore();
  filters.mainParent.blue.push(rule(SPEED, 3, 3));
  report.check("main parent Speed exactly 3", foundIds(filters), [1]);

  filters = filtersByRankScore();
  filters.inheritance.blue.push(rule(STAMINA, 5, 9));   // veteran 2: 2 + 3
  report.check("inheritance Stamina 5+", foundIds(filters), [2]);

  filters = filtersByRankScore();
  filters.inheritance.blue.push(rule(SPEED, 4, 9), rule(STAMINA, 5, 9, "or"));
  report.check("A or B", foundIds(filters), [2, 1]);

  filters = filtersByRankScore();
  filters.inheritance.blue.push(rule(SPEED, 4, 9), rule(STAMINA, 5, 9, "and"));
  report.check("A and B (none)", foundIds(filters), []);

  // (Speed 4+ or Stamina 5+) and Speed 1+: veteran 2 has no Speed
  filters = filtersByRankScore();
  filters.inheritance.blue.push(rule(SPEED, 4, 9), rule(STAMINA, 5, 9, "or"), rule(SPEED, 1, 9, "and"));
  report.check("(A or B) and C", foundIds(filters), [1]);

  filters = filtersByRankScore();
  filters.inheritance.blue.push(rule(ANY_SPARK, 5, 9));   // veteran 2: Stamina 5
  report.check("any blue 5+", foundIds(filters), [2]);

  filters = filtersByRankScore();
  filters.inheritance.pink.push(rule(END_CLOSER, 1, 9));
  report.check("pink End Closer", foundIds(filters), [2, 1]);

  filters = filtersByRankScore();
  filters.inheritance.white.push(rule(SKILL_X, 1, 9));
  report.check("white required, inheritance", foundIds(filters), [2, 1]);

  filters = filtersByRankScore();
  filters.mainParent.white.push(rule(SKILL_X, 1, 3));
  report.check("white required, main parent", foundIds(filters), [1]);

  filters = createDefaultFilters();
  filters.sort = { key: "wins", descending: false, preferredStarsTiebreak: true };
  report.check("sort by wins, fewest first", foundIds(filters), [2, 1, 3]);
}

function testPreferredSkills() {
  let filters = filtersByRankScore();
  filters.inheritance.preferred.push({ sparkId: SKILL_Y, priority: 0 }, { sparkId: SKILL_X, priority: 0 });
  report.check("preferred match count beats rank score", foundIds(filters), [2, 1, 3]);

  // P0 Skill X: veteran 1 has 3 stars, veteran 2 has 1 star (one match each).
  // P1 Skill Y: only veteran 2.
  filters = filtersByRankScore();
  filters.inheritance.preferred.push({ sparkId: SKILL_Y, priority: 1 }, { sparkId: SKILL_X, priority: 0 });
  filters.sort.preferredStarsTiebreak = false;
  report.check("tiebreak off: P1 match count decides", foundIds(filters), [2, 1, 3]);
  filters.sort.preferredStarsTiebreak = true;
  report.check("tiebreak on: P0 stars come before P1 matches", foundIds(filters), [1, 2, 3]);

  // P0 Skill X and Skill Y: veteran 2 has both (2 matches, 2 stars), veteran 1 only X (1 match, 3 stars).
  filters = filtersByRankScore();
  filters.inheritance.preferred.push({ sparkId: SKILL_X, priority: 0 }, { sparkId: SKILL_Y, priority: 0 });
  filters.sort.preferredStarsTiebreak = true;
  report.check("tiebreak on: P0 match count still comes before P0 stars", foundIds(filters), [2, 1, 3]);

  filters = filtersByRankScore();
  filters.inheritance.preferred.push({ sparkId: SKILL_X, priority: 0 });
  filters.sort.preferredStarsTiebreak = true;
  report.check("star tiebreak", foundIds(filters), [1, 2, 3]);
  filters.sort.preferredStarsTiebreak = false;
  report.check("no star tiebreak: rank score decides", foundIds(filters), [2, 1, 3]);

  report.check("tiebreak off by default", createDefaultFilters().sort.preferredStarsTiebreak, false);
}

function testGeneralCriteria() {
  let filters = filtersByRankScore();
  filters.general.favouriteIcons = [2];
  report.check("favourite icon filter", foundIds(filters), [3, 1]);

  filters = filtersByRankScore();
  filters.general.searchText = "gp";
  report.check("memo search", foundIds(filters), [1]);

  filters = filtersByRankScore();
  filters.general.memoTags = ["gp end"];
  report.check("memo tag filter", foundIds(filters), [1]);
  filters.general.memoTags = [""];
  report.check("memo tag filter: no memo", foundIds(filters), [3, 2]);
  filters.general.memoTags = ["gp end", ""];
  report.check("memo tag filter: either tag", foundIds(filters), [3, 2, 1]);
  report.check("memo tag ignores case and spaces", memoTag("  GP   End "), "gp end");

  filters = filtersByRankScore();
  filters.general.mainParentExclude = [1];
  report.check("exclude character", foundIds(filters), [2]);

  filters = filtersByRankScore();
  filters.general.parentsInclude = [1];   // veteran 2's parents are character 1
  report.check("great parent include", foundIds(filters), [2]);

  filters = filtersByRankScore();
  filters.general.parentsExclude = [2];   // veteran 1's parents are character 2; veteran 3 has none
  report.check("great parent exclude", foundIds(filters), [3, 2]);

  filters = filtersByRankScore();
  filters.general.minTotalStars.blue = 5;
  report.check("inheritance blue total 5+", foundIds(filters), [2, 1]);   // veteran 1: 3+3+1, veteran 2: 2+3
  filters.general.minTotalStars.blue = 6;
  report.check("inheritance blue total 6+", foundIds(filters), [1]);
}

function testVeteranFileReading() {
  let errorMessage = "";
  try {
    parseVeteranDump({ foo: 1 }, GAME_DATA);
  } catch (error) {
    errorMessage = error.message;
  }
  report.check("parser rejects a file that is not a dump", errorMessage.startsWith("This file has no veterans"), true);

  const wrapped = parseVeteranDump({ data: { list: TEST_VETERAN_DUMP.slice(0, 3) } }, GAME_DATA);
  report.check("parser finds a list inside an object", wrapped.veterans.length, 3);

  const brokenDump = TEST_VETERAN_DUMP.slice(0, 2).concat([{ trained_chara_id: 1, card_id: 999999 }, "junk"]);
  const parsedBroken = parseVeteranDump(brokenDump, GAME_DATA);
  report.check("parser keeps going past broken entries", parsedBroken.veterans.length, 3);
  report.check("parser warns about them", parsedBroken.warnings.length >= 2, true);
  report.check("parser: missing icon = no icon", parsedBroken.veterans[2].favouriteIcon, null);

  const firstEntry = TEST_VETERAN_DUMP[0];
  function iconOf(changedFields) {
    const entry = { ...firstEntry, ...changedFields };
    return parseVeteranDump([entry], GAME_DATA).veterans[0].favouriteIcon;
  }
  report.check("parser: locked, icon 0 = carrot", iconOf({ is_locked: 1, icon_type: 0 }), 0);
  report.check("parser: locked, icon 8 kept", iconOf({ is_locked: 1, icon_type: 8 }), 8);
  report.check("parser: unlocked = no icon", iconOf({ is_locked: 0, icon_type: 0 }), null);
}

function testOldSavedSettings() {
  const oldFilters = {
    inh: {
      blue: [{ g: 2, min: 6, max: 9, op: "and" }],
      pink: [{ g: "any", min: 3, max: 9, op: "or" }],
      green: [{ g: "", min: 1, max: 9 }],
      white: [],
      pref: [{ g: 20033, p: 1 }],
    },
    main: { blue: [], pink: [], green: [], white: [], pref: [] },
    gen: { text: "oguri", gpIn: [1007], minG1: 3, tot: { blue: 10 } },
    sort: { key: "score", dir: "asc", starTiebreak: true },
  };
  const upgraded = upgradeSavedFilters(oldFilters);
  report.check("old filters: blue rule", upgraded.inheritance.blue[0], { sparkId: 2, minStars: 6, maxStars: 9, join: "and" });
  report.check("old filters: 'any' rule", upgraded.inheritance.pink[0].sparkId, ANY_SPARK);
  report.check("old filters: empty row", upgraded.inheritance.green[0].sparkId, null);
  report.check("old filters: preferred", upgraded.inheritance.preferred[0], { sparkId: 20033, priority: 1 });
  report.check("old filters: search text", upgraded.general.searchText, "oguri");
  report.check("old filters: great parents", upgraded.general.parentsInclude, [1007]);
  report.check("old filters: minimum G1 wins", upgraded.general.minG1Wins, 3);
  report.check("old filters: total blue", upgraded.general.minTotalStars.blue, 10);
  report.check("old filters: sort", upgraded.sort, { key: "rankScore", descending: false, preferredStarsTiebreak: true });

  const newFilters = createDefaultFilters();
  report.check("new filters pass through unchanged", upgradeSavedFilters(newFilters) === newFilters, true);
  report.check("missing settings get their default", filtersFromSaved({ sort: { key: "wins" } }).sort.descending, true);

  const presets = presetsFromSaved({ good: oldFilters, broken: "text" });
  report.check("presets: broken ones dropped", Object.keys(presets), ["good"]);
  report.check("presets: old ones converted", presets.good.inheritance.blue[0].sparkId, 2);

  const oldView = { focus: "main", filtersOpen: false, charsOpen: true, preset: "End", hideRaces: true, setPrio: 2 };
  report.check("old view settings", upgradeSavedView(oldView), {
    cardFocus: "mainParent", filtersOpen: false, charactersOpen: true,
    presetName: "End", hideRaceSparks: true, skillSetPriority: 2,
  });
}

/**
 * Counts on your own veterans (tests/fixture.js). The expected numbers were
 * checked separately; update them when tests/make_fixture.py is run on a newer file.
 */
const EXPECTED_COUNTS_ON_FIXTURE = {
  all: 244,
  inheritanceStamina6: 13,
  mainParentEndCloser2: 7,
  inheritanceEndCloser4AndPower3: 1,
  inheritanceAnyBlue7: 12,
};
const POWER = 3;

function testRealVeterans() {
  const realVeterans = parseVeteranDump(TEST_VETERAN_DUMP, GAME_DATA).veterans;
  const realDatabase = buildDatabase(GAME_DATA, realVeterans);
  function countFound(filters) {
    return searchVeterans(realDatabase, filters).length;
  }

  const counts = {};
  counts.all = countFound(createDefaultFilters());

  let filters = createDefaultFilters();
  filters.inheritance.blue.push(rule(STAMINA, 6, 9));
  counts.inheritanceStamina6 = countFound(filters);

  filters = createDefaultFilters();
  filters.mainParent.pink.push(rule(END_CLOSER, 2, 3));
  counts.mainParentEndCloser2 = countFound(filters);

  filters = createDefaultFilters();
  filters.inheritance.pink.push(rule(END_CLOSER, 4, 9));
  filters.inheritance.blue.push(rule(POWER, 3, 9));
  counts.inheritanceEndCloser4AndPower3 = countFound(filters);

  filters = createDefaultFilters();
  filters.inheritance.blue.push(rule(ANY_SPARK, 7, 9));
  counts.inheritanceAnyBlue7 = countFound(filters);

  report.check("counts on your own veterans", counts, EXPECTED_COUNTS_ON_FIXTURE);
}

try {
  testRulesAndSorting();
  testPreferredSkills();
  testGeneralCriteria();
  testVeteranFileReading();
  testOldSavedSettings();
  testRealVeterans();
} catch (error) {
  report.addException(error);
}
report.finish();
