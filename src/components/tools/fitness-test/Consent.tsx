"use client";

/**
 * The consent card (D-055 option B: a required yes/no, nothing pre-selected, shown before the first save)
 * and the "Saving: on/off · Delete my data" line on every results page. Copy: CONSENT_COPY / SAVING_COPY in
 * src/lib/fitness-profile/athlete/copy.ts (DRAFT wording, pending a privacy lawyer's review).
 */
import Link from "next/link";
import { ageGate, canSave, type About, type ConsentState } from "@/lib/fitness-profile/athlete";
import { CONSENT_COPY as C, POLICY_PATH, SAVING_COPY as S } from "@/lib/fitness-profile/athlete/copy";

export function ConsentCard({ about, onAnswer, onAge }: { about: About; onAnswer: (save: "yes" | "no") => void; onAge: (is13OrOlder: boolean) => void }) {
  const gate = ageGate(about);
  if (gate === "under_13") {
    return (
      <section aria-label="Saving" className="rounded-xl border border-surface-700 bg-surface-800/60 p-4 text-sm text-surface-300">
        {C.under13}
      </section>
    );
  }
  return (
    <section id="ft-consent" aria-labelledby="ft-consent-heading" className="scroll-mt-24 rounded-2xl border border-accent-500/40 bg-accent-500/5 p-5">
      {gate === "ask" ? (
        <>
          <h2 id="ft-consent-heading" className="text-xl font-bold text-white">
            {C.ageQuestion}
          </h2>
          <p className="mt-1 text-sm text-surface-300">{C.ageNote}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2" role="group" aria-label={C.ageQuestion}>
            <button type="button" className="btn-secondary" onClick={() => onAge(true)}>
              {C.ageYes}
            </button>
            <button type="button" className="btn-secondary" onClick={() => onAge(false)}>
              {C.ageNo}
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 id="ft-consent-heading" className="text-xl font-bold text-white">
            {C.heading}
          </h2>
          <ul className="mt-3 space-y-1.5 text-sm text-surface-200">
            <li>{C.kept}</li>
            <li>{C.why}</li>
            <li>{C.notKept}</li>
            <li>
              {C.delete}{" "}
              <Link href={POLICY_PATH} className="text-accent-400 underline hover:text-accent-300">
                {C.policyLink}
              </Link>
            </li>
          </ul>
          {/* Two equal choices, neither pre-selected (D-055). */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2" role="group" aria-label={C.heading}>
            <button type="button" className="btn-secondary" onClick={() => onAnswer("yes")}>
              {C.yes}
            </button>
            <button type="button" className="btn-secondary" onClick={() => onAnswer("no")}>
              {C.no}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** "Saving: on · Delete my data" or "Saving: off · Turn on". */
export function SavingLine({
  consent,
  about,
  onTurnOn,
  onDelete,
  note,
  confirmText,
}: {
  consent: ConsentState;
  about: About;
  onTurnOn: () => void;
  onDelete: () => void;
  note?: string | null;
  /** The Delete confirmation; when the profile is linked to an account it says the link goes too (D-115). */
  confirmText?: string;
}) {
  const under13 = ageGate(about) === "under_13";
  const on = canSave(consent, about);
  return (
    <div className="text-sm text-surface-300" data-testid="saving-line">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>
          {S.label} <strong className="text-white">{under13 ? S.under13 : on ? S.on : S.off}</strong>
        </span>
        {!under13 && !on && (
          <>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={onTurnOn} className="font-medium text-accent-400 hover:text-accent-300">
              {S.turnOn}
            </button>
          </>
        )}
        {on && (
          <>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(confirmText ?? S.confirmDelete)) onDelete();
              }}
              className="font-medium text-surface-400 hover:text-red-300"
            >
              {S.delete}
            </button>
          </>
        )}
        <span aria-hidden="true">·</span>
        <Link href={POLICY_PATH} className="text-surface-400 underline hover:text-surface-200">
          {C.policyLink}
        </Link>
      </p>
      {note && (
        <p className="mt-1" aria-live="polite">
          {note}
        </p>
      )}
    </div>
  );
}
