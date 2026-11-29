"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BOARD_SOURCES,
  GROWING_ROOM,
  boardParams,
  formatRange,
  giftSnowboard,
  sizeSkateboard,
  sizeSnowboard,
  type Ability,
  type BoardParams,
  type BoardTab,
  type ShoeUnit,
  type SnowStyle,
  type SourceId,
  type WakeStyle,
} from "@/lib/tools/board-size";
import { parseBoardParams } from "@/lib/tools/board-size";
import { formatBoardRange, wakeBoardSize, WAKESURF_SOURCES } from "@/lib/tools/wakesurf";
import { getPartner } from "@/data/partners";
import { AffiliateDisclosure } from "@/components/affiliate/AffiliateDisclosure";
import { ShareBar } from "@/components/tools/ShareBar";

const input =
  "w-full rounded-lg border border-surface-600 bg-surface-800 px-3 py-2.5 text-white placeholder-surface-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20";
const label = "block text-sm text-surface-300";

function n(v: string): number | undefined {
  const x = Number(v);
  return v.trim() === "" || !Number.isFinite(x) ? undefined : x;
}

function SourceLink({ id }: { id: SourceId }) {
  const s = BOARD_SOURCES[id];
  return (
    <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline hover:text-accent-300">
      {s.label.split(":")[0]}
    </a>
  );
}

function HeightInputs({ heightIn, onChange, legend = "Height" }: { heightIn?: number; onChange: (v?: number) => void; legend?: string }) {
  const [ft, setFt] = useState(heightIn !== undefined ? String(Math.floor(heightIn / 12)) : "");
  const [inch, setInch] = useState(heightIn !== undefined ? String(heightIn % 12) : "");
  const update = (f: string, i: string) => {
    setFt(f);
    setInch(i);
    onChange(n(f) !== undefined ? (n(f) ?? 0) * 12 + (n(i) ?? 0) : undefined);
  };
  return (
    <fieldset>
      <legend className={label}>{legend}</legend>
      <div className="mt-1 flex gap-2">
        <input aria-label={`${legend}, feet`} type="number" inputMode="numeric" min={2} max={7} placeholder="ft" value={ft} onChange={(e) => update(e.target.value, inch)} className={input} />
        <input aria-label={`${legend}, inches`} type="number" inputMode="numeric" min={0} max={11} placeholder="in" value={inch} onChange={(e) => update(ft, e.target.value)} className={input} />
      </div>
    </fieldset>
  );
}

function ResultCard({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <div className="rounded-xl border border-surface-700 bg-surface-900/70 p-5" aria-live="polite">
      <p className="text-xs font-semibold uppercase tracking-wider text-accent-400">{title}</p>
      {children}
    </div>
  );
}

function RidgeTieIn() {
  const partner = getPartner("ridge-ramps");
  if (!partner || partner.status !== "active") return null;
  // Wording follows the partner's `experience` field: "ordered" may say "we chose / ours is on
  // order", never "we love ours".
  const copy =
    partner.experience === "own"
      ? "Building a backyard setup? Our kids skate a RIDGE Ramps half pipe at home."
      : partner.experience === "ordered"
        ? "Building a backyard setup? We chose a RIDGE Ramps half pipe for our kids; ours is on order."
        : null;
  if (!copy) return null;
  return (
    <div className="mt-6 space-y-3">
      <AffiliateDisclosure variant="single" partner={partner} />
      <p className="text-surface-300">
        {copy}{" "}
        <a href="/go/ridge-ramps?src=tool-board-size" target="_blank" rel="sponsored noopener" className="text-accent-400 underline hover:text-accent-300">
          See RIDGE Ramps
        </a>{" "}
        · <Link href="/partners/ridge-ramps" className="text-accent-400 underline hover:text-accent-300">Why we picked them</Link>
      </p>
    </div>
  );
}

