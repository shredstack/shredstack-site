/**
 * Markup of the components v1's results page shares with the v2 profile (Radar, Tag), rendered with v1-style
 * inputs. The snapshot was taken before Phase 2b touched either component; v1 must render exactly as it did.
 */
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Radar, type RadarAxis } from "@/components/tools/fitness-test/Radar";
import { Tag } from "@/components/tools/fitness-test/ui";

export const V1_MARKUP_PATH = "tests/fixtures/fitness-test/v1-shared-markup.json";

export function v1SharedMarkup(): Record<string, string> {
  (globalThis as { React?: typeof React }).React = React; // the test runner compiles JSX in classic mode
  const skills: RadarAxis[] = [
    { key: "strength", label: "Strength", value: 62 },
    { key: "power", label: "Power", value: 48.5 },
    { key: "stamina", label: "Stamina", value: null },
    { key: "cardio", label: "Cardio endurance", value: 71 },
    { key: "coordination", label: "Coordination & accuracy", value: 35 },
    { key: "gymnastics", label: "Gymnastics (balance, agility)", value: 55 },
    { key: "flexibility", label: "Flexibility", value: null, unmeasured: true },
    { key: "speed", label: "Speed", value: null, unmeasured: true },
  ];
  const energy: RadarAxis[] = [
    { key: "phosphagen", label: "Phosphagen (under ~10 s)", value: 40 },
    { key: "glycolytic", label: "Glycolytic (up to a few min)", value: 66 },
    { key: "oxidative", label: "Oxidative (several min+)", value: null },
  ];
  const twoPoints: RadarAxis[] = energy.map((a, i) => (i === 2 ? a : { ...a, value: 50 + i }));
  const none: RadarAxis[] = energy.map((a) => ({ ...a, value: null }));
  const out: Record<string, string> = {
    radarSkills: renderToStaticMarkup(createElement(Radar, { title: "General physical skills", axes: skills })),
    radarEnergy: renderToStaticMarkup(createElement(Radar, { title: "Energy systems", axes: energy })),
    radarTwo: renderToStaticMarkup(createElement(Radar, { title: "Energy systems", axes: twoPoints })),
    radarNone: renderToStaticMarkup(createElement(Radar, { title: "Energy systems", axes: none })),
  };
  for (const kind of ["official", "community", "ratio", "estimate", "design", "history"] as const) out[`tag-${kind}`] = renderToStaticMarkup(createElement(Tag, { kind, children: "Label" }));
  return out;
}
