/**
 * Links shared by /3d-printing (src/lib/toy-stack.ts) and the Toybox partner (src/data/partners.ts).
 * No imports on purpose: partners.ts is bundled into client components, toy-stack.ts is not.
 */
export const TOY_STACK_REPO = "sarahdorich/toy-stack";
export const TOY_STACK_RAW_URL = `https://raw.githubusercontent.com/${TOY_STACK_REPO}/main`;

/** toy-stack's picture of every toy together (1280 x 640). */
export const ALL_TOYS_IMAGE_URL = `${TOY_STACK_RAW_URL}/docs/all-toys.jpg`;
export const ALL_TOYS_IMAGE_ALT = "3D renders of my printable toys: treasure boxes, charms and a clip-together house";

export const TOYBOX_WEBSITE_URL = "https://www.toybox.com";
/** My creator profile on Toybox's make.toys catalog. */
export const TOYBOX_PROFILE_URL = "https://www.make.toys/creator-profile/ShredStack%20Toys/";
