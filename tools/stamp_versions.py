"""Give every script and stylesheet of docs/index.html a version tag (cache busting).

Usage: python tools/stamp_versions.py          update index.html
       python tools/stamp_versions.py --check  only report; exit code 1 if out of date

GitHub Pages lets browsers keep files for about 10 minutes. Without version
tags a visitor could get a new index.html with an old app.js right after an
update. With them, a link looks like js/app.js?v=1a2b3c4d: when the file changes
the tag changes, the address is new, and the browser has to fetch the file.

Two places get tags:
- the stylesheet and main.js links in index.html (href="..." and src="...")
- the import map in index.html. The JavaScript modules load each other with
  `import ... from "./state.js"`, which cannot carry a tag. The import map tells
  the browser: whenever a module asks for js/state.js, fetch js/state.js?v=<tag>.

The tag is the start of a hash of the file contents. Windows line endings are
turned into Unix ones first, so git's line ending conversion does not change it.

build_master.py and fetch_images.py run this; run_tests.py checks it.
"""

import hashlib
import json
import re
import sys

from project_paths import INDEX_HTML, JS_FOLDER, SITE_FOLDER

TAG_LENGTH = 8

# src="js/main.js" or href="css/style.css", with or without an old ?v=...
LINK_PATTERN = re.compile(r'(src|href)="((?:css|js)/[^"?]+)(\?v=[^"]*)?"')
# the JSON inside <script type="importmap"> ... </script>
IMPORT_MAP_PATTERN = re.compile(r'(<script type="importmap">)(.*?)(</script>)', re.DOTALL)


def version_tag(site_relative_path):
    """Hash of a file's contents, with line endings normalised."""
    file_bytes = (SITE_FOLDER / site_relative_path).read_bytes()
    normalised = file_bytes.replace(b"\r\n", b"\n")
    return hashlib.sha1(normalised).hexdigest()[:TAG_LENGTH]


def site_relative(path):
    """'js/app.js' style path, as written in index.html."""
    return path.relative_to(SITE_FOLDER).as_posix()


def build_import_map_json():
    """The import map: every module under js/ mapped to its tagged address."""
    module_paths = sorted(JS_FOLDER.rglob("*.js"))
    imports = {}
    for path in module_paths:
        relative_path = site_relative(path)
        imports[f"./{relative_path}"] = f"./{relative_path}?v={version_tag(relative_path)}"
    import_map = {"imports": imports}
    # indented to sit inside the <script> element of index.html
    lines = json.dumps(import_map, indent=2).splitlines()
    return "\n" + "\n".join("  " + line for line in lines) + "\n  "


def tag_link(match):
    attribute, relative_path = match[1], match[2]
    return f'{attribute}="{relative_path}?v={version_tag(relative_path)}"'


def stamped_index_html():
    """Return (current index.html text, the same text with fresh version tags)."""
    current_text = INDEX_HTML.read_text(encoding="utf-8")
    if not IMPORT_MAP_PATTERN.search(current_text):
        raise ValueError(f'{INDEX_HTML} has no <script type="importmap"> element to fill in')
    try:
        new_text = LINK_PATTERN.sub(tag_link, current_text)
        new_text = IMPORT_MAP_PATTERN.sub(
            lambda match: match[1] + build_import_map_json() + match[3], new_text
        )
    except FileNotFoundError as error:
        raise ValueError(f"index.html links to a file that does not exist: {error.filename}") from error
    return current_text, new_text


def stamp():
    """Rewrite index.html if any tag changed. Returns True if it was rewritten."""
    current_text, new_text = stamped_index_html()
    if new_text == current_text:
        return False
    INDEX_HTML.write_text(new_text, encoding="utf-8", newline="\n")
    return True


def is_current():
    current_text, new_text = stamped_index_html()
    return current_text == new_text


def main():
    try:
        if "--check" in sys.argv:
            if is_current():
                print("index.html file versions are current")
            else:
                sys.exit("index.html file versions are out of date: run python tools/stamp_versions.py")
        elif stamp():
            print("index.html updated")
        else:
            print("index.html already current")
    except ValueError as error:
        sys.exit(str(error))


if __name__ == "__main__":
    main()
