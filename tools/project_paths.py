"""Folder and file locations shared by the maintenance tools, plus helpers for
the generated JavaScript data files.

The page reads game data and the image list as JavaScript modules
(`export const NAME = {...};`), so the tools write and read that format.
"""

import json
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent

# docs/ is the page itself: GitHub Pages publishes this folder.
SITE_FOLDER = PROJECT_ROOT / "docs"
INDEX_HTML = SITE_FOLDER / "index.html"
JS_FOLDER = SITE_FOLDER / "js"
CSS_FOLDER = SITE_FOLDER / "css"
GENERATED_JS_FOLDER = JS_FOLDER / "data" / "generated"
GAME_DATA_FILE = GENERATED_JS_FOLDER / "game-data.js"
IMAGE_LIST_FILE = GENERATED_JS_FOLDER / "image-list.js"
CHARACTER_IMAGE_FOLDER = SITE_FOLDER / "img" / "characters"
FAVOURITE_ICON_FOLDER = SITE_FOLDER / "img" / "favourite-icons"

TESTS_FOLDER = PROJECT_ROOT / "tests"
# Your own veteran export and the test copy made from it: personal, never published.
VETERAN_DUMP_FILE = PROJECT_ROOT / "trained_chara_data.json"
TEST_FIXTURE_FILE = TESTS_FOLDER / "fixture.js"


def write_js_constant(path, constant_name, value, comment):
    """Write `value` as a JavaScript module that exports one constant."""
    path.parent.mkdir(parents=True, exist_ok=True)
    json_text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    path.write_text(
        f"// {comment}\n"
        f"export const {constant_name} = {json_text};\n",
        encoding="utf-8",
        newline="\n",
    )


def read_js_constant(path):
    """Read back a file written by write_js_constant: the JSON after the '='."""
    text = path.read_text(encoding="utf-8")
    json_text = text[text.index("=") + 1:].strip().rstrip(";")
    return json.loads(json_text)
