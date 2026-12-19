/**
 * Screenshot page: the real page with your own veterans (tests/fixture.js)
 * and its own saved data, so it never changes your real filters.
 *
 * The part after # in the address picks what to show:
 *   #demo              a few blue, pink and preferred filters
 *   #demo-closed       the same with the filter panels closed
 *   #demo-main         the same with the cards showing main parent sparks
 *   #demo-characters   the same with a character chosen in "Include"
 *   #demo-memo         the same with two memo tags chosen
 *   #demo-two-groups   the same with every other preferred skill at priority P1
 *   The words can be combined: #demo-closed-main.
 *   #skills            the skill browser (End Closer skills)
 *   #skills-set        the skill browser editing the End Closer set
 * Open it through python tools/serve.py.
 */

import { startApp } from "../docs/js/app.js";
import { ownerCount } from "../docs/js/data/collection.js";
import { SKILL_TAG } from "../docs/js/data/game-constants.js";
import { openSkillBrowser } from "../docs/js/page/skill-browser.js";
import { redrawEverything, state } from "../docs/js/saving/state.js";
import { createDefaultFilters, createRule } from "../docs/js/search/filters.js";
import { skillSetSparkIds } from "../docs/js/search/skill-sets.js";
import { TEST_VETERAN_DUMP } from "./fixture.js";

const PREVIEW_STORAGE_PREFIX = "umaFinder.preview.";

// Spark ids from the game data
const STAMINA = 2;
const POWER = 3;
const END_CLOSER = 24;
// A character for the "#demo-characters" view
const SPECIAL_WEEK = 1001;
// Memo tags for the "#demo-memo" view (memos in the fixture)
const DEMO_MEMO_TAGS = ["cm21", "leo 26"];

const view = location.hash.slice(1);

startApp({ storagePrefix: PREVIEW_STORAGE_PREFIX, veteranDump: TEST_VETERAN_DUMP });

if (view.startsWith("demo")) {
  showDemoFilters();
} else if (view === "skills") {
  openSkillBrowser({ styleTags: [SKILL_TAG.END_CLOSER], targetScope: "inheritance" });
} else if (view === "skills-set") {
  openSkillBrowser({ mode: "editSets", setKey: "end" });
}

function showDemoFilters() {
  const filters = createDefaultFilters();
  const staminaRule = createRule(STAMINA, 9);
  staminaRule.minStars = 3;
  const powerRule = createRule(POWER, 9);
  powerRule.minStars = 3;
  powerRule.join = "or";
  const endCloserRule = createRule(END_CLOSER, 9);
  endCloserRule.minStars = 2;
  filters.inheritance.blue.push(staminaRule, powerRule);
  filters.inheritance.pink.push(endCloserRule);

  for (const sparkId of skillSetSparkIds("end")) {
    if (ownerCount(sparkId, "inheritance") > 0) {
      const listPosition = filters.inheritance.preferred.length;
      const useSecondGroup = view.includes("two-groups") && listPosition % 2 === 1;
      const priority = useSecondGroup ? 1 : 0;
      filters.inheritance.preferred.push({ sparkId, priority });
    }
  }
  if (view.includes("characters")) {
    filters.general.mainParentInclude.push(SPECIAL_WEEK);
  }
  if (view.includes("memo")) {
    filters.general.memoTags.push(...DEMO_MEMO_TAGS);
  }
  if (view.includes("closed")) {
    state.view.filtersOpen = false;
  }
  if (view.includes("main")) {
    state.view.cardFocus = "mainParent";
  }
  state.filters = filters;
  redrawEverything();
}
