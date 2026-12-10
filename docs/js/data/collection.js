/**
 * The loaded veterans and the lookups built from them: how many veterans have
 * each spark, and which sparks and characters the lists and menus offer.
 */

import { hasCharacterImage } from "../widgets/images.js";
import { PINK_SPARK_ORDER, SPARK_KIND, WHITE_SPARK_KINDS } from "./game-constants.js";
import { GAME_DATA } from "./generated/game-data.js";
import { buildDatabase } from "./veteran-database.js";

export const collection = {
  veteranFile: null,       // { fileName, loadedAt, veterans }, null until a file is loaded
  database: null,          // from veteran-database.js
  ownerCounts: new Map(),  // spark id -> { inheritance, mainParent }: how many veterans have it there
  blueSparks: [],          // by game order
  pinkSparks: [],          // by game order (PINK_SPARK_ORDER)
  greenSparks: [],         // by name
  whiteSparks: [],         // skills, races, scenario and other sparks, by name
  skillSparks: [],         // white sparks that grant a known skill (skill browser, skill sets)
  characters: [],          // characters in the collection: { id, name, mainParentCount, parentCount, cardId }
};

export function hasVeterans() {
  return collection.veteranFile !== null;
}

/** Use a newly loaded (or saved) veteran file. null = no veterans. */
export function setVeteranFile(veteranFile) {
  collection.veteranFile = veteranFile;
  rebuildCollection();
}

function rebuildCollection() {
  const veterans = collection.veteranFile ? collection.veteranFile.veterans : [];
  collection.database = buildDatabase(GAME_DATA, veterans);
  collection.ownerCounts = countSparkOwners(collection.database.veterans);
  buildSparkLists(collection.database.sparksByKind);
  collection.characters = listCharacters(collection.database.veterans);
}

function countSparkOwners(veterans) {
  const ownerCounts = new Map();
  for (const veteran of veterans) {
    for (const scope of ["inheritance", "mainParent"]) {
      for (const sparkId of veteran.starsByScope[scope].keys()) {
        if (!ownerCounts.has(sparkId)) {
          ownerCounts.set(sparkId, { inheritance: 0, mainParent: 0 });
        }
        ownerCounts.get(sparkId)[scope] += 1;
      }
    }
  }
  return ownerCounts;
}

/** How many veterans have this spark in the scope ("inheritance" or "mainParent"). */
export function ownerCount(sparkId, scope) {
  const counts = collection.ownerCounts.get(sparkId);
  return counts ? counts[scope] : 0;
}

function pinkOrderPosition(spark) {
  const position = PINK_SPARK_ORDER.indexOf(spark.id);
  return position >= 0 ? position : PINK_SPARK_ORDER.length;
}

function buildSparkLists(sparksByKind) {
  const sparksOfKind = (kind) => (sparksByKind[kind] || []).slice();

  collection.blueSparks = sparksOfKind(SPARK_KIND.BLUE).sort((first, second) => first.id - second.id);
  collection.pinkSparks = sparksOfKind(SPARK_KIND.PINK)
    .sort((first, second) => pinkOrderPosition(first) - pinkOrderPosition(second));
  collection.greenSparks = sparksOfKind(SPARK_KIND.GREEN);

  const whiteSparks = WHITE_SPARK_KINDS.flatMap(sparksOfKind);
  collection.whiteSparks = whiteSparks.sort((first, second) => first.name.localeCompare(second.name));
  collection.skillSparks = sparksOfKind(SPARK_KIND.SKILL).filter((spark) => skillOfSpark(spark) !== null);
}

/** The game's skill behind a white skill spark: { name, rarity, tags }, or null. */
export function skillOfSpark(spark) {
  if (!spark || !spark.skillId) {
    return null;
  }
  return GAME_DATA.skills[spark.skillId] || null;
}

export function skillTagsOfSpark(spark) {
  const skill = skillOfSpark(spark);
  return skill ? skill.tags : [];
}

export function characterName(characterId) {
  return GAME_DATA.characters[characterId] || "#" + characterId;
}

/**
 * The characters that appear in the collection, as main parent or as a parent,
 * with a card to take their picture from (one that has a picture if possible).
 */
function listCharacters(veterans) {
  const charactersById = new Map();

  function countCharacter(characterId, cardId, countField) {
    if (!characterId) {
      return;
    }
    if (!charactersById.has(characterId)) {
      charactersById.set(characterId, {
        id: characterId,
        name: characterName(characterId),
        mainParentCount: 0,
        parentCount: 0,
        cardId: 0,
      });
    }
    const character = charactersById.get(characterId);
    character[countField] += 1;
    const isFirstCard = character.cardId === 0;
    const givesMissingPicture = !hasCharacterImage(character.cardId) && hasCharacterImage(cardId);
    if (isFirstCard || givesMissingPicture) {
      character.cardId = cardId;
    }
  }

  for (const veteran of veterans) {
    countCharacter(veteran.characterId, veteran.cardId, "mainParentCount");
    for (const parent of veteran.parents) {
      countCharacter(parent.characterId, parent.cardId, "parentCount");
    }
  }
  const characters = [...charactersById.values()];
  return characters.sort((first, second) => first.name.localeCompare(second.name));
}

/** A card of this character to show its picture: from the collection, else any card with a picture. */
export function pictureCardOfCharacter(characterId) {
  const character = collection.characters.find((entry) => entry.id === characterId);
  if (character) {
    return character.cardId;
  }
  for (const [cardIdText, card] of Object.entries(GAME_DATA.cards)) {
    const cardId = Number(cardIdText);
    if (card.characterId === characterId && hasCharacterImage(cardId)) {
      return cardId;
    }
  }
  return 0;
}

rebuildCollection();
