import { BOARD_SOURCES } from "@/lib/tools/board-size";
import { WAKESURF_SOURCES } from "@/lib/tools/wakesurf";
import { HYROX_SOURCES } from "@/lib/hyrox/standards";
import { DIVISION_SOURCES } from "@/lib/hyrox/divisions";
import { SOURCES as FITNESS_TEST_SOURCES } from "@/lib/fitness-test/config";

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
 * - connector: an MCP connector you add to Claude or ChatGPT (signs in with the user's own
 *   account for the source app, e.g. PushPress; no ShredStack account)
 */
export type ToolAccess = "open" | "free-login" | "private-beta" | "follow-along" | "connector";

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
  connector: { badge: "Free, for Claude & ChatGPT", cta: "Set it up" },
};

/** CTA href honoring the access level (private beta goes to the contact form). */
export function toolCtaHref(tool: Tool): string {
  return tool.access === "private-beta" ? `/contact?topic=${tool.slug}` : tool.appHref;
}

export const tools: Tool[] = [
  // ── TRAIN ────────────────────────────────────────────────────────────────
  {
    slug: "pushpress-ai-connector",
    name: "Ask Claude or ChatGPT About Your PushPress Workouts",
    shortName: "PushPress AI Connector",
    pillar: "train",
    emoji: "🏋️‍♀️",
    tagline:
      "Connect Claude or ChatGPT to your PushPress account and ask about your WODs, scores, lift PRs and scaling. Coaches get class-by-class athlete reports.",
    metaTitle: "PushPress MCP Server for Claude & ChatGPT: Ask About Your Workouts",
    metaDescription:
      "A free, read-only PushPress MCP server (custom connector) for Claude and ChatGPT. Ask about your WODs, scores and lift PRs, get goal times and scaling plans. Coaches get athlete reports.",
    quickAnswer:
      "This is a free, read-only PushPress MCP server. Add its URL as a custom connector in Claude (free plan works) or ChatGPT (paid plan), sign in with your PushPress email and password, and ask questions like \"What should my goal time be for tomorrow's WOD?\" or \"What's my back squat 1RM?\" It can't book classes or log scores.",
    access: "connector",
    appHref: "/tools/pushpress-ai-connector#setup",
    lastModified: "2026-12-10",
    applicationCategory: "SportsApplication",
    whyIBuiltIt: [
      "My first PushPress tools made you export a CSV and upload it. That works, but the data goes stale the day after you export it, and a dashboard can only answer the questions I thought to build charts for. What I actually wanted was to ask, the night before class, \"What's the WOD tomorrow, and what should I aim for based on the last time we did something like it?\"",
      "So I built a connector that lets Claude or ChatGPT read my PushPress account directly. Then the coaches at my gym saw it, and it grew tools for them too: who's in my class, how did each of them do last time, and how should they scale today.",
    ],
    howTo: [
      "Copy the connector URL above.",
      "Claude: claude.ai → Customize → Connectors → + Add → Add custom connector. ChatGPT: chatgpt.com → Plugins → + → Add custom MCP server, with OAuth.",
      "Sign in with your PushPress email and password, and pick your gym if you belong to more than one.",
      "Ask a question in a new chat. In Claude, if it doesn't use the connector, tap + and switch PushPress on; in ChatGPT, pick it from the + menu.",
      "Coaches: say which classes you're coaching (\"I coach the 6am and 8am today\"), then ask about the people signed up.",
    ],
    howItWorks: [
      "It's an MCP server, the standard way Claude and ChatGPT plug into outside apps. When you ask a question, the AI picks from the connector's tools (get today's workouts, search your past workouts, read your lift history, and so on), and the connector reads the answer from PushPress as you, the same way the PushPress app does.",
      "The smart part is matching. For a goal time it finds past workouts with the same movements, format and rep scheme, reads your scaling comments so a Scaled score isn't compared with Rx as if they were the same work, and checks your lift history to work from percentages of your maxes. It tells you which past workouts it used.",
      "What it doesn't know: anything you didn't log. A Scaled score with no comment is still a guess, and for coaches, athletes who never log scores only show up if their result is readable on a whiteboard photo the gym posted.",
    ],
    faq: [
      {
        q: "Is there a PushPress MCP server for Claude?",
        a: "Yes, this one. It's a remote MCP server you add to Claude (or ChatGPT) as a custom connector: paste the URL, sign in with your PushPress account, and Claude can read your workouts, scores and lift history. Nothing to install and no API key. I built it as a gym member; it isn't made by PushPress.",
      },
      {
        q: "Is it free?",
        a: "Yes. The connector is free. Claude's free plan can use it (the free plan allows one custom connector). ChatGPT needs a paid plan to add custom connectors.",
      },
      {
        q: "Can it change anything in PushPress?",
        a: "No. It's read-only: it can't book or cancel classes, log scores or edit anything. It only sends read requests to PushPress. (The one thing it can send anywhere else is your fitness profile, to ShredStack, and only when you ask; see the next question.)",
      },
      {
        q: "Does it send my data anywhere?",
        a: "Only when you ask Claude to send your fitness profile to ShredStack's \"How Fit Are You?\" tool, and confirm. What's sent is a training profile: your lifts, benchmarks, Open results and movement history, including your score notes as you wrote them. No name, email, gym or PushPress ids. ShredStack keeps it encrypted, gives you a one-time link, and deletes it when you open the link or after 30 minutes, whichever comes first; after that it lives in your browser, and ShredStack keeps an anonymous copy of your results (never your notes or exact dates) only if you say yes to saving. Prefer not to send it? Ask Claude for the file instead and upload it yourself at shredstack.net/tools/fitness-test/import, where it's read in your browser.",
      },
      {
        q: "Does it see or store my password?",
        a: "No. The sign-in page sends your email and password straight from your browser to PushPress, the same way the PushPress app does, and PushPress sends back a login token. Your password never reaches the connector's server.",
      },
      {
        q: "What does it store?",
        a: "To answer quickly, the server keeps a copy of your workouts, scores, comments, lift history and the leaderboards you've asked about, in a separate file per member that only your sign-in can open. It's deleted 90 days after your last sign-in, or right away if you ask Claude or ChatGPT to \"Delete my PushPress data.\" Your chats themselves stay in Claude or ChatGPT; the connector doesn't keep them. A fitness profile you export for ShredStack isn't kept by the connector once it's handed over.",
      },
      {
        q: "Can other members see my data?",
        a: "No. Other people using the connector only see their own data, plus leaderboards and class rosters they can already see in the PushPress app. That's also all the coach tools use.",
      },
      {
        q: "Is this an official PushPress product?",
        a: "No. I built it on my own as a gym member. It can stop working if PushPress changes its app.",
      },
      {
        q: "I signed up for PushPress with Google or Apple. Will it work?",
        a: "Not yet. Sign-in needs a PushPress email and password.",
      },
      {
        q: "How is this different from the PushPress Analyzer?",
        a: "The analyzer reads a CSV export you upload, and shows fixed charts. The connector reads your live PushPress account, so it knows tomorrow's workout, and you can ask it anything instead of reading charts.",
      },
    ],
    howIBuiltIt: [
      "A Python MCP server on Fly.io that calls the same GraphQL API the PushPress member web app uses, signed in as the member. The client refuses anything but read queries.",
      "OAuth for Claude and ChatGPT: the sign-in page sends your password straight to PushPress, and only the resulting token, encrypted, comes back to the server.",
      "A per-member SQLite cache filled by a background sync (at most one request a second), so answers come back fast and history older than PushPress's score feed can still be found.",
      "Rule-based tagging of every workout (format, time domain, movements, rep scheme, loads) and of scaling comments, so the AI compares like with like instead of guessing.",
      "MCP Apps views for Claude: the week plan, stats dashboard and coaches' athlete report render as interactive tables and tabs right in the chat.",
    ],
    sources: [],
    related: { tools: ["pushpress-analyzer", "hyrox-readiness", "hyrox-tracker"], posts: ["pushpress-data-analysis-crossfit-hyrox"] },
    sarahsBox: null,
    sarahsBoxTodo:
      "[SARAH: Share an example chat from Claude and/or ChatGPT (a share link plus screenshots) and say which bits are OK to show publicly. Other athletes' names in coach examples would need blurring or their OK.]",
  },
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
    related: { tools: ["pushpress-ai-connector", "pushpress-insights", "hyrox-readiness"], posts: ["pushpress-data-analysis-crossfit-hyrox"] },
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

// ── NEW CALCULATORS (custom pages) ───────────────────────────────────────────

const sourcesFrom = (record: Record<string, { label: string; url: string; note?: string }>): ToolSource[] =>
  Object.values(record).map(({ label, url, note }) => ({ label, url, ...(note ? { note } : {}) }));

tools.push(
  {
    slug: "fitness-test",
    // Branding (D-170): lead with "how fit are you, skill by skill" on CrossFit's ten general physical skills;
    // the 5 test-week tests stay as one path and in the meta/FAQ for search. Never claim all ten are scored:
    // flexibility and speed are "Not measured" until Phase 5.
    name: "How Fit Are You? A Free Fitness Test Built on the 10 Physical Skills",
    shortName: "How Fit Are You?",
    pillar: "train",
    emoji: "🎯",
    tagline:
      "Find out how fit you are, skill by skill: strength, power, stamina, cardio and more, compared with athletes like you. Start from your training logs, about 15 quick questions, or CrossFit's five test-week tests.",
    metaTitle: "How Fit Are You? Free CrossFit Fitness Test & 5-Test Scorer",
    metaDescription:
      "Your fitness level, skill by skill: strength, power, stamina, cardio and more. Start from PushPress logs, 15 quick questions or CrossFit's 5 “How Fit Are You?” tests. Free.",
    quickAnswer:
      "How Fit Are You? is built on the ten general physical skills CrossFit uses to define fitness, from cardio and stamina to strength, power and coordination. Start from your PushPress logs, about 15 quick questions or CrossFit's five test-week tests. See your strongest areas, where you have the most room to grow, and how you compare with athletes your sex and age.",
    access: "open",
    appHref: "/tools/fitness-test",
    embedded: true,
    customPage: true,
    lastModified: "2026-12-11",
    applicationCategory: "SportsApplication",
    whyIBuiltIt: [
      "My gym is running CrossFit's “How Fit Are You?” tests this week. The article's scoring table is the only yardstick it gives you, it was built for elite men, and most of us don't land in any of its zones. I have a hard time believing we're all just “not fit”.",
      "The article that actually resonated with me is CrossFit's own “What Is Fitness?” from 2002: fitness is competence across ten physical skills and three energy systems, measured “in relation to other individuals”. So that's what this does: it compares you with people doing the same version of each test, and shows you the shape of your fitness instead of one number.",
    ],
    howTo: [
      "Pick a starting point. Log workouts in PushPress? Import your training history. No logs? Answer about 15 quick questions (“I don't know” is always fine) or type in your numbers. Did CrossFit's “How Fit Are You?” test week? Score the five tests further down the page.",
      "Tell it about you: your sex, and if you like your age group and bodyweight, so you're compared with the right people.",
      "Read your profile: your skill areas and three energy systems on one chart, the area with the most room to grow, and a likely range for your overall fitness.",
      "Add more whenever you like (a lift, a run, a benchmark) to sharpen it. CrossFit suggests three to six months working on an area before you test again.",
    ],
    howItWorks: [
      "The framework is CrossFit's own. “What Is Fitness?” (2002) defines fitness as competence in ten general physical skills (cardiovascular/respiratory endurance, stamina, strength, flexibility, power, speed, coordination, agility, balance and accuracy) and three energy systems. Your profile scores all ten skills plus the three energy systems: cardio, stamina, strength, power and coordination from your results, and flexibility, speed, agility, balance and accuracy as rough model estimates from where you are on movements. Gymnastics is a readiness view, not a skill.",
      "Every result is compared with a named group: athletes of your sex and age group from published datasets (CrossFit athletes, recreational runners, raw powerlifters) or, once enough people have saved results, ShredStack's own community. Scaled is never ranked against RX. Each number carries a badge that says where it came from: Reference, Community, Model estimate, Your history or You told us.",
      "The five test-week tests get extra layers: your percentile among athletes who did the exact same variation, the original 2003 points (only when you did the 2003 version, because the table was calibrated to elite men) and a bodyweight ratio.",
      "What it doesn't know yet: flexibility, speed, agility, balance and accuracy are only model estimates, always marked low confidence. Among CrossFitters, you're compared with people who train. Among everyone your age, cardio is compared with adults your age (an estimated VO2max from a 5 km or mile time, shown as a band), and optional quick tests at home (grip, push-ups, sit-and-reach) add strength, stamina and flexibility; with cardio and one more, you get an overall range among everyone. Answers you give yourself count a little less than logged results, and the area weights are ShredStack judgment, published on the methodology page.",
    ],
    faq: [
      {
        q: "What are the 10 general physical skills?",
        a: "CrossFit's “What Is Fitness?” (2002) lists them: cardiovascular/respiratory endurance, stamina, strength, flexibility, power, speed, coordination, agility, balance and accuracy. It says “You are as fit as you are competent in each of these ten skills.” This tool scores cardio, stamina, strength, power and coordination from your results. Flexibility, speed, agility, balance and accuracy get rough model estimates from where you are on movements, marked low confidence; a few quick tests at home compare grip, push-ups and sit-and-reach with everyone your age.",
      },
      {
        q: "Do I need to do CrossFit to use it?",
        a: "No. Anyone who lifts, runs or does bodyweight training can answer the questions or type in their numbers, and “I don't know” or “Never tried” is always fine. It's built with CrossFitters in mind, from beginners to competitive athletes, so the movements and benchmarks come from CrossFit, and you're compared with people who train, except cardio (from a 5 km or mile time) and the optional quick tests at home, which are compared with adults your age.",
      },
      {
        q: "What are CrossFit's 5 “How Fit Are You?” tests?",
        a: "1) A 1-rep-max bench press followed by a max set of pull-ups (bench × reps). 2) Max load for 15 touch-and-go clean and jerks. 3) Tabata squats, then 4 minutes of muscle-ups (lowest squat round × muscle-ups). 4) A 1-rep-max deadlift followed by a max set of handstand push-ups (deadlift × reps). 5) For time: 800 m run, 21 thrusters at 75 lb, 21 L pull-ups.",
      },
      {
        q: "Are there women's standards for the How Fit Are You? test?",
        a: "No. The 2003 table has one set of numbers, and its own text says a 100-point athlete \"has credible claim to being one of the fittest men on earth.\" This scorer compares women with women (and men with men) at the same age and variation instead, and offers a clearly labeled estimate with load thresholds at 70%.",
      },
      {
        q: "Why did I score zero points on the original table?",
        a: "Because it starts high: the lowest band on test 1 is 6,000 (300 lb × 20 pull-ups) and on test 2 a 115 lb clean and jerk for 15. The article itself says \"Don't despair if your score looks like what would be a D- on a sixth grade spelling test – the numbers are just that, numbers.\" Your community percentile is the more useful number.",
      },
      {
        q: "Can I score the scaled versions?",
        a: "Yes. Every listed scaling option can be logged, including the modifications the 2003 article itself lists (an assisted pull-up machine, partner-assisted muscle-ups or HSPU, pull-ups plus dips, a strict press, a \"sloppy L\"). Each variation is ranked only against athletes who did the same one, and the original points are shown only for the 2003 versions.",
      },
      {
        q: "Do deficit handstand push-ups count for the original points?",
        a: "Only a deep deficit. The 2003 article says \"The handstand push-ups must bring the ears below the hands\", done on parallettes, bars or another raised platform. A shallower deficit or head-to-floor HSPU are each ranked in their own community bucket instead.",
      },
      {
        q: "Is my data private?",
        a: "Your results are worked out in your browser. Nothing is saved until you answer a yes-or-no question (neither is picked for you); say no and nothing is sent. With a yes, ShredStack keeps sex, age group, bodyweight if you gave it, how you train if you answered the questions, and your results with the month only, under a random id: never your name, email, comments or exact dates, and nothing from anyone under 13. \"I don't know\" and \"Never tried\" aren't saved at all. The same answer covers a training profile you import, numbers you type in and answers to the questions. \"Delete my data\" removes everything at any time. Signing in with an email link is optional and syncs your test-week history across devices.",
      },
      {
        q: "No PushPress logs and no test week. Can I still get a profile?",
        a: "Yes. Answer about 15 quick questions at shredstack.net/tools/fitness-test/questions: a few lifts, a run, and where you are on some gymnastics movements. Each next question is the one that sharpens your profile most, \"I don't know\" and \"Never tried\" are always fine (they simply aren't counted), and answers you give yourself count a little less than logged results. Prefer to type everything at once? Use \"Enter your numbers\" instead.",
      },
      {
        q: "Who am I compared with for rowing, front squats and other results with no published dataset?",
        a: "With ShredStack athletes: people who said yes to saving and imported their logged training (numbers typed in don't count toward these). A percentile marked Community appears once at least 10 athletes of your sex have a result. Below 30 it's an early read, which can move a lot and doesn't count toward your profile yet. The table is rebuilt every night and holds group percentiles only, never anyone's id or individual result; your browser downloads it whole and looks you up on your device. Until enough people have saved, those results say there's no population data yet.",
      },
      {
        q: "When should I retest?",
        a: "CrossFit's reprint suggests spending three to six months practicing a weakness. The scorer suggests a retest date in that window and can add it to your calendar.",
      },
    ],
    howIBuiltIt: [
      "All the scoring (2003 table, variant buckets, percentiles, profile weights) is pure TypeScript in src/lib/fitness-test/, with every constant in one config file and unit tests that pin the table to the original PDF.",
      "Percentiles are computed on read from opted-in rows in Postgres (Neon via Drizzle) using the mid-rank method, with a minimum of 30 per bucket and a fallback from your age group to all ages.",
      "The radar charts are hand-drawn SVG with a table alternative, so the page stays light on a phone at the gym.",
      "Anonymous use is local-first: nothing leaves the browser unless you opt in, and opting out deletes what you shared.",
    ],
    sources: sourcesFrom(FITNESS_TEST_SOURCES),
    related: { tools: ["crossfit-movements", "hyrox-readiness", "pushpress-ai-connector", "pushpress-analyzer"], posts: [] },
    sarahsBox: null,
    sarahsBoxTodo:
      "[SARAH: your own test-week results (what you did RX vs scaled, which test surprised you, and what your weakest link turned out to be). Only what you're comfortable sharing.]",
  },
  {
    // Phase C (docs/how-fit-are-you/plans/movement-pages.md, D-123). Every page is built from the published
    // movement library bundle; `sources` is filled from the library by the page itself (it lists every source
    // a movement cites), so this registry doesn't import the bundle.
    slug: "crossfit-movements",
    name: "CrossFit Movement Library: RX Standards and Scaling Ladders",
    shortName: "CrossFit Movement Library",
    pillar: "train",
    emoji: "🤸",
    tagline:
      "Gymnastics and bodyweight movements, one page each: CrossFit's RX standard, the scaling ladder from the first step to beyond RX, coaching cues, and the CrossFit sources for each.",
    metaTitle: "CrossFit Movement Library: RX Standards & Scaling Ladders",
    metaDescription:
      "RX standards and scaling ladders for CrossFit gymnastics movements: pull-ups, toes-to-bar, muscle-ups, HSPU, double-unders and more, with coaching cues and cited sources. Free.",
    quickAnswer:
      "Each movement page gives CrossFit's default RX standard and a scaling ladder: the versions of the movement from the easiest to RX and beyond, with coaching cues. The order follows CrossFit's published progressions and scaling guidance, cited on every page. The difficulty numbers (RX = 100) are ShredStack judgment.",
    access: "open",
    appHref: "/tools/crossfit-movements",
    embedded: true,
    customPage: true,
    lastModified: "2026-12-11",
    applicationCategory: "SportsApplication",
    // Left empty on purpose: Sarah writes this (never invent her story). ToolPage skips an empty section.
    whyIBuiltIt: [],
    howTo: [
      "Search for a movement by name or abbreviation (“t2b”, “HSPU”), or filter by category.",
      "Open a movement to see its RX standard and its scaling ladder, easiest first.",
      "Tap a step for its coaching cue, other names for it, and what comes next.",
      "Not sure which step you're on? How Fit Are You? places you on every ladder from your PushPress history or a few quick questions, and this page then marks your step.",
    ],
    howItWorks: [
      "Every page is built from ShredStack's movement library, the same data the How Fit Are You? profile and the PushPress connector read. The order of each ladder comes from CrossFit's published progressions and scaling guidance, cited per movement. The difficulty numbers (0–140, RX = 100) are ShredStack judgment, and will be recalibrated from real training data.",
      "Prerequisites show how strong their evidence is: a guideline CrossFit has published, or a coach's rule of thumb that CrossFit quotes. Each one links to its source.",
      "What it doesn't show yet: how often each movement comes up in the CrossFit Open, and how many athletes do it RX. Both are coming once Open results are added to the library.",
    ],
    faq: [
      {
        q: "What does RX mean for a CrossFit movement?",
        a: "RX means the movement done as written, to CrossFit's default standard. A gym's own version of a workout is a close variant, not RX. Each movement page states the standard in plain language.",
      },
      {
        q: "What is a scaling ladder?",
        a: "The versions of a movement from easiest to hardest: scaled steps below RX, the RX standard, and for many movements harder steps beyond RX. Pick the step you can do for a workout's reps, and move up when it feels repeatable.",
      },
      {
        q: "Where do the steps and difficulty numbers come from?",
        a: "The steps and their order come from CrossFit's own progressions and scaling articles, cited on every page. The difficulty numbers are ShredStack judgment (RX = 100), labelled as such, and will be recalibrated from real training data.",
      },
      {
        q: "How do I know which step I'm on?",
        a: "Use How Fit Are You?: import your PushPress history or answer a few quick questions. After that, each movement page marks your step with “You are here”. That's read from your browser only and never sent.",
      },
      {
        q: "Why isn't my movement here?",
        a: "The library starts with gymnastics and bodyweight movements. Lifts and loaded movements are in the library's tables for the fitness profile, but don't have pages yet.",
      },
    ],
    howIBuiltIt: [
      "Every page is generated at build time from the published, checksum-pinned library bundle (YAML validated with Zod into versioned JSON), so a page can only show steps, cues and sources the library has.",
      "Search and the category filter run in the browser over data already on the page: no requests.",
      "The ladder is plain buttons with aria-expanded, so it works by keyboard and with a screen reader, and every cue is in the HTML even before JavaScript runs.",
      "“You are here” reuses the fitness profile's scorer on data saved in this browser. Nothing is sent, and no analytics script loads on these pages.",
    ],
    sources: [],
    related: { tools: ["fitness-test", "pushpress-ai-connector", "hyrox-readiness"], posts: [] },
    sarahsBox: null,
    sarahsBoxTodo:
      "[SARAH: why you built the movement pages, in your words (\"Why I built it\" is empty until you write it), and optionally a box with the movement you're working on and the step you're at. Only what you're comfortable sharing.]",
  },
  {
    slug: "hyrox-division-standards",
    name: "HYROX Division Standards: Weights, Distances & Rules for Every Division",
    shortName: "HYROX Division Standards",
    pillar: "train",
    emoji: "📋",
    tagline:
      "Pick any HYROX division, from Open and Pro to Doubles, Relay, Adaptive and Youngstars, and see its exact weights, distances, race rules and how the field actually races it.",
    metaTitle: "HYROX Weights by Division (26/27): Open, Pro, Doubles, Adaptive & Youngstars",
    metaDescription:
      "Every HYROX division's official weights, distances and race rules in one place, including Youngstars and all 13 Adaptive divisions, plus finish-time stats from real results. Free, no sign-in.",
    quickAnswer:
      "Every adult HYROX race is 8 × (1 km run + 1 station), and only the loads change between divisions: Women Open pushes a 102 kg sled and throws a 4 kg wall ball, Men Open and Women Pro use 152 kg and 6 kg, and Men Pro 202 kg and 9 kg. Mixed doubles race Men Open loads. Adaptive and Youngstars divisions change distances too: pick yours below.",
    access: "open",
    appHref: "/tools/hyrox-division-standards",
    customPage: true,
    lastModified: "2026-11-30",
    applicationCategory: "SportsApplication",
    whyIBuiltIt: [
      "I never found one place to quickly look up a HYROX division's details, especially Youngstars and the less popular divisions. The answers live in separate rulebook PDFs, and most weight charts online only cover Open and Pro.",
      "My HYROX app, ShredTrack, already had a division explorer and a database of official race results, so I rebuilt it as a free page: pick a division, see exactly what you'll push, carry and throw, and how other people in that division actually race.",
    ],
    howTo: [
      "Pick a race format (Singles, Doubles, Team Relay, Adaptive or Youngstars), then the level, classification or age group, then the category.",
      "Read the race in order: each run, then each station with its distance, load (kg or lb) and wall ball target.",
      "Switch to Table view for a compact cheat sheet, or tap Save race-day card to keep the standards on your phone.",
      "Scroll down for the race-day rules for your division and the field stats: median finish, the spread of times, and where the time goes.",
    ],
    howItWorks: [
      "The standards are typed in from HYROX's own rulebooks: the 26/27 Singles, Doubles, Team Relay and Adaptive rulebooks, and the 25/26 Youngstars rulebook (the newest one published). A known-answer test checks the numbers against the rulebook tables, so a typo can't slip through.",
      "The field stats come from official results on results.hyrox.com, collected by my ShredTrack app: about 92,000 results from 2024–2026 events, with obviously broken times removed. Percentiles are straight from the data; nothing is modelled.",
      "What it doesn't know: the results don't separate Women, Men and Mixed doubles (or relay) teams, so those stats pool every team and say so. Adaptive divisions have too few results to show honestly, and Youngstars split times aren't labelled reliably, so only their finish times are shown. Lap lengths for Youngstars and some Adaptive divisions depend on the venue.",
    ],
    faq: [
      {
        q: "What weights does each HYROX division use?",
        a: "Women Open: 102 kg sled push, 78 kg sled pull, 2 × 16 kg farmers carry, 10 kg sandbag, 4 kg wall ball. Men Open and Women Pro: 152 kg, 103 kg, 2 × 24 kg, 20 kg, 6 kg. Men Pro: 202 kg, 153 kg, 2 × 32 kg, 30 kg, 9 kg. Sled weights include the sled. Distances are the same for every adult division.",
      },
      {
        q: "What weights do Mixed Doubles use?",
        a: "Both partners use Men Open loads (152 kg sled push, 6 kg wall ball and so on), including the woman. Each partner throws to their own target: 2.70 m for women and 3.00 m for men. There's no Mixed Pro doubles division.",
      },
      {
        q: "Is Mixed Relay the same as Mixed Doubles?",
        a: "No. The relay rulebook only lists Women and Men loads, and a mixed relay team is two women and two men, so each member uses their own loads. A woman pushing the sled in a mixed relay pushes 102 kg, not 152 kg.",
      },
      {
        q: "What do kids do in HYROX Youngstars?",
        a: "Four age groups (8-9, 10-11, 12-13 and 14-15) race shorter distances measured in 200–275 m laps. The 8-9s do frogger jumps instead of burpee broad jumps, 8-11s do a step-back sled drag, bodyweight lunges and wall ball squats with no throw, and 12-15s do the full set of stations with lighter loads. Pick an age group above for the exact numbers.",
      },
      {
        q: "How do the HYROX Adaptive divisions work?",
        a: "There are 13 adaptive divisions: Lower Limb Major and Minor, Upper Limb Major and Minor, Short Stature, Vision Impairment, Deaf or Hard of Hearing, three Neurological divisions and three Seated divisions. Each has its own distances, loads, wall ball target and approved adaptations, and you have to be officially classified. Pick one above for every station.",
      },
      {
        q: "Do sled weights include the sled?",
        a: "Yes. HYROX sled weights include the sled itself, except a few adaptive loads listed as a plain sled (50 kg push or 25 kg pull).",
      },
      {
        q: "How long does a HYROX race take?",
        a: "In the results behind this page, the median finish was 1:35:10 for Women Open, 1:25:47 for Men Open, 1:27:33 for Women Pro and 1:20:19 for Men Pro. Pick a division to see the full spread and how each station compares.",
      },
    ],
    howIBuiltIt: [
      "Every division is a typed record in one module (src/lib/hyrox/divisions.ts), built from shared load sets so Open, Pro, Doubles and Relay can't drift apart, with a known-answer script that asserts the rulebook values.",
      "The stats are precomputed by a Python script from ShredTrack's backup of scraped HYROX results into a small generated file: aggregates only, no names. Re-running it after a new backup refreshes the page.",
      "Writing it turned up bugs in ShredTrack itself: some adaptive loads, Mixed Relay weights and a Mixed Pro doubles division that doesn't exist, plus a scraper bug that files every doubles team as Mixed. This page is the corrected version.",
      "Each division has its own statically generated URL, share image and race-day card, so you can send a partner straight to their standards.",
    ],
    sources: sourcesFrom(DIVISION_SOURCES),
    related: { tools: ["hyrox-readiness", "hyrox-tracker", "pushpress-ai-connector"], posts: [] },
    sarahsBox: null,
    sarahsBoxTodo:
      "[SARAH: Which division(s) you've raced and which one surprised you; and if your kids have done (or want to do) Youngstars, what you'd tell another parent. Only what you're comfortable sharing.]",
  },
  {
    slug: "hyrox-readiness",
    name: "CrossFit → HYROX Readiness",
    shortName: "CrossFit → HYROX Readiness",
    pillar: "train",
    emoji: "🔥",
    tagline: "Enter a few CrossFit benchmarks: get an estimated HYROX finish band, the stations likely to cost you most, your one thing to train, and a doubles split.",
    metaTitle: "CrossFit to HYROX Calculator: Your Weakest Station & Estimated Finish",
    metaDescription:
      "Coming to HYROX from CrossFit? Enter a few benchmarks to see your estimated finish range, which stations will cost you most, and the one thing to train first. Free, no signup.",
    quickAnswer:
      "Coming from CrossFit, you already know most HYROX stations; running is usually the gap. Enter a 5K or mile time and a few benchmarks to get an estimated finish band (run pace plus 15–30 s/km, station estimates and 4–7 minutes of Roxzone), the stations likely to cost you most, and the one thing to train first.",
    access: "open",
    appHref: "/tools/hyrox-readiness",
    customPage: true,
    lastModified: "2026-11-29",
    applicationCategory: "SportsApplication",
    whyIBuiltIt: [
      "I came to HYROX from CrossFit. Most HYROX calculators start from your running; I wanted one that starts from what a CrossFitter actually knows about themselves: a few benchmarks, whether they've ever pushed a heavy sled, and how they feel about burpee broad jumps.",
    ],
    howTo: [
      "Pick Open or Pro and your division, and enter a 5K or 1-mile time (the only required input).",
      "Add whatever benchmarks you have: SkiErg, row, deadlift, max unbroken wall balls, sled and burpee broad jump comfort.",
      "Read your finish band, the stations likely to cost you most, and your one thing.",
      "Racing doubles? Tick Doubles, add your partner, and send them the link: their numbers come prefilled.",
    ],
    howItWorks: [
      "It uses the same race model as my HYROX Tracker: eight 1 km runs, plus the eight stations, plus Roxzone transitions. Runs are your 5K pace plus 15–30 seconds per kilometer (FitnessVolt's rule), times 8. A mile time is converted to a 5K with Riegel's formula.",
      "Erg stations use your fresh SkiErg or row time plus 3–8% race fatigue (FitnessVolt's later-run fatigue range, applied to the ergs). Other stations use Roxlyfe's medians for ~90-minute Pro-level athletes; saying you're comfortable on sleds or burpee broad jumps widens the estimate toward the elite medians, and \"never tried\" leaves the top of the band open. Roxzone is 4–7 minutes.",
      "What it doesn't know: plenty. It's not a validated model, the reference times are from a 2022 sample of Pro-level athletes (Open loads are lighter, Men Pro heavier), and age isn't factored in because no source we found gives an age adjustment. Some sites list 75 wall balls for Women Open; the 26/27 rulebook says 100 for every division, so that's what this uses.",
    ],
    faq: [
      {
        q: "Is CrossFit good preparation for HYROX?",
        a: "Mostly, yes. CrossFit.com says \"CrossFit prepares people for Hyrox incredibly well\" because CrossFitters already know the SkiErg, rower, sleds, lunges, carries and wall balls. The gap is running: their advice is to up your running volume for four to six weeks before the event, and coach Chris Hinshaw says the biggest mistake he sees from CrossFitters is not being \"prepared to go that long\".",
      },
      {
        q: "How long does a HYROX race take for beginners?",
        a: "HYROX says the average finisher time in 2024/25 was 1.5 hours. An unofficial analysis of about 700,000 results puts median finishes at 1:27:56 for Men's Open and 1:36:20 for Women's Open. We didn't find a data-backed average for first-timers specifically.",
      },
      {
        q: "What's the hardest HYROX station for CrossFitters?",
        a: "There's no data on CrossFitters specifically. Across 460,000+ results, burpee broad jumps and wall balls create the biggest time gaps between top athletes and the middle of the pack. Coaches add the transitions: Chris Hinshaw says CrossFitters \"tend to lose way too much time\" in the Roxzone.",
      },
      {
        q: "How should we split stations in HYROX Doubles?",
        a: "You run every kilometer together, and at each station one partner works while the other rests, split however you like. Strategy guides say don't default to 50/50: the stronger partner takes more of the sleds (Find Your Edge suggests 3 of the 4 sled push lengths) and the best wall-baller takes 60–70 of the 100 reps.",
      },
      {
        q: "How accurate is this estimate?",
        a: "Treat it as a band, not a prediction. It's built from published rules of thumb and a 2022 sample of race splits, not a validated model, and it can't see your pacing, transitions or race-day nerves. A + on the band means you flagged a station you haven't tried, and no source says how long that costs.",
      },
    ],
    howIBuiltIt: [
      "The finish formula lives in one shared module that the HYROX Tracker uses too, so the two tools can't drift apart.",
      "Every constant (rulebook weights, reference splits, fatigue ranges, Roxzone) sits in a single standards file with its source, and a known-answer script checks them, including that the reference splits add up to the published totals.",
      "Inputs live in the URL, so a doubles link arrives with both partners prefilled and no database involved.",
    ],
    sources: sourcesFrom(HYROX_SOURCES),
    related: { tools: ["hyrox-tracker", "pushpress-analyzer", "daily-movers"], posts: ["pushpress-data-analysis-crossfit-hyrox"] },
    sarahsBox: null,
    sarahsBoxTodo:
      "[SARAH: your SLC 2026 division + result, your benchmarks going in, what the tool says vs what actually happened; pull from HyResult, don't estimate.]",
  },
  {
    slug: "wakesurf-setup",
    name: "Wakesurf Boat Setup Calculator",
    shortName: "Wakesurf Setup",
    pillar: "ride",
    emoji: "🏄‍♀️",
    tagline: "A safety check on your boat's drive, then starting ballast, speed, rope and board for your rider, plus a fix-it guide for a washy wave.",
    metaTitle: "Wakesurf Boat Setup Calculator: Ballast, Speed, Rope Length & Board Size",
    metaDescription:
      "Set up your boat for wakesurfing in a minute: starting ballast split, speed, rope length, and board size for your rider's weight and level, plus a fix-it guide for a washy wave.",
    quickAnswer:
      "Only wakesurf behind an inboard (V-drive or direct-drive), never a sterndrive or outboard with the prop behind the transom. Put most ballast in the back corner on the surf side, start around 10–11 mph (sources range 9–12) on a 20–25 ft wakesurf rope, and give beginners a smaller, clean wave rather than a big washy one.",
    access: "open",
    appHref: "/tools/wakesurf-setup",
    customPage: true,
    lastModified: "2026-11-29",
    applicationCategory: "SportsApplication",
    whyIBuiltIt: [
      "We have a wake boat, and every setup guide I found was a long article that ended in \"it depends\". I wanted the starting numbers in one place, with the safety stuff first, in a form the boat crew can text each other. I couldn't find a calculator that did that, so I built one.",
    ],
    howTo: [
      "Pick your boat's drive type. If it isn't safe to surf behind, the calculator stops there.",
      "Enter the rider's weight, level and age group, and pick a surf side (or tap regular or goofy).",
      "Tell it whether your boat has a surf system, plus ballast capacity and crew size if you know them.",
      "Set up, ride, and use Fix my wave one change at a time.",
      "Share the setup with your crew.",
    ],
    howItWorks: [
      "The setup comes from published guides: evo, Discover Boating, Axis, Malibu, MasterCraft, and Boating and Wakeboarding Magazine. Where they disagree, like speed (9 to 14 mph depending on who you ask), you get the range.",
      "Ballast is shown as relative amounts per corner, not percentages, because none of the sources gives a percentage split. If your boat has a surf system, your boat's surf presets come first: manufacturers disagree about which side to load on gate boats.",
      "What it doesn't know: your hull, your tanks or your lake. It's a starting point, not an official standard, and your surfer is the best gauge.",
    ],
    faq: [
      {
        q: "Can you wakesurf behind any boat?",
        a: "No. Surf only behind a boat whose propeller sits under the hull: an inboard V-drive or direct-drive. Traditional sterndrives and outboards put the prop right where a fallen surfer ends up. Discover Boating also lists jet boats and sterndrives with forward-facing props; evo doesn't, so check that your manufacturer sells it as a surf boat.",
      },
      {
        q: "How much ballast do I need to wakesurf?",
        a: "There's no single number. The guides agree on where: most of it in the back corner on the surf side, with smaller amounts forward. How much depends on your boat's capacity, which counts ballast, gear and every person aboard. Heavier riders and fuller boats generally need more, and you should only use factory ballast bags.",
      },
      {
        q: "What speed should I wakesurf at?",
        a: "Most sources land between 9 and 12 mph: Malibu says 9–12, Axis 10.8–11.2, Boating Magazine 10–12; Discover Boating says speeds range from 10 to 14. Start around 10 and adjust in small steps: less than 1 mph changes the wave.",
      },
      {
        q: "How long should a wakesurf rope be?",
        a: "Typically 20 to 25 feet, per Wakeboarding Magazine. A wakesurf rope is shorter and thicker than a wakeboard rope, with a small handle that's less likely to tangle in a fall.",
      },
      {
        q: "Why is my wakesurf wave washing out?",
        a: "Usually the ballast is too even, the surf gates or tabs aren't deployed, or the speed is off. Make the ballast lopsided toward the surf side, check the gates, hold 10–12 mph (Axis), move passengers to the surf side (evo), and drive a straight line (Boating Magazine).",
      },
      {
        q: "Can kids wakesurf?",
        a: "Yes, with the right setup. Federal rules require children under 13 to wear a life jacket while underway; Utah requires everyone 12 and under to wear one at all times aboard, and the towed rider must wear one too (inflatables don't count in Utah). Give them a smaller, clean wave and a slow pull-up. No source we found gives kid-specific speed or ballast numbers.",
      },
    ],
    howIBuiltIt: [
      "A pure TypeScript module where every rule carries the source it came from, plus a known-answer check script.",
      "The whole setup lives in the URL, so a shared link recreates it exactly with no database and no personal data.",
      "Share images (link preview and a phone-sized story image) are rendered on demand with next/og.",
    ],
    sources: sourcesFrom(WAKESURF_SOURCES),
    related: { tools: ["board-size"], posts: ["kids-skateboard-snowboard-size-guide"] },
    sarahsBox: null,
    sarahsBoxTodo:
      "[SARAH: What we run on our Axis: boat model + year, your usual surf preset/ballast setup, speed you run for adults vs the kids, where you usually ride (e.g. Utah lakes), one thing you learned the hard way.]",
  },
  {
    slug: "board-size",
    name: "Board Size Finder: Skateboard, Snowboard & Wakesurf",
    shortName: "Board Size Finder",
    pillar: "ride",
    emoji: "🛹",
    tagline: "Shoe size, height and weight in; skateboard deck width, snowboard length and wakesurf board size out, with every chart's answer side by side.",
    metaTitle: "Skateboard, Snowboard & Wakesurf Board Size Calculator for Kids and Adults",
    metaDescription:
      "What size board does my kid need? Enter shoe size, height and weight to get a skateboard deck width, snowboard length and wakesurf board size, with growing room and the charts behind it.",
    quickAnswer:
      "Skateboard deck width follows shoe size: most kids 8 and under ride decks around 7 inches, while teens and adults move to 7.5–8 inches and up. Kids' snowboards should stand between the chest and chin, but weight matters most, and don't size up much for growth. Wakesurf boards follow rider weight and how big your wave is.",
    access: "open",
    appHref: "/tools/board-size",
    customPage: true,
    lastModified: "2026-11-29",
    applicationCategory: "SportsApplication",
    whyIBuiltIt: [
      "When I went looking for board sizes for my own kids, every retailer chart disagreed with the next one by half a shoe size or a quarter inch. So I put the charts side by side and built a calculator that shows the honest range instead of pretending there's one right answer.",
    ],
    howTo: [
      "Pick a tab: Skateboard, Snowboard or Wakesurf.",
      "Enter what you know: age, shoe size and height for a skateboard; height, weight, ability and boot size for a snowboard; weight for a wakesurf board.",
      "Only know their age? Tick \"Buying as a gift\" for a safe range.",
      "Check where the charts agree, and share the result with whoever is buying.",
    ],
    howItWorks: [
      "For skateboards it checks four published charts (evo, Element, Warehouse Skateboards and Blue Tomato), shows each one's answer, and highlights the width where the most charts agree. Shoe size comes first because evo recommends sizing by it; youth sizes count as the same number in men's, and women's are men's minus 1.5 (Nike's chart).",
      "For snowboards it combines evo's and Jones's charts, then applies Jones's centimeter adjustments for park, powder and beginners, plus a wide-board check from your boot size. For wakesurf boards it uses evo's chart by weight and style.",
      "What it doesn't know: the specific board. Brands size their own models differently, so treat the range as a shortlist and check the brand's own chart.",
    ],
    faq: [
      {
        q: "What size skateboard for a 7-year-old?",
        a: "About 7 inches wide is where the charts overlap: evo says 7\" or less for 8 and under, Warehouse Skateboards says a 7.0\" mini deck for ages 6–8, and Blue Tomato says 7–7.5\" for under-10s. Element runs wider (7.375–8\" for ages 6–12). Their shoe size narrows it down.",
      },
      {
        q: "Does skateboard size go by shoe size or height?",
        a: "Shoe size first: evo recommends choosing the deck by shoe size as a baseline, and the charts also list age and height as a fallback. Between widths, wider is more stable for cruising and ramps, and narrower is more nimble for flip tricks.",
      },
      {
        q: "How do I size a kids' snowboard?",
        a: "Stood on its tail, a kids' board should come up between the chest and chin (evo) or the chin and nose (Burton). Weight matters more than height (Burton, Jones), so use the weight chart and lean shorter for beginners and cautious riders.",
      },
      {
        q: "Should I buy a bigger board so they can grow into it?",
        a: "Not much bigger. Jones says don't size up too much, because a board that's too big makes first turns harder, and slightly small is still better than too big. Burton doesn't recommend oversizing for new and novice riders. None of the charts gives a safe number of extra centimeters.",
      },
      {
        q: "What size wakesurf board do I need for my weight?",
        a: "On evo's chart, a surf-style board is up to 4' for riders up to 110 lb, 4'–4'8\" for 100–170 lb, 4'8\"–5' for 150–200 lb, and 5'+ above 190 lb. Bigger boards are easier to learn on and suit smaller waves.",
      },
      {
        q: "When can kids start snowboarding?",
        a: "Resort minimums vary, so check the current ages. Snowbird's Chickadee lessons take ages 3–4 for skiing and snowboarding (fully potty trained), Brighton's group lessons are ages 4+, and Burton says most mountains have a minimum age of four.",
      },
    ],
    howIBuiltIt: [
      "Each chart is transcribed row by row into a typed table, including the overlaps and typos as printed, and a check script asserts known answers from each chart.",
      "The \"where charts agree\" number counts how many charts cover each eighth of an inch.",
      "The skateboard tab is also embedded on the homepage as a three-input sizer.",
    ],
    sources: [
      ...sourcesFrom(BOARD_SOURCES),
      { label: WAKESURF_SOURCES.evoBoard.label, url: WAKESURF_SOURCES.evoBoard.url, note: WAKESURF_SOURCES.evoBoard.note },
      {
        label: "Snowbird: Youth lessons (2026/27)",
        url: "https://www.snowbird.com/guiding-lessons/programs/youth-lessons/",
        note: "Chickadee lessons for ages 3–4 (skiing and snowboarding), fully potty trained.",
      },
      {
        label: "Brighton Resort: Group lessons (2026/27)",
        url: "https://www.brightonresort.com/lessons/group-lessons-old",
        note: "Group lessons, including first-time snowboarders, ages 4+.",
      },
    ],
    related: { tools: ["wakesurf-setup"], posts: ["kids-skateboard-snowboard-size-guide"] },
    sarahsBox: null,
    sarahsBoxTodo:
      "[SARAH: Our crew: what your kids ride, what size, and what you'd tell another parent; only what you're comfortable sharing, no names needed.]",
  }
);

/** Display order (homepage, /tools, llms.txt, sitemap): the new calculators lead their pillar. */
const TOOL_ORDER = [
  "fitness-test", "hyrox-readiness", "hyrox-division-standards", "pushpress-analyzer", "hyrox-tracker", "pushpress-insights", "daily-movers", "mobility-tracker",
  "wakesurf-setup", "board-size",
];
tools.sort((a, b) => TOOL_ORDER.indexOf(a.slug) - TOOL_ORDER.indexOf(b.slug));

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
