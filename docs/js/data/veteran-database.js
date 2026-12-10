/**
 * Prepares loaded veterans for searching: names, star counts per spark and
 * star totals, computed once instead of on every search. No page drawing here.
 *
 * Star counts are kept per "scope":
 *   mainParent   the veteran's own sparks (1-3 stars each). When the veteran is
 *                used as a grandparent, only these pass on.
 *   parent1/2    the sparks of the veteran's two parents
 *   inheritance  all three added up (1-9). This is what counts when the veteran
 *                itself is used as a parent.
 */

import { SPARK_KIND, WHITE_SPARK_KINDS } from "./game-constants.js";

export const VETERAN_SCOPES = ["inheritance", "mainParent", "parent1", "parent2"];

/**
 * @param {object} gameData GAME_DATA from generated/game-data.js
 * @param {object[]} veterans compact veterans from veteran-parser.js
 * @returns {{sparks: Map<number, object>, sparksByKind: object, veterans: object[]}}
 */
export function buildDatabase(gameData, veterans) {
  const sparks = buildSparkTable(gameData);
  const preparedVeterans = veterans.map((veteran) => prepareVeteran(veteran, gameData, sparks));
  return {
    sparks,
    sparksByKind: groupSparksByKind(sparks),
    veterans: preparedVeterans,
  };
}

/** Spark id -> { id, name, kind, skillId } (skillId only on white skill sparks). */
function buildSparkTable(gameData) {
  const sparks = new Map();
  for (const [sparkIdText, spark] of Object.entries(gameData.sparks)) {
    const sparkId = Number(sparkIdText);
    sparks.set(sparkId, {
      id: sparkId,
      name: spark.name,
      kind: spark.kind,
      skillId: spark.skillId || 0,
    });
  }
  return sparks;
}

/** { blue: [spark, ...], pink: [...], ... }, each list sorted by name. */
function groupSparksByKind(sparks) {
  const sparksByKind = {};
  for (const spark of sparks.values()) {
    if (!sparksByKind[spark.kind]) {
      sparksByKind[spark.kind] = [];
    }
    sparksByKind[spark.kind].push(spark);
  }
  for (const list of Object.values(sparksByKind)) {
    list.sort((first, second) => first.name.localeCompare(second.name));
  }
  return sparksByKind;
}

/** Name, outfit and character of a card. Unknown cards get a placeholder name. */
export function describeCard(cardId, gameData) {
  const card = gameData.cards[cardId];
  if (!card) {
    return {
      cardId,
      characterId: 0,
      name: cardId ? "Card " + cardId : "-",
      outfit: "",
    };
  }
  return {
    cardId,
    characterId: card.characterId,
    name: gameData.characters[card.characterId] || "Character " + card.characterId,
    outfit: card.outfit,
  };
}

function prepareVeteran(veteran, gameData, sparks) {
  const mainParentStars = starsBySpark(veteran.factorIds.mainParent, gameData);
  const parent1Stars = starsBySpark(veteran.factorIds.parent1, gameData);
  const parent2Stars = starsBySpark(veteran.factorIds.parent2, gameData);
  const inheritanceStars = addStarMaps([mainParentStars, parent1Stars, parent2Stars]);

  const starsByScope = {
    inheritance: inheritanceStars,
    mainParent: mainParentStars,
    parent1: parent1Stars,
    parent2: parent2Stars,
  };
  const totalsByScope = {};
  for (const scope of VETERAN_SCOPES) {
    totalsByScope[scope] = starTotals(starsByScope[scope], sparks);
  }

  const ownCard = describeCard(veteran.cardId, gameData);
  const parentCards = veteran.parentCardIds.map((cardId) => describeCard(cardId, gameData));
  const stats = veteran.stats;

  return {
    source: veteran,
    id: veteran.id,
    cardId: veteran.cardId,
    characterId: ownCard.characterId,
    name: ownCard.name,
    outfit: ownCard.outfit,
    parents: parentCards,
    parentCharacterIds: parentCards.map((parent) => parent.characterId),
    starsByScope,
    totalsByScope,
    statTotal: stats.speed + stats.stamina + stats.power + stats.guts + stats.wit,
    searchText: buildSearchText(ownCard, parentCards, veteran.memo, inheritanceStars, sparks),
  };
}

/** Spark id -> stars, from a list of factor ids. Unknown factor ids are skipped. */
function starsBySpark(factorIds, gameData) {
  const stars = new Map();
  for (const factorId of factorIds) {
    const factor = gameData.factors[factorId];
    if (!factor) {
      continue;
    }
    const [sparkId, factorStars] = factor;
    stars.set(sparkId, (stars.get(sparkId) || 0) + factorStars);
  }
  return stars;
}

function addStarMaps(starMaps) {
  const total = new Map();
  for (const starMap of starMaps) {
    for (const [sparkId, stars] of starMap) {
      total.set(sparkId, (total.get(sparkId) || 0) + stars);
    }
  }
  return total;
}

/** Star sums per colour, plus how many different white sparks there are. */
function starTotals(starMap, sparks) {
  const totals = { blue: 0, pink: 0, green: 0, white: 0, whiteSparkCount: 0 };
  for (const [sparkId, stars] of starMap) {
    const spark = sparks.get(sparkId);
    if (!spark) {
      continue;
    }
    if (spark.kind === SPARK_KIND.BLUE) {
      totals.blue += stars;
    } else if (spark.kind === SPARK_KIND.PINK) {
      totals.pink += stars;
    } else if (spark.kind === SPARK_KIND.GREEN) {
      totals.green += stars;
    } else if (WHITE_SPARK_KINDS.includes(spark.kind)) {
      totals.white += stars;
      totals.whiteSparkCount += 1;
    }
  }
  return totals;
}

/** Lower-case text the search box looks in: names, outfits, memo and spark names. */
function buildSearchText(ownCard, parentCards, memo, inheritanceStars, sparks) {
  const parts = [ownCard.name, ownCard.outfit, memo];
  for (const parent of parentCards) {
    parts.push(parent.name);
  }
  for (const sparkId of inheritanceStars.keys()) {
    const spark = sparks.get(sparkId);
    if (spark) {
      parts.push(spark.name);
    }
  }
  return parts.join(" | ").toLowerCase();
}
