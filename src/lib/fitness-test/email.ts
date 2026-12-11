/**
 * The "Email me my results" report: everything the scorer page shows (per-test layers, the
 * profile, the weakest link, the retest date), rendered as an email. Pure: the caller supplies
 * percentiles and links, so scripts/check-fitness-test.mjs can test it and
 * scripts/preview-fitness-test-email.mjs can render it without a database or Resend.
 *
 * Email HTML is its own dialect: tables for layout, inline styles only, no SVG (Gmail strips
 * it), so the radar charts become horizontal bars. Light theme on purpose: it survives the
 * most clients, including dark-mode inversion.
 */
import { MIN_N, POOLED_COMPONENTS, TEST_IDS, TESTS, UNMEASURED_SKILLS, WOMEN_LOAD_FACTOR, type TestId } from "./config";
import { ageGroupLabel, anyEarly, groupPhrase, noData, peopleWord, percentileHeadline, type PercentileResult, type TestPercentiles } from "./percentile";
import { balanceNotes, componentPoints, domainScores, ordinal, overallPercentile, weakestLink } from "./profile";
import {
  bodyweightRatio,
  componentLabel,
  estimateTotal,
  formatNumber,
  layerA,
  layerD,
  lbToKg,
  originalFloorText,
  originalTotal,
  scoreFormula,
  variantLabel,
  variantPhrase,
  type AthleteProfile,
  type Components,
  type TestInput,
} from "./scoring";

/** The profile opens after this many tests, same as the page (Summary.tsx). */
export const EMAIL_UNLOCK_PARTIAL = 3;

export interface MoreTool {
  emoji: string;
  name: string;
  tagline: string;
  url: string;
}

export interface ResultsEmailInput {
  profile: AthleteProfile;
  division: "rx" | "scaled" | "masters";
  units: "lb" | "kg";
  inputs: Partial<Record<TestId, TestInput>>;
  percentiles: Partial<Record<TestId, TestPercentiles>>;
  /** The community data couldn't be reached when sending: say so instead of "not enough data". */
  percentilesUnavailable?: boolean;
  showEstimate: boolean;
  /** YYYY-MM-DD the report was made. */
  today: string;
  /** YYYY-MM-DD of the suggested retest. */
  retestDate: string;
  /** True when the retest .ics is attached to the email. */
  icsAttached: boolean;
  links: { tool: string; methodology: string; allTools: string; home: string };
  moreTools: MoreTool[];
}

export interface ResultsEmail {
  subject: string;
  preheader: string;
  html: string;
  text: string;
}

// ── Look ──────────────────────────────────────────────────────────────────────────────────

