/**
 * Toys for /3d-printing, read live from the public sarahdorich/toy-stack repo.
 *
 * toy-stack is the only copy of each toy's name, description, status and pictures. This site
 * keeps just which toys to show and in what order (TOY_IDS). See docs/3d-printing.md.
 */
import { parse } from "yaml";
import { z } from "zod";

const REPO = "sarahdorich/toy-stack";
const RAW = `https://raw.githubusercontent.com/${REPO}/main`;
export const TOY_STACK_URL = `https://github.com/${REPO}`;
export const TOYBOX_PROFILE_URL: string = ""; // add it once my profile is live

/** How long a fetched toy.yml is reused before GitHub is asked again. The page uses the same value. */
export const TOY_STACK_REVALIDATE_SECONDS = 3600;

/** The repo's main picture of every toy together (1280 x 640), used as the page's share image. */
export const ALL_TOYS_IMAGE_URL = `${RAW}/docs/all-toys.jpg`;

// Folder names in toy-stack, in the order they show up on the page.
const TOY_IDS = [
  "shark-treasure-box",
  "axolotl-treasure-box",
  "mushroom-house-treasure-box",
  "secret-compartment-puzzle-box",
  "dragon-egg-treasure-box",
  "monster-treasure-chest",
  "sleeping-cat-treasure-box",
  "dinosaur-volcano-treasure-box",
  "charms",
  "clip-and-build-house-fort-kit",
];

export type ToyStatus = "Ready to print" | "Printed at home" | "In progress";

export interface Toy {
  id: string;
  name: string;
  description: string;
  alt: string;
  status: ToyStatus;
  /** true when the files are shared, so the card says "Get the files" rather than "See the toy". */
  filesShared: boolean;
  /** The toy's folder in toy-stack, with its files, sizes and steps. */
  url: string;
  /** finished.jpg in the toy's folder: 1200 x 900. */
  imageUrl: string;
  toyboxUrl: string | null;
}

const text = z.string().trim().min(1);

/** Only the fields the page uses; everything else in toy.yml is ignored. */
const toyYmlSchema = z.object({
  name: text,
  description: text,
  alt: text,
  printed: z.boolean(),
  paid: z.boolean(),
  // A blank `toybox_url:` parses as null. Only https links get rendered.
  toybox_url: z.union([z.url({ protocol: /^https$/ }), z.literal("")]).nullish(),
});

/** printed + shared → ready; printed + held back → printed at home; not printed → in progress. */
export function toyStatus(printed: boolean, paid: boolean): ToyStatus {
  if (!printed) return "In progress";
  return paid ? "Printed at home" : "Ready to print";
}

/** Turns the text of one toy.yml into a Toy. Throws if a field the page needs is missing or wrong. */
export function parseToyYml(id: string, source: string): Toy {
  const result = toyYmlSchema.safeParse(parse(source));
  if (!result.success) {
    throw new Error(`toy-stack: toys/${id}/toy.yml is invalid: ${z.prettifyError(result.error)}`);
  }
  const yml = result.data;
  return {
    id,
    name: yml.name,
    description: yml.description,
    alt: yml.alt,
    status: toyStatus(yml.printed, yml.paid),
    filesShared: !yml.paid,
    url: `${TOY_STACK_URL}/tree/main/toys/${id}`,
    imageUrl: `${RAW}/toys/${id}/finished.jpg`,
    toyboxUrl: yml.toybox_url || null,
  };
}

async function fetchToy(id: string): Promise<Toy> {
  const url = `${RAW}/toys/${id}/toy.yml`;
  const res = await fetch(url, { next: { revalidate: TOY_STACK_REVALIDATE_SECONDS } });
  if (!res.ok) throw new Error(`toy-stack: ${url} returned ${res.status}`);
  return parseToyYml(id, await res.text());
}

/**
 * Every toy in TOY_IDS order.
 *
 * At runtime this throws on any failure, so Next.js keeps serving the last good page instead of one
 * with a hole in it. During `next build` there is no last good page, and one failed request to GitHub
 * would stop the whole deploy, so it logs and returns null instead. The page then renders without the
 * grid and fills in at the first visit after the revalidate window.
 */
export async function getToys(): Promise<Toy[] | null> {
  try {
    return await Promise.all(TOY_IDS.map(fetchToy));
  } catch (error) {
    if (process.env.NEXT_PHASE === "phase-production-build") {
      console.error("toy-stack: couldn't load the toys during the build; /3d-printing ships without its grid.", error);
      return null;
    }
    throw error;
  }
}
