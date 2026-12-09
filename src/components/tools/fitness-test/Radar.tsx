"use client";

export interface RadarAxis {
  key: string;
  label: string;
  /** 0–100 percentile, or null when there isn't enough data yet. */
  value: number | null;
  /** Not tested by this battery at all (flexibility, speed). */
  unmeasured?: boolean;
}

const SIZE = 340;
/** Extra room left and right so long side labels ("Flexibility", "Stamina") aren't clipped. */
const PAD = 44;
const C = SIZE / 2;
const R = 105;
const STROKE = "#22d3ee"; // accent-400: single series, so one hue and no legend
const GRID = "#475569"; // surface-600
const SURFACE = "#0f172a";

function point(i: number, n: number, r: number) {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a), a };
}

function splitLabel(label: string): string[] {
  if (label.length <= 14) return [label];
  const words = label.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > 14 && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * A hand-drawn SVG radar (no chart library, so the page stays light on phones). Measured
 * axes with data form the polygon; axes without enough data show a hollow marker at the
 * centre; unmeasured skills get a dashed axis and an italic "not measured" label.
 * The table under each radar is the text alternative.
 */
export function Radar({ title, axes }: { title: string; axes: RadarAxis[] }) {
  const n = axes.length;
  const withData = axes.map((a, i) => ({ ...a, i })).filter((a) => a.value !== null && !a.unmeasured);
  const poly = withData.map((a) => point(a.i, n, (R * a.value!) / 100));
  const summary = withData.length
    ? `${title}: ${withData.map((a) => `${a.label} ${Math.round(a.value!)}`).join(", ")}.`
    : `${title}: no percentiles yet.`;

  return (
    <figure className="m-0">
      <svg viewBox={`${-PAD} 0 ${SIZE + 2 * PAD} ${SIZE}`} role="img" aria-label={summary} className="mx-auto h-auto w-full max-w-sm">
        {[25, 50, 75, 100].map((ring) => (
          <polygon
            key={ring}
            points={axes.map((_, i) => point(i, n, (R * ring) / 100)).map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke={GRID}
            strokeWidth={ring === 50 ? 1.25 : 0.75}
            strokeDasharray={ring === 50 ? "4 3" : undefined}
          />
        ))}
        <text x={C + 3} y={C - (R * 50) / 100 - 3} fontSize="9" fill="#94a3b8">
          50th
        </text>
        {axes.map((a, i) => {
          const end = point(i, n, R);
          const lab = point(i, n, R + 20);
          const lines = splitLabel(a.unmeasured ? `${a.label}` : a.label);
          const anchor = Math.abs(Math.cos(lab.a)) < 0.2 ? "middle" : Math.cos(lab.a) > 0 ? "start" : "end";
          const dy = Math.sin(lab.a) > 0.5 ? 4 : Math.sin(lab.a) < -0.5 ? -((lines.length - 1) * 12) - 2 : -((lines.length - 1) * 6) + 4;
          return (
            <g key={a.key}>
              <line x1={C} y1={C} x2={end.x} y2={end.y} stroke={GRID} strokeWidth={0.75} strokeDasharray={a.unmeasured ? "2 3" : undefined} />
              <text x={lab.x} y={lab.y + dy} textAnchor={anchor} fontSize="13" fill={a.unmeasured ? "#64748b" : "#cbd5e1"} fontStyle={a.unmeasured ? "italic" : undefined}>
                {lines.map((l, j) => (
                  <tspan key={j} x={lab.x} dy={j === 0 ? 0 : 14}>
                    {l}
                  </tspan>
                ))}
                {(a.unmeasured || a.value === null) && (
                  <tspan x={lab.x} dy={13} fontSize="10.5" fill="#94a3b8">
                    {a.unmeasured ? "not measured" : "not enough data"}
                  </tspan>
                )}
              </text>
            </g>
          );
        })}
        {poly.length >= 3 && <polygon points={poly.map((p) => `${p.x},${p.y}`).join(" ")} fill={STROKE} fillOpacity={0.18} stroke={STROKE} strokeWidth={2} strokeLinejoin="round" />}
        {poly.length === 2 && <line x1={poly[0].x} y1={poly[0].y} x2={poly[1].x} y2={poly[1].y} stroke={STROKE} strokeWidth={2} />}
        {withData.map((a, j) => (
          <circle key={a.key} cx={poly[j].x} cy={poly[j].y} r={5} fill={STROKE} stroke={SURFACE} strokeWidth={2}>
            <title>{`${a.label}: ${Math.round(a.value!)}th percentile`}</title>
          </circle>
        ))}
        {axes.map((a, i) =>
          a.value === null && !a.unmeasured ? (
            <circle key={`${a.key}-none`} cx={point(i, n, 8).x} cy={point(i, n, 8).y} r={3.5} fill="none" stroke="#64748b" strokeWidth={1.5}>
              <title>{`${a.label}: not enough data yet`}</title>
            </circle>
          ) : null
        )}
      </svg>
      <figcaption className="mt-1 text-center text-sm font-semibold text-surface-200">{title}</figcaption>
    </figure>
  );
}
