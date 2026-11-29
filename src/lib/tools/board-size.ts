/**
 * Board Size Finder: pure sizing logic for skateboards and snowboards.
 *
 * Every number below is transcribed from a published chart (see BOARD_SOURCES; charts read
 * 2026-11-29). Where charts disagree we don't pick a winner: each chart's answer is returned
 * and the UI shows the spread plus where most charts overlap.
 *
 * Units: shoe sizes are US; heights are inches; weights are pounds; snowboards are cm.
 */

export interface Source {
  id: string;
  label: string;
  url: string;
  note?: string;
}

export const BOARD_SOURCES = {
  evoSkate: {
    id: "evoSkate",
    label: "evo: Skateboard Size Chart & How to Choose a Skateboard",
    url: "https://www.evo.com/blogs/guides/skateboard-guide-and-size-chart",
    note: "Deck width by age, men's/women's shoe size and height; evo says to choose by shoe size.",
  },
  elementSkate: {
    id: "elementSkate",
    label: "Element: How To Choose Your Skateboard Size",
    url: "https://elementbrand.co.uk/product-guides/skate/buying/choose-skateboard-sizes.html",
    note: "Deck width by age, height and US men's/women's shoe size; street deck lengths 28–33\".",
  },
  warehouseSkate: {
    id: "warehouseSkate",
    label: "Warehouse Skateboards: Youth Skateboard Decks",
    url: "https://www.warehouseskateboards.com/youth-skateboard-decks",
    note: "Micro / mini / mid / full categories by age and height (its shoe sizes don't state a unit, so they aren't used).",
  },
  warehouseGuide: {
    id: "warehouseGuide",
    label: "Warehouse Skateboards: Skateboard Decks Buying Guide",
    url: "https://www.warehouseskateboards.com/help/Skateboard-Decks-Buying-Guide",
    note: "Shortboard length 28–32\"; wider decks feel more stable.",
  },
  blueTomatoSkate: {
    id: "blueTomatoSkate",
    label: "Blue Tomato: Skateboards for Kids buyer's guide",
    url: "https://www.blue-tomato.com/buyers-guides/kids/kids-skateboard-buyers-guide/",
    note: "Width and length guidance by age (EU shoe sizes); micro decks for under-5s.",
  },
  nikeKids: {
    id: "nikeKids",
    label: "Nike: Kids' footwear size chart",
    url: "https://www.nike.com/size-fit/kids-footwear",
    note: "US youth (Y) sizes equal the same number in US men's; US women's is men's + 1.5.",
  },
  evoKidsSnow: {
    id: "evoKidsSnow",
    label: "evo: Kids' Snowboard Size Chart & Buyer's Guide",
    url: "https://www.evo.com/blogs/guides/how-to-choose-kids-snowboards-and-size-chart",
    note: "Length by age, height and weight; boards should reach between chest and chin.",
  },
  jonesSnow: {
    id: "jonesSnow",
    label: "Jones Snowboards: How to find your perfect snowboard size",
    url: "https://www.jonessnowboards.com/pages/a-guide-on-how-to-find-your-perfect-snowboard-size",
    note: "Kids' and adult length by weight, cm style adjustments, minimum waist width by boot size.",
  },
  burtonKidsSnow: {
    id: "burtonKidsSnow",
    label: "Burton: How to Choose a Snowboard for Kids",
    url: "https://www.burton.com/en-us/blogs/the-burton-blog/how-to-choose-a-snowboard-for-kids",
    note: "Chin-to-nose ballpark; weight and boot size matter more than height; no oversizing for beginners.",
  },
  burtonWide: {
    id: "burtonWide",
    label: "Burton: Do I Need a Wide Snowboard?",
    url: "https://www.burton.com/en-us/blogs/the-burton-blog/wide-snowboard",
    note: "Boot size thresholds for wide boards.",
  },
  evoAdultSnow: {
    id: "evoAdultSnow",
    label: "evo: Snowboard Size Chart & How to Choose a Snowboard",
    url: "https://www.evo.com/blogs/guides/how-to-choose-a-snowboard-and-size-chart",
    note: "Adult length by height and weight; boot size to waist width chart.",
  },
  burtonBoots: {
    id: "burtonBoots",
    label: "Burton: Size charts (boots)",
    url: "https://www.burton.com/en-us/pages/size-charts",
    note: "Snowboard boots: US women's = US men's + 1.",
  },
} as const satisfies Record<string, Source>;

