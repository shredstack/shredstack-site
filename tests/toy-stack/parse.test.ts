/** Parsing a toy-stack toy.yml into what /3d-printing shows (docs/3d-printing.md). Uses a made-up toy. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseToyYml, toyStatus } from "@/lib/toy-stack";

const GOOD = `name: Test Turtle Box
printed: true
paid: false
angle: 20
alt: Green turtle box with its shell lifted off

# fields the page doesn't use are ignored
description: >-
  A turtle whose shell lifts off. Room for a few
  small treasures.
tags: [turtle, box]
toybox_url:

parts:
  - {file: parts/body.stl, color: "#00aa00"}
`;

const withField = (field: string, line: string) =>
  GOOD.split("\n")
    .map((l) => (l.startsWith(`${field}:`) ? line : l))
    .join("\n");

test("a good file gives every field the page needs", () => {
  const toy = parseToyYml("test-turtle-box", GOOD);
  assert.equal(toy.id, "test-turtle-box");
  assert.equal(toy.name, "Test Turtle Box");
  assert.equal(toy.description, "A turtle whose shell lifts off. Room for a few small treasures.");
  assert.equal(toy.alt, "Green turtle box with its shell lifted off");
  assert.equal(toy.status, "Ready to print");
  assert.equal(toy.filesShared, true);
  assert.equal(toy.url, "https://github.com/sarahdorich/toy-stack/tree/main/toys/test-turtle-box");
  assert.equal(toy.imageUrl, "https://raw.githubusercontent.com/sarahdorich/toy-stack/main/toys/test-turtle-box/finished.jpg");
});

test("printed: false is a real value, not a missing one", () => {
  const toy = parseToyYml("test-turtle-box", withField("printed", "printed: false"));
  assert.equal(toy.status, "In progress");
});

test("a blank toybox_url means no Toybox link", () => {
  assert.equal(parseToyYml("t", GOOD).toyboxUrl, null);
  assert.equal(parseToyYml("t", withField("toybox_url", 'toybox_url: ""')).toyboxUrl, null);
  assert.equal(parseToyYml("t", withField("toybox_url", "toybox_url: ~")).toyboxUrl, null);
  // The field can be left out entirely.
  assert.equal(parseToyYml("t", GOOD.replace(/^toybox_url:.*\n/m, "")).toyboxUrl, null);
});

test("a filled-in toybox_url comes through when it's an https link to Toybox", () => {
  const url = "https://www.make.toys/toys/test-turtle-box";
  assert.equal(parseToyYml("t", withField("toybox_url", `toybox_url: ${url}`)).toyboxUrl, url);
  const store = "https://toybox.com/products/test-turtle-box";
  assert.equal(parseToyYml("t", withField("toybox_url", `toybox_url: ${store}`)).toyboxUrl, store);
  // Rendered in normalized form.
  assert.equal(
    parseToyYml("t", withField("toybox_url", "toybox_url: https://MAKE.TOYS/toys/a b")).toyboxUrl,
    "https://make.toys/toys/a%20b",
  );
});

test("a toybox_url that isn't https, or isn't on Toybox, is rejected", () => {
  for (const bad of [
    "javascript:alert(1)",
    "http://www.make.toys/toys/test-turtle-box",
    "https://www.example.com/models/test-turtle-box",
    "https://make.toys.example.com/toys/test-turtle-box",
    "https://notmake.toys/toys/test-turtle-box",
  ]) {
    assert.throws(() => parseToyYml("t", withField("toybox_url", `toybox_url: ${bad}`)), /toybox_url/, bad);
  }
});

test("a missing or blank field throws and names the file", () => {
  for (const field of ["name", "alt", "printed", "paid"]) {
    const source = GOOD.split("\n").filter((l) => !l.startsWith(`${field}:`)).join("\n");
    assert.throws(() => parseToyYml("test-turtle-box", source), /toys\/test-turtle-box\/toy\.yml/, field);
  }
  assert.throws(() => parseToyYml("t", GOOD.replace(/^description:[\s\S]*?treasures\.\n/m, "")), /description/);
  assert.throws(() => parseToyYml("t", withField("name", 'name: "  "')), /name/);
});

test("booleans have to be booleans", () => {
  assert.throws(() => parseToyYml("t", withField("paid", 'paid: "no"')), /paid/);
});

test("the three statuses", () => {
  assert.equal(toyStatus(true, false), "Ready to print");
  assert.equal(toyStatus(true, true), "Printed at home");
  assert.equal(toyStatus(false, true), "In progress");
  assert.equal(toyStatus(false, false), "In progress");

  const held = parseToyYml("t", withField("paid", "paid: true"));
  assert.equal(held.status, "Printed at home");
  assert.equal(held.filesShared, false);
});
