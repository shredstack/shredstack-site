import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { GameCover } from "./GameCover";
import { GAME_STACK_URL, getGames, type Game } from "@/lib/game-stack";

// Games come from Game Stack, so a new game shows up with no deploy here: the first visit after this
// window regenerates the page in the background, and visits after that see the change.
// Keep in step with GAME_STACK_REVALIDATE_SECONDS (route config has to be a literal).
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const games = await getGames();
  return buildMetadata({
    title: "Free Browser Games Invented by Kids",
    description:
      "Free games invented by kids in our family and neighborhood. Play on a computer, tablet or phone. No ads, no accounts, nothing to buy.",
    path: "/games",
    ...(games && { ogImage: games[0].cover, ogImageAlt: games[0].title }),
  });
}

// Matches the grid: 1 column on phones, 2 from sm, 3 from lg, inside the max-w-6xl container.
const IMAGE_SIZES = "(min-width: 1152px) 352px, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 92vw";

const HOW_TO_PLAY = [
  ["On a tablet or phone", "Tap and drag on the screen. On an iPad you can add a game to the Home Screen and it opens like an app."],
  ["On a computer", "Use the keyboard. The arrow keys move you in every game."],
  ["With a controller", "Connect an Xbox or PlayStation controller over Bluetooth, open a game and press any button."],
] as const;

/** The whole card is one link (the title's link is stretched over it), so there's a big target to tap. */
function GameCard({ game }: { game: Game }) {
  return (
    <li className="card relative flex flex-col overflow-hidden focus-within:ring-2 focus-within:ring-accent-400">
      <GameCover src={game.cover} sizes={IMAGE_SIZES} />
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold text-white">{game.title}</h3>
        <p className="mt-1 text-sm text-surface-400">{game.players}</p>
        <p className="mt-3 flex-1 text-sm text-surface-300">{game.description}</p>
        <a
          href={game.url}
          className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent-400 after:absolute after:inset-0 hover:text-accent-300 focus:outline-none"
        >
          Play<span className="sr-only"> {game.title}</span> &rarr;
        </a>
      </div>
    </li>
  );
}

export default async function GamesPage() {
  const games = await getGames();

  return (
    <div className="py-16">
      <div className="section-container">
        {/* Heading and intro */}
        <div className="mb-12 max-w-3xl">
          <h1 className="mb-4 text-4xl font-bold text-white">
            <span className="text-gradient-rainbow">Games</span>
          </h1>
          <p className="text-xl text-surface-300">
            Free games invented by kids in our family and neighborhood. They come up with the ideas, and I build
            them. No ads, no accounts, and nothing to buy.
          </p>
          <div className="mt-8">
            <a href={GAME_STACK_URL} className="btn-primary">
              Open Game Stack
            </a>
          </div>
        </div>

        {/* Game grid */}
        <section aria-labelledby="games-heading" className="mb-16">
          <h2 id="games-heading" className="mb-6 text-2xl font-bold text-white">
            Pick a game
          </h2>
          {games ? (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {games.map((game) => (
                <GameCard key={game.id} game={game} />
              ))}
            </ul>
          ) : (
            <p className="text-surface-300">
              The list didn&apos;t load this time. You can see every game on{" "}
              <a href={GAME_STACK_URL} className="text-accent-400 underline hover:text-accent-300">
                Game Stack
              </a>
              .
            </p>
          )}
        </section>

        {/* How to play */}
        <section aria-labelledby="how-heading" className="mb-12">
          <h2 id="how-heading" className="mb-6 text-2xl font-bold text-white">
            How to play
          </h2>
          <dl className="grid gap-6 md:grid-cols-3">
            {HOW_TO_PLAY.map(([where, how]) => (
              <div key={where} className="card p-6">
                <dt className="mb-2 font-semibold text-white">{where}</dt>
                <dd className="text-sm text-surface-300">{how}</dd>
              </div>
            ))}
          </dl>
        </section>

        <p className="text-sm text-surface-400">
          Parents: the games collect nothing. Progress is saved only on the device your child plays on.{" "}
          <a href={`${GAME_STACK_URL}/grown-ups/`} className="underline hover:text-accent-400">
            More for grown-ups
          </a>
          .
        </p>
      </div>
    </div>
  );
}