export type SourceId = keyof typeof BOARD_SOURCES;

/** An inclusive range; null bound = open-ended ("7\" or less", "8\"+"). */
export interface Range {
  min: number | null;
  max: number | null;
}

export interface SourceAnswer {
  source: SourceId;
  range: Range;
  /** What the chart matched on ("shoe size", "age", "height", "weight"). */
  matchedOn: string;
  /** Category name when the chart has one (micro / mini / mid / full). */
  category?: string;
}

// ─── Shoe sizes ──────────────────────────────────────────────────────────────

export type ShoeUnit = "youth" | "mens" | "womens";

/**
 * Converts a street-shoe size to US men's (Nike chart: youth "Y" = same number in men's;
 * women's = men's + 1.5). Little-kid "C" sizes have no men's equivalent, so they aren't
 * accepted; use age and height instead.
 */
export function toMensShoe(size: number, unit: ShoeUnit): number {
  if (unit === "womens") return size - 1.5;
  return size;
}

// ─── Skateboard ──────────────────────────────────────────────────────────────

export interface SkateInput {
  /** Years. */
  age?: number;
  shoeSize?: number;
  shoeUnit?: ShoeUnit;
  /** Inches. */
  heightIn?: number;
}

interface SkateRow {
  range: Range;
  category?: string;
  ageMin?: number;
  ageMax?: number;
  heightMinIn?: number;
  heightMaxIn?: number;
  mensMin?: number;
  mensMax?: number;
  womensMin?: number;
  womensMax?: number;
}

const INF = Number.POSITIVE_INFINITY;
const ft = (feet: number, inches: number) => feet * 12 + inches;

/** evo deck chart (overlapping rows are kept as printed). */
const EVO_SKATE: SkateRow[] = [
  { range: { min: null, max: 7 }, ageMin: 0, ageMax: 8, mensMin: 0, mensMax: 6, womensMin: 0, womensMax: 7.5, heightMinIn: 0, heightMaxIn: ft(4, 4) },
  { range: { min: 7, max: 7.5 }, ageMin: 9, ageMax: 12, mensMin: 6, mensMax: 8, womensMin: 7.5, womensMax: 9.5, heightMinIn: ft(4, 5), heightMaxIn: ft(5, 2) },
  { range: { min: 7.5, max: 8 }, ageMin: 13, ageMax: INF, mensMin: 7, mensMax: 9, womensMin: 8, womensMax: 10, heightMinIn: ft(5, 3), heightMaxIn: INF },
  { range: { min: 8, max: null }, ageMin: 13, ageMax: INF, mensMin: 9, mensMax: INF, womensMin: 10, womensMax: INF, heightMinIn: ft(5, 3), heightMaxIn: INF },
];

/** Element deck chart. */
const ELEMENT_SKATE: SkateRow[] = [
  { range: { min: 7, max: 7.375 }, ageMin: 0, ageMax: 5, heightMinIn: 0, heightMaxIn: ft(3, 5), mensMin: 3, mensMax: 3.5, womensMin: 4.5, womensMax: 5 },
  { range: { min: 7.375, max: 8 }, ageMin: 6, ageMax: 12, heightMinIn: ft(3, 5), heightMaxIn: ft(5, 2), mensMin: 4, mensMax: 6, womensMin: 5.5, womensMax: 7.5 },
  { range: { min: 8, max: 8.25 }, ageMin: 13, ageMax: INF, heightMinIn: ft(5, 3), heightMaxIn: INF, mensMin: 6.5, mensMax: 9, womensMin: 8, womensMax: 10.5 },
  { range: { min: 8, max: null }, ageMin: 18, ageMax: INF, mensMin: 9.5, mensMax: INF, womensMin: 11, womensMax: INF },
];

/** Warehouse Skateboards youth categories (age and height only; shoe unit unstated). */
const WAREHOUSE_SKATE: SkateRow[] = [
  { range: { min: null, max: 6.75 }, category: "Micro", ageMin: 0, ageMax: 5, heightMinIn: 0, heightMaxIn: ft(3, 4) },
  { range: { min: 7, max: 7 }, category: "Mini", ageMin: 6, ageMax: 8, heightMinIn: ft(3, 5), heightMaxIn: ft(4, 4) },
  { range: { min: 7.3, max: 7.6 }, category: "Mid", ageMin: 9, ageMax: 14, heightMinIn: ft(4, 5), heightMaxIn: ft(5, 2) },
  { range: { min: 7.6, max: null }, category: "Full", ageMin: 13, ageMax: INF, heightMinIn: ft(5, 3), heightMaxIn: INF },
];