const C = {
  page: "#eef2f7",
  card: "#ffffff",
  border: "#e2e8f0",
  ink: "#0f172a",
  body: "#334155",
  muted: "#64748b",
  navy: "#0f172a",
  cyan: "#06b6d4",
  link: "#0e7490",
  track: "#e2e8f0",
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

type TagKind = "official" | "community" | "early" | "ratio" | "estimate" | "design";
const TAG: Record<TagKind, { bg: string; fg: string; border: string }> = {
  official: { bg: "#fef3c7", fg: "#92400e", border: "1px solid #fcd34d" },
  community: { bg: "#cffafe", fg: "#155e75", border: "1px solid #67e8f9" },
  early: { bg: "#fef9c3", fg: "#854d0e", border: "1px solid #fde047" },
  ratio: { bg: "#f1f5f9", fg: "#334155", border: "1px solid #cbd5e1" },
  estimate: { bg: "#fce7f3", fg: "#9d174d", border: "1px dashed #f472b6" },
  design: { bg: "#dbeafe", fg: "#1e40af", border: "1px solid #93c5fd" },
};

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function tag(kind: TagKind, label: string): string {
  const t = TAG[kind];
  return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;border:${t.border};background:${t.bg};color:${t.fg};font-size:10px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;white-space:nowrap;line-height:16px;">${esc(label)}</span>`;
}

function card(inner: string, opts: { accent?: boolean; dashed?: boolean } = {}): string {
  const border = opts.accent ? `2px solid ${C.cyan}` : opts.dashed ? `1px dashed #cbd5e1` : `1px solid ${C.border}`;
  const bg = opts.accent ? "#ecfeff" : C.card;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;margin:0 0 16px 0;"><tr><td style="background:${bg};border:${border};border-radius:12px;padding:20px;">${inner}</td></tr></table>`;
}

function h2(text: string): string {
  return `<h2 style="margin:28px 0 12px 0;font-family:${FONT};font-size:20px;line-height:26px;font-weight:800;color:${C.ink};">${esc(text)}</h2>`;
}

function eyebrow(text: string, color = C.muted): string {
  return `<p style="margin:0 0 4px 0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${color};">${esc(text)}</p>`;
}

function p(html: string, style = ""): string {
  return `<p style="margin:0 0 8px 0;font-size:14px;line-height:21px;color:${C.body};${style}">${html}</p>`;
}

function link(href: string, label: string): string {
  return `<a href="${esc(href)}" style="color:${C.link};text-decoration:underline;">${esc(label)}</a>`;
}

/** A horizontal percentile bar (0–100) built from table cells, which every client renders. */
function bar(value: number): string {
  const w = Math.max(0, Math.min(100, Math.round(value)));
  const cell = (pct: number, color: string, radius: string) =>
    `<td width="${pct}%" style="width:${pct}%;background:${color};height:10px;font-size:0;line-height:0;border-radius:${radius};">&nbsp;</td>`;
  const cells = w <= 0 ? cell(100, C.track, "5px") : w >= 100 ? cell(100, C.cyan, "5px") : cell(w, C.cyan, "5px 0 0 5px") + cell(100 - w, C.track, "0 5px 5px 0");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${cells}</tr></table>`;
}

// ── Words (shared by the HTML and text versions) ───────────────────────────────────────────

function longDate(ymd: string): string {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function divisionLabel(d: ResultsEmailInput["division"]): string {
  return d === "masters" ? "Masters 55+" : d === "scaled" ? "Scaled" : "RX";
}

function profileLine(r: ResultsEmailInput): string {
  const bw = r.profile.bodyweightLb
    ? r.units === "kg"
      ? `${formatNumber(lbToKg(r.profile.bodyweightLb), 1)} kg`
      : `${formatNumber(r.profile.bodyweightLb, 1)} lb`
    : null;
  return [r.profile.sex === "female" ? "Women" : "Men", ageGroupLabel(r.profile.ageGroup), bw, divisionLabel(r.division)].filter(Boolean).join(" · ");
}

function nTag(r: PercentileResult & { status: "ok" }): { kind: TagKind; label: string } {
  return r.early ? { kind: "early", label: `Early read · n = ${formatNumber(r.n)}` } : { kind: "community", label: `Community · n = ${formatNumber(r.n)}` };
}

interface Verdict {
  headline: string;
  detail: string;
  tag: { kind: TagKind; label: string };
}

function verdict(input: TestInput, profile: AthleteProfile, r: PercentileResult, unavailable: boolean): Verdict {
  if (unavailable) {
    return {
      headline: "Community percentiles were unavailable when this was sent.",
      detail: "Open How Fit Are You? to see them; your other results below don't need them.",
      tag: { kind: "community", label: "Community" },
    };
  }
  if (r.status === "ok") {
    const notes = [`${ordinal(r.percentile)} percentile.`];
    if (r.early) notes.push(`Early read: only ${r.n} comparable results so far, so it will move as more athletes add theirs.`);
    else if (r.bucket === "all_ages") notes.push(`Not enough ${ageGroupLabel(profile.ageGroup)} results yet, so this compares every age.`);
    return {
      headline: `${percentileHeadline(r.percentile)} of ${groupPhrase(profile, r.bucket)} doing ${variantPhrase(input)} (n = ${formatNumber(r.n)})`,
      detail: notes.join(" "),
      tag: nTag(r),
    };
  }
  return {
    headline: `Not enough data yet (n = ${r.n}). Your result helps build this.`,
    detail:
      r.nAllAges === 0
        ? `No ${peopleWord(profile.sex)} have shared a result doing ${variantPhrase(input)} yet. Every shared result gets this closer to a percentile.`
        : `${formatNumber(r.nAllAges)} ${peopleWord(profile.sex)} of all ages have shared a result doing ${variantPhrase(input)} so far. Every shared result gets this closer to a percentile.`,
    tag: { kind: "community", label: `Community · n = ${r.n}` },
  };
}

interface ComponentLine {
  label: string;
  value: string;
  tag: { kind: TagKind; label: string } | null;
  note: string | null;
}

function componentLines(input: TestInput, comps: TestPercentiles["components"]): ComponentLine[] {
  // Only multiplied tests (1, 3, 4) have halves worth ranking; T2's load IS its score.
  if (input.test === 2 || input.test === 5) return [];
  return (["load", "squat", "reps"] as (keyof Components)[])
    .filter((k) => comps[k])
    .map((k) => {
      const r = comps[k]!;
      const label = componentLabel(input, k as "load" | "reps" | "squat");
      if (r.status !== "ok") return { label, value: "not enough data", tag: { kind: "community" as TagKind, label: `n = ${r.n}` }, note: null };
      const across = r.pooled ? POOLED_COMPONENTS[input.test]?.across : undefined;
      return {
        label,
        value: `${ordinal(r.percentile)} percentile`,
        tag: r.early ? { kind: "early" as TagKind, label: `Early · n = ${formatNumber(r.n)}` } : { kind: "community" as TagKind, label: `n = ${formatNumber(r.n)}` },
        note: across ? `Ranked across ${across}` : null,
      };
    });
}

function officialLine(input: TestInput): string {
  const a = layerA(input);
  if (!a.comparable) return a.reason;
  if (a.outsideTable) return `Outside the 2003 elite men's table (its 4-point floor is ${originalFloorText(input)}).`;
  return `${a.points} of 20 points.`;
}

function estimateLine(input: TestInput, profile: AthleteProfile): string {
  const d = layerD(input, profile.sex);
  if (!d.applies) return `No estimate: ${d.reason}`;
  if (d.adjusted)
    return `≈ ${d.points} of 20 points with the load thresholds at ${Math.round(WOMEN_LOAD_FACTOR * 100)}% (4-point floor ${originalFloorText(input, WOMEN_LOAD_FACTOR)}).`;
  return `${d.points} of 20: same as the 2003 table, because this test's thresholds aren't load-adjusted.`;
}

function ratioLine(input: TestInput, profile: AthleteProfile, comps: TestPercentiles["components"]): string | null {
  const ratio = bodyweightRatio(input, profile.bodyweightLb);
  if (!ratio) return null;
  const bw = comps.load_bw;
  const pct = bw?.status === "ok" ? ` · ${ordinal(bw.percentile)} percentile of ${peopleWord(profile.sex)} (n = ${bw.n}${bw.early ? ", early read" : ""})` : "";
  return `${ratio.label}: ${ratio.value.toFixed(2)}×${pct}`;
}

function glanceCommunity(r: PercentileResult, unavailable: boolean): string {
  if (unavailable) return "unavailable";
  if (r.status === "ok") return `${ordinal(r.percentile)} (n = ${r.n}${r.early ? ", early" : ""})`;
  return `n = ${r.n}, not enough yet`;
}

function glanceOfficial(input: TestInput): string {
  const a = layerA(input);
  return a.comparable ? (a.outsideTable ? "Outside table" : String(a.points)) : "Not comparable";
}

const BALANCE_EXPLAINER =
  "Tests 1, 3 and 4 multiply two numbers, so imbalance costs more than it would in a sum. Say a typical athlete benches 100 lb and does 10 pull-ups (1,000). An athlete with a 50% stronger bench and 50% fewer pull-ups scores 150 × 5 = 750. Added together they'd tie; multiplied, the lopsided athlete loses 25%.";

const PRIVACY_FOOTER =
  "You're getting this because this address was entered on the “How Fit Are You?” tool at shredstack.net to send these results. It's a one-time email: ShredStack didn't save your address or add it to any list.";

// ── Build ─────────────────────────────────────────────────────────────────────────────────

export function buildResultsEmail(r: ResultsEmailInput): ResultsEmail {
  const logged = TEST_IDS.filter((id) => r.inputs[id]);
  const count = logged.length;
  const percentiles: Partial<Record<TestId, TestPercentiles>> = {};
  for (const id of logged) percentiles[id] = r.percentiles[id] ?? { score: noData(), components: {} };

  const unlocked = count >= EMAIL_UNLOCK_PARTIAL;
  const domains = domainScores(percentiles);
  const weakest = weakestLink(domains, componentPoints(r.inputs, percentiles));
  const overall = overallPercentile(percentiles);
  const balance = balanceNotes(r.inputs, percentiles);
  const total = originalTotal(r.inputs);
  const estimate = r.showEstimate && r.profile.sex === "female" ? estimateTotal(r.inputs, r.profile.sex) : null;
  const early = !r.percentilesUnavailable && anyEarly(percentiles);
  const who = profileLine(r);

  const subject = count === 5 ? "Your “How Fit Are You?” results: full profile" : `Your “How Fit Are You?” results (${count} of 5 tests)`;
  const preheader =
    unlocked && weakest.sentence
      ? weakest.sentence
      : `Your scores, community percentiles and 2003 points for ${count} of 5 tests, plus your retest date.`;

  const text: string[] = [];
  const html: string[] = [];

  // Header
  text.push(`YOUR “HOW FIT ARE YOU?” RESULTS`, `${who} · ${longDate(r.today)} · ${count} of 5 tests`, "");
  html.push(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;"><tr><td style="background:${C.navy};border-radius:14px;padding:28px 24px;border-bottom:4px solid ${C.cyan};">` +
      `<p style="margin:0 0 14px 0;font-size:13px;font-weight:800;letter-spacing:0.14em;color:${C.cyan};">SHREDSTACK</p>` +
      `<h1 style="margin:0 0 8px 0;font-family:${FONT};font-size:26px;line-height:32px;font-weight:800;color:#ffffff;">Your “How Fit Are You?” results</h1>` +
      `<p style="margin:0;font-size:14px;line-height:21px;color:#cbd5e1;">${esc(who)} · ${esc(longDate(r.today))}</p>` +
      `<p style="margin:12px 0 0 0;"><span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${count === 5 ? "#14532d" : "#713f12"};color:${count === 5 ? "#bbf7d0" : "#fef08a"};font-size:12px;font-weight:700;">${esc(count === 5 ? "Full profile · 5 of 5 tests" : unlocked ? `Partial profile · ${count} of 5 tests` : `${count} of 5 tests logged`)}</span></p>` +
      `</td></tr></table>`
  );

  if (early) {
    const note = `Some percentiles below are early reads: fewer than ${MIN_N} comparable results so far, so they'll move as more athletes add theirs.`;
    html.push(p(`${tag("early", "Early read")} ${esc(note)}`, `color:${C.muted};font-size:13px;`));
    text.push(note, "");
  }

  // Profile: weakest link, headline numbers, shape
  if (unlocked) {
    let inner = eyebrow("Your weakest link", C.link);
    text.push("YOUR WEAKEST LINK");
    if (weakest.sentence) {
      inner += `<p style="margin:0 0 8px 0;font-size:18px;line-height:25px;font-weight:700;color:${C.ink};">${esc(weakest.sentence)}</p>`;
      text.push(weakest.sentence);
      if (weakest.domain?.value != null) {
        inner += p(`Lowest domain: <strong style="color:${C.ink};">${esc(weakest.domain.label)}</strong> (${ordinal(weakest.domain.value)} percentile).`);
        text.push(`Lowest domain: ${weakest.domain.label} (${ordinal(weakest.domain.value)} percentile).`);
      }
      inner += p(`${tag("community", "Community")} Percentiles against ${peopleWord(r.profile.sex)} doing your exact variants.`, `font-size:12px;color:${C.muted};margin:0;`);
    } else {
      const s = `Your weakest link appears once at least two parts of your tests have community percentiles. Until then, use the 2003 points and bodyweight ratios on each test below.`;
      inner += p(esc(s), "margin:0;");
      text.push(s);
    }
    html.push(card(inner, { accent: true }));
    text.push("");

    const overallHtml =
      overall.value !== null
        ? `<p style="margin:0;font-size:26px;line-height:32px;font-weight:800;color:${C.ink};">${ordinal(overall.value)}</p>${p("median of your test percentiles", `font-size:12px;color:${C.muted};`)}`
        : p(`Needs community percentiles on at least 4 of 5 tests (${overall.validTests} so far).`, "font-size:13px;");
    const totalHtml =
      (total !== null
        ? `<p style="margin:0;font-size:26px;line-height:32px;font-weight:800;color:${C.ink};">${total} <span style="font-size:13px;font-weight:400;color:${C.muted};">of 100</span></p>`
        : p("Shown only when all 5 tests are done as the 2003 standard, so the total compares like with like.", "font-size:13px;")) +
      (estimate !== null ? p(`${tag("estimate", "Estimate")} ≈ ${estimate} of 100 with women's load thresholds`, "font-size:13px;margin-top:6px;") : "");
    const tile = (title: string, body: string, t: string) =>
      `<td valign="top" width="50%" style="width:50%;background:${C.card};border:1px solid ${C.border};border-radius:12px;padding:16px;">${eyebrow(title)}${body}<p style="margin:8px 0 0 0;">${t}</p></td>`;
    html.push(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border-spacing:0;margin:0 0 16px 0;"><tr>` +
        tile("Overall percentile", overallHtml, tag("community", "Community")) +
        `<td width="12" style="width:12px;font-size:0;">&nbsp;</td>` +
        tile("2003 CrossFit total", totalHtml, tag("official", "Official · 2003 table")) +
        `</tr></table>`
    );
    text.push(
      `Overall percentile: ${overall.value !== null ? `${ordinal(overall.value)} (median of your test percentiles)` : `needs community percentiles on at least 4 of 5 tests (${overall.validTests} so far)`}`,
      `2003 CrossFit total: ${total !== null ? `${total} of 100` : "shown only when all 5 tests are done as the 2003 standard"}`,
      ...(estimate !== null ? [`Estimate (not official): ≈ ${estimate} of 100 with women's load thresholds`] : []),
      ""
    );

    // Profile shape: the radar charts as bars.
    html.push(h2("Profile shape"));
    html.push(
      p(
        `Each bar is a weighted average of your percentiles from the tests that inform it; 50th is the middle of the pack. ${tag("design", "Weights: ShredStack design choice")}`,
        `font-size:13px;color:${C.muted};`
      )
    );
    text.push("PROFILE SHAPE (your percentile per domain)");
    const groups: { title: string; rows: { label: string; value: number | null; unmeasured?: boolean }[] }[] = [
      {
        title: "General physical skills",
        rows: [...domains.filter((d) => d.group === "skills").map((d) => ({ label: d.label, value: d.value })), ...UNMEASURED_SKILLS.map((s) => ({ label: s.label, value: null, unmeasured: true }))],
      },
      { title: "Energy systems", rows: domains.filter((d) => d.group === "energy").map((d) => ({ label: d.label, value: d.value })) },
    ];
    for (const g of groups) {
      let rows = "";
      for (const row of g.rows) {
        const valueText = row.unmeasured ? "Not measured by this test" : row.value !== null ? ordinal(row.value) : "not enough data";
        const barCell = row.value !== null ? bar(row.value) : `<span style="font-size:12px;font-style:italic;color:${C.muted};">${esc(valueText)}</span>`;
        rows +=
          `<tr><td style="padding:6px 10px 6px 0;font-size:13px;line-height:18px;color:${row.unmeasured ? C.muted : C.ink};width:42%;" width="42%">${esc(row.label)}</td>` +
          `<td style="padding:6px 10px 6px 0;" valign="middle">${barCell}</td>` +
          `<td style="padding:6px 0;font-size:13px;font-weight:700;color:${C.ink};white-space:nowrap;text-align:right;width:44px;" width="44">${row.value !== null ? esc(ordinal(row.value)) : ""}</td></tr>`;
        text.push(`  ${row.label}: ${valueText}`);
      }
      html.push(card(eyebrow(g.title) + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>`));
    }
    text.push("");
  } else {
    const left = EMAIL_UNLOCK_PARTIAL - count;
    const s = `Log ${left} more ${left === 1 ? "test" : "tests"} to unlock your profile: your weakest link, skills and energy-system shape. A partial profile opens after ${EMAIL_UNLOCK_PARTIAL} tests and the full one after all 5.`;
    html.push(card(p(esc(s), "margin:0;"), { dashed: true }));
    text.push(s, "");
  }

  // At a glance
  html.push(h2("All your results"));
  text.push("ALL YOUR RESULTS");
  const th = (s: string, align = "left") =>
    `<th style="padding:0 8px 8px 0;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${C.muted};text-align:${align};border-bottom:1px solid ${C.border};">${esc(s)}</th>`;
  let glance = `<tr>${th("Test")}${th("Score")}${th("Community")}${th("2003 pts")}</tr>`;
  for (const id of logged) {
    const input = r.inputs[id]!;
    const pr = percentiles[id]!.score;
    const td = (s: string, bold = false) =>
      `<td style="padding:8px 8px 8px 0;font-size:13px;line-height:18px;color:${bold ? C.ink : C.body};font-weight:${bold ? 700 : 400};border-bottom:1px solid ${C.border};" valign="top">${esc(s)}</td>`;
    glance += `<tr>${td(TESTS[id].short, true)}${td(scoreFormula(input, r.units))}${td(glanceCommunity(pr, Boolean(r.percentilesUnavailable)))}${td(glanceOfficial(input))}</tr>`;
    text.push(`  ${TESTS[id].short}: ${scoreFormula(input, r.units)} · community ${glanceCommunity(pr, Boolean(r.percentilesUnavailable))} · 2003 pts ${glanceOfficial(input)}`);
  }
  html.push(card(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${glance}</table>`));
  text.push("");

  // Test by test
  html.push(h2("Test by test"));
  text.push("TEST BY TEST");
  for (const id of logged) {
    const input = r.inputs[id]!;
    const tp = percentiles[id]!;
    const v = verdict(input, r.profile, tp.score, Boolean(r.percentilesUnavailable));
    const comps = r.percentilesUnavailable ? [] : componentLines(input, tp.components);
    const ratio = ratioLine(input, r.profile, r.percentilesUnavailable ? {} : tp.components);
    const showEst = r.showEstimate && r.profile.sex === "female";

    let inner =
      eyebrow(`Test ${id}`) +
      `<p style="margin:0 0 2px 0;font-size:17px;line-height:23px;font-weight:800;color:${C.ink};">${esc(TESTS[id].name)}</p>` +
      p(esc(variantLabel(input)), `font-size:13px;color:${C.muted};`) +
      `<p style="margin:6px 0 12px 0;font-size:22px;line-height:28px;font-weight:800;color:${C.ink};">${esc(scoreFormula(input, r.units))}</p>` +
      `<p style="margin:0 0 4px 0;font-size:15px;line-height:22px;font-weight:700;color:${C.ink};">${esc(v.headline)}</p>` +
      p(`${tag(v.tag.kind, v.tag.label)} ${esc(v.detail)}`, "font-size:13px;");
    text.push(``, `Test ${id}: ${TESTS[id].name}`, `  ${variantLabel(input)}`, `  Score: ${scoreFormula(input, r.units)}`, `  ${v.headline}`, `  ${v.detail}`);

    if (comps.length) {
      let rows = "";
      for (const c of comps) {
        rows +=
          `<tr><td style="padding:6px 8px 6px 0;font-size:13px;color:${C.body};border-top:1px solid ${C.border};">${esc(c.label)}${c.note ? `<br><span style="font-size:11px;color:${C.muted};">${esc(c.note)}</span>` : ""}</td>` +
          `<td style="padding:6px 0;font-size:13px;color:${C.ink};text-align:right;border-top:1px solid ${C.border};white-space:nowrap;">${esc(c.value)} ${c.tag ? tag(c.tag.kind, c.tag.label) : ""}</td></tr>`;
        text.push(`  ${c.label}: ${c.value}${c.tag ? ` (${c.tag.label})` : ""}${c.note ? ` · ${c.note}` : ""}`);
      }
      inner += `<p style="margin:12px 0 4px 0;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${C.muted};">Each half, ranked</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>`;
    }

    const official = officialLine(input);
    inner +=
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 0 0;"><tr><td style="background:#f8fafc;border:1px solid ${C.border};border-radius:8px;padding:10px 12px;">` +
      p(`${tag("official", "Official · 2003 table")} ${esc(official)}`, "font-size:13px;margin:0 0 4px 0;") +
      p("Calibrated to elite men; CrossFit never published women's standards for it.", `font-size:11px;color:${C.muted};margin:0;`) +
      `</td></tr></table>`;
    text.push(`  Official 2003 table: ${official}`);

    if (ratio) {
      inner += p(`${tag("ratio", "Bodyweight ratio")} ${esc(ratio)}`, "font-size:13px;margin:10px 0 0 0;");
      text.push(`  Bodyweight ratio: ${ratio}`);
    }
    if (showEst) {
      const est = estimateLine(input, r.profile);
      inner +=
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 0 0;"><tr><td style="background:#fdf2f8;border:1px dashed #f472b6;border-radius:8px;padding:10px 12px;">` +
        p(`${tag("estimate", "Estimate · not official")} ${esc(est)}`, "font-size:13px;margin:0;") +
        `</td></tr></table>`;
      text.push(`  Estimate (not a CrossFit standard): ${est}`);
    }
    html.push(card(inner));
  }
  text.push("");

  // Balance (only once the profile is open, like the page)
  if (unlocked) {
    let inner = `<p style="margin:0 0 6px 0;font-size:15px;font-weight:700;color:${C.ink};">Why balance matters here</p>` + p(esc(BALANCE_EXPLAINER), "font-size:13px;");
    text.push("WHY BALANCE MATTERS HERE", BALANCE_EXPLAINER);
    for (const b of balance) {
      inner += p(`<strong style="color:${C.ink};">Test ${b.test}:</strong> ${esc(b.sentence)}`, "font-size:13px;");
      text.push(`Test ${b.test}: ${b.sentence}`);
    }
    html.push(card(inner));
    text.push("");
  }

  // Retest + back to the tool
  const retest = `CrossFit's advice is to spend three to six months practicing a weakness, then test again. Your suggested retest date is ${longDate(r.retestDate)}.`;
  html.push(
    card(
      `<p style="margin:0 0 6px 0;font-size:15px;font-weight:700;color:${C.ink};">Retest reminder</p>` +
        p(esc(retest), "font-size:13px;") +
        (r.icsAttached ? p("It's attached as a calendar file (retest-how-fit-are-you.ics): open it to add the date, with a reminder a week before.", `font-size:13px;color:${C.muted};margin:0;`) : "")
    )
  );
  text.push("RETEST REMINDER", retest, ...(r.icsAttached ? ["A calendar file (retest-how-fit-are-you.ics) is attached."] : []), "");

  html.push(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px 0;"><tr><td align="center">` +
      `<a href="${esc(r.links.tool)}" style="display:inline-block;background:${C.cyan};color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:10px;">Open How Fit Are You?</a>` +
      `</td></tr></table>` +
      p(
        `Your results are saved in the browser you used, so open the scorer there to add or update tests. ${link(r.links.methodology, "How the scoring works, and why")}.`,
        `font-size:12px;color:${C.muted};text-align:center;margin:8px 0 0 0;`
      )
  );
  text.push(`How Fit Are You?: ${r.links.tool}`, `How the scoring works: ${r.links.methodology}`, "");

  // More free tools
  if (r.moreTools.length) {
    let rows = "";
    for (const t of r.moreTools) {
      rows +=
        `<tr><td valign="top" style="padding:10px 12px 10px 0;font-size:22px;line-height:26px;width:32px;" width="32">${esc(t.emoji)}</td>` +
        `<td valign="top" style="padding:10px 0;border-bottom:1px solid ${C.border};"><a href="${esc(t.url)}" style="font-size:15px;font-weight:700;color:${C.ink};text-decoration:none;">${esc(t.name)} <span style="color:${C.link};">→</span></a>` +
        `<p style="margin:2px 0 0 0;font-size:13px;line-height:19px;color:${C.body};">${esc(t.tagline)}</p></td></tr>`;
    }
    html.push(h2("More free tools from ShredStack"));
    html.push(
      card(
        p("I build these because my training or my family needed one and the internet didn't have it. No paywalls, and every tool says where its numbers come from.", "font-size:13px;") +
          `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>` +
          `<p style="margin:14px 0 0 0;font-size:14px;font-weight:700;">${link(r.links.allTools, "See all the free tools →")}</p>`
      )
    );
    text.push("MORE FREE TOOLS FROM SHREDSTACK", ...r.moreTools.map((t) => `- ${t.name}: ${t.tagline}\n  ${t.url}`), `See all the free tools: ${r.links.allTools}`, "");
  }

  // Footer
  html.push(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 0 0;"><tr><td style="padding:16px 8px;border-top:1px solid #cbd5e1;text-align:center;">` +
      p(`Made by Sarah at ${link(r.links.home, "ShredStack")}, free tools from an active Utah family.`, `font-size:12px;color:${C.muted};text-align:center;`) +
      p(esc(PRIVACY_FOOTER), `font-size:11px;line-height:17px;color:${C.muted};text-align:center;margin:0;`) +
      `</td></tr></table>`
  );
  text.push("—", `Made by Sarah at ShredStack: ${r.links.home}`, PRIVACY_FOOTER);

  const document =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(subject)}</title></head>` +
    `<body style="margin:0;padding:0;background:${C.page};">` +
    // Preheader: the inbox preview line, hidden in the message itself.
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}</div>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};"><tr><td align="center" style="padding:24px 12px;">` +
    `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;font-family:${FONT};color:${C.body};"><tr><td>` +
    html.join("") +
    `</td></tr></table></td></tr></table></body></html>`;

  return { subject, preheader, html: document, text: text.join("\n") };
}
