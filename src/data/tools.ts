/**
 * Free tools registry: the single source for /tools, the /tools/<slug> landing pages, the
 * homepage, the sitemap, llms.txt and tool-page JSON-LD.
 *
 * Honesty rules (spec "Never invent Sarah's facts"):
 * - `access` must match what the code actually enforces.
 * - Personal boxes (`sarahsBox`) stay `null` until Sarah fills them. A null box is hidden in
 *   production and shown as a visible [SARAH: ...] reminder in development.
 * - Every rule or number a tool uses must appear in `sources`.
 */

export type ToolPillar = "train" | "ride" | "family";

/**
 * - open: no sign-in at all
 * - free-login: anyone can sign in with an email magic link
 * - private-beta: magic link + an invite allowlist (each run has a real AI cost)
 * - follow-along: one shared program; visitors read along, they don't get their own data
 */
export type ToolAccess = "open" | "free-login" | "private-beta" | "follow-along";

export interface ToolFaq {
  q: string;
  a: string;
}

export interface ToolSource {
  label: string;
  url: string;
  /** What the page uses this source for. */
  note?: string;
}

export interface PersonalBox {
  heading: string;
  /** Paragraphs or bullet lines in Sarah's words. */
  lines: string[];
}

export interface Tool {
  slug: string;
  name: string;
  /** Short label for cards. */
  shortName: string;
  pillar: ToolPillar;
  emoji: string;
  /** One line for cards, llms.txt and the sitemap-adjacent summaries. */
  tagline: string;
  metaTitle: string;
  metaDescription: string;
  /** 40–60 words, answer-first: what AI assistants can lift. */
  quickAnswer: string;
  access: ToolAccess;
  /** Where the interactive app lives. */
  appHref: string;
  /** True when the app is embedded on the landing page itself (no separate CTA page). */
  embedded?: boolean;
  /** True for tools with their own route folder (the new calculators); false = the shared
   * /tools/[slug] landing-page template. */
  customPage?: boolean;
  /** YYYY-MM-DD; drives the sitemap and the visible "Last updated". */
  lastModified: string;
  /** schema.org SoftwareApplication applicationCategory. */
  applicationCategory: string;
  /** "Why I built it": 2–3 first-person sentences. */
  whyIBuiltIt: string[];
  howTo: string[];
  /** "How it works": the method in plain language, including what it doesn't know. */
  howItWorks: string[];
  faq: ToolFaq[];
  /** For the engineers: stack + the interesting problem, 3–5 lines. */
  howIBuiltIt: string[];
  sources: ToolSource[];
  related: { tools: string[]; posts: string[] };
  /** "Sarah's numbers" / "What we run" box. null = not filled yet (hidden in production). */
  sarahsBox: PersonalBox | null;
  /** What to ask Sarah for while `sarahsBox` is null (shown in development only). */
  sarahsBoxTodo?: string;
  /** Extra page-specific callouts rendered above the FAQ. */
  notes?: { heading: string; body: string; href?: string; linkLabel?: string }[];
}

export const TOOL_PILLARS: Record<ToolPillar, { label: string; blurb: string; emoji: string }> = {
  train: { label: "Train", blurb: "CrossFit and HYROX: analyze your history and plan your next race.", emoji: "🏋️" },
  ride: { label: "Ride", blurb: "Skate, snow and wake: board sizes and boat setup, with the charts behind them.", emoji: "🏄‍♀️" },
  family: { label: "Family", blurb: "Things I built for my kids and our school community.", emoji: "👧" },
};

export const ACCESS_LABELS: Record<ToolAccess, { badge: string; cta: string }> = {
  open: { badge: "Free, no sign-in", cta: "Open the analyzer" },
  "free-login": { badge: "Free, email sign-in", cta: "Start free, sign in with email" },
  "private-beta": { badge: "Private beta", cta: "Private beta, ask for access" },
  "follow-along": { badge: "Follow along", cta: "See Sarah's program" },
};

/** CTA href honoring the access level (private beta goes to the contact form). */
export function toolCtaHref(tool: Tool): string {
  return tool.access === "private-beta" ? `/contact?topic=${tool.slug}` : tool.appHref;
}

