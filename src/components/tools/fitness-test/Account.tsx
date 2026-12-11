"use client";

/**
 * The account box (accounts, D-110 to D-120): under "Saving: on" on every v2 results page and at the bottom of
 * manual entry. Signed out, "Save to my account" emails a sign-in link back to this page; signed in, the link
 * card (a DRAFT, LINK_COPY); linked, "Saved to your account · Unlink"; with a different profile on the account,
 * the athlete chooses which to keep here; on a browser with nothing, "Get my saved profile".
 */
import { useCallback, useEffect, useState } from "react";
import { accountView, type AccountStatus, type AccountView } from "@/lib/fitness-profile/account/link";
import { ageGate, canSave, type AthleteStore } from "@/lib/fitness-profile/athlete";
import { ACCOUNT_COPY as A, LINK_COPY as L } from "@/lib/fitness-profile/athlete/copy";
import { applyRestore, fetchAccountStatus, fetchRestore, fetchSessionEmail, linkAccount, localDataPresent, requestSignIn, signOut, unlinkAccount } from "./account-client";

const box = "mt-4 rounded-xl border border-surface-700 bg-surface-800/60 p-4 text-sm text-surface-300";
const linkBtn = "font-medium text-accent-400 hover:text-accent-300";
const input = "w-full rounded-lg border border-surface-600 bg-surface-900 px-3 py-2 text-white placeholder:text-surface-500 focus:border-accent-500 focus:outline-none";

function LinkCardText({ update }: { update?: boolean }) {
  return (
    <>
      {update && <p className="mt-2 text-amber-100">{A.linkUpdate}</p>}
      <ul className="mt-2 space-y-1.5 text-surface-200">
        <li>{L.what}</li>
        <li>{L.notChanged}</li>
        <li>{L.undo}</li>
      </ul>
    </>
  );
}

