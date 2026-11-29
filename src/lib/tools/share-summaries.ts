/**
 * One summary per tool result, shared by the /result pages (server-rendered text) and the
 * /og share images, so a shared link and its preview always say the same thing.
 * Never includes names: URLs only carry numbers and choices.
 */
import { formatHms } from "@/lib/hyrox/model";
import {
  formatRange,
  giftSnowboard,
  sizeSkateboard,
  sizeSnowboard,
  type BoardParams,
} from "@/lib/tools/board-size";
import { assessReadiness, splitDoubles, type ReadinessInput } from "@/lib/tools/hyrox-readiness";
import { buildSetup, driveVerdict, formatBoardRange, wakeBoardSize, type WakeInput } from "@/lib/tools/wakesurf";

export interface ShareSummary {
  kicker: string;
  headline: string;
  sub?: string;
  rows: { label: string; value: string }[];
  bars?: { label: string; fraction: number; text: string }[];
  footer: string;
  /** One sentence for meta descriptions. */
  description: string;
}

const LEVEL_FRACTION = { most: 1, some: 0.6, light: 0.2, "per-preset": 0.5 } as const;
const LEVEL_TEXT = { most: "Most", some: "Some", light: "Light", "per-preset": "Preset" } as const;

export function wakeSummary(input: WakeInput): ShareSummary {
  const gate = driveVerdict(input.drive);
  if (gate.verdict === "stop" || gate.verdict === "unknown") {
    return {
      kicker: "Wakesurf setup",
      headline: gate.verdict === "stop" ? "Don't surf behind this boat" : "Check your drive type first",
      sub: gate.verdict === "stop" ? "Sterndrives and outboards put the prop next to the rider." : "Surf only behind an inboard with the prop under the hull.",
      rows: [],
      footer: "shredstack.net/tools/wakesurf-setup",
      description: gate.text,
    };
  }
  const setup = buildSetup(input);
  const side = input.side === "left" ? "Surf left (port)" : "Surf right (starboard)";
  return {
    kicker: "My surf setup",
    headline: side,
    sub: input.surfSystem === "yes" ? "Start from the boat's surf preset" : "Most ballast in the back surf-side corner",
    rows: [
      { label: "Speed", value: `${setup.speed.startMph[0]}–${setup.speed.startMph[1]} mph` },
      { label: "Rope", value: `${setup.rope.ft[0]}–${setup.rope.ft[1]} ft` },
      { label: "Board", value: formatBoardRange(setup.board.range) },
    ],
    bars: setup.ballast.map((b) => ({ label: b.zone, fraction: LEVEL_FRACTION[b.level], text: LEVEL_TEXT[b.level] })),
    footer: "Set up yours: shredstack.net/tools/wakesurf-setup",
    description: `${side}, ${setup.speed.startMph[0]}–${setup.speed.startMph[1]} mph, ${setup.rope.ft[0]}–${setup.rope.ft[1]} ft rope, ${formatBoardRange(setup.board.range)} board.`,
  };
}

export function boardSummary(p: BoardParams): ShareSummary {
  const rows: ShareSummary["rows"] = [];
  const skate = sizeSkateboard({
    age: p.age,
    heightIn: p.heightIn,
    ...(p.gift ? {} : { shoeSize: p.shoe, shoeUnit: p.shoe !== undefined ? p.unit : undefined }),
  });
  if (skate?.overlap && (p.tab === "skate" || p.shoe !== undefined)) {
    rows.push({ label: "Skateboard deck", value: formatRange(skate.overlap.range, "in") });
  }
  const snow = p.gift
    ? p.age !== undefined && (p.tab === "snow")
      ? giftSnowboard(p.age, p.heightIn)
      : null
    : p.weightLb !== undefined && p.tab !== "wake"
      ? sizeSnowboard({ heightIn: p.heightIn, weightLb: p.weightLb, ability: p.ability, style: p.style, bootSize: p.boot, bootUnit: p.bootUnit })
      : null;
  if (snow) rows.push({ label: "Snowboard", value: formatRange(snow.adjusted ?? snow.base, "cm") });
  if (p.weightLb !== undefined && p.tab === "wake") {
    rows.push({ label: "Wakesurf board", value: formatBoardRange(wakeBoardSize(p.weightLb, p.wakeStyle).range) });
  }
  return {
    kicker: "Board sizes",
    headline: "Rider's board sizes",
    sub: rows.length ? "Where the published size charts agree" : "Enter a size to see a board",
    rows,
    footer: "Size yours: shredstack.net/tools/board-size",
    description: rows.length ? rows.map((r) => `${r.label}: ${r.value}`).join(" · ") : "Board sizes from published charts.",
  };
}

export function readinessSummary(input: ReadinessInput): ShareSummary {
  const r = assessReadiness(input);
  if (!r) {
    return { kicker: "HYROX readiness", headline: "What's your archetype?", rows: [], footer: "shredstack.net/tools/hyrox-readiness", description: "CrossFit to HYROX readiness." };
  }
  const band = `${formatHms(r.finish.lo)}–${formatHms(r.finish.hi)}${r.finish.open ? "+" : ""}`;
  if (input.doubles) {
    const split = splitDoubles(input) ?? [];
    const pick = (id: string) => split.find((s) => s.station === id);
    const leadText = (id: string) => {
      const s = pick(id);
      return !s || s.lead === "even" ? "Either" : `Partner ${s.lead}`;
    };
    return {
      kicker: "Our HYROX doubles plan",
      headline: r.archetype.name,
      sub: "Run together, split the stations smart",
      rows: [
        { label: "Sled push lead", value: leadText("sled_push") },
        { label: "Wall balls (60–70)", value: leadText("wall_balls") },
        { label: "SkiErg & row lead", value: leadText("skierg") },
      ],
      footer: "Plan yours: shredstack.net/tools/hyrox-readiness",
      description: `HYROX doubles split: sled push ${leadText("sled_push")}, wall balls ${leadText("wall_balls")}.`,
    };
  }
  return {
    kicker: "My HYROX archetype",
    headline: r.archetype.name,
    sub: r.archetype.tagline,
    rows: [
      { label: "Estimated finish", value: band },
      { label: "Watch out for", value: r.risks[0]?.name ?? "Roxzone" },
    ],
    footer: "What's yours? shredstack.net/tools/hyrox-readiness",
    description: `${r.archetype.name}: estimated HYROX finish ${band}; top station to watch: ${r.risks[0]?.name ?? "Roxzone"}.`,
  };
}

/** Next's searchParams object → URLSearchParams (first value of repeated keys). */
export function toSearchParams(sp: Record<string, string | string[] | undefined>): URLSearchParams {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    const value = Array.isArray(v) ? v[0] : v;
    if (value !== undefined) out.set(k, value);
  }
  return out;
}
