/**
 * Reads the game's veteran export (trained_chara_data.json) into the compact
 * veteran objects the rest of the page uses and saves in the browser.
 *
 * A compact veteran:
 * {
 *   id, cardId,
 *   stats:      { speed, stamina, power, guts, wit },
 *   aptitudes:  { turf, dirt, sprint, mile, medium, long, frontRunner, paceChaser, lateSurger, endCloser }  (1 = G ... 8 = S)
 *   rank, rankScore, scenarioId, wins, g1Wins, createdAt, memo,
 *   favouriteIcon: 0-14, or null when the veteran has no icon,
 *   factorIds:  { mainParent: [...], parent1: [...], parent2: [...] }   the sparks, as factor ids
 *   parentCardIds: [parent 1 card, parent 2 card]   (0 when missing)
 *   learnedSkills: [{ skillId, level }]
 * }
 */

// succession_chara_array.position_id of the veteran's own two parents
const PARENT_POSITION_IDS = [10, 20];

/** A problem with the chosen file that the user can fix by picking another file. */
export class VeteranFileError extends Error {}

/**
 * Turn a parsed veteran dump into compact veterans.
 * @param {*} rawDump the parsed JSON file
 * @param {object} gameData GAME_DATA from generated/game-data.js
 * @returns {{veterans: object[], warnings: string[]}}
 * @throws {VeteranFileError} when the file holds no veterans
 */
export function parseVeteranDump(rawDump, gameData) {
  const entries = findVeteranList(rawDump);
  if (!entries) {
    throw new VeteranFileError("This file has no veterans in it. Pick the trained_chara_data.json dump.");
  }

  const g1SaddleIds = new Set(gameData.g1SaddleIds);
  const unknownIds = new Set();
  const veterans = [];
  let skippedCount = 0;
  let missingParentCount = 0;

  for (const entry of entries) {
    if (!looksLikeVeteran(entry)) {
      skippedCount++;
      continue;
    }
    const veteran = parseVeteran(entry, g1SaddleIds);
    missingParentCount += countMissingParents(entry);
    collectUnknownIds(veteran, gameData, unknownIds);
    veterans.push(veteran);
  }

  if (veterans.length === 0) {
    throw new VeteranFileError("No veterans found in this file.");
  }

  const warnings = [];
  if (skippedCount > 0) {
    warnings.push(`${skippedCount} entries were not veterans and were skipped.`);
  }
  if (missingParentCount > 0) {
    warnings.push(`${missingParentCount} parent slots were missing.`);
  }
  if (unknownIds.size > 0) {
    warnings.push(`Some sparks or characters are newer than this page's game data (${unknownIds.size} unknown ids). ` +
      "Ask for an updated version of the page.");
  }
  return { veterans, warnings };
}

/**
 * Find the veteran list: the dump itself, or the first array of veterans
 * somewhere inside it (other export tools wrap it in an object).
 */
export function findVeteranList(value) {
  if (Array.isArray(value)) {
    return value.some(looksLikeVeteran) ? value : null;
  }
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) {
      const found = findVeteranList(child);
      if (found) {
        return found;
      }
    }
  }
  return null;
}

function looksLikeVeteran(entry) {
  return entry !== null
    && typeof entry === "object"
    && typeof entry.trained_chara_id === "number"
    && "card_id" in entry;
}

