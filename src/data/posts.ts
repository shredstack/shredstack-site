/**
 * Slugs of planned posts the site links to. A link to a post renders only once that post is
 * published (see publishedSlugs on the page), so nothing ever links to a draft.
 */
export const POST_SLUGS = {
  storybloom: "reluctant-reader-ai-stories-storybloom",
  pushpress: "pushpress-data-analysis-crossfit-hyrox",
  boardSize: "kids-skateboard-snowboard-size-guide",
} as const;
