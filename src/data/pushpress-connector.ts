/**
 * The PushPress connector for Claude and ChatGPT (an MCP server, hosted separately in the
 * pushpress-mcp repo). Setup steps and the tool list here must match that repo's
 * docs/member-setup.md and README "Tools" table. Update both together.
 */

export const PUSHPRESS_MCP_URL = "https://shredstack-pushpress-mcp.fly.dev/mcp";

export interface SetupApp {
  id: "claude" | "chatgpt";
  name: string;
  plan: string;
  steps: string[];
  tip: string;
}

export const SETUP_APPS: SetupApp[] = [
  {
    id: "claude",
    name: "Claude",
    plan: "Works on the free plan",
    steps: [
      "On a computer or your phone's browser, go to claude.ai and open Customize → Connectors.",
      "Tap + Add, then Add custom connector.",
      "Name: PushPress. URL: the connector URL above. Tap Add.",
      "Tap Connect and sign in with your PushPress email and password. If you belong to more than one gym, pick yours.",
      "That's it: the Claude phone app picks up the connector too. Start a chat and ask away.",
    ],
    tip: "Claude not using it? Tap + in a chat and make sure PushPress is switched on. The free plan allows one custom connector, and this can be it.",
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    plan: "Needs a paid plan (Plus or higher)",
    steps: [
      "On chatgpt.com on a computer (the mobile app makes adding connectors harder), open Plugins, tap +, then Add custom MCP server.",
      "Name: PushPress MCP. Connection URL: the connector URL above. Authentication: OAuth.",
      "Sign in with your PushPress email and password, and pick your gym if asked.",
      "In a new chat, pick PushPress MCP from the + menu and ask away. Once it's set up, the ChatGPT phone app on the same account has it too.",
    ],
    tip: "Do the first setup on a computer. After that it works from your phone.",
  },
];

export interface ConnectorTool {
  name: string;
  /** What it does, in member language. */
  does: string;
}

export interface ToolGroup {
  heading: string;
  blurb: string;
  tools: ConnectorTool[];
  prompts: string[];
}

export const MEMBER_TOOL_GROUPS: ToolGroup[] = [
  {
    heading: "What's programmed",
    blurb: "Past and upcoming workouts, split into warm-up, strength, the class WOD and the optional extras.",
    tools: [
      { name: "get_workouts", does: "Any day's programming, with the gym's athlete notes (often the scaling options)." },
      { name: "get_movement_summary", does: "How often the gym programs a movement, the usual Rx loads, box heights and distances." },
    ],
    prompts: ["What's the WOD tomorrow?", "How often do we do double-unders, and what's the usual Rx dumbbell weight for snatches?"],
  },
  {
    heading: "Your scores, PRs and benchmarks",
    blurb: "Everything you've logged, read the way the app shows it, including your scaling comments.",
    tools: [
      { name: "get_my_scores", does: "Your logged scores, set by set, with Rx/Scaled and your comments." },
      { name: "get_lift_history", does: "One lift's full history and your best set at every rep count (missed lifts never count)." },
      { name: "get_benchmarks", does: "Your results on Girls, Heroes and weightlifting benchmarks." },
      { name: "get_leaderboard", does: "A workout's leaderboard, ranked within each division." },
    ],
    prompts: ["What's my back squat 1RM?", "What was my Fran time last year compared to now?", "Show me every benchmark I've done this year."],
  },
  {
    heading: "Goals, scaling and trends",
    blurb: "The part a spreadsheet can't do: compare today's workout with the ones you've already done.",
    tools: [
      { name: "search_my_workouts", does: "Finds past workouts like a given one, by movements, format and rep scheme, with your scores." },
      { name: "get_scaling_history", does: "How you've scaled a movement over time, and when you last did it Rx." },
      { name: "get_stats", does: "Your Rx rate and leaderboard percentile by format, time domain, movement or month." },
      { name: "show_stats_dashboard", does: "The same stats as an interactive dashboard (in apps that show them, like Claude)." },
      { name: "show_week_plan", does: "A week of workouts with goals, scaling and tips, one tab per day." },
    ],
    prompts: [
      "What should my goal time be for tomorrow's WOD, based on similar workouts I've done?",
      "Give me a full breakdown of this week's training: if, when and how I should scale, estimated scores, and how hard to push.",
      "When did I last do pull-ups Rx?",
    ],
  },
  {
    heading: "Housekeeping",
    blurb: "Your data, under your control.",
    tools: [
      { name: "sync_status / show_sync_progress", does: "How far the first-time history load has got." },
      { name: "delete_my_data", does: "Deletes everything the connector stored about you. Nothing in PushPress changes." },
    ],
    prompts: ["How far along is my history sync?", "Delete my PushPress data."],
  },
];

export const COACH_TOOL_GROUP: ToolGroup = {
  heading: "For coaches",
  blurb:
    "Tell it which classes you coach, and it reads each class's roster, the workout and everyone's past results on workouts like it. It only uses what any member can already see in the PushPress app: rosters and leaderboards.",
  tools: [
    { name: "get_class_report / show_class_report", does: "An athlete report per class: who's signed up, their last result on similar workouts, a call (Rx, scale, modify) and an estimated score. Shown as a table you can scan before class, with a Refresh roster button." },
    { name: "get_scaling_brief", does: "A phone-sized brief for one class: heads-ups, who needs attention, and suggested barbell loads as weight and % of 1RM." },
    { name: "get_athlete_1rms", does: "1-rep maxes for up to 30 athletes, from logged singles or estimated from recent rep maxes, flagged when they're old." },
    { name: "find_similar_workouts", does: "Past gym workouts most like today's, and how each one differs." },
    { name: "get_athlete_history_for_workout / get_athlete_detail", does: "One athlete's results on similar workouts, their comments and suggested loads." },
    { name: "get_whiteboard_photos", does: "The whiteboard photos the gym posted to the PushPress feed, so it can read results for athletes who didn't log." },
    { name: "get_class_roster / get_workout_for_class", does: "Who's signed up for a class (today on), and the class's workout broken into movements and loads." },
  ],
  prompts: [
    "I'm coaching the 6am and 8am classes today. What are good scaling options for each person signed up?",
    "What's everyone's 1-rep max back squat in my classes?",
    "Has anyone mentioned an injury in their comments that I should check in on?",
    "When did we last do Nancy? Show me the whiteboards.",
  ],
};
