import type { Metadata } from "next";
import Link from "next/link";
import { buildMetadata } from "@/lib/seo";
import { SarahTodo } from "@/components/SarahTodo";
import { ToyImage } from "./ToyImage";
import { ALL_TOYS_IMAGE_ALT, ALL_TOYS_IMAGE_URL, TOYBOX_PROFILE_URL } from "@/lib/toy-links";
import { TOY_STACK_URL, getToys, type Toy, type ToyStatus } from "@/lib/toy-stack";

// Toys come from the toy-stack repo, so a change there shows up with no deploy here: the first visit
// after this window regenerates the page in the background, and visits after that see the change.
// Keep in step with TOY_STACK_REVALIDATE_SECONDS (route config has to be a literal).
export const revalidate = 3600;

export const metadata: Metadata = buildMetadata({
  title: "3D-Printable Toys for Kids",
  description:
    "Treasure boxes, puzzle boxes and building kits I design and print at home with my kids. Sized for the Toybox and other small 3D printers.",
  path: "/3d-printing",
  ogImage: ALL_TOYS_IMAGE_URL,
  ogImageAlt: ALL_TOYS_IMAGE_ALT,
});

const STATUS_CLASS: Record<ToyStatus, string> = {
  "Ready to print": "bg-rainbow-green/20 text-rainbow-green border-rainbow-green/30",
  "Printed at home": "bg-primary-500/20 text-primary-300 border-primary-500/30",
  "In progress": "bg-surface-700 text-surface-300 border-surface-600",
};

// Matches the grid: 1 column on phones, 2 from sm, 3 from lg, inside the max-w-6xl container.
const IMAGE_SIZES = "(min-width: 1152px) 352px, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 92vw";

const externalLink = { target: "_blank", rel: "noopener noreferrer" } as const;

// The card's links are its main actions, so each gets a full 44px-tall tap target.
// gap-1 stands in for the space before ↗, which flex layout drops.
const CARD_LINK = "inline-flex min-h-11 items-center gap-1 text-accent-400 hover:text-accent-300";

function ToyCard({ toy }: { toy: Toy }) {
  return (
    <li className="card flex flex-col overflow-hidden">
      <ToyImage src={toy.imageUrl} alt={toy.alt} sizes={IMAGE_SIZES} />
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold text-white">{toy.name}</h3>
        <p>
          <span
            className={`mt-2 inline-block rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[toy.status]}`}
          >
            {toy.status}
          </span>
        </p>
        <p className="mt-3 flex-1 text-sm text-surface-300">{toy.description}</p>
        <div className="mt-2 flex flex-wrap gap-x-5 text-sm font-medium">
          <a href={toy.url} {...externalLink} className={CARD_LINK}>
            {toy.filesShared ? "Get the files" : "See the toy"}
            <span className="sr-only"> for the {toy.name} (opens GitHub)</span> ↗
          </a>
          {toy.toyboxUrl && (
            <a href={toy.toyboxUrl} {...externalLink} className={CARD_LINK}>
              See it on Toybox<span className="sr-only">: {toy.name}</span> ↗
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

export default async function ThreeDPrintingPage() {
  const toys = await getToys();

  return (
    <div className="py-16">
      <div className="section-container">
        {/* Heading and intro */}
        <div className="mb-12 max-w-3xl">
          <h1 className="mb-4 text-4xl font-bold text-white">
            <span className="text-gradient-rainbow">3D-Printable Toys</span>
          </h1>
          <p className="text-xl text-surface-300">
            I design 3D-printable toys and print them at home with my kids. Everything here is sized for our{" "}
            <Link href="/partners/toybox" className="text-accent-400 underline hover:text-accent-300">
              Toybox
            </Link>
            , a small 3D printer made for kids, and made to print with no supports.
          </p>
          <SarahTodo className="mt-4">
            [SARAH: optional] One more sentence in your words: how you got into 3D printing, or which toy is the
            house favorite. No kids&apos; names or ages. The page reads fine without it.
          </SarahTodo>
          <div className="mt-8 flex flex-wrap gap-4">
            <a href={TOY_STACK_URL} {...externalLink} className="btn-primary">
              See the toys on GitHub
            </a>
            <a href={TOYBOX_PROFILE_URL} {...externalLink} className="btn-secondary">
              My Toybox creator profile ↗<span className="sr-only"> (opens make.toys)</span>
            </a>
          </div>
        </div>

        {/* Toy grid */}
        <section aria-labelledby="toys-heading" className="mb-16">
          <h2 id="toys-heading" className="mb-2 text-2xl font-bold text-white">
            The toys
          </h2>
          {toys ? (
            <>
              <p className="mb-6 text-sm text-surface-400">Pictures are 3D renders, not photos.</p>
              <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {toys.map((toy) => (
                  <ToyCard key={toy.id} toy={toy} />
                ))}
              </ul>
            </>
          ) : (
            <p className="text-surface-300">
              The toys didn&apos;t load this time. You can see all of them on{" "}
              <a href={TOY_STACK_URL} {...externalLink} className="text-accent-400 underline hover:text-accent-300">
                GitHub
              </a>
              .
            </p>
          )}
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          {/* How we make them */}
          <section aria-labelledby="how-heading" className="card p-6">
            <h2 id="how-heading" className="mb-3 text-2xl font-bold text-white">
              How we make them
            </h2>
            <p className="text-surface-300">
              I come up with the ideas, design them with help from Claude, then print and test them at home with
              my kids. When a lid doesn&apos;t fit, I print a small test ring, change one number and try again.
            </p>
          </section>

          {/* Safety note */}
          <section aria-labelledby="safety-heading" className="card p-6">
            <h2 id="safety-heading" className="mb-3 text-2xl font-bold text-white">
              Safety
            </h2>
            <p className="text-surface-300">
              Not for children under 3. Small parts are a choking hazard. These are home designs and haven&apos;t
              been safety tested.
            </p>
          </section>
        </div>

        <p className="mt-12 text-sm text-surface-500">
          Not affiliated with Toybox, and they don&apos;t pay me. We just love ours:{" "}
          <Link href="/partners/toybox" className="underline hover:text-accent-400">
            why it&apos;s one of the brands I support
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
