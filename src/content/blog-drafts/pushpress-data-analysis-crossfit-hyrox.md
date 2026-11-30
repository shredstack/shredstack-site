---
title: "I connected my PushPress workouts to Claude and ChatGPT. Here's what you can ask."
slug: pushpress-data-analysis-crossfit-hyrox
seo_title: "Ask Claude or ChatGPT About Your PushPress Workouts: Free Connector | ShredStack"
description: "A free, read-only connector that lets Claude or ChatGPT read your PushPress workouts, scores and lift PRs. How to set it up in 5 minutes, what members can ask, and what it does for coaches."
excerpt: "A free connector that lets Claude or ChatGPT read your PushPress workouts, scores and PRs. Setup, the best questions to ask, and the coach tools."
tags: [crossfit, pushpress, hyrox, ai, claude, chatgpt, tools]
color: rainbow-orange
faq:
  - q: "Is the PushPress connector free?"
    a: "Yes. The connector is free. Claude's free plan can use it (the free plan allows one custom connector). ChatGPT needs a paid plan to add custom connectors."
  - q: "Can it change anything in my PushPress account?"
    a: "No. It's read-only. It can't book or cancel classes, log scores or edit anything."
  - q: "Does it see or store my PushPress password?"
    a: "No. The sign-in page sends your email and password straight from your browser to PushPress, the same way the PushPress app does. Your password never reaches the connector's server."
  - q: "What does the connector store about me?"
    a: "A copy of your workouts, scores, comments, lift history and the leaderboards you've asked about, so answers come back fast. Each member's data is kept separately, and it's deleted 90 days after your last sign-in, or right away if you ask Claude or ChatGPT to \"Delete my PushPress data.\" Your chats stay in Claude or ChatGPT; the connector doesn't keep them."
  - q: "Is this an official PushPress product?"
    a: "No. I built it on my own as a gym member, and it can stop working if PushPress changes its app."
  - q: "I signed up for PushPress with Google or Apple. Will it work?"
    a: "Not yet. Sign-in needs a PushPress email and password."
---
I log every workout in PushPress, like most CrossFit athletes. For a long time that history was just a scroll of scores I never looked back at. Then the data engineer in me got annoyed: I had years of training data about myself and I was making training decisions on vibes.

My first fix was a dashboard: export a CSV, upload it, get charts. It worked, but the export went stale the next day, and a dashboard only answers the questions I thought to build charts for. What I actually wanted was to ask, the night before class, *"What's the WOD tomorrow, and what should I aim for based on the last time we did something like it?"*

So I built a connector that lets **Claude or ChatGPT read your PushPress workouts, scores and lift PRs**. You ask in plain English; it looks up the answer in your own PushPress account. It's free, it's read-only, and it is very much a Sarah-hack, not an official PushPress product.

[Set it up on the PushPress AI Connector page](/tools/pushpress-ai-connector), or keep reading for what it can do.

## What you can ask it

A few of my favorites:

- *"What's the WOD tomorrow, and what should my goal time be based on similar workouts I've done?"*
- *"What's my back squat 1RM?"*
- *"What was my Fran time last year compared to now?"*
- *"Give me a full breakdown of this week's training: if, when and how I should scale, estimated scores, and how hard to push."*
- *"When did I last do pull-ups Rx?"*

The goal-time question is the one that made me build this. To answer it, the connector finds past workouts with the same movements, format and rep scheme, reads my scaling comments so a Scaled score isn't compared with Rx as if it were the same work, and checks my lift history so it can work in percentages of my maxes. Then it tells me which past workouts it used, so I can check its reasoning.

[SARAH: one real example from your own chats: the question you asked, what it told you, and whether it was right. A screenshot works too.]

## Tools for coaches

This part started when coaches at my gym saw it. Tell it which classes you're coaching, and it reads each class's roster, the workout and everyone's past results on workouts like it:

- *"I'm coaching the 6am and 8am classes today. What are good scaling options for each person signed up?"*
- *"What's everyone's 1-rep max back squat in my classes?"*
- *"Has anyone mentioned an injury in their comments that I should check in on?"*
- *"When did we last do Nancy? Show me the whiteboards."*

In Claude, the athlete report shows up as an interactive table, one tab per class: each athlete, a call (Rx, scale or modify), their last result on something similar, and an estimated score, with a Refresh roster button for the people who sign up in the last five minutes. There's also a phone-sized scaling brief for one class, with suggested barbell loads as a weight and a percent of 1RM.

It only uses what any member can already see in the PushPress app: class rosters and leaderboards (name, score, Rx/Scaled and the comment where people write how they scaled). Injury heads-ups come from those comments, so it only knows what athletes wrote down. Athletes who don't log scores show up if their result is readable on the whiteboard photo the gym posts to the PushPress feed.

## Everything it can do

You never call these yourself; the AI picks the ones it needs. But here's the full list, because there's more in here than the obvious questions suggest:

