import Link from "next/link";
import { SOCIAL_LINKS } from "@/components/SocialLinks";

interface PathLink {
  label: string;
  href: string;
  external?: boolean;
}

interface Path {
  icon: string;
  title: string;
  line: string;
  gradient: string;
  links: PathLink[];
}

// Each link gets a 44px-tall tap target. That height also spaces the rows, so the list has no gap.
const LINK_CLASS = "inline-flex min-h-11 items-center text-sm font-medium text-accent-400 hover:text-accent-300";

const GITHUB = SOCIAL_LINKS.find((l) => l.label === "GitHub")!.href;

/**
 * "Pick your path": one card per audience with 2–5 links. Links to blog posts are passed in
 * only when that post is published, so a card never points at a draft.
 */
export function PathCards({
  storyBloomPostHref,
  pushPressBuildHref,
}: {
  storyBloomPostHref: string | null;
  pushPressBuildHref: string | null;
}) {
  const paths: Path[] = [
    {
      icon: "🏋️",
      title: "I train",
      line: "CrossFit and HYROX: see where you stand and what to train next.",
      gradient: "from-rainbow-orange to-rainbow-pink",
      links: [
        { label: "CrossFit → HYROX Readiness", href: "/tools/hyrox-readiness" },
        { label: "Ask Claude about your PushPress workouts", href: "/tools/pushpress-ai-connector" },
        { label: "HYROX Tracker", href: "/tools/hyrox-tracker" },
      ],
    },
    {
      icon: "🛹",
      title: "I ride",
      line: "Skate, snow and wake: board sizes and boat setup, with the charts behind them.",
      gradient: "from-rainbow-cyan to-rainbow-teal",
      links: [
        { label: "Wakesurf Setup Calculator", href: "/tools/wakesurf-setup" },
        { label: "Board Size Finder", href: "/tools/board-size" },
        { label: "RIDGE Ramps (partner)", href: "/partners/ridge-ramps" },
      ],
    },
    {
      icon: "👧",
      title: "I'm a parent / PTA",
      line: "Things I built for my own kids and our school community.",
      gradient: "from-rainbow-purple to-rainbow-indigo",
      links: [
        ...(storyBloomPostHref ? [{ label: "How StoryBloom got my kid reading", href: storyBloomPostHref }] : []),
        { label: "StoryBloom app", href: "https://story-bloom.shredstack.net", external: true },
        { label: "Free games invented by kids", href: "/games" },
        { label: "3D-printable toys", href: "/3d-printing" },
        { label: "PTA tools", href: "/pta" },
      ],
    },
    {
      icon: "💻",
      title: "I build things",
      line: "How the tools work under the hood, from CSV parsing to AI pipelines.",
      gradient: "from-rainbow-indigo to-rainbow-cyan",
      links: [
        { label: "Projects", href: "/projects" },
        { label: "How I built the PushPress AI connector", href: pushPressBuildHref ?? "/tools/pushpress-ai-connector#how-i-built-it" },
        { label: "GitHub", href: GITHUB, external: true },
      ],
    },
  ];

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {paths.map((path) => (
        <div key={path.title} className="card relative overflow-hidden p-6">
          <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${path.gradient}`} />
          <div className="text-3xl" aria-hidden="true">
            {path.icon}
          </div>
          <h3 className="mt-3 text-lg font-semibold text-white">{path.title}</h3>
          <p className="mt-1 text-sm text-surface-400">{path.line}</p>
          <ul className="mt-2">
            {path.links.map((link) => (
              <li key={link.label}>
                {link.external ? (
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={LINK_CLASS}
                  >
                    {link.label} ↗
                  </a>
                ) : (
                  <Link href={link.href} className={LINK_CLASS}>
                    {link.label} &rarr;
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