/** Blue Tomato prose guidance, by age. It has no explicit row for ages 10–12. */
const BLUE_TOMATO_SKATE: SkateRow[] = [
  { range: { min: 6, max: 7 }, category: "Micro", ageMin: 0, ageMax: 4 },
  { range: { min: 7, max: 7.5 }, ageMin: 5, ageMax: 9 },
  { range: { min: 7.5, max: 8 }, ageMin: 13, ageMax: INF },
];

function inRange(value: number, min = -INF, max = INF) {
  return value >= min && value <= max;
}

/** Union of matched rows' ranges (overlapping chart rows both apply). */
function unionRanges(rows: SkateRow[]): Range {
  const mins = rows.map((r) => r.range.min);
  const maxes = rows.map((r) => r.range.max);
  return {
    min: mins.includes(null) ? null : Math.min(...(mins as number[])),
    max: maxes.includes(null) ? null : Math.max(...(maxes as number[])),
  };
}

function matchSkate(
  source: SourceId,
  rows: SkateRow[],
  input: SkateInput,
  opts: { useShoe: boolean }
): SourceAnswer | null {
  const attempts: { label: string; test: (r: SkateRow) => boolean }[] = [];
  // evo: "we recommend choosing your deck size base on your shoe size", so shoe goes first.
  if (opts.useShoe && input.shoeSize !== undefined && input.shoeUnit) {
    const size = input.shoeSize;
    if (input.shoeUnit === "womens") {
      attempts.push({ label: "women's shoe size", test: (r) => r.womensMin !== undefined && inRange(size, r.womensMin, r.womensMax) });
    } else {
      const mens = toMensShoe(size, input.shoeUnit);
      attempts.push({ label: "shoe size", test: (r) => r.mensMin !== undefined && inRange(mens, r.mensMin, r.mensMax) });
    }
  }
  if (input.age !== undefined) {
    const age = Math.floor(input.age);
    attempts.push({ label: "age", test: (r) => r.ageMin !== undefined && inRange(age, r.ageMin, r.ageMax) });
  }
  if (input.heightIn !== undefined) {
    const h = Math.round(input.heightIn);
    attempts.push({ label: "height", test: (r) => r.heightMinIn !== undefined && inRange(h, r.heightMinIn, r.heightMaxIn) });
  }

  for (const attempt of attempts) {
    const matched = rows.filter(attempt.test);
    if (matched.length > 0) {
      const categories = Array.from(new Set(matched.map((r) => r.category).filter(Boolean)));
      return {
        source,
        range: unionRanges(matched),
        matchedOn: attempt.label,
        ...(categories.length ? { category: categories.join(" / ") } : {}),
      };
    }
  }
  return null;
}

export interface Overlap {
  /** Inches; the width band covered by the most charts. */
  range: Range;
  charts: number;
  of: number;
}

/**
 * The width band where the most charts agree, on a 1/8" grid. Open-ended bounds are capped
 * at 6" and 9" (the edges of every chart) so they can be counted.
 */
export function overlapOf(answers: SourceAnswer[], lo = 6, hi = 9, step = 0.125): Overlap | null {
  if (answers.length === 0) return null;
  const grid: number[] = [];
  for (let w = lo; w <= hi + 1e-9; w += step) grid.push(round3(w));
  const counts = grid.map(
    (w) => answers.filter((a) => w >= (a.range.min ?? lo) - 1e-9 && w <= (a.range.max ?? hi) + 1e-9).length
  );
  const best = Math.max(...counts);
  if (best === 0) return null;
  // First contiguous run at the best count.
  const start = counts.indexOf(best);
  let end = start;
  while (end + 1 < counts.length && counts[end + 1] === best) end++;
  return { range: { min: grid[start], max: grid[end] }, charts: best, of: answers.length };
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}

