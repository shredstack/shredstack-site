#!/usr/bin/env python3
"""
Build the HYROX Division Standards tool's field stats from a ShredTrack raw-data backup.

Input: a directory made by ShredTrack's `scripts/hyrox_raw_data.py backup` (gzipped CSVs of
hyrox_public_events / results / splits, scraped from results.hyrox.com).
Output: src/data/hyrox-division-stats.ts (generated; aggregates only, never names or IDs).

Usage (from the repo root):
    python3 -I scripts/hyrox_division_stats.py ~/shred-track/scripts/data/hyrox_raw_prod_20261130_084423

Data notes (checked against ShredTrack's scraper, Nov 2026):
- Doubles and relay rows labelled "mixed" are really every team: the scraper's mixed pass
  fetches the list with no sex filter and upserts over the Men/Women rows. So doubles stats
  are pooled across Women, Men and Mixed teams (Open) and Women Pro + Men Pro (Pro).
- Youngstars splits are stored under adult station names with some runs missing, so only
  Youngstars finish times are used.
- Adaptive rows use 25/26 class names that don't map onto the 26/27 divisions and most
  classes have under 10 finishers, so no adaptive stats are published.

Cleaning:
- Finish times outside 0.4×–3× the pool median are dropped (e.g. a 1:24 doubles finish).
- Split stats only use results with all 17 segments (8 runs, 8 stations, Roxzone total)
  where every split is inside the bounds from ShredTrack's scripts/cleanup_outliers.sql.
"""

from __future__ import annotations

import csv
import gzip
import json
import statistics
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src" / "data" / "hyrox-division-stats.ts"

# Pool id -> (label, source division_keys, has usable splits, histogram bin seconds, caveat)
POOLS: dict[str, dict] = {
    "women_open": {"label": "Women Open", "keys": ["women_open"], "splits": True, "bin": 300},
    "men_open": {"label": "Men Open", "keys": ["men_open"], "splits": True, "bin": 300},
    "women_pro": {"label": "Women Pro", "keys": ["women_pro"], "splits": True, "bin": 300},
    "men_pro": {"label": "Men Pro", "keys": ["men_pro"], "splits": True, "bin": 300},
    "doubles_open_all": {
        "label": "Doubles (Women, Men and Mixed teams combined)",
        "keys": ["doubles_mixed_open", "doubles_women_open", "doubles_men_open"],
        "splits": True,
        "bin": 300,
        "caveat": "Women, Men and Mixed doubles teams are combined in this data, and Women's doubles race lighter loads, so treat these as all-doubles numbers rather than your exact division.",
    },
    "doubles_pro_all": {
        "label": "Doubles Pro (Women Pro and Men Pro teams combined)",
        "keys": ["doubles_mixed_pro", "doubles_women_pro", "doubles_men_pro"],
        "splits": True,
        "bin": 300,
        "caveat": "Women Pro and Men Pro doubles teams are combined in this data, and they race different loads, so treat these as all-Pro-doubles numbers rather than your exact division.",
    },
    "relay_all": {
        "label": "Team Relay (Women, Men and Mixed teams combined)",
        "keys": ["relay_mixed", "relay_women", "relay_men"],
        "splits": True,
        "bin": 300,
        "caveat": "Women, Men and Mixed relay teams are combined in this data.",
    },
}
for ag in ["8_9", "10_11", "12_13", "14_15"]:
    for sex, word in [("women", "Girls"), ("men", "Boys")]:
        POOLS[f"youngstars_{ag}_{sex}"] = {
            "label": f"Youngstars {word} {ag.replace('_', '-')}",
            "keys": [f"youngstars_{ag}_{sex}"],
            "splits": False,
            "bin": 60,
        }

STATION_IDS = {
    "SkiErg": "skierg",
    "Sled Push": "sled_push",
    "Sled Pull": "sled_pull",
    "Burpee Broad Jumps": "burpee_broad_jump",
    "Rowing": "rowing",
    "Farmers Carry": "farmers_carry",
    "Sandbag Lunges": "sandbag_lunges",
    "Wall Balls": "wall_balls",
}

# Bounds from ShredTrack scripts/cleanup_outliers.sql
STATION_MIN = {"SkiErg": 140, "Rowing": 140, "Sled Push": 30, "Sled Pull": 60, "Burpee Broad Jumps": 60,
               "Farmers Carry": 30, "Sandbag Lunges": 60, "Wall Balls": 120}
STATION_MAX = 1200
RUN_MIN, RUN_MAX = 120, 900
ROX_MIN, ROX_MAX = 120, 1800

AGE_ORDER = ["16-24", "25-29", "30-34", "35-39", "40-44", "45-49", "50-54", "55-59", "60-64",
             "65-69", "70-74", "75-79", "80-84", "85-89", "U40", "40+"]


def q(values: list[float], p: float) -> int:
    """Linear-interpolated quantile (same as numpy's default)."""
    v = sorted(values)
    i = (len(v) - 1) * p
    lo = int(i)
    hi = min(lo + 1, len(v) - 1)
    return round(v[lo] + (v[hi] - v[lo]) * (i - lo))


def dist(values: list[float]) -> list[int]:
    return [q(values, p) for p in (0.10, 0.25, 0.50, 0.75, 0.90)]