function parseVeteran(entry, g1SaddleIds) {
  const parentsByPosition = parentsByPositionId(entry);
  const parent1 = parentsByPosition.get(PARENT_POSITION_IDS[0]);
  const parent2 = parentsByPosition.get(PARENT_POSITION_IDS[1]);
  const winSaddleIds = arrayOrEmpty(entry.win_saddle_id_array);

  return {
    id: entry.trained_chara_id,
    cardId: numberOr(entry.card_id, 0),
    stats: {
      speed: numberOr(entry.speed, 0),
      stamina: numberOr(entry.stamina, 0),
      power: numberOr(entry.power, 0),
      guts: numberOr(entry.guts, 0),
      wit: numberOr(entry.wiz, 0),
    },
    aptitudes: {
      turf: numberOr(entry.proper_ground_turf, 0),
      dirt: numberOr(entry.proper_ground_dirt, 0),
      sprint: numberOr(entry.proper_distance_short, 0),
      mile: numberOr(entry.proper_distance_mile, 0),
      medium: numberOr(entry.proper_distance_middle, 0),
      long: numberOr(entry.proper_distance_long, 0),
      frontRunner: numberOr(entry.proper_running_style_nige, 0),
      paceChaser: numberOr(entry.proper_running_style_senko, 0),
      lateSurger: numberOr(entry.proper_running_style_sashi, 0),
      endCloser: numberOr(entry.proper_running_style_oikomi, 0),
    },
    rank: numberOr(entry.rank, 0),
    rankScore: numberOr(entry.rank_score, 0),
    scenarioId: numberOr(entry.scenario_id, 0),
    favouriteIcon: favouriteIconOf(entry),
    memo: typeof entry.memo === "string" ? entry.memo : "",
    wins: numberOr(entry.wins, 0),
    g1Wins: winSaddleIds.filter((saddleId) => g1SaddleIds.has(saddleId)).length,
    createdAt: typeof entry.create_time === "string" ? entry.create_time : "",
    factorIds: {
      mainParent: factorIdsOf(entry.factor_info_array),
      parent1: parent1 ? factorIdsOf(parent1.factor_info_array) : [],
      parent2: parent2 ? factorIdsOf(parent2.factor_info_array) : [],
    },
    parentCardIds: [
      parent1 ? numberOr(parent1.card_id, 0) : 0,
      parent2 ? numberOr(parent2.card_id, 0) : 0,
    ],
    learnedSkills: learnedSkillsOf(entry),
  };
}

/**
 * The favourite icon is a number 0-14: its position in the game's icon grid.
 * In the game the icon is also the lock: an unlocked veteran has no icon, but
 * its icon_type is still 0, which would show as the first icon (the carrot).
 */
function favouriteIconOf(entry) {
  if (entry.is_locked === 0) {
    return null;
  }
  return numberOr(entry.icon_type, null);
}

function parentsByPositionId(entry) {
  const parents = new Map();
  for (const parent of arrayOrEmpty(entry.succession_chara_array)) {
    if (parent !== null && typeof parent === "object") {
      parents.set(parent.position_id, parent);
    }
  }
  return parents;
}

function countMissingParents(entry) {
  const parents = parentsByPositionId(entry);
  return PARENT_POSITION_IDS.filter((positionId) => !parents.has(positionId)).length;
}

function factorIdsOf(factorArray) {
  const factorIds = [];
  for (const factor of arrayOrEmpty(factorArray)) {
    if (factor && typeof factor.factor_id === "number") {
      factorIds.push(factor.factor_id);
    }
  }
  return factorIds;
}

function learnedSkillsOf(entry) {
  const learnedSkills = [];
  for (const skill of arrayOrEmpty(entry.skill_array)) {
    if (skill && typeof skill.skill_id === "number") {
      learnedSkills.push({ skillId: skill.skill_id, level: numberOr(skill.level, 1) });
    }
  }
  return learnedSkills;
}

/** Remember factor and card ids that game-data.js does not know (newer than the page). */
function collectUnknownIds(veteran, gameData, unknownIds) {
  const allFactorIds = [
    ...veteran.factorIds.mainParent,
    ...veteran.factorIds.parent1,
    ...veteran.factorIds.parent2,
  ];
  for (const factorId of allFactorIds) {
    if (!gameData.factors[factorId]) {
      unknownIds.add("factor " + factorId);
    }
  }
  for (const cardId of [veteran.cardId, ...veteran.parentCardIds]) {
    if (cardId && !gameData.cards[cardId]) {
      unknownIds.add("card " + cardId);
    }
  }
}

function numberOr(value, fallback) {
  const isUsableNumber = typeof value === "number" && Number.isFinite(value);
  return isUsableNumber ? value : fallback;
}

function arrayOrEmpty(value) {
  return Array.isArray(value) ? value : [];
}
