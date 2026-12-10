/**
 * Skill sets: groups of white skill sparks behind the set buttons (Front Runner,
 * Mile, ...) under the preferred lists, and editable in the skill browser.
 *
 * A default set is built from the game's skill tags:
 *   1. every white skill spark with the set's tag
 *   2. minus recovery and debuff skills, unless they also give speed or
 *      acceleration (the set's `keep` list is never dropped here)
 *   3. minus the set's `remove` list
 *   4. plus COMMON_ADDITIONS and the set's `add` list
 * The numbers are spark ids: they stay the same across game updates, names may not.
 *
 * The user can save their own version of any set; "Reset to default" removes it.
 */

import { collection, skillTagsOfSpark } from "../data/collection.js";
import { SKILL_TAG } from "../data/game-constants.js";
import { loadSaved, save, STORAGE_KEY } from "../saving/storage.js";
import { isPlainObject } from "../shared/helpers.js";

/** Added to every default set. */
const COMMON_ADDITIONS = [
  20033,  // Corner Adept ○
  20036,  // Straightaway Adept
  20161,  // Tail Held High
  20166,  // Playtime's Over!
  20165,  // Slipstream
  21009,  // Racing Spirit: Stamina
  21015,  // Racing Spirit: Stamina +
  21010,  // Racing Spirit: Power
  21016,  // Racing Spirit: Power +
];

const UMA_STAN = 20159;

export const SKILL_SETS = [
  {
    key: "front",
    label: "Front Runner",
    tag: SKILL_TAG.FRONT_RUNNER,
    add: [
      20160,  // Groundwork
      20045,  // Prudent Positioning
      21005,  // Ignited Spirit WIT
      21025,  // Ignited Spirit: Wit +
    ],
  },
  {
    key: "pace",
    label: "Pace Chaser",
    tag: SKILL_TAG.PACE_CHASER,
    add: [UMA_STAN],
    remove: [
      20134,  // Straight Descent
      20153,  // Pace Chaser Savvy ○
      20241,  // Aspire
      20136,  // Tactical Tweak
    ],
  },
  {
    key: "late",
    label: "Late Surger",
    tag: SKILL_TAG.LATE_SURGER,
    add: [UMA_STAN],
    remove: [
      20154,  // Late Surger Savvy ○
      20140,  // Fighter
    ],
  },
  {
    key: "end",
    label: "End Closer",
    tag: SKILL_TAG.END_CLOSER,
    add: [UMA_STAN],
    remove: [
      20155,  // End Closer Savvy ○
      20147,  // I Can See Right Through You
      20150,  // Strategist
    ],
  },
  {
    key: "sprint",
    label: "Sprint",
    tag: SKILL_TAG.SPRINT,
    remove: [
      20066,  // Wait-and-See
    ],
  },
  {
    key: "mile",
    label: "Mile",
    tag: SKILL_TAG.MILE,
    keep: [
      20108,  // Speed Eater: a debuff, but wanted
    ],
  },
  {
    key: "medium",
    label: "Medium",
    tag: SKILL_TAG.MEDIUM,
    remove: [
      20113,  // Thunderbolt Step
      20112,  // Hawkeye
    ],
  },
  {
    key: "long",
    label: "Long",
    tag: SKILL_TAG.LONG,
  },
  {
    key: "dirt",
    label: "Dirt",
    tag: SKILL_TAG.DIRT,
  },
];

/** The four running style sets: the first row of set buttons. */
export const STYLE_SET_COUNT = 4;

// set key -> list of spark ids, for the sets the user has changed
let customSkillSets = {};

export function loadCustomSkillSets() {
  const saved = loadSaved(STORAGE_KEY.SKILL_SETS, {});
  customSkillSets = isPlainObject(saved) ? saved : {};
}

export function skillSetByKey(key) {
  return SKILL_SETS.find((skillSet) => skillSet.key === key);
}

export function isCustomSkillSet(key) {
  return Array.isArray(customSkillSets[key]);
}

/** The spark ids in a set: the user's own version if there is one, else the default. */
export function skillSetSparkIds(key) {
  if (isCustomSkillSet(key)) {
    return customSkillSets[key];
  }
  return defaultSkillSetSparkIds(key);
}

/** Recovery and debuff skills are left out unless they also give speed or acceleration. */
function isRecoveryOrDebuffOnly(tags) {
  const isRecoveryOrDebuff = tags.includes(SKILL_TAG.RECOVERY) || tags.includes(SKILL_TAG.DEBUFF);
  const alsoHelpsSpeed = tags.includes(SKILL_TAG.SPEED) || tags.includes(SKILL_TAG.ACCELERATION);
  return isRecoveryOrDebuff && !alsoHelpsSpeed;
}

/** The default contents of a set; see the top of this file. */
export function defaultSkillSetSparkIds(key) {
  const skillSet = skillSetByKey(key);
  const keep = skillSet.keep || [];
  const remove = skillSet.remove || [];
  const sparkIds = [];

  for (const spark of collection.skillSparks) {
    const tags = skillTagsOfSpark(spark);
    if (!tags.includes(skillSet.tag) || remove.includes(spark.id)) {
      continue;
    }
    if (isRecoveryOrDebuffOnly(tags) && !keep.includes(spark.id)) {
      continue;
    }
    sparkIds.push(spark.id);
  }

  const knownSparkIds = new Set(collection.skillSparks.map((spark) => spark.id));
  const additions = [...COMMON_ADDITIONS, ...(skillSet.add || [])];
  for (const sparkId of additions) {
    if (knownSparkIds.has(sparkId) && !sparkIds.includes(sparkId)) {
      sparkIds.push(sparkId);
    }
  }
  return sparkIds;
}

export function saveCustomSkillSet(key, sparkIds) {
  customSkillSets[key] = sparkIds;
  save(STORAGE_KEY.SKILL_SETS, customSkillSets);
}

export function resetSkillSet(key) {
  delete customSkillSets[key];
  save(STORAGE_KEY.SKILL_SETS, customSkillSets);
}

/** The user's own sets, for the settings export file. */
export function customSkillSetsForExport() {
  return customSkillSets;
}

/** Take the sets from an imported settings file. Returns how many were taken. */
export function importCustomSkillSets(importedSets) {
  let importedCount = 0;
  for (const [key, sparkIds] of Object.entries(importedSets)) {
    if (skillSetByKey(key) && Array.isArray(sparkIds)) {
      customSkillSets[key] = sparkIds.filter((sparkId) => typeof sparkId === "number");
      importedCount++;
    }
  }
  save(STORAGE_KEY.SKILL_SETS, customSkillSets);
  return importedCount;
}
