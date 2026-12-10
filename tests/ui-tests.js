/**
 * Tests that click through the real page with your own veterans
 * (tests/fixture.js), like a user would.
 *
 * The expected counts are worked out here straight from the raw veteran file
 * and the game data, without the page's own code, so a bug in the page cannot
 * hide itself by being wrong in the same way twice.
 */

import { startApp } from "../docs/js/app.js";
import { SKILL_TAG } from "../docs/js/data/game-constants.js";
import { GAME_DATA } from "../docs/js/data/generated/game-data.js";
import { TEST_VETERAN_DUMP } from "./fixture.js";
import { clearSavedData, TestReport, wait } from "./test-report.js";

// The test page saves under its own prefix and must never touch the real page's data.
const TEST_STORAGE_PREFIX = "umaFinder.uitest.";
const REAL_FILTERS_KEY = "umaFinder.v1.state2";
const SEARCH_WAIT_MS = 300;   // the search box waits 150 ms after typing

const report = new TestReport();
const realFiltersBefore = localStorage.getItem(REAL_FILTERS_KEY);
clearSavedData(TEST_STORAGE_PREFIX);
window.confirm = () => true;   // "Reset the set?" and similar questions: answer yes

startApp({ storagePrefix: TEST_STORAGE_PREFIX, veteranDump: TEST_VETERAN_DUMP });

// ------------------------------------------------------------ page helpers

function findElement(selector, root = document) {
  return root.querySelector(selector);
}

