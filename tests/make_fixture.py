"""Write tests/fixture.js (window.UMA_TEST_RAW) from the veteran dump, for the test pages.

Usage: python tests/make_fixture.py [path/to/trained_chara_data.json]
The fixture holds your own veterans: it stays in tests/ and is never packaged.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "trained_chara_data.json"
raw = json.loads(src.read_text(encoding="utf-8"))
out = ROOT / "tests" / "fixture.js"
out.write_text("window.UMA_TEST_RAW = " + json.dumps(raw, separators=(",", ":")) + ";\n", encoding="utf-8")
print(f"Wrote {out} from {src}")
