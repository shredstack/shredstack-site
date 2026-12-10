import { test } from "node:test";
import assert from "node:assert/strict";
import { createCsvParser, parseCsvRecords } from "@/lib/reference-data/csv";

const TEXT = 'a,b,c\r\n1,"two, with comma","say ""hi"""\n3,"line\nbreak",\n,,last\n';
const EXPECTED = [
  ["a", "b", "c"],
  ["1", "two, with comma", 'say "hi"'],
  ["3", "line\nbreak", ""],
  ["", "", "last"],
];

test("RFC 4180: quotes, escaped quotes, commas and newlines in quotes, CRLF, empty fields", () => {
  const out: string[][] = [];
  const p = createCsvParser((f) => out.push(f));
  p.write(TEXT);
  p.end();
  assert.deepEqual(out, EXPECTED);
});

test("chunks can split anywhere, including inside a quote pair", () => {
  for (let size = 1; size <= 7; size++) {
    const out: string[][] = [];
    const p = createCsvParser((f) => out.push(f));
    for (let i = 0; i < TEXT.length; i += size) p.write(TEXT.slice(i, i + size));
    p.end();
    assert.deepEqual(out, EXPECTED, `chunk size ${size}`);
  }
});

test("no trailing newline still emits the last record; header-keyed records", () => {
  assert.deepEqual(parseCsvRecords("x,y\n1,2"), [{ x: "1", y: "2" }]);
});

test("an unterminated quote is an error", () => {
  const p = createCsvParser(() => {});
  p.write('a,"oops');
  assert.throws(() => p.end());
});