export interface SkateResult {
  answers: SourceAnswer[];
  /** Lowest to highest width any matching chart gives. */
  spread: Range;
  overlap: Overlap | null;
  /** Category from the chart that has names (Warehouse), when matched. */
  category: string | null;
  /** Deck length range in inches, with its source. */
  length: { range: Range; source: SourceId };
  /** Ready-to-show notes, each tied to a source. */
  notes: { text: string; source: SourceId }[];
}

export function sizeSkateboard(input: SkateInput): SkateResult | null {
  const answers = [
    matchSkate("evoSkate", EVO_SKATE, input, { useShoe: true }),
    matchSkate("elementSkate", ELEMENT_SKATE, input, { useShoe: true }),
    matchSkate("warehouseSkate", WAREHOUSE_SKATE, input, { useShoe: false }),
    matchSkate("blueTomatoSkate", BLUE_TOMATO_SKATE, input, { useShoe: false }),
  ].filter((a): a is SourceAnswer => a !== null);

  if (answers.length === 0) return null;

  const lows = answers.map((a) => a.range.min).filter((v): v is number => v !== null);
  const highs = answers.map((a) => a.range.max).filter((v): v is number => v !== null);
  const anyOpenLow = answers.some((a) => a.range.min === null);
  const anyOpenHigh = answers.some((a) => a.range.max === null);
  const spread: Range = {
    min: anyOpenLow && lows.length === 0 ? null : lows.length ? Math.min(...lows) : null,
    max: anyOpenHigh && highs.length === 0 ? null : highs.length ? Math.max(...highs) : null,
  };

  const age = input.age;
  let length: SkateResult["length"];
  if (age !== undefined && age < 5) length = { range: { min: 23, max: 26 }, source: "blueTomatoSkate" };
  else if (age !== undefined && age < 10) length = { range: { min: 26, max: 30 }, source: "blueTomatoSkate" };
  else length = { range: { min: 28, max: 33 }, source: "elementSkate" };

  const notes: SkateResult["notes"] = [
    {
      text: "Between widths? A wider deck is more stable and comfortable for cruising and ramps; a narrower deck is more nimble for flip tricks.",
      source: "evoSkate",
    },
  ];
  if (age !== undefined && age <= 5) {
    notes.push({ text: "For kids up to about 5, Blue Tomato suggests soft-top (cork or foam) boards.", source: "blueTomatoSkate" });
  }

  const warehouse = answers.find((a) => a.source === "warehouseSkate");
  return {
    answers,
    spread,
    overlap: overlapOf(answers),
    category: warehouse?.category ?? null,
    length,
    notes,
  };
}

// ─── Snowboard ───────────────────────────────────────────────────────────────

export type Ability = "beginner" | "intermediate" | "advanced";
export type SnowStyle = "all-mountain" | "park" | "powder";

export interface SnowInput {
  heightIn?: number;
  weightLb: number;
  ability?: Ability;
  style?: SnowStyle;
  bootSize?: number;
  bootUnit?: "mens" | "womens";
  /** Force the kids' charts (otherwise chosen by size). */
  kid?: boolean;
}

/** evo kids' chart: age, height (in), weight (lb), length (cm). Heights/weights are 50th percentile. */
const EVO_KIDS: { age: number; heightIn: number; weightLb: number; min: number | null; max: number }[] = [
  { age: 3, heightIn: ft(3, 1), weightLb: 34, min: null, max: 80 },
  { age: 4, heightIn: ft(3, 4), weightLb: 37, min: 80, max: 90 },
  { age: 5, heightIn: ft(3, 7), weightLb: 42, min: 85, max: 95 },
  { age: 6, heightIn: ft(3, 9), weightLb: 46, min: 90, max: 100 },
  { age: 7, heightIn: ft(3, 11), weightLb: 50, min: 95, max: 105 },
  { age: 8, heightIn: ft(4, 2), weightLb: 57, min: 100, max: 109 },
  { age: 9, heightIn: ft(4, 5), weightLb: 63, min: 105, max: 119 },
  { age: 10, heightIn: ft(4, 7), weightLb: 70, min: 110, max: 125 },
  { age: 11, heightIn: ft(4, 9), weightLb: 79, min: 115, max: 129 },
  { age: 12, heightIn: ft(4, 11), weightLb: 89, min: 125, max: 135 },
  { age: 13, heightIn: ft(5, 2), weightLb: 100, min: 130, max: 145 },
  { age: 14, heightIn: ft(5, 5), weightLb: 112, min: 140, max: 149 },
];

