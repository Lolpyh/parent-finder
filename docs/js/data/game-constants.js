/**
 * Fixed game facts and their display labels: spark kinds, skill tags,
 * aptitude letters and rank names.
 */

/** Spark kinds, as written into game-data.js by tools/build_master.py. */
export const SPARK_KIND = {
  BLUE: "blue",          // stats
  PINK: "pink",          // aptitudes
  GREEN: "green",        // unique skills
  SKILL: "skill",        // white: normal skills
  RACE: "race",          // white: race wins
  SCENARIO: "scenario",  // white: training scenario
  OTHER: "other",        // white: anything else
};

/** "White" sparks: everything that is not blue, pink or green. */
export const WHITE_SPARK_KINDS = [
  SPARK_KIND.SKILL,
  SPARK_KIND.RACE,
  SPARK_KIND.SCENARIO,
  SPARK_KIND.OTHER,
];

/**
 * Highest possible star count per filter scope. A spark has 1-3 stars on one
 * uma; inheritance adds up the veteran and its two parents, so up to 9.
 */
export const MAX_STARS = {
  inheritance: 9,
  mainParent: 3,
};

/**
 * Pink spark ids in the order the game shows them:
 * turf, dirt, then distances, then running styles.
 */
export const PINK_SPARK_ORDER = [
  11,  // Turf
  12,  // Dirt
  31,  // Sprint
  32,  // Mile
  33,  // Medium
  34,  // Long
  21,  // Front Runner
  22,  // Pace Chaser
  23,  // Late Surger
  24,  // End Closer
];

/** The game's skill tags (skill_data.tag_id). */
export const SKILL_TAG = {
  FRONT_RUNNER: 101,
  PACE_CHASER: 102,
  LATE_SURGER: 103,
  END_CLOSER: 104,
  SPRINT: 201,
  MILE: 202,
  MEDIUM: 203,
  LONG: 204,
  EARLY_RACE: 301,
  MID_RACE: 302,
  LATE_RACE: 303,
  SPEED: 401,
  RECOVERY: 402,
  ACCELERATION: 403,
  PASSIVE: 404,
  OTHER_EFFECT: 405,
  DEBUFF: 406,
  GATE: 407,
  TURF: 501,
  DIRT: 502,
};

/**
 * Label and group of each skill tag. Style, distance and ground tags are
 * certain; the phase and effect meanings were worked out from skill names.
 */
export const SKILL_TAG_INFO = {
  [SKILL_TAG.FRONT_RUNNER]: { label: "Front Runner", group: "style" },
  [SKILL_TAG.PACE_CHASER]: { label: "Pace Chaser", group: "style" },
  [SKILL_TAG.LATE_SURGER]: { label: "Late Surger", group: "style" },
  [SKILL_TAG.END_CLOSER]: { label: "End Closer", group: "style" },
  [SKILL_TAG.SPRINT]: { label: "Sprint", group: "distance" },
  [SKILL_TAG.MILE]: { label: "Mile", group: "distance" },
  [SKILL_TAG.MEDIUM]: { label: "Medium", group: "distance" },
  [SKILL_TAG.LONG]: { label: "Long", group: "distance" },
  [SKILL_TAG.EARLY_RACE]: { label: "Early race", group: "phase" },
  [SKILL_TAG.MID_RACE]: { label: "Mid race", group: "phase" },
  [SKILL_TAG.LATE_RACE]: { label: "Late race", group: "phase" },
  [SKILL_TAG.SPEED]: { label: "Speed", group: "effect" },
  [SKILL_TAG.RECOVERY]: { label: "Recovery", group: "effect" },
  [SKILL_TAG.ACCELERATION]: { label: "Acceleration", group: "effect" },
  [SKILL_TAG.PASSIVE]: { label: "Passive", group: "effect" },
  [SKILL_TAG.OTHER_EFFECT]: { label: "Other", group: "effect" },
  [SKILL_TAG.DEBUFF]: { label: "Debuff", group: "effect" },
  [SKILL_TAG.GATE]: { label: "Gate", group: "effect" },
  [SKILL_TAG.TURF]: { label: "Turf", group: "ground" },
  [SKILL_TAG.DIRT]: { label: "Dirt", group: "ground" },
};

export const STYLE_TAGS = [
  SKILL_TAG.FRONT_RUNNER,
  SKILL_TAG.PACE_CHASER,
  SKILL_TAG.LATE_SURGER,
  SKILL_TAG.END_CLOSER,
];
export const DISTANCE_TAGS = [
  SKILL_TAG.SPRINT,
  SKILL_TAG.MILE,
  SKILL_TAG.MEDIUM,
  SKILL_TAG.LONG,
];
export const GROUND_TAGS = [
  SKILL_TAG.TURF,
  SKILL_TAG.DIRT,
];
export const EFFECT_TAGS = [
  SKILL_TAG.SPEED,
  SKILL_TAG.ACCELERATION,
  SKILL_TAG.RECOVERY,
  SKILL_TAG.DEBUFF,
  SKILL_TAG.PASSIVE,
  SKILL_TAG.OTHER_EFFECT,
  SKILL_TAG.GATE,
];

/** Aptitude grade letters: the game stores 1 = G ... 8 = S. */
export const APTITUDE_LETTERS = ["", "G", "F", "E", "D", "C", "B", "A", "S"];
/** Grades from this value up (C and better) get their own colour on the card. */
export const GOOD_APTITUDE_FROM = 5;

/** Aptitudes in card order. `key` matches veteran.aptitudes. */
export const APTITUDE_COLUMNS = [
  { key: "turf", label: "Turf" },
  { key: "dirt", label: "Dirt" },
  { key: "sprint", label: "Sprt" },
  { key: "mile", label: "Mile" },
  { key: "medium", label: "Med" },
  { key: "long", label: "Long" },
  { key: "frontRunner", label: "Frnt" },
  { key: "paceChaser", label: "Pace" },
  { key: "lateSurger", label: "Late" },
  { key: "endCloser", label: "End" },
];

/** Stats in card order. `key` matches veteran.stats. */
export const STAT_COLUMNS = [
  { key: "speed", label: "Spd" },
  { key: "stamina", label: "Sta" },
  { key: "power", label: "Pow" },
  { key: "guts", label: "Gut" },
  { key: "wit", label: "Wit" },
];

/**
 * Rank names by the game's rank number: 1 = G ... 18 = SS+, then UG, UG1-UG9,
 * UF, UF1 ... US9. Worked out from the order; the rank score is always exact.
 */
const RANK_NAMES = buildRankNames();

function buildRankNames() {
  const names = ["", "G", "G+", "F", "F+", "E", "E+", "D", "D+", "C", "C+", "B", "B+", "A", "A+", "S", "S+", "SS", "SS+"];
  const ultimateLetters = ["G", "F", "E", "D", "C", "B", "A", "S"];
  for (const letter of ultimateLetters) {
    names.push("U" + letter);
    for (let level = 1; level <= 9; level++) {
      names.push("U" + letter + level);
    }
  }
  return names;
}

/** Rank name for a rank number, like "SS" or "UG3". */
export function rankName(rankNumber) {
  return RANK_NAMES[rankNumber] || "#" + rankNumber;
}
