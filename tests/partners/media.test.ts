/** Every local picture and clip a partner points to exists in public/ (docs/partners.md). */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { partners } from "@/data/partners";

test("every partner image, video and poster under /partners/ exists in public/", () => {
  for (const p of partners) {
    const paths = [
      p.heroImage?.src,
      p.logo?.src,
      ...(p.gallery ?? []).map((i) => i.src),
      ...(p.products ?? []).map((product) => product.image?.src),
      ...(p.videos ?? []).flatMap((v) => [v.src, v.poster]),
    ].filter((src): src is string => !!src && src.startsWith("/"));
    for (const src of paths) {
      assert.ok(existsSync(join(process.cwd(), "public", src)), `${p.slug}: ${src} is missing from public/`);
    }
  }
});

test("only partners we own say when we started using them", () => {
  for (const p of partners) {
    if (p.usingSince) assert.equal(p.experience, "own", `${p.slug} has usingSince but experience is ${p.experience}`);
  }
});