/** Jones kids' chart by weight (lb). The last row is printed "130-45"; read as 130–145. */
const JONES_KIDS: { minLb: number; maxLb: number; min: number; max: number }[] = [
  { minLb: 20, maxLb: 45, min: 70, max: 80 },
  { minLb: 25, maxLb: 52, min: 80, max: 90 },
  { minLb: 30, maxLb: 52, min: 85, max: 95 },
  { minLb: 33, maxLb: 52, min: 90, max: 100 },
  { minLb: 37, maxLb: 63, min: 95, max: 105 },
  { minLb: 44, maxLb: 70, min: 100, max: 109 },
  { minLb: 50, maxLb: 77, min: 105, max: 119 },
  { minLb: 57, maxLb: 83, min: 110, max: 125 },
  { minLb: 66, maxLb: 92, min: 115, max: 129 },
  { minLb: 77, maxLb: 103, min: 125, max: 135 },
  { minLb: 88, maxLb: 114, min: 130, max: 145 },
];

/** evo adult chart: height (in), weight band (lb), length (cm). */
const EVO_ADULT: { heightIn: number; minLb: number; maxLb: number; min: number; max: number | null }[] = [
  { heightIn: ft(4, 10), minLb: 100, maxLb: 120, min: 132, max: 148 },
  { heightIn: ft(5, 0), minLb: 110, maxLb: 130, min: 138, max: 152 },
  { heightIn: ft(5, 2), minLb: 120, maxLb: 140, min: 140, max: 155 },
  { heightIn: ft(5, 4), minLb: 130, maxLb: 150, min: 142, max: 158 },
  { heightIn: ft(5, 6), minLb: 140, maxLb: 160, min: 145, max: 160 },
  { heightIn: ft(5, 8), minLb: 150, maxLb: 170, min: 148, max: 162 },
  { heightIn: ft(5, 10), minLb: 160, maxLb: 185, min: 150, max: 162 },
  { heightIn: ft(6, 0), minLb: 170, maxLb: 195, min: 152, max: 164 },
  { heightIn: ft(6, 2), minLb: 180, maxLb: 210, min: 155, max: 166 },
  { heightIn: ft(6, 4), minLb: 190, maxLb: INF, min: 158, max: null },
];

/** Jones adult chart by weight (lb). */
const JONES_ADULT: { minLb: number; maxLb: number; min: number; max: number | null }[] = [
  { minLb: 0, maxLb: 100, min: 137, max: 143 },
  { minLb: 95, maxLb: 110, min: 140, max: 145 },
  { minLb: 105, maxLb: 120, min: 142, max: 147 },
  { minLb: 115, maxLb: 130, min: 144, max: 149 },
  { minLb: 125, maxLb: 140, min: 146, max: 151 },
  { minLb: 135, maxLb: 150, min: 148, max: 153 },
  { minLb: 145, maxLb: 160, min: 150, max: 155 },
  { minLb: 155, maxLb: 170, min: 152, max: 157 },
  { minLb: 165, maxLb: 180, min: 154, max: 159 },
  { minLb: 175, maxLb: 190, min: 156, max: 161 },
  { minLb: 185, maxLb: 200, min: 158, max: 163 },
  { minLb: 195, maxLb: 210, min: 160, max: 165 },
  { minLb: 205, maxLb: 220, min: 162, max: 167 },
  { minLb: 215, maxLb: 230, min: 164, max: 169 },
  { minLb: 225, maxLb: INF, min: 165, max: null },
];

/** Jones: "When your weight falls into multiple size ranges, select the middle size." */
function middle<T>(rows: T[]): T {
  return rows[Math.floor((rows.length - 1) / 2)];
}

export interface SnowResult {
  kid: boolean;
  answers: SourceAnswer[];
  /** Combined range across charts before style/ability adjustments. */
  base: Range;
  /** After Jones's cm adjustments for style and ability (adults only). */
  adjusted: Range | null;
  adjustments: { text: string; source: SourceId }[];
  /** "Lean shorter/longer" hint from evo's kids' guidance. */
  lean: { text: string; source: SourceId } | null;
  width: { verdict: "regular" | "consider-wide" | "wide"; text: string; minWaistCm: number | null; sources: SourceId[] } | null;
  heightRule: { text: string; sources: SourceId[] };
}

