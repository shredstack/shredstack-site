/** Reading Game Stack's games.json into what /games shows (docs/games.md). Uses made-up games. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseGames } from "@/lib/game-stack";

const GAME = {
  id: "test-turtles",
  title: "Test Turtles",
  description: "Help a turtle cross the pond.",
  players: "1 to 2 players",
  url: "https://games.shredstack.net/test-turtles/",
  cover: "https://games.shredstack.net/test-turtles/cover.jpg",
};
const list = (...games: object[]) => ({ version: 1, games });

test("a good list keeps every field the page needs, in order", () => {
  const second = { ...GAME, id: "pond-party", title: "Pond Party" };
  assert.deepEqual(parseGames(list(GAME, second)), [GAME, second]);
});

test("fields Game Stack adds later are ignored", () => {
  assert.deepEqual(parseGames({ ...list({ ...GAME, minutes: 10 }), updated: "today" }), [GAME]);
});

test("a missing or blank field throws and names it", () => {
  for (const field of Object.keys(GAME)) {
    assert.throws(() => parseGames(list({ ...GAME, [field]: undefined })), new RegExp(`games.json is invalid[\\s\\S]*${field}`), field);
    assert.throws(() => parseGames(list({ ...GAME, [field]: "  " })), new RegExp(field), field);
  }
});

test("links and pictures have to be https and on Game Stack", () => {
  for (const bad of [
    "javascript:alert(1)",
    "http://games.shredstack.net/test-turtles/",
    "https://example.com/test-turtles/",
    "https://games.shredstack.net.example.com/",
    "https://gamesXshredstack.net/",
    "/test-turtles/",
  ]) {
    assert.throws(() => parseGames(list({ ...GAME, url: bad })), /url/, bad);
    assert.throws(() => parseGames(list({ ...GAME, cover: bad })), /cover/, bad);
  }
});

test("an empty list, a new version or something else entirely throws", () => {
  for (const bad of [list(), { ...list(GAME), version: 2 }, { games: [GAME] }, [], null, "<html>"]) {
    assert.throws(() => parseGames(bad), /games\.json is invalid/);
  }
});
