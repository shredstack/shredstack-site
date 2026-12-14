/** Which markdown links point at a blog post, however they're spelled. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { internalPostSlug } from "../../src/lib/blog/links";

const SITE = "https://www.example.com";
const slug = (href: string) => internalPostSlug(href, "current-post", SITE);

test("root-relative, trailing slash, query and fragment", () => {
  assert.equal(slug("/blog/foo"), "foo");
  assert.equal(slug("/blog/foo/"), "foo");
  assert.equal(slug("/blog/foo?ref=x#bar"), "foo");
});

test("absolute links on the site's own origin, with or without www", () => {
  assert.equal(slug("https://www.example.com/blog/draft"), "draft");
  assert.equal(slug("https://example.com/blog/draft"), "draft");
  assert.equal(slug("http://WWW.example.com/blog/draft"), "draft");
  assert.equal(slug("https://www.example.com:443/blog/draft"), "draft", "the default port is the same origin");
});

test("sibling-relative links resolve from the current post", () => {
  assert.equal(slug("draft"), "draft");
  assert.equal(slug("./draft#x"), "draft");
  assert.equal(slug("../blog/draft"), "draft");
});

test("percent-encoded slugs are decoded", () => {
  assert.equal(slug("/blog/%66oo"), "foo");
  assert.equal(slug("/blog/%E0%A4%A"), null, "malformed encoding isn't a post");
});

test("everything else is not a post link", () => {
  for (const href of [
    "#section",
    "https://other.example.org/blog/foo",
    "https://www.example.com:8443/blog/foo",
    "/blog",
    "/blog/",
    "/blog/rss.xml",
    "/blog/foo/bar",
    "/tools/fitness-test",
    "mailto:someone@example.com",
    "/go/partner",
  ]) {
    assert.equal(slug(href), null, href);
  }
});
