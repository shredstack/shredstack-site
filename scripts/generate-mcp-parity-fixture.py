"""Generate tests/fixtures/fitness-profile/mcp-parity.json from the PushPress MCP's own code.

ShredStack's scorer must match the MCP's _current_step (decision D10) and _decayed_median exactly. This
runs the MCP's functions on seeded random cases (synthetic: no member data) and writes inputs + outputs;
tests/fitness-profile/score.test.ts replays them through the TypeScript port.

Usage (from the shredstack-site root, with the MCP repo checked out next to it):
    ../pushpress-mcp/.venv/bin/python scripts/generate-mcp-parity-fixture.py ../pushpress-mcp
"""

import datetime as dt
import json
import random
import sys
from pathlib import Path
from types import SimpleNamespace

mcp_root = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(mcp_root / "src"))

from pushpress_mcp.fitness_profile import _current_step, _decayed_median  # noqa: E402
from pushpress_mcp.library import Library  # noqa: E402

site = Path(__file__).resolve().parent.parent
bundle = json.loads((site / "public/data/movement-library/2026.12.json").read_text())
lib = Library(bundle["version"], bundle, {})
rng = random.Random(20261210)
today = dt.date(2026, 12, 11)

current_cases = []
for slug in sorted(lib.ladders):
    ids = [i for i, _ in lib.ladders[slug]]
    for _ in range(12):
        exposures = []
        for _ in range(rng.randint(0, 6)):
            exposures.append({
                "performed_step": rng.choice(ids + [None]),
                "confidence": rng.choice(["high", "medium", "low"]),
                "pr_signal": rng.random() < 0.25,
                "excluded": rng.random() < 0.15,
            })
        exes = [SimpleNamespace(excluded=e["excluded"], exposure=SimpleNamespace(
            performed_step=e["performed_step"], confidence=e["confidence"],
            signals={"pr"} if e["pr_signal"] else set())) for e in exposures]
        current_cases.append({"slug": slug, "exposures": exposures, "expected": _current_step(slug, exes, lib)})

median_cases = []
pool = [0.5, 0.6, 0.75, 0.846, 0.9, 1.0, 1.0, 1.25, 0.0625, 0.1875, 0.3125, 0.4375, 0.0005, 0.0015, 2.0]
for _ in range(150):
    points = []
    for _ in range(rng.randint(1, 8)):
        day = today - dt.timedelta(days=rng.randint(-5, 700))
        value = rng.choice(pool) if rng.random() < 0.5 else rng.random() * 1.6
        points.append([day.isoformat(), value])
    median_cases.append({"points": points, "expected": _decayed_median([tuple(p) for p in points], today)})

out = {
    "generated_by": "scripts/generate-mcp-parity-fixture.py (PushPress MCP fitness_profile._current_step / _decayed_median)",
    "library_version": lib.version,
    "today": today.isoformat(),
    "current_step": current_cases,
    "decayed_median": median_cases,
}
path = site / "tests/fixtures/fitness-profile/mcp-parity.json"
path.write_text(json.dumps(out, indent=1) + "\n")
print(f"wrote {path.relative_to(site)}: {len(current_cases)} current-step cases, {len(median_cases)} median cases")
