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

export interface ResultCardOptions {
  format: "og" | "story";
  kicker: string;
  headline: string;
  sub?: string;
  rows: { label: string; value: string }[];
  bars?: { label: string; fraction: number; text: string }[];
  /** e.g. "What's yours? shredstack.net/tools/hyrox-readiness" */
  footer: string;
  accent?: string;
}

/** Share card for a tool result. Story format is portrait (1080×1920) for phone screenshots. */
export async function resultCard({ format, kicker, headline, sub, rows, bars, footer, accent = PALETTE.cyan }: ResultCardOptions) {
  const logo = await logoDataUrl();
  const story = format === "story";
  const size = story ? STORY_SIZE : OG_SIZE;
  const scale = story ? 1.5 : 1;
  // A landscape card with ballast bars has more to fit: tighten everything.
  const compact = !story && Boolean(bars?.length);
  const headSize = compact ? 52 : (headline.length > 22 ? 64 : 80) * scale;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: `linear-gradient(160deg, ${PALETTE.bgDeep}, ${PALETTE.bg} 55%, #1e1b4b)`,
          color: PALETTE.text,
          padding: story ? "110px 84px" : compact ? "36px 56px" : "52px 64px",
          fontFamily: "sans-serif",
        }}
      >
        <Brand logo={logo} size={story ? 72 : compact ? 40 : 48} />
        <div style={{ display: "flex", flexDirection: "column", gap: compact ? 8 : 18 * scale }}>
          <div style={{ display: "flex", fontSize: 26 * scale, color: accent, textTransform: "uppercase", letterSpacing: 2 }}>{kicker}</div>
          <div style={{ display: "flex", fontSize: headSize, lineHeight: 1.05 }}>{headline}</div>
          {sub && <div style={{ display: "flex", fontSize: (compact ? 24 : 30) * scale, color: PALETTE.muted, lineHeight: 1.3 }}>{sub}</div>}
          <div style={{ display: "flex", flexDirection: story ? "column" : "row", flexWrap: "wrap", gap: 14 * scale, marginTop: compact ? 4 : 10 * scale }}>
            {rows.map((r) => (
              <div
                key={r.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  background: PALETTE.card,
                  border: `2px solid ${PALETTE.border}`,
                  borderRadius: 18,
                  padding: compact ? "8px 18px" : `${14 * scale}px ${20 * scale}px`,
                  // Satori can't take undefined style values, so omit the key in story format.
                  ...(story ? {} : { minWidth: 230 }),
                }}
              >
                <div style={{ display: "flex", fontSize: 20 * scale, color: PALETTE.muted }}>{r.label}</div>
                <div style={{ display: "flex", fontSize: (compact ? 28 : 34) * scale }}>{r.value}</div>
              </div>
            ))}
          </div>
          {bars && bars.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: compact ? 6 : 10 * scale, marginTop: compact ? 6 : 8 * scale }}>
              {bars.map((b) => (
                <div key={b.label} style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <div style={{ display: "flex", width: story ? 330 : 220, fontSize: 22 * scale, color: PALETTE.muted }}>{b.label}</div>
                  <div style={{ display: "flex", flex: 1, height: (compact ? 12 : 18) * scale, borderRadius: 9 * scale, background: PALETTE.border }}>
                    <div style={{ display: "flex", width: `${Math.round(Math.max(0.05, Math.min(1, b.fraction)) * 100)}%`, height: "100%", borderRadius: 9 * scale, background: accent }} />
                  </div>
                  <div style={{ display: "flex", width: story ? 260 : 170, fontSize: 20 * scale }}>{b.text}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", fontSize: story ? 32 : compact ? 22 : 26, color: PALETTE.text }}>{footer}</div>
          <div style={{ display: "flex", height: 10 * scale, borderRadius: 5 * scale, background: RAINBOW }} />
        </div>
      </div>
    ),
    { ...size, headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } }
  );
}