function combine(answers: SourceAnswer[]): Range {
  const mins = answers.map((a) => a.range.min).filter((v): v is number => v !== null);
  const maxes = answers.map((a) => a.range.max).filter((v): v is number => v !== null);
  return {
    min: mins.length ? Math.min(...mins) : null,
    max: answers.some((a) => a.range.max === null) ? null : maxes.length ? Math.max(...maxes) : null,
  };
}

/** Jones minimum waist widths (cm) by US men's boot size, for boots above men's 10. */
const JONES_MIN_WAIST: [number, number][] = [
  [10, 25.9], [10.5, 26.1], [11, 26.3], [11.5, 26.5], [12, 26.7], [12.5, 26.9],
  [13, 27.1], [13.5, 27.3], [14, 27.5], [14.5, 27.8],
];

export function widthAdvice(bootSize: number, unit: "mens" | "womens"): SnowResult["width"] {
  // Burton's boot chart: women's = men's + 1 (boots differ from street shoes).
  const mens = unit === "womens" ? bootSize - 1 : bootSize;
  const minWaist = (() => {
    if (mens < 10) return null;
    let best: number | null = null;
    for (const [size, cm] of JONES_MIN_WAIST) if (mens >= size) best = cm;
    return best;
  })();

  if (mens > 10) {
    return {
      verdict: "wide",
      text: `Wide board territory. Jones says above US men's 10 you'll want a wide board to avoid toe and heel drag${minWaist ? ` (minimum waist about ${minWaist} cm)` : ""}; evo puts wide at 10.5+; Burton says above 12 almost certainly, 11–12 depends on preference.`,
      minWaistCm: minWaist,
      sources: ["jonesSnow", "evoAdultSnow", "burtonWide"],
    };
  }
  if (mens >= 9.5) {
    return {
      verdict: "consider-wide",
      text: "Borderline. evo's mid-wide range starts around US men's 9.5; Jones says regular width works up to men's 10. Check the board's waist width so boots don't hang over the edges.",
      minWaistCm: null,
      sources: ["evoAdultSnow", "jonesSnow", "burtonKidsSnow"],
    };
  }
  return {
    verdict: "regular",
    text: "Regular width should fit. Burton: boots smaller than US men's 9 likely don't need a wide board.",
    minWaistCm: null,
    sources: ["burtonWide"],
  };
}

