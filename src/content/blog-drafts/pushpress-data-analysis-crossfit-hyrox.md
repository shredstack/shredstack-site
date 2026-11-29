---
title: "I analyzed my own PushPress data. Here's what actually made me faster."
slug: pushpress-data-analysis-crossfit-hyrox
seo_title: "Free PushPress Workout Analyzer: What Your Export Actually Shows | ShredStack"
description: "How to get your PushPress workout history, the five numbers worth looking at, and the free in-browser analyzer I built from my own CrossFit data as a HYROX racer and data engineer."
excerpt: "How to get your PushPress workout history, the five numbers worth looking at, and the free in-browser analyzer I built from my own CrossFit data."
tags: [crossfit, pushpress, hyrox, training-data, tools]
color: rainbow-orange
faq:
  - q: "Is the PushPress analyzer really free?"
    a: "Yes. It's a personal project I built from my own training data. There's no account, no paywall and no ads."
  - q: "What file do I need?"
    a: "The workout history CSV from your own PushPress account (see the how-to above). The analyzer reads the columns Workout Title, Workout Description, Score, Division and Date Time."
  - q: "Does uploading my export share my data?"
    a: "No. The analyzer reads your CSV in your browser, and nothing is uploaded unless you click Save Dashboard. Save stores the processed results on ShredStack and gives you a link anyone with it can open. Smart CFD Insights is different: it uploads your CSV to ShredStack's server, where it's stored and analyzed with AI. That's why it's invite-only for now."
  - q: "I'm training for HYROX, not CrossFit. Is this still useful?"
    a: "Yes, if you log your training in PushPress. Lift and movement trends show station strength. The CrossFit to HYROX Readiness tool and the HYROX Training Tracker cover the running and station side."
---
I log every workout in PushPress, like most CrossFit athletes. For a long time that history was just a scroll of scores I never looked back at. Then the data engineer in me got annoyed: I had years of training data about myself and I was making training decisions on vibes.

So I exported it, analyzed it, and eventually built two tools so other athletes could do the same without writing code: the free [PushPress Analyzer](/tools/pushpress-analyzer) (my CFD Progress Dashboard) and [Smart CFD Insights](/tools/pushpress-insights), which is in private beta. This post walks through the export, the five numbers worth looking at, and what mine changed about how I train for both CrossFit and HYROX.

[SARAH: export period and workout count, from your real export. Use your real export count, not an estimate.]

## How to export your PushPress history

[SARAH: the exact clicks you used to get your CSV, and the CSV column headers, so Claude Code can confirm the analyzer accepts that format.]

(For reference: the analyzer reads a CSV with the columns Workout Title, Workout Description, Score, Division and Date Time.)

If your gym's setup doesn't show an export option, ask a coach: what members can see depends on how your gym has PushPress configured.

[SARAH: video slot: 60-second screen recording of the export. Add the YouTube link in the post's Video field once it's filmed.]

## The five numbers worth looking at

**1. Rx rate over time.** Not your best month — the trend. A rising Rx rate means scaling choices are shrinking for the right reason. A flat one, while attendance is up, usually means the same movements keep forcing a scale.

**2. Movement frequency vs. performance.** The movements you see most are not always the ones improving. The dashboard shows how often each movement appears and how often you scale it; checking that against how your results on it trend is where coaching time pays off.

**3. Lift progression, honestly plotted.** PRs feel random until they are on one chart. Plotting each major lift over the full export shows plateaus early — including the ones that line up with life, not laziness.

**4. Most-missed movements.** The movements that always appear scaled are information, and so are the ones that quietly disappear from your results (that one is worth checking by eye; the dashboard doesn't flag it). Mine were [SARAH: real most-missed movements from your dashboard].

**5. Consistency, not intensity.** Total sessions per month, plotted plainly. Every improvement in my data followed a consistency block. None followed a heroic week. [SARAH: confirm this is true of your data before publishing; reword or cut if not.]

## What mine actually showed

[SARAH: one surprise, one confirmation, one change you made, with numbers from your dashboard.]

That last part matters. Analysis that doesn't change a single training decision is just a pretty chart. Mine changed [SARAH: the specific change].

## What this means for HYROX training

CrossFit builds the engine and the grit. HYROX tests whether that engine holds across running and stations, in order, tired. Looking at my PushPress history through a HYROX lens showed me [SARAH: your real takeaway].

If you're coming to HYROX from CrossFit, the [CrossFit → HYROX Readiness tool](/tools/hyrox-readiness) shows which stations your CrossFit base already covers and which will cost you most. The [HYROX Training Tracker](/tools/hyrox-tracker) is the 24-week plan I wrote for my own sub-60 attempt, so treat it as the advanced track; for a first race, [ShredTrack](https://shredtrack.shredstack.net)'s free plan has a beginner tier.

My own racing is on the [HYROX page](/hyrox): HYROX Salt Lake City, [SARAH: division].

## Try it on your own data

1. Export your PushPress history using the steps above.
2. Upload it to the [PushPress Analyzer](/tools/pushpress-analyzer) — you get Rx trends, movement analysis, and lift progression.
3. Smart CFD Insights (the AI-generated read) is in private beta — [its page](/tools/pushpress-insights) explains how to ask for access.
4. Pick one finding — one — and let it change one thing in next month's training.

## How I built it

For the engineers: the analyzer parses the CSV entirely in the browser. [SARAH: 2–3 sentences on the interesting parts: movement normalization, score parsing, why the AI version moved server-side.]

---

Run your export through the [analyzer](/tools/pushpress-analyzer), then read the [StoryBloom post](/blog/reluctant-reader-ai-stories-storybloom). Same pattern, different problem: a parent and athlete who builds the tool she wished existed.