| Area | Tools | What they do |
|---|---|---|
| Programming | `get_workouts`, `get_movement_summary` | Any day's workouts with the gym's notes; how often the gym programs a movement and the usual Rx loads |
| Your results | `get_my_scores`, `get_lift_history`, `get_benchmarks`, `get_leaderboard` | Scores set by set with your comments; best set at every rep count; Girls, Heroes and lifts; leaderboards by division |
| Goals and trends | `search_my_workouts`, `get_scaling_history`, `get_stats`, `show_stats_dashboard`, `show_week_plan` | Similar past workouts; how you scale a movement over time; Rx rate and leaderboard percentile by format, time domain, movement or month; an interactive stats dashboard and week plan |
| Coaches | `get_class_report`, `show_class_report`, `get_scaling_brief`, `get_athlete_1rms`, `find_similar_workouts`, `get_athlete_history_for_workout`, `get_athlete_detail`, `get_whiteboard_photos`, `get_class_roster`, `get_workout_for_class` | Athlete reports and scaling briefs per class; 1RMs for a whole class; similar past workouts and each athlete's results on them; whiteboard photos |
| Your data | `sync_status`, `show_sync_progress`, `delete_my_data` | How far your history has loaded; delete everything the connector stored about you |

## How to set it up

It takes about five minutes, once. The connector URL for both apps is:

    https://shredstack-pushpress-mcp.fly.dev/mcp

**Claude (works on the free plan)**

1. On a computer or your phone's browser, go to claude.ai → **Customize** → **Connectors** → **+ Add** → **Add custom connector**.
2. Name: `PushPress`. URL: the one above.
3. Tap **Connect** and sign in with your PushPress email and password. If you belong to more than one gym, pick yours.
4. It now works in the Claude phone app too. If Claude doesn't use it, tap **+** in a chat and turn on PushPress.

**ChatGPT (needs a paid plan)**

1. On chatgpt.com, on a computer (the mobile app makes adding connectors harder), open **Plugins** → **+** → **Add custom MCP server**.
2. Name: `PushPress MCP`. Connection URL: the one above. Authentication: **OAuth**.
3. Sign in with your PushPress email and password.
4. In a new chat, pick **PushPress MCP** from the **+** menu and ask away. The ChatGPT phone app on the same account picks it up too.

The first time, it loads your full history in the background (about 5 to 30 minutes), but you can start asking right away. About every two months you'll need to reconnect, and it will tell you when. If you signed up for PushPress with Google or Apple and don't have a password, it won't work yet.

[SARAH: video slot: 60-second screen recording of the Claude setup. Add the YouTube link in the post's Video field once it's filmed.]

## Is it private?

Short version: your password never touches my server, and nobody else using the connector can see your data.

- **Your password** goes from your browser straight to PushPress, the same way the PushPress app signs you in. PushPress sends back a login token, and only that token (encrypted) comes to the connector.
- **It's read-only.** It only sends read requests. It can't book classes, log scores or change anything.
- **What's stored:** so answers come back fast, the server keeps a copy of your workouts, scores, comments, lift history and the leaderboards you've asked about, in a separate file per member that only your sign-in can open. Ask *"Delete my PushPress data"* and it's gone. It's also deleted automatically 90 days after your last sign-in.
- **Your chats** live in Claude or ChatGPT, not on my server. If you don't want them used for AI training, turn off *Help improve Claude* (Settings → Privacy) or *Improve the model for everyone* (ChatGPT Settings → Data controls).

## What this means for HYROX training

CrossFit builds the engine and the grit. HYROX tests whether that engine holds across running and stations, in order, tired. The connector knows the difference: ask it for a weekly plan and it looks for your weak spots (by movement, format and time domain), and if running, sleds, lunges, wall balls or long efforts lag, it'll suggest your gym's HYROX class that week instead of another CrossFit class. Looking at my own history that way showed me [SARAH: your real takeaway].

If you're coming to HYROX from CrossFit, the [CrossFit → HYROX Readiness tool](/tools/hyrox-readiness) shows which stations your CrossFit base already covers and which will cost you most. The [HYROX Training Tracker](/tools/hyrox-tracker) is the 24-week plan I wrote for my own sub-60 attempt, so treat it as the advanced track; for a first race, [ShredTrack](https://shredtrack.shredstack.net)'s free plan has a beginner tier.

My own racing is on the [HYROX page](/hyrox): HYROX Salt Lake City, [SARAH: division].

## Prefer a CSV?

The original [PushPress Analyzer](/tools/pushpress-analyzer) still works: upload your score export and get Rx trends, your most-scaled movements and lift progression as charts, all in your browser, with no AI and no sign-in.

## How I built it

For the engineers: it's an [MCP](https://modelcontextprotocol.io) server, the standard way Claude and ChatGPT plug into outside apps, written in Python and hosted on Fly.io. It calls the same GraphQL API the PushPress member web app uses, signed in as the member, and the client refuses anything that isn't a read query. Sign-in is OAuth from Claude's or ChatGPT's side; the login page posts your password straight to PushPress and only the resulting token comes back to the server.

The interesting part isn't the plumbing, it's making an AI compare like with like. Every workout is tagged by rules (format, time domain, movements, rep scheme, Rx loads, box heights), and every scaling comment is read per movement ("14, 55" on Fight Gone Bad means 14 lb wall balls and a 55 lb bar), so "similar workout" means something before the model ever sees it. A per-member SQLite cache, filled by a polite background sync (one request a second at most), keeps answers fast. In Claude, the week plan, stats dashboard and coaches' athlete report render as interactive views right in the chat.

[SARAH: optional: one sentence on the hardest bug or the thing that surprised you building it.]

---

[Set up the connector](/tools/pushpress-ai-connector), then read the [StoryBloom post](/blog/reluctant-reader-ai-stories-storybloom). Same pattern, different problem: a parent and athlete who builds the tool she wished existed.
