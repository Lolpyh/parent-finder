# Parent Finder

Search your own Umamusume (global) veterans by sparks: blue and pink star ranges,
required white sparks, and a preferred-skills list that sorts the best matches first.
Separate filters for the veteran itself (main parent) and for the veteran plus its
two parents (inheritance).

## Why this exists

I wanted to search my own veterans with the same kind of filters that uma.moe offers
for its global database search. The filters on uma.moe's veteran page are not as
flexible, so this page was made to fill the gap. If uma.moe one day adds the same
search tools for your own veterans, this project is no longer needed.

**Open the page:** https://lolpyh.github.io/parent-finder/

## How to use

1. Open the page (Chrome, Edge or Firefox).
2. Click **Choose JSON file...** and pick your veteran export (`trained_chara_data.json`),
   or drag the file onto the page.

To get the file: run UmaDump and take `trained_chara_data.json` from its output.

The page remembers your veterans, filters and presets in your browser. When your
veterans change, load a new export with **Load JSON...**.

Your data stays on your computer. The page is static: it has no server and uploads
nothing.

Offline use: download the repository (Code → Download ZIP), run `python tools/serve.py`
## For the maintainer

Plain HTML, CSS and JavaScript modules, no build step. Python is only used for
the maintenance tools.

| Path | What |
|---|---|
| `docs/` | The page itself, served by GitHub Pages (branch `main`, folder `/docs`) |
| `docs/index.html` | Page layout; its import map is filled in by `stamp_versions.py` |
| `docs/css/style.css` | All styles; colours and sizes as variables at the top |
| `docs/js/main.js`, `app.js` | Entry point and start-up |
| `docs/js/data/` | Reading the veteran file and the game data; `data/generated/` is written by the tools, never edited by hand |
| `docs/js/search/` | Filters, sorting and skill sets, without any page drawing |
| `docs/js/saving/` | Saving in the browser, settings files and loading the veteran file |
| `docs/js/page/` | One module per part of the page (header, filter panels, results, cards, skill browser) |
| `docs/js/widgets/`, `docs/js/shared/` | Small reusable pieces: star slider, search list, pictures; DOM and general helpers |
| `docs/img/` | Character pictures (`characters/`) and favourite icons (`favourite-icons/`) |
| `tools/build_master.py` | `master.mdb` → `docs/js/data/generated/game-data.js` (needs the game installed) |
| `tools/fetch_images.py` | Character pictures from GameTora into `docs/img/characters/` |
| `tools/stamp_versions.py` | Adds `?v=<hash>` versions to `index.html` so browsers fetch updated files |
| `tools/serve.py` | Local web server for trying the page and the test pages |
| `tools/run_tests.py` | Headless browser tests (needs your own `tests/fixture.js`, not in the repo; make it with `tests/make_fixture.py`) |
| `tests/preview.html` | The page with your own veterans, for screenshots (`#demo`, `#skills`...) |

After a game update with new characters or skills:

```
python tools/build_master.py
python tools/fetch_images.py
python tools/run_tests.py
```

After any change to the page, run `python tools/stamp_versions.py` (the tests check it).
Then commit and push: GitHub Pages republishes in about a minute.

lls:

```
python tools/build_master.py
python tools/fetch_images.py
python tools/run_tests.py
```

Then commit and push: GitHub Pages republishes in about a minute.

## Credits and disclaimer

- Fan-made tool, not affiliated with Cygames. Game data and images belong to Cygames.
- Character icons via [GameTora](https://gametora.com/umamusume).
- Search layout inspired by [uma.moe](https://uma.moe).
- The code was written with an AI assistant (Claude) and tested against real veteran
  data, but it may still have bugs. Use at your own risk.
