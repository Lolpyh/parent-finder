"""Build docs/js/data/generated/game-data.js from the game's master.mdb.

game-data.js holds the game's names and its spark and skill tables. The page
combines it with each user's own veteran JSON in the browser, so club members
never run Python. Re-run this after a game update adds characters, skills or
sparks, then commit and push.

master.mdb is a plain SQLite database that the game keeps in your profile folder.
It is opened read-only.

Usage:
    python tools/build_master.py [--mdb PATH]
"""

import argparse
import datetime
import os
import sqlite3
import sys
from pathlib import Path

import stamp_versions
from project_paths import GAME_DATA_FILE, write_js_constant

DEFAULT_MDB_PATH = Path(os.environ.get("USERPROFILE", "~")).expanduser() / (
    "AppData/LocalLow/Cygames/Umamusume/master/master.mdb"
)

# text_data.category values: which kind of name a text row holds
TEXT_CATEGORY_CARD_OUTFIT = 5
TEXT_CATEGORY_CHARACTER_NAME = 6
TEXT_CATEGORY_SKILL_NAME = 47
TEXT_CATEGORY_SPARK_NAME = 147
TEXT_CATEGORY_SCENARIO_NAME = 237

# succession_factor.factor_type -> the spark kind names the page uses
SPARK_KIND_BY_FACTOR_TYPE = {
    1: "blue",       # stats
    2: "pink",       # aptitudes
    3: "green",      # unique skills
    4: "skill",      # white: normal skills
    5: "race",       # white: race wins
    6: "scenario",   # white: training scenario
    7: "other",      # white: anything else
}

# single_mode_wins_saddle.win_saddle_type for G1 races
G1_SADDLE_TYPE = 3
# succession_factor_effect.target_type when a spark grants a skill
EFFECT_TARGET_SKILL = 41


def read_texts(connection, category):
    """Return {index: text} for one text_data category."""
    rows = connection.execute(
        "SELECT [index], text FROM text_data WHERE category = ?", (category,)
    )
    return dict(rows)


def read_sparks(connection):
    """Return (factors, sparks).

    factors: {factor_id: [spark_id, stars]}. A veteran's JSON lists factor ids;
             one factor id means one spark at one star level.
    sparks:  {spark_id: {"name", "kind"}}: the spark itself, like "Speed".
    """
    spark_names = read_texts(connection, TEXT_CATEGORY_SPARK_NAME)
    factors = {}
    sparks = {}
    rows = connection.execute(
        "SELECT factor_id, factor_group_id, rarity, factor_type "
        "FROM succession_factor ORDER BY factor_id"
    )
    for factor_id, spark_id, stars, factor_type in rows:
        factors[factor_id] = [spark_id, stars]
        if spark_id not in sparks:
            sparks[spark_id] = {
                "name": spark_names.get(factor_id, f"Spark {spark_id}"),
                "kind": SPARK_KIND_BY_FACTOR_TYPE.get(factor_type, "other"),
            }
    return factors, sparks


def add_skill_ids_to_sparks(connection, sparks):
    """Store which skill each white skill spark grants, as sparks[id]["skillId"]."""
    rows = connection.execute(
        "SELECT factor_group_id, value_1 FROM succession_factor_effect WHERE target_type = ?",
        (EFFECT_TARGET_SKILL,),
    )
    for spark_id, skill_id in rows:
        spark = sparks.get(spark_id)
        if spark is not None and "skillId" not in spark:
            spark["skillId"] = skill_id


def read_skills(connection):
    """Return {skill_id: {"name", "rarity", "tags"}} for released skills.

    tags are the game's own skill tags (running style, distance, ground, effect),
    stored in skill_data.tag_id as text like "104/203/401".
    """
    skill_names = read_texts(connection, TEXT_CATEGORY_SKILL_NAME)
    skills = {}
    rows = connection.execute("SELECT id, rarity, tag_id FROM skill_data ORDER BY id")
    for skill_id, rarity, tag_text in rows:
        if skill_id not in skill_names:
            continue  # no name in this game version: not released yet
        tag_parts = (tag_text or "").split("/")
        skills[skill_id] = {
            "name": skill_names[skill_id],
            "rarity": rarity,
            "tags": [int(part) for part in tag_parts if part.isdigit()],
        }
    return skills


def read_cards_and_characters(connection):
    """Return (cards, characters).

    cards:      {card_id: {"outfit", "characterId"}}: one trainable version of a character
    characters: {character_id: name}
    """
    outfit_names = read_texts(connection, TEXT_CATEGORY_CARD_OUTFIT)
    character_names = read_texts(connection, TEXT_CATEGORY_CHARACTER_NAME)
    cards = {}
    characters = {}
    rows = connection.execute("SELECT id, chara_id FROM card_data ORDER BY id")
    for card_id, character_id in rows:
        character_name = character_names.get(character_id)
        if not character_name:
            continue  # no name: not released yet
        outfit = (outfit_names.get(card_id) or "").strip("[]")
        cards[card_id] = {"outfit": outfit, "characterId": character_id}
        characters[character_id] = character_name
    return cards, characters


def read_g1_saddle_ids(connection):
    """Return the win saddle ids that mean a G1 win."""
    rows = connection.execute(
        "SELECT id FROM single_mode_wins_saddle WHERE win_saddle_type = ? ORDER BY id",
        (G1_SADDLE_TYPE,),
    )
    return [saddle_id for (saddle_id,) in rows]


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--mdb", default=DEFAULT_MDB_PATH, type=Path, help="path to master.mdb")
    arguments = parser.parse_args()
    if not arguments.mdb.exists():
        sys.exit(f"master.mdb not found: {arguments.mdb}\nGive the path with --mdb.")

    # mode=ro: read-only, so the game's file is never changed
    connection = sqlite3.connect(f"file:{arguments.mdb.as_posix()}?mode=ro", uri=True)
    try:
        factors, sparks = read_sparks(connection)
        add_skill_ids_to_sparks(connection, sparks)
        skills = read_skills(connection)
        cards, characters = read_cards_and_characters(connection)
        scenarios = read_texts(connection, TEXT_CATEGORY_SCENARIO_NAME)
        g1_saddle_ids = read_g1_saddle_ids(connection)
    except sqlite3.Error as error:
        sys.exit(f"Could not read master.mdb (has a game update changed its tables?): {error}")
    finally:
        connection.close()

    game_data = {
        "builtOn": datetime.date.today().isoformat(),
        "factors": factors,
        "sparks": sparks,
        "skills": skills,
        "cards": cards,
        "characters": characters,
        "scenarios": scenarios,
        "g1SaddleIds": g1_saddle_ids,
    }
    write_js_constant(
        GAME_DATA_FILE, "GAME_DATA", game_data,
        "Game data from master.mdb, generated by tools/build_master.py. Do not edit by hand.",
    )
    print(f"{len(factors)} factors, {len(sparks)} sparks, {len(skills)} skills, "
          f"{len(cards)} cards, {len(characters)} characters")
    print(f"Wrote {GAME_DATA_FILE} ({GAME_DATA_FILE.stat().st_size / 1024:.0f} KiB)")
    if stamp_versions.stamp():
        print("Updated file versions in index.html")


if __name__ == "__main__":
    main()
