import { OG_SIZE, titleCard } from "@/lib/og/card";
import { SITE_TAGLINE } from "@/lib/site";

export const alt = "ShredStack: free tools from an active Utah family, built by the mom who codes";
export const size = OG_SIZE;
export const contentType = "image/png";

/** Site-wide default share image (pages without their own fall back to this). */
export default async function OpengraphImage() {
  return titleCard({
    kicker: "Free tools + real numbers",
    title: SITE_TAGLINE,
    subtitle: "CrossFit + HYROX · skate, snow & wake · two kids · one engineer",
  });
}
