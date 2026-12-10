# Movement Library changelog

Every published version gets an entry (spec §3). Versioned files in `public/data/movement-library/`
and `public/schemas/` are immutable once on `main`; changes ship as a new version.

- **Patch** (`2026.12.1`): new aliases, copy fixes, new sources. Step IDs unchanged.
- **Minor** (new month, `2027.01`): new movements, new steps, changed difficulty values.
- Step IDs are permanent. Retire a step with `deprecated: true` and `replaced_by`.

## 2026.12 (2026-12-10)

First release.

- 20 gymnastics / bodyweight movements with scaling ladders, RX standards, cues and drills:
  pull-up, chest-to-bar pull-up, toes-to-bar, knees-to-elbows, double-under, ring muscle-up,
  bar muscle-up, handstand push-up, strict handstand push-up, wall walk, handstand walk, rope climb,
  legless rope climb, pistol, ring dip, push-up, box jump, L-sit, GHD sit-up, burpee.
- Ladder order comes from CrossFit sources (cited per movement). Difficulty values (0–140, RX = 100)
  are ShredStack judgment and will be recalibrated from import data.
- Strict HSPU reuses the HSPU progression steps by reference. Kipping HSPU sits at 85 on that ladder.
- Prerequisites from the CAP Open Training Plans (pull-up, toes-to-bar, HSPU, double-under),
  Glassman's muscle-up guideline, and CrossFit's Ring Training series.
- Tables: abbreviations, band vocabulary (Rogue Monster Band colors), loaded movements with fallback
  common RX loads, lifts, benchmark catalog (17 named benchmarks, the 5 "How Fit Are You?" tests, and
  12 monostructural tests), comment signals, and the sources registry.
- Open frequency per movement isn't included yet. It will be added after it's checked against
  games.crossfit.com.
- Pairs with the `shredstack.fitness-profile` 1.0 import contract.