def histogram(values: list[int], width: int) -> dict:
    lo = (q(values, 0.01) // width) * width
    hi = -(-q(values, 0.99) // width) * width
    bins = [{"start": s, "n": 0} for s in range(lo, hi, width)]
    under = over = 0
    for t in values:
        if t < lo:
            under += 1
        elif t >= hi:
            over += 1
        else:
            bins[(t - lo) // width]["n"] += 1
    return {"width": width, "bins": bins, "under": under, "over": over}


def main(src: Path) -> None:
    events = {r["id"]: r["name"] for r in csv.DictReader(gzip.open(src / "hyrox_public_events.csv.gz", "rt"))}
    key_to_pool = {k: pid for pid, p in POOLS.items() for k in p["keys"]}

    results: dict[str, dict] = {}
    for r in csv.DictReader(gzip.open(src / "hyrox_public_results.csv.gz", "rt")):
        pid = key_to_pool.get(r["division_key"])
        if not pid or r["is_dnf"] == "t" or not r["finish_time_seconds"]:
            continue
        results[r["id"]] = {
            "pool": pid,
            "finish": int(r["finish_time_seconds"]),
            "age": r["age_group"],
            "event": events[r["event_id"]],
        }

    # Trim finish-time outliers per pool.
    by_pool: dict[str, list[str]] = defaultdict(list)
    for rid, r in results.items():
        by_pool[r["pool"]].append(rid)
    kept: set[str] = set()
    dropped: Counter = Counter()
    for pid, ids in by_pool.items():
        med = statistics.median(results[i]["finish"] for i in ids)
        for i in ids:
            if 0.4 * med <= results[i]["finish"] <= 3 * med:
                kept.add(i)
            else:
                dropped[pid] += 1

    # Splits for pools that have usable ones.
    split_pools = {pid for pid, p in POOLS.items() if p["splits"]}
    segs: dict[str, list[tuple]] = defaultdict(list)
    for s in csv.DictReader(gzip.open(src / "hyrox_public_splits.csv.gz", "rt")):
        rid = s["result_id"]
        if rid in kept and results[rid]["pool"] in split_pools:
            segs[rid].append((s["segment_type"], s["segment_label"], s["station_name"], s["run_number"], int(s["time_seconds"])))

    out_pools = {}
    for pid, meta in POOLS.items():
        ids = [i for i in by_pool.get(pid, []) if i in kept]
        if not ids:
            continue
        finishes = [results[i]["finish"] for i in ids]
        ages = Counter(results[i]["age"] for i in ids)
        evs = Counter(results[i]["event"] for i in ids)
        pool = {
            "label": meta["label"],
            "n": len(ids),
            "excluded": dropped[pid],
            "events": [{"name": name, "n": n} for name, n in evs.most_common()],
            "finish": dist(finishes),
            "histogram": histogram(finishes, meta["bin"]),
        }
        if "caveat" in meta:
            pool["caveat"] = meta["caveat"]
        if not pid.startswith("youngstars"):
            pool["ageGroups"] = [{"group": g, "n": ages[g]} for g in AGE_ORDER if ages.get(g)]

        if meta["splits"]:
            runs: dict[int, list[int]] = defaultdict(list)
            stations: dict[str, list[int]] = defaultdict(list)
            rox: list[int] = []
            run_tot: list[int] = []
            sta_tot: list[int] = []
            shares = {"run": [], "stations": [], "roxzone": []}
            for i in ids:
                s = segs.get(i, [])
                if len(s) != 17:
                    continue
                r_ = {int(x[3]): x[4] for x in s if x[0] == "run" and x[3]}
                st_ = {x[2]: x[4] for x in s if x[0] == "station"}
                rz = [x[4] for x in s if x[0] == "roxzone"]
                if sorted(r_) != list(range(1, 9)) or set(st_) != set(STATION_IDS) or len(rz) != 1:
                    continue
                if any(not (RUN_MIN <= t <= RUN_MAX) for t in r_.values()):
                    continue
                if any(not (STATION_MIN[n] <= t <= STATION_MAX) for n, t in st_.items()):
                    continue
                if not (ROX_MIN <= rz[0] <= ROX_MAX):
                    continue
                for k, t in r_.items():
                    runs[k].append(t)
                for n, t in st_.items():
                    stations[STATION_IDS[n]].append(t)
                rox.append(rz[0])
                rt, stt = sum(r_.values()), sum(st_.values())
                run_tot.append(rt)
                sta_tot.append(stt)
                total = rt + stt + rz[0]
                shares["run"].append(rt / total)
                shares["stations"].append(stt / total)
                shares["roxzone"].append(rz[0] / total)
            if len(rox) >= 100:
                pool["splits"] = {
                    "n": len(rox),
                    "runs": [dist(runs[k]) for k in range(1, 9)],
                    "stations": {sid: dist(stations[sid]) for sid in STATION_IDS.values()},
                    "roxzone": dist(rox),
                    "runTotal": dist(run_tot),
                    "stationTotal": dist(sta_tot),
                    "share": {k: round(100 * statistics.fmean(v), 1) for k, v in shares.items()},
                }
        out_pools[pid] = pool

    manifest = json.loads((src / "manifest.json").read_text())
    header = (
        "// GENERATED by scripts/hyrox_division_stats.py — do not edit by hand.\n"
        f"// Source: ShredTrack raw HYROX results backup {src.name} (created {manifest['created_at'][:10]}),\n"
        "// scraped from results.hyrox.com. Aggregates only: no names or result IDs.\n"
        "// Every time is in seconds; dist arrays are [p10, p25, p50, p75, p90].\n\n"
        'import type { HyroxStatsFile } from "@/lib/hyrox/division-stats-types";\n\n'
    )
    data = {
        "generatedAt": date.today().isoformat(),
        "backup": src.name,
        "backupCreated": manifest["created_at"][:10],
        "pools": out_pools,
    }
    OUT.write_text(header + "export const HYROX_DIVISION_STATS: HyroxStatsFile = " + json.dumps(data, indent=2) + ";\n")
    for pid, p in out_pools.items():
        sp = p.get("splits", {}).get("n", "-")
        print(f"{pid:26} n={p['n']:6} excluded={p['excluded']:3} splits={sp} p50={p['finish'][2]}")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]).expanduser())
