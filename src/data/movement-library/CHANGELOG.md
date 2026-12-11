# Movement Library changelog

Every published version gets an entry (spec §3). Versioned files in `public/data/movement-library/`
and `public/schemas/` are immutable once on `main`; changes ship as a new version.

- **Patch** (`2026.12.1`): new aliases, copy fixes, new sources. Step IDs unchanged.
- **Minor** (new month, `2027.01`): new movements, new steps, changed difficulty values.
- Step IDs are permanent. Retire a step with `deprecated: true` and `replaced_by`.

## 2027.02 (2026-12-11)

A new month because it adds movements (D-151, D-153). 2026.12 and 2027.01 are unchanged and still
served; the importer reads all three (D-156). Bundle shape **1.1**: `tables.basic_movements` and
`indexes.alias_to_basic_movement`, both optional, so the older bundles still parse.

- **New table `basic_movements`** (17), movements ShredStack recognizes and counts but doesn't score
  on a ladder or by load. Domain weights are **ShredStack judgment**.
  - Cardio: run, row, bike, ski, single-under.
  - Bodyweight: air squat, lunge, step-up, sit-up, V-up, hollow rock, plank, hip extension, ring row,
    jumping pull-up.
  - Carries and sleds.

  Ring row, single-under, jumping pull-up, sit-up and step-up keep their ladder steps.
  Prescribed on their own, they're the basic movement; done in place of the ladder movement, they're
  the step (D-152).
- **New loaded movements:**
  - `clean-and-jerk`: Grace's 135/95 lb as the common RX;
  - `jerk`: no common RX;
  - `sumo-deadlift-high-pull`: Fight Gone Bad's 75/55 lb;
  - `ground-to-overhead`: no common RX, no related lift;
  - `kettlebell-generic`: KB clean, snatch, deadlift, goblet squat, press and SDHP, at the swing's
    53/35 lb (ShredStack judgment);
  - `turkish-get-up`: no common RX.
- **`dumbbell-generic`:** new aliases for dumbbell presses (push, shoulder, strict, bench); its name now
  says "press".
- **New lift `jerk`:** a jerk whose style isn't stated, like `clean` (D-146).
- **New rule:** a basic alias may equal a step alias, but never a ladder or loaded movement's name.
- Pairs with the `shredstack.fitness-profile` **1.2** contract (D-154). 1.0 and 1.1 are unchanged and
  still accepted.

## 2027.01 (2026-12-11)

A new month because it adds a step (D-146). 2026.12's files are unchanged and still served; the
importer reads both (D-147).

- **New step `hspu.abmat`**, "Handstand push-up to AbMats" (difficulty 80, between the negative and
  kipping) on the handstand push-up ladder. **ShredStack judgment**, not from the cited CrossFit
  progressions: a common gym scale that members write in PushPress notes ("to 2 abmats"). Not on the
  strict HSPU ladder.
- **Retired `pis.heel-wrapped`** (`deprecated`, `replaced_by: pis.assisted`): it isn't in the cited
  CrossFit sources, and its cue described a little help at the bottom, which is the assisted step. The
  id and difficulty stay, so profiles that name it still resolve; its aliases leave the indexes.
- **New step aliases** (member shorthand the PushPress MCP reads in notes, ShredStack judgment):
  knee holds → `ls.tuck`; inverted / upside-down / on-the-wall shoulder taps → `hsw.wall-shoulder-taps`;
  "pike push-up(s)", "pike pushup(s)", "inverted push-up(s)" → `hspu.pike-floor` only (they matched all
  three pike steps before); "pike push-ups on a box" → the two box pikes; "knees on box" →
  `hspu.pike-box-knees`; foot lock, S lock, J hook, "with legs" → `lrc.rope-climb`; holding a post or
  the rig → `pis.assisted`; to a box or bench → `pis.box-target`; muscle-up transitions →
  `rmu.low-ring-transition`; DU practice → `du.attempts`.
- **Plural index keys follow English spelling:** "es" after x, z, ch or sh, and "ies" after a
  consonant then y ("on boxes", "squat snatches", "benches", "filthy fifties"). 2026.12 was built
  with a plain "s" ("boxs", "snatchs"); its published indexes keep those keys. Each key maps to the
  same steps, movements, lifts and benchmarks as before.
- **`clean` and `squat-clean`** are unchanged. Members usually mean a squat clean by "clean", but it
  can mean a power clean, so no alias joins them; neither is ever a clean and jerk (D-044).
- Pairs with the `shredstack.fitness-profile` **1.1** contract (D-140). The 1.0 contract's schema is
  unchanged and still accepted.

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