export const tools: Tool[] = [
  // ── TRAIN ────────────────────────────────────────────────────────────────
  {
    slug: "pushpress-analyzer",
    name: "PushPress Workout Analyzer (CFD Progress Dashboard)",
    shortName: "PushPress Analyzer",
    pillar: "train",
    emoji: "📈",
    tagline: "Upload your PushPress score export and see your Rx rate, most-scaled movements and lift progression. Runs in your browser.",
    metaTitle: "Free PushPress Workout Analyzer: PRs, Rx Rate & Weak Movements",
    metaDescription:
      "Upload your PushPress score export and see your Rx rate by month, the movements you scale most, and your lift progression. Free, no sign-in, and your CSV never leaves your browser.",
    quickAnswer:
      "Drop your PushPress score export (CSV) into the analyzer and it charts your Rx vs. scaled rate by month, ranks the movements you scale most often, plots your lift history, and suggests which movement to take Rx next. It's free, needs no account, and the file is read in your browser.",
    access: "open",
    appHref: "/playground/cfd-dashboard",
    embedded: true,
    lastModified: "2026-11-29",
    applicationCategory: "SportsApplication",
    whyIBuiltIt: [
      "I log my CrossFit workouts in PushPress, and for a long time that history was just a scroll of scores I never looked back at. As a data engineer, making training decisions on vibes when I had the data sitting right there started to bug me, so I built the dashboard I wanted.",
    ],
    howTo: [
      "Get your score export from PushPress as a CSV file. If you can't find an export option, ask a coach: what members can see depends on how your gym has PushPress set up.",
      "Drop the CSV onto the analyzer below. Nothing needs editing first.",
      "Start on Overview for your Rx trend, then check Movement Analysis and Lift Progression.",
      "Open Next Rx Move for the movements most worth working on.",
      "Optional: click Save Dashboard to get a shareable link to the processed results.",
    ],
    howItWorks: [
      "The analyzer reads five columns from the export: Workout Title, Workout Description, Score, Division and Date Time. It keeps Rx and Scaled results, drops exact duplicates, and counts Rx vs. Scaled per month.",
      "Movements are detected by matching names in each workout description, and only movements that show up three or more times are ranked. The Next Rx Move tab scores each movement by how often it appears times how often you scale it, with a bump if you've done it Rx before.",
      "What it doesn't know: why you scaled. A Scaled score might be a lighter bar, a swapped movement, or a sore shoulder, and the CSV doesn't say which.",
    ],
    faq: [
      {
        q: "Is the PushPress analyzer really free?",
        a: "Yes. It's a personal project I built from my own training data. There's no account, no paywall and no ads.",
      },
      {
        q: "Does uploading my export share my data?",
        a: "No. Your CSV is parsed in your browser and never uploaded, unless you choose Save Dashboard, which stores the processed results on ShredStack under a shareable link. Anyone with that link can open it, and saved dashboards are kept out of search engines.",
      },
      {
        q: "What file do I need?",
        a: "The score export CSV from your own PushPress account, with the columns Workout Title, Workout Description, Score, Division and Date Time.",
      },
      {
        q: "Why does a movement I do all the time not show up?",
        a: "It's matched by name in the workout description. If your gym writes it in an unusual way, or it appears fewer than three times, it won't be ranked.",
      },
      {
        q: "How is this different from Smart CFD Insights?",
        a: "The analyzer is rule-based and runs entirely in your browser. Smart CFD Insights uploads your history to the server and uses AI to read scores and scaling notes, which is why it's invite-only for now.",
      },
    ],
    howIBuiltIt: [
      "A single static HTML page with vanilla JavaScript and hand-built HTML/CSS bar charts (no chart library), embedded here in an iframe.",
      "The interesting part is the CSV itself: free-text workout descriptions and scores like \"5 rounds + 12\" or \"3x5 @ 135\". Movement detection is a list of name patterns, and lift detection pulls reps and load out of the score text.",
      "Save Dashboard posts only the processed summary (not the raw CSV) to a Next.js API route backed by Postgres.",
    ],
    sources: [],
    related: { tools: ["pushpress-insights", "hyrox-readiness", "hyrox-tracker"], posts: ["pushpress-data-analysis-crossfit-hyrox"] },
    sarahsBox: null,
    sarahsBoxTodo:
      "[SARAH: OK to show a demo of your own saved dashboard? If yes, save one and give me the slug; if no, this box stays hidden.]",
  },
  {
    slug: "pushpress-insights",
    name: "Smart CFD Insights",
    shortName: "Smart CFD Insights",
    pillar: "train",
    emoji: "🧠",
    tagline: "AI reads your PushPress history: corrected lift PRs, what you actually scale, and training patterns. Private beta.",
    metaTitle: "AI Analysis of Your PushPress History: Smart CFD Insights",
    metaDescription:
      "Smart CFD Insights uses AI to read your PushPress scores and scaling notes: corrected lift PRs, the movements that limit you, and training patterns. Private beta; here's how it works.",
    quickAnswer:
      "Smart CFD Insights uploads your PushPress history and uses AI to interpret each score and scaling note, then shows corrected lift PRs, your limiting movements and training patterns. It's in private beta because every analysis has a real per-run AI cost, so access is by invite for now.",
    access: "private-beta",
    appHref: "/playground/smart-cfd",
    lastModified: "2026-11-29",
    applicationCategory: "SportsApplication",
    whyIBuiltIt: [
      "The rule-based analyzer hit a wall on my own data: scores like \"95# then 75#\" or a note saying I subbed ring rows mean something a regex can't read. So I built a second version where a language model does the reading and the database does the math.",
    ],
    howTo: [
      "Ask for access through the contact form (the button below).",
      "Once invited, sign in with the email link.",
      "Upload your PushPress score export CSV.",
      "Wait for the analysis to finish, then explore Overview, Strength, Movements and Insights.",
    ],
    howItWorks: [
      "Unlike the free analyzer, Smart CFD uploads your CSV to ShredStack's server, where it's stored and analyzed. Scores that follow a clear pattern are parsed by code; ambiguous scores and scaling notes go to an AI model, which estimates what you actually lifted or did.",
      "Movement results are combined into a limiting-factor score that weighs recent Rx rate, how often the movement shows up, and whether it appears alongside other hard movements.",
      "What it doesn't know: anything you didn't write down. A Scaled score with no note is still a guess.",
    ],
    faq: [
      {
        q: "Why is it private beta and not free for everyone?",
        a: "Each analysis calls an AI model, which has a real per-run cost. Until I know what that costs at scale, access is by invite.",
      },
      {
        q: "Does Smart CFD Insights store my data?",
        a: "Yes. Unlike the free analyzer, it uploads your CSV to ShredStack's server, where your workouts and scores are stored so the analysis can run and be revisited.",
      },
      {
        q: "Can I share my results?",
        a: "Yes. You can turn on a share link for your dashboard. Shared dashboards are kept out of search engines.",
      },
      {
        q: "Is there a free version?",
        a: "Yes: the PushPress Analyzer is rule-based, runs in your browser and needs no account.",
      },
    ],
    howIBuiltIt: [
      "Next.js API routes, Postgres via Drizzle, and the Anthropic API.",
      "A tiered score pipeline: a deterministic parser first, then a small fast model for ambiguous scores, and a larger model only for the hardest cases, which keeps per-run cost down.",
      "Magic-link email sign-in with an invite allowlist.",
    ],
    sources: [],
    related: { tools: ["pushpress-analyzer", "hyrox-readiness"], posts: ["pushpress-data-analysis-crossfit-hyrox"] },
    sarahsBox: null,
    sarahsBoxTodo: "[SARAH: OK to show your own insights publicly? If yes, which ones? Default: no demo.]",
  },
  {
    slug: "hyrox-tracker",
    name: "HYROX Training Tracker",
    shortName: "HYROX Tracker",
    pillar: "train",
    emoji: "🏁",
    tagline: "A 24-week HYROX plan with run and station logging, benchmarks and an estimated finish time. Free with email sign-in.",
    metaTitle: "HYROX Training Tracker: 24-Week Plan, Runs, Stations & Finish Estimate",
    metaDescription:
      "Follow a 24-week HYROX plan, log runs and station work, record benchmark times for all eight stations, and see your estimated finish. Free with email sign-in.",
    quickAnswer:
      "The HYROX Training Tracker is a 24-week plan in six phases, from Foundation to Peak & Taper, with five sessions a week alongside CrossFit. You log runs and station work, record benchmark times for each station, and once all nine segments are benchmarked it estimates your finish. It's free with email sign-in.",
    access: "free-login",
    appHref: "/playground/hyrox-tracker",
    lastModified: "2026-11-29",
    applicationCategory: "SportsApplication",
    whyIBuiltIt: [
      "I wrote this plan for my own advanced goal: a sub-60 HYROX. I wanted one place to see the week's sessions, log what I actually did, and watch the estimated finish move as my station times improved.",
    ],
    howTo: [
      "Sign in with your email (free; you'll get a one-time link).",
      "Open the Plan tab to see this week's sessions.",
      "Log each session, with run pace and RPE if you have them.",
      "Record a full-distance benchmark for each station and your average 1 km run.",
      "Check the Dashboard for your estimated finish and where you're losing time.",
    ],
    howItWorks: [
      "The estimate is simple on purpose: your average 1 km run time × 8, plus your latest full-distance time for each of the eight stations, plus about 5 minutes for the transitions (Roxzone). Until all nine segments have a benchmark, it shows a placeholder instead of guessing.",
      "The plan itself is the one I wrote for a sub-60 attempt: five sessions a week (Monday, Tuesday, Wednesday, Thursday and Saturday) alongside CrossFit, with paces to match. Treat it as the advanced track.",
    ],
    faq: [
      {
        q: "Is this plan for beginners?",
        a: "No. This plan is my sub-60 plan, which is an advanced goal. For a first HYROX, start with the CrossFit to HYROX Readiness tool to see where you stand, and look at ShredTrack's free plan, which has a beginner tier.",
      },
      {
        q: "How is the finish time estimated?",
        a: "Average 1 km run × 8, plus your eight station benchmarks, plus about 5 minutes of transitions. It needs all nine numbers before it shows an estimate.",
      },
      {
        q: "Do I need to pay or have a code?",
        a: "No. Anyone can sign in with an email link. The tracker stores your logged sessions and benchmarks so you can come back to them.",
      },
      {
        q: "What's ShredTrack?",
        a: "ShredTrack is my bigger training platform, with more HYROX planning and CrossFit tracking. This tracker is the original, simpler version.",
      },
    ],
    howIBuiltIt: [
      "Next.js App Router, Postgres via Drizzle, magic-link email auth.",
      "The 24-week plan is seeded per user from a typed template, so every athlete gets their own copy to log against.",
      "The finish estimate is a pure function shared by the tracker and the Readiness tool.",
    ],
    sources: [],
    related: { tools: ["hyrox-readiness", "daily-movers", "pushpress-analyzer"], posts: ["pushpress-data-analysis-crossfit-hyrox"] },
    notes: [
      {
        heading: "Not sure where you stand?",
        body: "Start with the CrossFit to HYROX Readiness tool: a few benchmarks, no sign-in, and you'll see which stations will cost you most.",
        href: "/tools/hyrox-readiness",
        linkLabel: "Check your HYROX readiness",
      },
      {
        heading: "First HYROX? Look at ShredTrack",
        body: "ShredTrack is my deeper training platform. Its free HYROX plan lets you pick a pace tier, including Beginner.",
        href: "https://shredtrack.shredstack.net",
        linkLabel: "Open ShredTrack",
      },
    ],
    sarahsBox: null,
    sarahsBoxTodo: "[SARAH: your HYROX story so far: races done, division, result link (HyResult), and how the tracker's estimate compared with your real finish.]",
  },
  {
    slug: "daily-movers",
    name: "Daily Movers",
    shortName: "Daily Movers",
    pillar: "train",
    emoji: "🪑",
    tagline: "5 to 10 minute office mobility and strength blocks on a 4-week rotating program. Private beta.",
    metaTitle: "Daily Movers: 5 to 10 Minute Office Mobility & Strength",
    metaDescription:
      "Daily Movers is a 4-week rotating program of short office-friendly training, core and stretch blocks that support HYROX stations. Private beta; here's how it works.",
    quickAnswer:
      "Daily Movers is a 4-week rotating program of short blocks you can do at the office: a training block, a core block and a stretch block, Monday to Thursday. Each day targets a HYROX station theme, and the weeks run Foundation, Volume, Intensity, Deload. It's a private beta with email sign-in.",
    access: "private-beta",
    appHref: "/playground/daily-movers",
    lastModified: "2026-11-29",
    applicationCategory: "HealthApplication",
    whyIBuiltIt: [
      "My workday is a desk day. I wanted tiny blocks I could actually fit between meetings that still pointed at my HYROX stations, and a log so I'd notice when a week slipped.",
    ],
    howTo: [
      "Ask for access through the contact form (the button below).",
      "Sign in with the email link.",
      "Open today's blocks and do whichever fits: training, core or stretch.",
      "Tap to log each block you finish.",
    ],
    howItWorks: [
      "Each weekday has a theme tied to HYROX stations: Monday push/pull endurance (SkiErg and sled prep), Tuesday lunge and squat endurance (sandbag lunges and wall balls), Wednesday carries and grip, Thursday power and plyometrics (burpee broad jumps).",
      "The 4-week cycle repeats: Foundation, Volume, Intensity, Deload. It's a supplement to real training, not a replacement.",
    ],
    faq: [
      {
        q: "Why is Daily Movers private beta?",
        a: "It shares sign-in with Smart CFD Insights, which is invite-only. Ask through the contact form if you want in.",
      },
      {
        q: "Do I need equipment?",
        a: "The blocks are designed for an office, so most need little or nothing. Check each day's list before you start.",
      },
      {
        q: "Will 10 minutes a day really help my HYROX?",
        a: "It's a supplement. Short, consistent station-specific work adds up, but it doesn't replace runs and full sessions.",
      },
    ],
    howIBuiltIt: [
      "The program is a typed constant (4 weeks × 4 days × 3 slots), so changing it is a code change, not a database edit.",
      "Sessions are logged per user per day per slot with soft deletes, so an accidental tap is easy to undo.",
    ],
    sources: [],
    related: { tools: ["mobility-tracker", "hyrox-tracker"], posts: [] },
    sarahsBox: null,
  },
  {
    slug: "mobility-tracker",
    name: "Mobility Tracker",
    shortName: "Mobility Tracker",
    pillar: "train",
    emoji: "🧘‍♀️",
    tagline: "My 3-day mobility program with video demos and per-exercise check-off. Follow along.",
    metaTitle: "Mobility Tracker: 3-Day Program With Video Demos",
    metaDescription:
      "Follow along with Sarah's 3-day mobility program: exercises, stretches and recovery work with video demos, rotating Day 1 → 2 → 3.",
    quickAnswer:
      "The Mobility Tracker is my own 3-day mobility program from Athlecare, with exercises, stretches and recovery work, each with video demos. It rotates Day 1, Day 2, Day 3 and shows which day is next. It's my program, shared so you can follow along, not a personal log for visitors.",
    access: "follow-along",
    appHref: "/playground/mobility",
    lastModified: "2026-11-29",
    applicationCategory: "HealthApplication",
    whyIBuiltIt: [
      "I was given a 3-day mobility program and kept losing track of which day I was on and how each exercise was supposed to look. So I put it in an app with the demo videos next to each exercise.",
    ],
    howTo: [
      "Open the program to see today's day (it rotates 1 → 2 → 3).",
      "Watch the demo video for any exercise you're unsure of.",
      "Use the exercises and stretches as a guide for your own routine.",
    ],
    howItWorks: [
      "Exercises rotate across three days; stretches and recovery items appear every day. The history view shows which days were completed.",
      "This is one shared program and log, mine, so please follow along rather than logging your own sessions in it.",
    ],
    faq: [
      {
        q: "Can I track my own mobility sessions here?",
        a: "Not yet. It's one shared program and log (mine). Use it as a guide to follow along.",
      },
      {
        q: "Who made the program?",
        a: "It's the 3-day program I follow from Athlecare. The videos show how each exercise is done.",
      },
      {
        q: "Is this medical advice?",
        a: "No. It's the program I follow. If something hurts, ask a physical therapist or your own provider.",
      },
    ],
    howIBuiltIt: [
      "Exercises, day assignments and videos are three tables joined into one client shape.",
      "Demo videos upload straight from the browser to Vercel Blob, so large files never pass through a serverless function.",
    ],
    sources: [],
    related: { tools: ["daily-movers", "hyrox-tracker"], posts: [] },
    sarahsBox: null,
  },
];

