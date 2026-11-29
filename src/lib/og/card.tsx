import { readFile } from "fs/promises";
import path from "path";
import { ImageResponse } from "next/og";

/**
 * Shared renderer for every OG / share image (next/og, rendered on demand, no third-party
 * fetches: no emoji CDN, no web fonts, the logo is read from /public).
 */

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const STORY_SIZE = { width: 1080, height: 1920 } as const;

export const PALETTE = {
  bg: "#0f172a",
  bgDeep: "#020617",
  card: "#1e293b",
  border: "#334155",
  text: "#f8fafc",
  muted: "#94a3b8",
  pink: "#ec4899",
  purple: "#a855f7",
  indigo: "#6366f1",
  cyan: "#06b6d4",
  teal: "#14b8a6",
  orange: "#f97316",
  yellow: "#eab308",
  green: "#22c55e",
} as const;

export const RAINBOW = `linear-gradient(90deg, ${PALETTE.indigo}, ${PALETTE.cyan}, ${PALETTE.teal}, ${PALETTE.green}, ${PALETTE.yellow}, ${PALETTE.orange}, ${PALETTE.pink})`;

let logoCache: string | null = null;

/** The ShredStack logo as a data URL (read once per server instance). */
export async function logoDataUrl(): Promise<string> {
  if (logoCache) return logoCache;
  const buf = await readFile(path.join(process.cwd(), "public", "shredstack_logo.png"));
  logoCache = `data:image/png;base64,${buf.toString("base64")}`;
  return logoCache;
}

function Brand({ logo, size = 56 }: { logo: string; size?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={logo} width={Math.round(size * (472 / 575))} height={size} />
      <div style={{ display: "flex", fontSize: size * 0.62, fontWeight: 700 }}>
        <span style={{ color: PALETTE.cyan }}>Shred</span>
        <span style={{ color: PALETTE.text }}>Stack</span>
      </div>
    </div>
  );
}

export interface TitleCardOptions {
  /** Small label above the title, e.g. "Free tool" or a post category. */
  kicker: string;
  title: string;
  subtitle?: string;
  accent?: string;
}

/** Standard 1200×630 card: brand, kicker, title, optional subtitle, rainbow bar. */
export async function titleCard({ kicker, title, subtitle, accent = PALETTE.cyan }: TitleCardOptions) {
  const logo = await logoDataUrl();
  const titleSize = title.length > 70 ? 54 : title.length > 45 ? 62 : 72;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: `linear-gradient(135deg, ${PALETTE.bgDeep}, ${PALETTE.bg} 60%, #1e1b4b)`,
          color: PALETTE.text,
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <Brand logo={logo} />
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 700, color: accent, textTransform: "uppercase", letterSpacing: 2 }}>
            {kicker}
          </div>
          <div style={{ display: "flex", fontSize: titleSize, fontWeight: 800, lineHeight: 1.1 }}>{title}</div>
          {subtitle && <div style={{ display: "flex", fontSize: 30, color: PALETTE.muted, lineHeight: 1.35 }}>{subtitle}</div>}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", fontSize: 24, color: PALETTE.muted }}>shredstack.net</div>
          <div style={{ display: "flex", height: 10, borderRadius: 5, background: RAINBOW }} />
        </div>
      </div>
    ),
    { ...OG_SIZE }
  );
}

export { Brand };
