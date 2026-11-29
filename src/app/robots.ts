import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * Crawler policy. Tokens verified against each vendor's own docs on 2026-11-29:
 * OpenAI developers.openai.com/api/docs/bots · Anthropic support.claude.com article 8896518 ·
 * Perplexity docs.perplexity.ai/docs/resources/perplexity-crawlers · Google
 * developers.google.com/crawling/docs · Apple support.apple.com/en-us/119829 ·
 * Common Crawl commoncrawl.org/ccbot · Bing blogs.bing.com (Oct 2026).
 */

/** Never crawl: affiliate redirects (also X-Robots-Tag: noindex), admin and APIs. */
const PRIVATE_PATHS = ["/go/", "/admin/", "/api/"];

/** Search and answer engines. Allowed, because the goal is to be found and cited. */
const SEARCH_AND_ANSWER_BOTS = [
  "Googlebot", // Google Search, incl. AI Overviews / AI Mode
  "Bingbot", // Bing (also feeds several assistants' web search)
  "OAI-SearchBot", // ChatGPT search
  "ChatGPT-User", // fetches a page when a ChatGPT user asks about it
  "Claude-SearchBot", // Claude search
  "Claude-User", // fetches a page when a Claude user asks about it
  "PerplexityBot", // Perplexity search (not used for training, per Perplexity)
  "Perplexity-User", // fetches a page when a Perplexity user asks about it
  "Applebot", // Spotlight, Siri, Safari
  "DuckAssistBot", // DuckDuckGo AI answers (not used for training, per DuckDuckGo)
];

/**
 * AI TRAINING crawlers / control tokens. Default: ALLOWED, for visibility (spec Part 10, Q5).
 * To opt out of model training while staying in search, flip TRAINING_POLICY to "disallow".
 * Search bots above are unaffected either way. Google-Extended and Applebot-Extended are
 * control tokens only (they never crawl; blocking them doesn't affect Search).
 */
const TRAINING_POLICY: "allow" | "disallow" = "allow";
const TRAINING_BOTS = [
  "GPTBot", // OpenAI model training
  "ClaudeBot", // Anthropic model training
  "Google-Extended", // Gemini training/grounding outside Search
  "Applebot-Extended", // Apple foundation-model training
  "CCBot", // Common Crawl open web archive (widely used as training data)
];

export default function robots(): MetadataRoute.Robots {
  const trainingRule =
    TRAINING_POLICY === "allow"
      ? { userAgent: TRAINING_BOTS, allow: "/", disallow: PRIVATE_PATHS }
      : { userAgent: TRAINING_BOTS, disallow: "/" };

  return {
    rules: [
      { userAgent: SEARCH_AND_ANSWER_BOTS, allow: "/", disallow: PRIVATE_PATHS },
      trainingRule,
      { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
