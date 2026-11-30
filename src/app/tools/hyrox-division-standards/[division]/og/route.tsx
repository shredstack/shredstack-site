import { ImageResponse } from "next/og";
import { DIVISIONS, formatLoad, getDivision, isBySex, sledsIncludeSled, stationVolume, targetSummary, type StationSpec } from "@/lib/hyrox/divisions";
import { Brand, OG_SIZE, PALETTE, RAINBOW, STORY_SIZE, logoDataUrl } from "@/lib/og/card";

export const dynamicParams = false;

export function generateStaticParams() {
  return DIVISIONS.map((d) => ({ division: d.slug }));
}

function loadText(s: StationSpec): string {
  if (!s.load) return "";
  if (isBySex(s.load)) return `W ${formatLoad(s.load.women, "kg", false)} / M ${formatLoad(s.load.men, "kg", false)}`;
  return formatLoad(s.load, "kg", s.load.note === "plain sled");
}

/**
 * Race-day card for one division: all 8 stations with distance, load and target. 1200×630 for
 * link previews; 1080×1920 with ?format=story (the "Save race-day card" button). Its own compact
 * layout because the shared resultCard is sized for ~4 rows.
 */
export async function GET(request: Request, { params }: { params: Promise<{ division: string }> }) {
  const d = getDivision((await params).division);
  if (!d) return new Response("Not found", { status: 404 });
  const story = new URL(request.url).searchParams.get("format") === "story";
  const logo = await logoDataUrl();
  const sub = `${d.format} · ${d.format.includes("push") ? "Run/push" : "Running"}: ${d.totalRun}`;
  const footer = `Official rulebook ${sledsIncludeSled(d) ? "loads · sleds incl. sled unless noted" : "loads"} · shredstack.net/tools/hyrox-division-standards`;
  const fs = story
    ? { head: d.name.length > 26 ? 76 : 92, sub: 32, label: 30, value: 38, gap: 18, pad: "100px 80px" }
    : { head: d.name.length > 26 ? 44 : 56, sub: 20, label: 17, value: 21, gap: 8, pad: "34px 52px" };

  const rows = d.stations.map((s, i) => {
    const target = targetSummary(s);
    const value = [stationVolume(s).replace(/ \(.*\)$/, ""), loadText(s), target && `to ${target}`].filter(Boolean).join(" · ");
    return { label: `${i + 1}. ${s.name}`, value };
  });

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
          padding: fs.pad,
          fontFamily: "sans-serif",
        }}
      >
        <Brand logo={logo} size={story ? 64 : 36} />
        <div style={{ display: "flex", flexDirection: "column", gap: story ? 16 : 6 }}>
          <div style={{ display: "flex", fontSize: story ? 30 : 18, color: PALETTE.orange, textTransform: "uppercase", letterSpacing: 2 }}>
            HYROX race standards · {d.season} rulebook
          </div>
          <div style={{ display: "flex", fontSize: fs.head, lineHeight: 1.05 }}>{d.name}</div>
          <div style={{ display: "flex", fontSize: fs.sub, color: PALETTE.muted, lineHeight: 1.3 }}>{sub}</div>
        </div>
        <div style={{ display: "flex", flexDirection: story ? "column" : "row", flexWrap: "wrap", gap: fs.gap }}>
          {rows.map((r) => (
            <div
              key={r.label}
              style={{
                display: "flex",
                flexDirection: "column",
                background: PALETTE.card,
                border: `2px solid ${PALETTE.border}`,
                borderRadius: 14,
                padding: story ? "14px 22px" : "6px 14px",
                width: story ? 920 : 540,
              }}
            >
              <div style={{ display: "flex", fontSize: fs.label, color: PALETTE.muted }}>{r.label}</div>
              <div style={{ display: "flex", fontSize: fs.value }}>{r.value}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: story ? 16 : 8 }}>
          <div style={{ display: "flex", fontSize: story ? 28 : 16, color: PALETTE.muted }}>
            {footer}
          </div>
          <div style={{ display: "flex", height: story ? 12 : 6, borderRadius: 6, background: RAINBOW }} />
        </div>
      </div>
    ),
    { ...(story ? STORY_SIZE : OG_SIZE), headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } }
  );
}