function findAll(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

/** The first button inside `root` whose text contains `text`. */
function findButton(root, text) {
  return findAll("button", root).find((button) => button.textContent.includes(text));
}

/** The number of veterans in the results heading ("12 of 244 veterans"). */
function shownCount() {
  return parseInt(findElement(".result-count").textContent, 10);
}

/** Tell the page a control changed, as typing or choosing would. */
function sendEvent(element, eventType) {
  element.dispatchEvent(new Event(eventType, { bubbles: true }));
}

function setValue(element, value, eventType) {
  element.value = value;
  sendEvent(element, eventType);
}

/** Type into a search dropdown and pick the item whose name starts with `itemName`. */
function pickFromDropdown(textBox, typedText, itemName) {
  textBox.focus();
  setValue(textBox, typedText, "input");
  const dropdown = textBox.closest(".search-dropdown");
  const items = findAll(".search-dropdown-item", dropdown);
  const item = itemName ? items.find((row) => row.textContent.startsWith(itemName)) : items[0];
  item.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
}

function inheritancePanel() {
  return findElement("#inheritance-panel");
}

function mainParentPanel() {
  return findElement("#main-parent-panel");
}

function resetFilters() {
  findButton(findElement("#page-header"), "Reset filters").click();
}

// ------------------------------------------------------------ expected values from the raw file

function factorIdsOf(factorList) {
  return factorList.map((factor) => factor.factor_id);
}

function parentsOf(entry) {
  return [10, 20].map((positionId) => entry.succession_chara_array.find((parent) => parent.position_id === positionId));
}

/** Each raw veteran as: its own factor ids, its parents' factor ids, its parents' card ids. */
const rawVeterans = TEST_VETERAN_DUMP.map((entry) => ({
  mainParentFactorIds: factorIdsOf(entry.factor_info_array),
  parentFactorIds: parentsOf(entry).map((parent) => factorIdsOf(parent.factor_info_array)),
  parentCardIds: parentsOf(entry).map((parent) => parent.card_id),
}));

/** spark id -> stars, from lists of factor ids */
function starsBySpark(factorIdLists) {
  const stars = {};
  for (const factorIds of factorIdLists) {
    for (const factorId of factorIds) {
      const [sparkId, factorStars] = GAME_DATA.factors[factorId];
      stars[sparkId] = (stars[sparkId] || 0) + factorStars;
    }
  }
  return stars;
}

/**
 * How many raw veterans pass a check.
 * @param {Function} passes gets (mainParentStars, inheritanceStars, rawVeteran)
 */
function expectedCount(passes) {
  let count = 0;
  for (const veteran of rawVeterans) {
    const mainParentStars = starsBySpark([veteran.mainParentFactorIds]);
    const inheritanceStars = starsBySpark([veteran.mainParentFactorIds, ...veteran.parentFactorIds]);
    if (passes(mainParentStars, inheritanceStars, veteran)) {
      count++;
    }
  }
  return count;
}

function sparkIdByName(name, kind) {
  const found = Object.entries(GAME_DATA.sparks).find(([, spark]) => spark.name === name && spark.kind === kind);
  return Number(found[0]);
}

function skillTagsOfSparkId(sparkId) {
  const spark = GAME_DATA.sparks[sparkId];
  const isSkillSpark = spark && spark.kind === "skill" && spark.skillId && GAME_DATA.skills[spark.skillId];
  return isSkillSpark ? GAME_DATA.skills[spark.skillId].tags : [];
}

/** Sparks that at least one veteran has, in a scope. */
function ownedSparkIds(scope) {
  const owned = new Set();
  for (const veteran of rawVeterans) {
    const lists = scope === "mainParent"
      ? [veteran.mainParentFactorIds]
      : [veteran.mainParentFactorIds, ...veteran.parentFactorIds];
    Object.keys(starsBySpark(lists)).forEach((sparkId) => owned.add(Number(sparkId)));
  }
  return owned;
}

const ownedInInheritance = ownedSparkIds("inheritance");
const ownedOnMainParent = ownedSparkIds("mainParent");

/**
 * The default End Closer set, written out again here: End Closer skills,
 * minus recovery and debuff skills (unless they also give speed or
 * acceleration), minus the set's removals, plus the common additions.
 * Keep in step with docs/js/skill-sets.js.
 */
function expectedEndCloserSet() {
  const removed = [20155, 20147, 20150];
  const added = [20033, 20036, 20161, 20166, 20165, 21009, 21015, 21010, 21016, 20159];
  const sparkIds = [];
  for (const sparkIdText of Object.keys(GAME_DATA.sparks)) {
    const sparkId = Number(sparkIdText);
    const tags = skillTagsOfSparkId(sparkId);
    if (!tags.includes(SKILL_TAG.END_CLOSER) || removed.includes(sparkId)) {
      continue;
    }
    const isRecoveryOrDebuff = tags.includes(SKILL_TAG.RECOVERY) || tags.includes(SKILL_TAG.DEBUFF);
    const alsoHelpsSpeed = tags.includes(SKILL_TAG.SPEED) || tags.includes(SKILL_TAG.ACCELERATION);
    if (isRecoveryOrDebuff && !alsoHelpsSpeed) {
      continue;
    }
    sparkIds.push(sparkId);
  }
  for (const sparkId of added) {
    if (!sparkIds.includes(sparkId)) {
      sparkIds.push(sparkId);
    }
  }
  return sparkIds;
}

// ------------------------------------------------------------ the tests

const END_CLOSER = 24;
const LATE_SURGER = 23;

function testPinkRules() {
  report.check("all veterans shown at the start", shownCount(), TEST_VETERAN_DUMP.length);

  findButton(mainParentPanel(), "Add Pink Factor").click();
  setValue(findElement(".rule-section-pink select", mainParentPanel()), String(END_CLOSER), "change");
  report.check("main End Closer 1+", shownCount(), expectedCount((main) => (main[END_CLOSER] || 0) >= 1));
  setValue(findElement(".rule-section-pink .star-range-low", mainParentPanel()), "2", "input");
  report.check("main End Closer 2+", shownCount(), expectedCount((main) => (main[END_CLOSER] || 0) >= 2));

  findButton(mainParentPanel(), "Add Pink Factor").click();
  const secondRow = () => findAll(".rule-section-pink .rule-row", mainParentPanel())[1];
  setValue(findElement("select", secondRow()), String(LATE_SURGER), "change");
  setValue(findElement(".star-range-low", secondRow()), "2", "input");
  report.check("End Closer 2+ AND Late Surger 2+", shownCount(),
    expectedCount((main) => (main[END_CLOSER] || 0) >= 2 && (main[LATE_SURGER] || 0) >= 2));
  findButton(findElement(".and-or-toggle", secondRow()), "OR").click();
  report.check("End Closer 2+ OR Late Surger 2+", shownCount(),
    expectedCount((main) => (main[END_CLOSER] || 0) >= 2 || (main[LATE_SURGER] || 0) >= 2));

  // Clicking "2★" on the second row, which is the range's low end: exactly 2 stars.
  findElement('.star-range-labels span[data-stars="2"]', secondRow()).click();
  report.check("star label click: Late Surger exactly 2", shownCount(),
    expectedCount((main) => (main[END_CLOSER] || 0) >= 2 || (main[LATE_SURGER] || 0) === 2));

  resetFilters();
  report.check("reset shows everyone again", shownCount(), TEST_VETERAN_DUMP.length);
}

function testFavouriteIcons() {
  // Game values 0-14 use pictures 0.png-14.png and are shown as #1-#15. Unlocked veterans have no icon.
  const iconChips = findAll("#general-panel .favourite-icon-chips .toggle-chip");
  const iconValuesInFile = new Set(TEST_VETERAN_DUMP.map((entry) => (entry.is_locked === 0 ? null : entry.icon_type)));
  report.check("one icon chip per icon in use", iconChips.length, iconValuesInFile.size);
  report.check("first icon chip = no icon", iconChips[0].title, "Veterans without an icon");
  const clubChip = iconChips.find((chip) => chip.title.startsWith("Favourite icon #9"));
  const clubPicture = clubChip ? findElement("img", clubChip).getAttribute("src") : "";
  report.check("icon value 8 (#9) uses 8.png", clubPicture.endsWith("img/favourite-icons/8.png"), true);
}

function testWhiteAndBlueRules() {
  findButton(inheritancePanel(), "Add White Factor").click();
  const whiteTextBox = () => findElement(".rule-section-white .rule-row input[type=text]", inheritancePanel());
  report.check("new white row gets the focus", document.activeElement === whiteTextBox(), true);

  const textBox = whiteTextBox();
  setValue(textBox, "straightaway spurt", "input");
  const firstItem = findElement(".search-dropdown-item", textBox.closest(".search-dropdown"));
  report.check("dropdown shows the match", Boolean(firstItem) && firstItem.textContent.startsWith("Straightaway Spurt"), true);
  firstItem.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  const spurt = sparkIdByName("Straightaway Spurt", "skill");
  report.check("inheritance Straightaway Spurt", shownCount(),
    expectedCount((main, inheritance) => (inheritance[spurt] || 0) >= 1));
  report.check("row keeps the chosen name", whiteTextBox().value, "Straightaway Spurt");

  findButton(inheritancePanel(), "Add Blue Factor").click();
  setValue(findElement(".rule-section-blue .star-range-low", inheritancePanel()), "7", "input");
  const blueSparkIds = Object.keys(GAME_DATA.sparks).filter((sparkId) => GAME_DATA.sparks[sparkId].kind === "blue");
  report.check("any blue 7+ AND Straightaway Spurt", shownCount(),
    expectedCount((main, inheritance) => (inheritance[spurt] || 0) >= 1
      && blueSparkIds.some((sparkId) => (inheritance[sparkId] || 0) >= 7)));
  resetFilters();
}

function testPreferredAndSkillBrowser() {
  const preferredBox = findElement(".preferred-section input[type=text]", inheritancePanel());
  pickFromDropdown(preferredBox, "end closer corners", "End Closer Corners ○");
  report.check("preferred row added", findAll(".preference-row", inheritancePanel()).length, 1);
  report.check("top card has the preferred spark", findElement(".veteran-card").textContent.includes("End Closer Corners ○"), true);
  report.check("preferred skills never hide veterans", shownCount(), TEST_VETERAN_DUMP.length);

  findButton(findElement("#page-header"), "Skill browser").click();
  findButton(findElement(".dialog"), "End Closer").click();
  const endCloserSkillsOwned = Object.keys(GAME_DATA.sparks)
    .map(Number)
    .filter((sparkId) => skillTagsOfSparkId(sparkId).includes(SKILL_TAG.END_CLOSER) && ownedInInheritance.has(sparkId));
  report.check("browser lists owned End Closer skills", findAll(".dialog tbody tr").length, endCloserSkillsOwned.length);
  findButton(findElement(".dialog"), "Add all shown").click();
  // End Closer Corners was in the list already
  report.check("preferred list after adding all", findAll(".preference-row", inheritancePanel()).length, endCloserSkillsOwned.length);
  findButton(findElement(".dialog"), "Close").click();
  report.check("browser closed", Boolean(findElement(".dialog")), false);

  const saved = JSON.parse(localStorage.getItem(TEST_STORAGE_PREFIX + "state2"));
  report.check("the real page's saved filters are untouched", localStorage.getItem(REAL_FILTERS_KEY), realFiltersBefore);
  report.check("filters saved", saved.filters.inheritance.preferred.length, endCloserSkillsOwned.length);
}

function testCardFocus() {
  findButton(findElement(".results-toolbar"), "Parent 1").click();
  report.check("focus Parent 1 marks the parent", findElement(".veteran-card .family-member.selected .family-member-role").textContent, "Parent 1");
  findElement(".veteran-card .all-sparks-button").click();
  report.check("one card switched back to all sparks", findElement(".veteran-card .all-sparks-button").classList.contains("selected"), true);
}

function testGreatParentInclude() {
  resetFilters();
  const oguriId = Number(Object.keys(GAME_DATA.characters).find((characterId) => GAME_DATA.characters[characterId] === "Oguri Cap"));
  const greatParentColumn = () => findAll("#character-filter .character-column")[1];
  pickFromDropdown(findElement(".character-picker-include input", greatParentColumn()), "oguri");
  report.check("great parent Oguri Cap", shownCount(), expectedCount((main, inheritance, veteran) =>
    veteran.parentCardIds.some((cardId) => GAME_DATA.cards[cardId] && GAME_DATA.cards[cardId].characterId === oguriId)));
  report.check("chosen character shown", findElement(".chosen-character", greatParentColumn()).textContent.includes("Oguri Cap"), true);
  resetFilters();
  report.check("reset clears the character", shownCount(), TEST_VETERAN_DUMP.length);
}

function testSkillSets() {
  const endCloserSet = expectedEndCloserSet();
  const setButton = () => findAll(".skill-set-button", mainParentPanel())
    .find((button) => button.textContent.startsWith("End Closer"));

  setButton().click();
  report.check("set button adds the owned skills of the set", findAll(".preference-row", mainParentPanel()).length,
    endCloserSet.filter((sparkId) => ownedOnMainParent.has(sparkId)).length);

  // Remove one skill from the set, check it is saved and marked as changed, then reset it.
  findButton(mainParentPanel(), "Edit sets").click();
  report.check("set editor open", findElement(".dialog h2").textContent, "Skill sets");
  const firstRowInSet = findAll(".dialog tbody tr").find((row) => row.textContent.includes("✓ In set"));
  findButton(firstRowInSet, "In set").click();
  const savedSets = () => JSON.parse(localStorage.getItem(TEST_STORAGE_PREFIX + "skillSets"));
  report.check("changed set saved", savedSets().end.length, endCloserSet.length - 1);
  report.check("set button marked as changed", setButton().classList.contains("custom-skill-set"), true);
  findButton(findElement(".dialog"), "Reset to default").click();
  report.check("set reset", savedSets().end, undefined);
  findButton(findElement(".dialog"), "Close").click();
}

async function testSearchBox() {
  setValue(findElement("#page-header input[type=search]"), "oguri", "input");
  await wait(SEARCH_WAIT_MS);
  const count = shownCount();
  report.check("search 'oguri' narrows the list", count > 0 && count < TEST_VETERAN_DUMP.length, true);
}

async function runAllTests() {
  try {
    testPinkRules();
    testFavouriteIcons();
    testWhiteAndBlueRules();
    testPreferredAndSkillBrowser();
    testCardFocus();
    testGreatParentInclude();
    testSkillSets();
    await testSearchBox();
  } catch (error) {
    report.addException(error);
  }
  report.finish();
}

runAllTests();