export function AccountPanel({
  athlete,
  updateAthlete,
  onTurnOn,
  onLinkedChange,
}: {
  athlete: AthleteStore;
  updateAthlete: (fn: (a: AthleteStore) => AthleteStore) => void;
  /** "Turn on saving": shows the consent card (results pages) or goes to it (manual entry). */
  onTurnOn: () => void;
  /** Tells the page whether this browser's profile is linked (the Delete confirmation says the link goes too). */
  onLinkedChange?: (linked: boolean) => void;
}) {
  const [status, setStatus] = useState<AccountStatus | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [hasLocal, setHasLocal] = useState(true);

  const refresh = useCallback(async () => {
    // The id goes along only after a yes to saving (D-055); before that, the request carries nothing about the athlete.
    const s = await fetchAccountStatus(athlete.consent.save === "yes" ? athlete.athlete_id : null);
    setStatus(s ?? { signed_in: false });
    setEmail(s?.signed_in ? await fetchSessionEmail() : null);
  }, [athlete.athlete_id, athlete.consent.save]);

  // Re-check when the id or the saving answer changes (a Delete removes the link with the data, D-115).
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => setHasLocal(localDataPresent(athlete)), [athlete]);
  useEffect(() => onLinkedChange?.(status?.signed_in === true && status.link === "this"), [status, onLinkedChange]);

  const view: AccountView = accountView(status, { canSave: canSave(athlete.consent, athlete.about), under13: ageGate(athlete.about) === "under_13", hasLocalData: hasLocal });
  if (view === "hidden" || view === "loading") return null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const link = () =>
    run(async () => {
      const r = await linkAccount(athlete.athlete_id);
      if (r.ok) {
        updateAthlete((a) => ({ ...a, was_linked: true }));
      } else setNote(r.code === "account_linked_elsewhere" ? A.conflictRefused : r.code === "athlete_linked_elsewhere" ? A.otherAccount : A.failed);
      await refresh();
    });

  const unlink = () =>
    run(async () => {
      if (!window.confirm(A.confirmUnlink)) return;
      const r = await unlinkAccount(athlete.athlete_id);
      setNote(r.ok ? A.unlinked : A.failed);
      await refresh();
    });

  const restore = (confirmText: string | null) =>
    run(async () => {
      if (confirmText && !window.confirm(confirmText)) return;
      const linkCardShown = status?.signed_in === true && !status.link_current;
      const r = await fetchRestore(linkCardShown);
      if (!r.ok || !r.athlete) {
        setNote(A.failed);
        await refresh();
        return;
      }
      if (!(await applyRestore(athlete, r.athlete))) {
        setNote(A.failed);
        return;
      }
      // Every store on this page changed: reload so each part reads the restored profile.
      window.sessionStorage.setItem(RESTORED_KEY, JSON.stringify({ at: Date.now(), import: r.athlete.import_saved }));
      window.location.reload();
    });

  const out = () =>
    run(async () => {
      await signOut();
      setDismissed(false);
      await refresh();
    });

  const signedInLine = email ? (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>
        {A.signedInAs} <strong className="text-white">{email}</strong>
      </span>
      <span aria-hidden="true">·</span>
      <button type="button" className={linkBtn} onClick={out} disabled={busy}>
        {A.signOut}
      </button>
    </p>
  ) : null;

  return (
    <section aria-labelledby="ft-account-heading" className={box} data-testid="account-box" data-view={view}>
      <h3 id="ft-account-heading" className="font-semibold text-white">
        {view === "link_card" && !dismissed ? L.heading : A.heading}
      </h3>
      <RestoredNote />

      {view === "signed_out" &&
        (sent ? (
          <p className="mt-2 text-green-300" aria-live="polite">
            {A.sent}
          </p>
        ) : (
          <form
            className="mt-2 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                if (await requestSignIn(typed.trim())) setSent(true);
                else setNote(A.sendFailed);
              });
            }}
          >
            <p>{A.signedOutIntro}</p>
            <label htmlFor="ft-account-email" className="sr-only">
              {A.emailLabel}
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input id="ft-account-email" type="email" inputMode="email" autoComplete="email" required value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="you@example.com" className={input} />
              <button type="submit" disabled={busy} className="btn-secondary shrink-0 disabled:opacity-60">
                {busy ? A.sending : A.signIn}
              </button>
            </div>
          </form>
        ))}

      {view !== "signed_out" && <div className="mt-2">{signedInLine}</div>}

      {view === "needs_saving" && (
        <p className="mt-2">
          {A.needsSaving}{" "}
          <button type="button" className={linkBtn} onClick={onTurnOn}>
            {A.turnOnSaving}
          </button>
        </p>
      )}

      {view === "link_card" &&
        (dismissed ? (
          <p className="mt-2">
            <button type="button" className={linkBtn} onClick={() => setDismissed(false)}>
              {A.signIn}
            </button>
          </p>
        ) : (
          <>
            <LinkCardText update={status?.signed_in === true && status.link === "this"} />
            {/* Two equal choices, neither pre-selected (as the consent card, D-055). */}
            <div className="mt-3 grid gap-3 sm:grid-cols-2" role="group" aria-label={L.heading}>
              <button type="button" className="btn-secondary" disabled={busy} onClick={link}>
                {L.yes}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() => {
                  setDismissed(true);
                  setNote(A.notNow);
                }}
              >
                {L.no}
              </button>
            </div>
          </>
        ))}

      {view === "linked" && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>{A.linked}</span>
          <span aria-hidden="true">·</span>
          <button type="button" className="font-medium text-surface-400 hover:text-red-300" onClick={unlink} disabled={busy}>
            {A.unlink}
          </button>
        </p>
      )}

      {view === "restore" && (
        <>
          <p className="mt-2">{A.restoreIntro}</p>
          {status?.signed_in && !status.link_current && <LinkCardText update />}
          <button type="button" className="btn-secondary mt-3" disabled={busy} onClick={() => restore(null)}>
            {A.restore}
          </button>
        </>
      )}

      {view === "conflict" &&
        (dismissed ? (
          <p className="mt-2">{A.keptBrowser}</p>
        ) : (
          <>
            <p className="mt-2">{A.conflictIntro}</p>
            {status?.signed_in && !status.link_current && <LinkCardText update />}
            <div className="mt-3 grid gap-3 sm:grid-cols-2" role="group" aria-label={A.conflictIntro}>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => restore(A.confirmUseAccount)}>
                {A.useAccount}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() => {
                  setDismissed(true);
                }}
              >
                {A.keepBrowser}
              </button>
            </div>
          </>
        ))}

      {note && (
        <p className="mt-2" aria-live="polite">
          {note}
        </p>
      )}
    </section>
  );
}

/** This tab only: a restore just happened (read after the reload; nothing about the athlete). */
const RESTORED_KEY = "ft.account.restored";
/** How long after a restore the note shows (it survives the reload, and a double-run effect in development). */
const RESTORED_NOTE_MS = 30_000;

/** After a restore's reload: say it worked, and that a saved import needs importing again (D-119). */
function RestoredNote() {
  const [what, setWhat] = useState<{ import: boolean } | null>(null);
  useEffect(() => {
    try {
      const v = JSON.parse(window.sessionStorage.getItem(RESTORED_KEY) ?? "null") as { at?: unknown; import?: unknown } | null;
      setWhat(v && typeof v.at === "number" && Date.now() - v.at < RESTORED_NOTE_MS ? { import: v.import === true } : null);
    } catch {
      setWhat(null);
    }
  }, []);
  if (!what) return null;
  return (
    <p className="mt-2 text-green-300" aria-live="polite">
      {A.restored}
      {what.import ? ` ${A.importAgain}` : ""}
    </p>
  );
}