function BoardSizeFinderInner({ initial }: { initial: BoardParams }) {
  const [state, setState] = useState<BoardParams>(initial);
  const [nickname, setNickname] = useState("");
  const set = <K extends keyof BoardParams>(key: K, value: BoardParams[K]) => setState((s) => ({ ...s, [key]: value }));

  const skate = useMemo(
    () =>
      state.tab === "skate"
        ? sizeSkateboard({
            age: state.age,
            heightIn: state.heightIn,
            ...(state.gift ? {} : { shoeSize: state.shoe, shoeUnit: state.shoe !== undefined ? state.unit : undefined }),
          })
        : null,
    [state]
  );
  const snow = useMemo(() => {
    if (state.tab !== "snow") return null;
    if (state.gift) return state.age !== undefined ? giftSnowboard(state.age, state.heightIn) : null;
    if (state.weightLb === undefined) return null;
    return sizeSnowboard({
      heightIn: state.heightIn,
      weightLb: state.weightLb,
      ability: state.ability,
      style: state.style,
      bootSize: state.boot,
      bootUnit: state.bootUnit,
    });
  }, [state]);
  const wake = useMemo(
    () => (state.tab === "wake" && state.weightLb !== undefined ? wakeBoardSize(state.weightLb, state.wakeStyle, { beginner: state.ability === "beginner" }) : null),
    [state]
  );

  const params = boardParams(state).toString();
  const who = nickname.trim() || "Rider";

  const tabs: { key: BoardTab; label: string }[] = [
    { key: "skate", label: "🛹 Skateboard" },
    { key: "snow", label: "🏂 Snowboard" },
    { key: "wake", label: "🏄 Wakesurf" },
  ];

  return (
    <div className="rounded-2xl border border-surface-700 bg-surface-800/50 p-4 sm:p-6">
      <div role="tablist" aria-label="Board type" className="grid grid-cols-3 gap-1 rounded-xl border border-surface-600 p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={state.tab === t.key}
            onClick={() => set("tab", t.key)}
            className={`rounded-lg px-2 py-2 text-sm font-medium transition-colors ${state.tab === t.key ? "bg-primary-500/20 text-primary-200" : "text-surface-300 hover:text-white"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {state.tab !== "wake" && (
        <label className="mt-4 flex items-center gap-3 text-sm text-surface-300">
          <input type="checkbox" checked={state.gift} onChange={(e) => set("gift", e.target.checked)} className="h-4 w-4 accent-cyan-500" />
          Buying as a gift? (only know their age and roughly how tall they are)
        </label>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className={label}>
          Nickname (optional, only shown on this screen)
          <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={24} placeholder="Rider" className={`mt-1 ${input}`} />
        </label>

        {(state.tab === "skate" || state.gift) && (
          <label className={label}>
            Age
            <input type="number" inputMode="numeric" min={2} max={99} value={state.age ?? ""} onChange={(e) => set("age", n(e.target.value))} className={`mt-1 ${input}`} />
          </label>
        )}

        {state.tab === "skate" && !state.gift && (
          <div>
            <label htmlFor="bsf-shoe" className={label}>Shoe size</label>
            <div className="mt-1 flex gap-2">
              <input id="bsf-shoe" type="number" inputMode="decimal" step={0.5} min={1} max={16} value={state.shoe ?? ""} onChange={(e) => set("shoe", n(e.target.value))} placeholder="e.g. 4" className={input} />
              <select aria-label="Shoe size unit" value={state.unit} onChange={(e) => set("unit", e.target.value as ShoeUnit)} className={`${input} w-auto`}>
                <option value="youth">US youth (Y)</option>
                <option value="mens">US men&apos;s</option>
                <option value="womens">US women&apos;s</option>
              </select>
            </div>
          </div>
        )}

        <HeightInputs key={state.tab + String(state.gift)} heightIn={state.heightIn} onChange={(v) => set("heightIn", v)} legend={state.gift ? "Rough height (optional)" : "Height"} />

        {(state.tab === "wake" || (state.tab === "snow" && !state.gift)) && (
          <label className={label}>
            Weight (lb)
            <input type="number" inputMode="numeric" min={20} max={350} value={state.weightLb ?? ""} onChange={(e) => set("weightLb", n(e.target.value))} className={`mt-1 ${input}`} />
          </label>
        )}

        {state.tab === "snow" && !state.gift && (
          <>
            <label className={label}>
              Ability
              <select value={state.ability} onChange={(e) => set("ability", e.target.value as Ability)} className={`mt-1 ${input}`}>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label className={label}>
              Riding style
              <select value={state.style} onChange={(e) => set("style", e.target.value as SnowStyle)} className={`mt-1 ${input}`}>
                <option value="all-mountain">All-mountain</option>
                <option value="park">Park / freestyle</option>
                <option value="powder">Powder / freeride</option>
              </select>
            </label>
            <div>
              <label htmlFor="bsf-boot" className={label}>Snowboard boot size (optional)</label>
              <div className="mt-1 flex gap-2">
                <input id="bsf-boot" type="number" inputMode="decimal" step={0.5} min={1} max={16} value={state.boot ?? ""} onChange={(e) => set("boot", n(e.target.value))} className={input} />
                <select aria-label="Boot size unit" value={state.bootUnit} onChange={(e) => set("bootUnit", e.target.value as "mens" | "womens")} className={`${input} w-auto`}>
                  <option value="mens">US men&apos;s</option>
                  <option value="womens">US women&apos;s</option>
                </select>
              </div>
            </div>
          </>
        )}

        {state.tab === "wake" && (
          <>
            <label className={label}>
              Board style
              <select value={state.wakeStyle} onChange={(e) => set("wakeStyle", e.target.value as WakeStyle)} className={`mt-1 ${input}`}>
                <option value="surf">Surf style</option>
                <option value="skim">Skim style</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </label>
            <label className={label}>
              Level
              <select value={state.ability} onChange={(e) => set("ability", e.target.value as Ability)} className={`mt-1 ${input}`}>
                <option value="beginner">Learning</option>
                <option value="intermediate">Getting up every time</option>
                <option value="advanced">Ropeless / advanced</option>
              </select>
            </label>
          </>
        )}
      </div>

      <div className="mt-6">
        {state.tab === "skate" && (
          <ResultCard title={`${who}'s deck width`}>
            {skate ? (
              <>
                {skate.overlap && (
                  <p className="mt-1 text-3xl font-bold text-white">
                    {formatRange(skate.overlap.range, "in")}
                    <span className="ml-2 align-middle text-sm font-normal text-surface-400">
                      {skate.overlap.charts} of {skate.overlap.of} charts agree
                    </span>
                  </p>
                )}
                <p className="mt-2 text-sm text-surface-300">
                  Spread across charts: <strong className="text-white">{formatRange(skate.spread, "in")}</strong>
                  {skate.category && <> · Size class: <strong className="text-white">{skate.category}</strong></>} · Deck length:{" "}
                  <strong className="text-white">{formatRange(skate.length.range, "in")}</strong> (<SourceLink id={skate.length.source} />)
                </p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">What each chart says</caption>
                    <thead>
                      <tr className="text-surface-400">
                        <th className="py-1 pr-3 font-medium">Chart</th>
                        <th className="py-1 pr-3 font-medium">Width</th>
                        <th className="py-1 font-medium">Matched on</th>
                      </tr>
                    </thead>
                    <tbody>
                      {skate.answers.map((a) => (
                        <tr key={a.source} className="border-t border-surface-700/60">
                          <td className="py-1.5 pr-3"><SourceLink id={a.source} /></td>
                          <td className="py-1.5 pr-3 text-white">
                            {formatRange(a.range, "in")}
                            {a.category ? ` (${a.category})` : ""}
                          </td>
                          <td className="py-1.5 text-surface-400">{a.matchedOn}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="mt-4 space-y-1 text-sm text-surface-300">
                  {skate.notes.map((note) => (
                    <li key={note.text}>
                      {note.text} (<SourceLink id={note.source} />)
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-1 text-surface-400">Enter an age, shoe size or height.</p>
            )}
          </ResultCard>
        )}

        {state.tab === "snow" && (
          <ResultCard title={`${who}'s snowboard length`}>
            {snow ? (
              <>
                <p className="mt-1 text-3xl font-bold text-white">{formatRange(snow.adjusted ?? snow.base, "cm")}</p>
                {snow.adjusted && (
                  <p className="text-sm text-surface-400">
                    Chart range {formatRange(snow.base, "cm")}, adjusted for style and ability:
                  </p>
                )}
                <ul className="mt-2 space-y-1 text-sm text-surface-300">
                  {snow.adjustments.map((a) => (
                    <li key={a.text}>{a.text} (<SourceLink id={a.source} />)</li>
                  ))}
                  {snow.lean && <li>{snow.lean.text} (<SourceLink id={snow.lean.source} />)</li>}
                </ul>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">What each chart says</caption>
                    <tbody>
                      {snow.answers.map((a) => (
                        <tr key={a.source} className="border-t border-surface-700/60 first:border-t-0">
                          <td className="py-1.5 pr-3"><SourceLink id={a.source} /></td>
                          <td className="py-1.5 pr-3 text-white">{formatRange(a.range, "cm")}</td>
                          <td className="py-1.5 text-surface-400">by {a.matchedOn}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {snow.width && (
                  <p className={`mt-4 rounded-lg p-3 text-sm ${snow.width.verdict === "wide" ? "bg-yellow-500/10 text-yellow-100" : "bg-surface-800 text-surface-300"}`}>
                    <strong className="text-white">Board width: </strong>
                    {snow.width.text}
                  </p>
                )}
                <p className="mt-3 text-sm text-surface-300">
                  {snow.heightRule.text}{" "}
                  ({snow.heightRule.sources.map((s, i) => (
                    <span key={s}>{i > 0 && ", "}<SourceLink id={s} /></span>
                  ))})
                </p>
                {(snow.kid || state.gift) && (
                  <p className="mt-2 text-sm text-surface-300">
                    <strong className="text-white">Growing room: </strong>
                    {GROWING_ROOM.text} (<SourceLink id="jonesSnow" />, <SourceLink id="burtonKidsSnow" />)
                  </p>
                )}
              </>
            ) : (
              <p className="mt-1 text-surface-400">{state.gift ? "Enter their age." : "Enter a weight (and height if you have it)."}</p>
            )}
          </ResultCard>
        )}

        {state.tab === "wake" && (
          <ResultCard title={`${who}'s wakesurf board`}>
            {wake ? (
              <>
                <p className="mt-1 text-3xl font-bold text-white">{formatBoardRange(wake.range)}</p>
                <p className="text-sm text-surface-400">{state.wakeStyle} style, from evo&apos;s chart by rider weight</p>
                <ul className="mt-3 space-y-1 text-sm text-surface-300">
                  {wake.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                  <li>Smaller wave behind your boat? Go toward the bigger end; big wakes support smaller boards.</li>
                </ul>
                <p className="mt-3 text-xs text-surface-500">
                  Source:{" "}
                  <a href={WAKESURF_SOURCES.evoBoard.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline">
                    {WAKESURF_SOURCES.evoBoard.label}
                  </a>
                  . Brand charts are per model; check the one for your board.
                </p>
              </>
            ) : (
              <p className="mt-1 text-surface-400">Enter the rider&apos;s weight.</p>
            )}
          </ResultCard>
        )}
      </div>

      {(skate || snow || wake) && (
        <div className="mt-5">
          <ShareBar
            resultPath={`/tools/board-size/result?${params}`}
            ogPath={`/tools/board-size/og?${params}`}
            title="Board sizes from ShredStack"
            text="Here are the board sizes the charts give. Made with the free Board Size Finder."
          />
          <p className="mt-2 text-xs text-surface-500">The link holds only the numbers you entered: no names.</p>
        </div>
      )}

      {state.tab === "skate" && <RidgeTieIn />}
    </div>
  );
}

/**
 * `readUrl`: on the landing page, prefill from the query string after mount (e.g. a link from
 * the homepage sizer) without making the page itself dynamic. Result pages pass `initial`.
 */
export function BoardSizeFinder({ initial, readUrl = false }: { initial: BoardParams; readUrl?: boolean }) {
  const [start, setStart] = useState(initial);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!readUrl || !window.location.search) return;
    setStart(parseBoardParams(new URLSearchParams(window.location.search)));
    setVersion(1);
  }, [readUrl]);
  return <BoardSizeFinderInner key={version} initial={start} />;
}
