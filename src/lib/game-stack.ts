/**
 * Games for /games, read live from Game Stack (games.shredstack.net), our family's site of browser games.
 *
 * Game Stack is the only copy of each game's title, description, players and picture. It publishes them
 * as games.json, so a new game shows up here with no change to this repo. See docs/games.md.
 */
import { z } from "zod";

const HOST = "games.shredstack.net";
export const GAME_STACK_URL = `https://${HOST}`;

/** How long games.json is reused before Game Stack is asked again. The page uses the same value. */
export const GAME_STACK_REVALIDATE_SECONDS = 3600;

/**
 * How long the games.json request (headers and body) may take before it's given up on. Well under Next.js's
 * static generation limit (staticPageGenerationTimeout, 60 seconds by default), so a stalled Game Stack falls
 * through to the build fallback instead of failing the deploy. ShredStack judgment.
 */
export const GAME_STACK_FETCH_TIMEOUT_MS = 10_000;

const text = z.string().trim().min(1);

/** The page only sends people to Game Stack, so a link or picture from anywhere else makes the list invalid. */
const onGameStack = z.url({ protocol: /^https$/, hostname: new RegExp(`^${HOST.replaceAll(".", "\\.")}$`), normalize: true });

/** Only the fields the page uses; anything Game Stack adds later is ignored. A new `version` means the shape changed. */
const gamesSchema = z.object({
  version: z.literal(1),
  games: z
    .array(z.object({ id: text, title: text, description: text, players: text, url: onGameStack, cover: onGameStack }))
    .min(1),
});

export type Game = z.infer<typeof gamesSchema>["games"][number];

/** Turns games.json into the list of games. Throws if a field the page needs is missing or wrong. */
export function parseGames(source: unknown): Game[] {
  const result = gamesSchema.safeParse(source);
  if (!result.success) throw new Error(`game-stack: games.json is invalid: ${z.prettifyError(result.error)}`);
  return result.data.games;
}

async function fetchGames(): Promise<Game[]> {
  const url = `${GAME_STACK_URL}/games.json`;
  // The signal also covers reading the body, so a response that stalls halfway still gives up.
  const res = await fetch(url, {
    next: { revalidate: GAME_STACK_REVALIDATE_SECONDS },
    signal: AbortSignal.timeout(GAME_STACK_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`game-stack: ${url} returned ${res.status}`);
  return parseGames(await res.json());
}

/**
 * Every game, in Game Stack's order.
 *
 * At runtime this throws on any failure, so Next.js keeps serving the last page it generated. During
 * `next build` there is no last good page, and throwing would stop the whole deploy, so it logs and
 * returns null instead. The page then links to Game Stack, and fills in at the first visit after the
 * revalidate window. Same approach as getToys in toy-stack.ts.
 */
export async function getGames(): Promise<Game[] | null> {
  try {
    return await fetchGames();
  } catch (error) {
    if (process.env.NEXT_PHASE === "phase-production-build") {
      console.error("game-stack: couldn't load the games during the build; /games ships without its cards.", error);
      return null;
    }
    throw error;
  }
}