export function sizeSnowboard(input: SnowInput): SnowResult {
  const kid = input.kid ?? (input.weightLb < 100 || (input.heightIn !== undefined && input.heightIn < ft(4, 10)));
  const answers: SourceAnswer[] = [];
  let lean: SnowResult["lean"] = null;

  if (kid) {
    // evo: closest height row; if heavier/lighter than that row's 50th-percentile weight, lean longer/shorter.
    const byHeight =
      input.heightIn !== undefined
        ? EVO_KIDS.reduce((best, r) => (Math.abs(r.heightIn - input.heightIn!) < Math.abs(best.heightIn - input.heightIn!) ? r : best))
        : EVO_KIDS.reduce((best, r) => (Math.abs(r.weightLb - input.weightLb) < Math.abs(best.weightLb - input.weightLb) ? r : best));
    answers.push({
      source: "evoKidsSnow",
      range: { min: byHeight.min, max: byHeight.max },
      matchedOn: input.heightIn !== undefined ? "height" : "weight",
    });
    if (input.heightIn !== undefined) {
      if (input.weightLb < byHeight.weightLb - 3) {
        lean = { text: "Light for their height: size toward the shorter end of the range.", source: "evoKidsSnow" };
      } else if (input.weightLb > byHeight.weightLb + 3) {
        lean = { text: "Heavy for their height: size toward the longer end of the range.", source: "evoKidsSnow" };
      }
    }
    if (input.ability === "beginner" && !lean) {
      lean = { text: "Beginner or cautious rider: size toward the shorter end, closer to the chest.", source: "evoKidsSnow" };
    }
    const jonesRows = JONES_KIDS.filter((r) => inRange(input.weightLb, r.minLb, r.maxLb));
    const jones = jonesRows.length ? middle(jonesRows) : input.weightLb < 20 ? JONES_KIDS[0] : JONES_KIDS[JONES_KIDS.length - 1];
    answers.push({ source: "jonesSnow", range: { min: jones.min, max: jones.max }, matchedOn: "weight" });
  } else {
    const evoRows = EVO_ADULT.filter((r) => inRange(input.weightLb, r.minLb, r.maxLb));
    const evo =
      evoRows.length === 0
        ? input.weightLb < 100
          ? EVO_ADULT[0]
          : EVO_ADULT[EVO_ADULT.length - 1]
        : input.heightIn !== undefined
          ? evoRows.reduce((best, r) => (Math.abs(r.heightIn - input.heightIn!) < Math.abs(best.heightIn - input.heightIn!) ? r : best))
          : middle(evoRows);
    answers.push({ source: "evoAdultSnow", range: { min: evo.min, max: evo.max }, matchedOn: input.heightIn !== undefined ? "weight + height" : "weight" });
    const jonesRows = JONES_ADULT.filter((r) => inRange(input.weightLb, r.minLb, r.maxLb));
    const jones = jonesRows.length ? middle(jonesRows) : JONES_ADULT[JONES_ADULT.length - 1];
    answers.push({ source: "jonesSnow", range: { min: jones.min, max: jones.max }, matchedOn: "weight" });
  }

  const base = combine(answers);

  // Jones cm adjustments (adult guidance): park/freestyle 2–3 shorter, powder/freeride 2–3
  // longer, beginners often 1–2 shorter.
  const adjustments: SnowResult["adjustments"] = [];
  let adjusted: Range | null = null;
  if (!kid) {
    let lo = 0;
    let hi = 0;
    if (input.style === "park") {
      lo -= 3;
      hi -= 2;
      adjustments.push({ text: "Park / freestyle: 2–3 cm shorter for easier spins and quicker edge changes.", source: "jonesSnow" });
    } else if (input.style === "powder") {
      lo += 2;
      hi += 3;
      adjustments.push({ text: "Powder / freeride: 2–3 cm longer for float and stability.", source: "jonesSnow" });
    }
    if (input.ability === "beginner") {
      lo -= 2;
      hi -= 1;
      adjustments.push({ text: "Beginner: often 1–2 cm shorter.", source: "jonesSnow" });
    }
    if (adjustments.length && base.min !== null) {
      adjusted = { min: base.min + lo, max: base.max === null ? null : base.max + hi };
    }
  }

  return {
    kid,
    answers,
    base,
    adjusted,
    adjustments,
    lean,
    width: input.bootSize !== undefined ? widthAdvice(input.bootSize, input.bootUnit ?? "mens") : null,
    heightRule: kid
      ? {
          text: "Stood on its tail, a kids' board should reach between the chest and chin (evo) or chin and nose (Burton). Weight matters more than height (Burton, Jones).",
          sources: ["evoKidsSnow", "burtonKidsSnow", "jonesSnow"],
        }
      : {
          text: "The old \"stand it up to your chin\" rule is a starting point, but weight, ability and the board's construction matter more.",
          sources: ["evoAdultSnow", "jonesSnow"],
        },
  };
}

/** Gift mode: only age (and maybe rough height). Uses evo's kids' row for that age. */
export function giftSnowboard(age: number, heightIn?: number): SnowResult {
  const row = EVO_KIDS.reduce((best, r) => (Math.abs(r.age - age) < Math.abs(best.age - age) ? r : best));
  return sizeSnowboard({ weightLb: row.weightLb, heightIn: heightIn ?? row.heightIn, kid: age <= 14 });
}

export const GROWING_ROOM = {
  text: "Don't size up much for growth: a board that's too big makes first turns harder. If it ends up slightly small, that's still better than too big. No chart gives a safe number of extra centimeters.",
  sources: ["jonesSnow", "burtonKidsSnow"] as SourceId[],
};

// ─── Formatting ──────────────────────────────────────────────────────────────

/** 7.375 → 7 3/8 */
export function inchesFraction(n: number): string {
  const whole = Math.floor(n);
  const eighths = Math.round((n - whole) * 8);
  if (eighths === 0) return `${whole}`;
  if (eighths === 8) return `${whole + 1}`;
  const g = eighths % 4 === 0 ? 4 : eighths % 2 === 0 ? 2 : 1;
  return `${whole} ${eighths / g}/${8 / g}`;
}

