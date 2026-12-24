/** Paid vs unpaid partners and the disclosure text (docs/partners.md). Uses made-up brands, plus a check of partners.ts. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { earnsCommission, goLinkRel, partners, type Partner } from "@/data/partners";
import { disclosureText } from "@/lib/affiliate/disclosure";

const brand = (name: string, relationship: Partner["relationship"]): Partner => ({
  slug: name.toLowerCase(),
  name,
  tagline: "",
  emoji: "",
  category: "other",
  relationship,
  experience: "tried",
  status: "active",
  featured: false,
  websiteUrl: "https://example.com",
  story: [],
  gradient: "",
});

test("nothing to disclose when no brand pays me", () => {
  assert.equal(disclosureText([]), null);
  assert.equal(disclosureText([brand("Acme", "unpaid")]), null);
});

test("names the paid brand, and says the unpaid ones don't pay", () => {
  assert.equal(
    disclosureText([brand("Acme", "affiliate")]),
    "If you buy from Acme through my link, I earn a commission at no extra cost to you."
  );
  assert.equal(
    disclosureText([brand("Acme", "affiliate"), brand("Bolt", "unpaid"), brand("Cove", "unpaid")]),
    "If you buy from Acme through my link, I earn a commission at no extra cost to you. Bolt and Cove don't pay me anything."
  );
  assert.match(disclosureText([brand("Acme", "gifted"), brand("Bolt", "unpaid")])!, /Bolt doesn't pay me anything\.$/);
});

test("every paid partner has its affiliate link and every unpaid one has none", () => {
  for (const p of partners) {
    if (earnsCommission(p)) assert.ok(p.affiliateUrl, `${p.slug} earns a commission but has no affiliateUrl`);
    else {
      assert.equal(p.affiliateUrl, undefined, `${p.slug} is unpaid but has an affiliateUrl`);
      for (const product of p.products ?? []) {
        assert.equal(product.affiliateUrl, undefined, `${p.slug}/${product.key} is unpaid but has an affiliateUrl`);
      }
    }
  }
});

test("only paid or unknown /go links are marked sponsored", () => {
  for (const p of partners) {
    assert.equal(goLinkRel(p.slug).includes("sponsored"), earnsCommission(p), p.slug);
  }
  assert.equal(goLinkRel("not-a-partner"), "sponsored noopener");
});