/** Family links shown on /tools (these live on their own sites or pages). */
export const familyLinks = [
  {
    name: "StoryBloom",
    emoji: "📚",
    description: "Personalized stories where your child is the hero. Built for my own reluctant reader.",
    href: "https://story-bloom.shredstack.net",
    external: true,
  },
  {
    name: "DragonHub",
    emoji: "🐉",
    description: "The operating system for your PTA: event planning, meeting minutes, volunteer hours and a community calendar.",
    href: "https://dragon-hub.shredstack.net",
    external: true,
  },
  {
    name: "PTA Field Day map",
    emoji: "🏅",
    description: "Interactive station map with schedules and activities for our elementary school's Field Day.",
    href: "/pta/field-day",
    external: false,
  },
] as const;

/** Tools rendered by the shared /tools/[slug] landing-page template. */
export function getLandingTools(): Tool[] {
  return tools.filter((t) => !t.customPage);
}

export function getTool(slug: string): Tool | undefined {
  return tools.find((t) => t.slug === slug);
}

export function getToolsByPillar(pillar: ToolPillar): Tool[] {
  return tools.filter((t) => t.pillar === pillar);
}

export function toolPath(tool: Pick<Tool, "slug">): string {
  return `/tools/${tool.slug}`;
}

/** The personal box is shown when filled; in development an unfilled box shows its [SARAH] reminder. */
export function showPersonalBox(tool: Tool): "filled" | "todo" | "hidden" {
  if (tool.sarahsBox) return "filled";
  if (process.env.NODE_ENV !== "production" && tool.sarahsBoxTodo) return "todo";
  return "hidden";
}