export function formatRange(r: Range, unit: "in" | "cm"): string {
  const fmt = (v: number) => (unit === "in" ? `${inchesFraction(v)}"` : `${v} cm`);
  const fmtBare = (v: number) => (unit === "in" ? inchesFraction(v) : `${v}`);
  if (r.min === null && r.max === null) return "any";
  if (r.min === null) return `up to ${fmt(r.max!)}`;
  if (r.max === null) return `${fmt(r.min)}+`;
  if (r.min === r.max) return fmt(r.min);
  return unit === "in" ? `${fmtBare(r.min)}–${fmt(r.max)}` : `${r.min}–${r.max} cm`;
}

// ─── Share-link params ───────────────────────────────────────────────────────

export type BoardTab = "skate" | "snow" | "wake";
export type WakeStyle = "surf" | "skim" | "hybrid";

export interface BoardParams {
  tab: BoardTab;
  gift: boolean;
  age?: number;
  shoe?: number;
  unit: ShoeUnit;
  heightIn?: number;
  weightLb?: number;
  ability: Ability;
  style: SnowStyle;
  boot?: number;
  bootUnit: "mens" | "womens";
  wakeStyle: WakeStyle;
}

export const DEFAULT_BOARD_PARAMS: BoardParams = {
  tab: "skate",
  gift: false,
  age: 8,
  unit: "youth",
  ability: "beginner",
  style: "all-mountain",
  bootUnit: "mens",
  wakeStyle: "surf",
};

type ParamSource = { get(key: string): string | null; has?(key: string): boolean };

function clampNum(raw: string | null, min: number, max: number, step = 0.5): number | undefined {
  if (raw === null || raw === "") return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n)) return undefined;
  return Math.round(Math.min(max, Math.max(min, n)) / step) * step;
}

function oneOf<T extends string>(raw: string | null, options: readonly T[], fallback: T): T {
  return (options as readonly string[]).includes(raw ?? "") ? (raw as T) : fallback;
}

/** Validates and clamps share-link params. No names are ever part of the URL. */
export function parseBoardParams(p: ParamSource): BoardParams {
  return {
    tab: oneOf(p.get("tab"), ["skate", "snow", "wake"] as const, DEFAULT_BOARD_PARAMS.tab),
    gift: p.get("gift") === "1",
    age: clampNum(p.get("age"), 2, 99, 1) ?? (p.has?.("age") ? undefined : DEFAULT_BOARD_PARAMS.age),
    shoe: clampNum(p.get("shoe"), 1, 16),
    unit: oneOf(p.get("unit"), ["youth", "mens", "womens"] as const, DEFAULT_BOARD_PARAMS.unit),
    heightIn: clampNum(p.get("h"), 30, 84, 1),
    weightLb: clampNum(p.get("w"), 20, 350, 1),
    ability: oneOf(p.get("ab"), ["beginner", "intermediate", "advanced"] as const, DEFAULT_BOARD_PARAMS.ability),
    style: oneOf(p.get("st"), ["all-mountain", "park", "powder"] as const, DEFAULT_BOARD_PARAMS.style),
    boot: clampNum(p.get("boot"), 1, 16),
    bootUnit: oneOf(p.get("bunit"), ["mens", "womens"] as const, DEFAULT_BOARD_PARAMS.bootUnit),
    wakeStyle: oneOf(p.get("wst"), ["surf", "skim", "hybrid"] as const, DEFAULT_BOARD_PARAMS.wakeStyle),
  };
}

export function boardParams(b: BoardParams): URLSearchParams {
  const out = new URLSearchParams({ tab: b.tab });
  const set = (k: string, v: string | number | undefined) => {
    if (v !== undefined) out.set(k, String(v));
  };
  if (b.gift) out.set("gift", "1");
  set("age", b.age);
  if (b.shoe !== undefined) {
    set("shoe", b.shoe);
    set("unit", b.unit);
  }
  set("h", b.heightIn);
  set("w", b.weightLb);
  if (b.tab === "snow") {
    set("ab", b.ability);
    set("st", b.style);
    if (b.boot !== undefined) {
      set("boot", b.boot);
      set("bunit", b.bootUnit);
    }
  }
  if (b.tab === "wake") set("wst", b.wakeStyle);
  return out;
}
