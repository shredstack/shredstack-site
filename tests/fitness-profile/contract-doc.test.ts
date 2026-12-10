/**
 * Drift test for import-endpoint-contract.md (spec §5): the worked signing example recomputes with
 * signing.ts and verifies at its timestamp, and the doc's error codes match the handler's, both ways.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { IMPORT_ERROR_CODES, MAX_BODY_BYTES, MESSAGES } from "@/lib/fitness-profile/import-handler";
import { sign, verify } from "@/lib/fitness-profile/signing";

const DOC = path.join(process.cwd(), "claude_instructions/how_fit_are_you_tool/import-endpoint-contract.md");
const doc = readFileSync(DOC, "utf8");

function example(): Record<string, string> {
  const block = /<!-- signing-example:start -->\s*```\n([\s\S]*?)\n```\s*<!-- signing-example:end -->/.exec(doc);
  assert.ok(block, "the doc has a marked signing-example block");
  const out: Record<string, string> = {};
  for (const line of block[1].split("\n")) {
    const i = line.indexOf(": ");
    if (i > 0) out[line.slice(0, i)] = line.slice(i + 2);
  }
  return out;
}

test("the doc's worked example recomputes and verifies with signing.ts", () => {
  const ex = example();
  for (const k of ["secret", "timestamp", "sender", "body", "signature"]) assert.ok(ex[k], `example has ${k}`);
  assert.equal(sign(ex.secret, ex.timestamp, ex.sender, ex.body), ex.signature);
  const result = verify([ex.secret], { timestamp: ex.timestamp, sender: ex.sender, signature: ex.signature }, new TextEncoder().encode(ex.body), Number(ex.timestamp) * 1000);
  assert.equal(result.ok, true);
  assert.ok(doc.includes(`${new TextEncoder().encode(ex.body).byteLength} bytes`), "the doc states the body's byte length");
});

test("every error code in the doc exists in the handler, and vice versa", () => {
  const inDoc = new Set([...doc.matchAll(/"code":\s*"([a-z_]+)"/g)].map((m) => m[1]));
  // Issue codes inside a schema_rejected example are validator codes, not endpoint codes.
  const issueCodes = new Set([...doc.matchAll(/\{ "path": "[^"]*", "code": "([a-z_]+)"/g)].map((m) => m[1]));
  const endpointCodes = new Set([...inDoc].filter((c) => !issueCodes.has(c)));
  assert.deepEqual([...endpointCodes].sort(), [...IMPORT_ERROR_CODES].sort());
});

test("the doc's example messages are the server's messages, and the size cap matches", () => {
  for (const code of IMPORT_ERROR_CODES) {
    const json = JSON.stringify(MESSAGES[code]).slice(1, -1);
    assert.ok(doc.includes(`"code": "${code}", "message": "${json}"`) || doc.includes(`"message": "${json}"`), `message for ${code}`);
  }
  assert.ok(doc.includes(MAX_BODY_BYTES.toLocaleString("en-US")));
});
