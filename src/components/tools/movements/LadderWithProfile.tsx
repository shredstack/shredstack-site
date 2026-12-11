"use client";

/**
 * The ladder plus "You are here" (D-127). After the page loads, if this browser holds a How Fit Are You?
 * import or answer store, the scorer chunk (./local-step) is loaded and finds this movement's step. It only
 * reads localStorage: nothing is written and nothing is sent. Without local data nothing else loads, and the
 * first render (the static HTML) never has a mark.
 */
import { useEffect, useState } from "react";
import { MovementLadder, type MovementLadderProps } from "./MovementLadder";

/** ft.profileImport.v1 and ft.selfReport.v1 (tests/movement-pages/ladder-render.test.ts pins them to the stores' own keys). */
export const LOCAL_PROFILE_KEYS = ["ft.profileImport.v1", "ft.selfReport.v1"] as const;

function hasLocalProfile(): boolean {
  try {
    return LOCAL_PROFILE_KEYS.some((k) => window.localStorage.getItem(k) !== null);
  } catch {
    return false;
  }
}

export function LadderWithProfile({ slug, ...props }: Omit<MovementLadderProps, "currentStepId"> & { slug: string }) {
  const [current, setCurrent] = useState<string | null>(null);
  const ids = props.steps.map((s) => s.id).join(",");
  useEffect(() => {
    if (!hasLocalProfile()) return;
    let live = true;
    import("./local-step")
      .then(({ localCurrentStep }) => {
        const step = localCurrentStep(slug, ids.split(","));
        if (live) setCurrent(step?.stepId ?? null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [slug, ids]);
  return <MovementLadder {...props} currentStepId={current} />;
}
