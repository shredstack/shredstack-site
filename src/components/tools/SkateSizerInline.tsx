"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BOARD_SOURCES, formatRange, sizeSkateboard, type ShoeUnit } from "@/lib/tools/board-size";

const inputClass =
  "w-full rounded-lg border border-surface-600 bg-surface-800 px-3 py-2.5 text-white placeholder-surface-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20";

function num(value: string): number | undefined {
  const n = Number(value);
  return value.trim() === "" || !Number.isFinite(n) ? undefined : n;
}

/** Three inputs, instant answer: the fastest interaction on the homepage. */
export function SkateSizerInline() {
  const [age, setAge] = useState("8");
  const [shoe, setShoe] = useState("");
  const [unit, setUnit] = useState<ShoeUnit>("youth");
  const [heightFt, setHeightFt] = useState("");
  const [heightIn, setHeightIn] = useState("");

  const heightTotal =
    num(heightFt) !== undefined ? (num(heightFt) ?? 0) * 12 + (num(heightIn) ?? 0) : undefined;

  const result = useMemo(
    () =>
      sizeSkateboard({
        age: num(age),
        shoeSize: num(shoe),
        shoeUnit: num(shoe) !== undefined ? unit : undefined,
        heightIn: heightTotal,
      }),
    [age, shoe, unit, heightTotal]
  );

  const params = new URLSearchParams({ tab: "skate" });
  if (num(age) !== undefined) params.set("age", String(num(age)));
  if (num(shoe) !== undefined) {
    params.set("shoe", String(num(shoe)));
    params.set("unit", unit);
  }
  if (heightTotal !== undefined) params.set("h", String(heightTotal));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr] items-start">
      <form className="grid grid-cols-2 gap-4" onSubmit={(e) => e.preventDefault()} aria-label="Skateboard size inputs">
        <label className="col-span-2 sm:col-span-1 text-sm text-surface-300">
          Rider&apos;s age
          <input
            type="number"
            inputMode="numeric"
            min={2}
            max={99}
            value={age}
            onChange={(e) => setAge(e.target.value)}
            className={`mt-1 ${inputClass}`}
          />
        </label>
        <div className="col-span-2 sm:col-span-1 text-sm text-surface-300">
          <label htmlFor="inline-shoe">Shoe size (optional)</label>
          <div className="mt-1 flex gap-2">
            <input
              id="inline-shoe"
              type="number"
              inputMode="decimal"
              step={0.5}
              min={1}
              max={16}
              value={shoe}
              onChange={(e) => setShoe(e.target.value)}
              placeholder="e.g. 4"
              className={inputClass}
            />
            <select
              aria-label="Shoe size unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value as ShoeUnit)}
              className={`${inputClass} w-auto`}
            >
              <option value="youth">US youth (Y)</option>
              <option value="mens">US men&apos;s</option>
              <option value="womens">US women&apos;s</option>
            </select>
          </div>
        </div>
        <fieldset className="col-span-2 text-sm text-surface-300">
          <legend>Height (optional)</legend>
          <div className="mt-1 flex gap-2">
            <input
              aria-label="Height, feet"
              type="number"
              inputMode="numeric"
              min={2}
              max={7}
              value={heightFt}
              onChange={(e) => setHeightFt(e.target.value)}
              placeholder="ft"
              className={inputClass}
            />
            <input
              aria-label="Height, inches"
              type="number"
              inputMode="numeric"
              min={0}
              max={11}
              value={heightIn}
              onChange={(e) => setHeightIn(e.target.value)}
              placeholder="in"
              className={inputClass}
            />
          </div>
        </fieldset>
      </form>

      <div className="rounded-xl border border-surface-700 bg-surface-900/70 p-5" aria-live="polite">
        {result ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent-400">Deck width</p>
            {result.overlap && (
              <p className="mt-1 text-3xl font-bold text-white">
                {formatRange(result.overlap.range, "in")}
                <span className="ml-2 align-middle text-sm font-normal text-surface-400">
                  {result.overlap.charts} of {result.overlap.of} charts agree
                </span>
              </p>
            )}
            <p className="mt-2 text-sm text-surface-300">
              Full spread across charts: <strong className="text-white">{formatRange(result.spread, "in")}</strong>
              {result.category && <> · Size class: <strong className="text-white">{result.category}</strong></>}
              {" "}· Length: <strong className="text-white">{formatRange(result.length.range, "in")}</strong>
            </p>
            <p className="mt-3 text-xs text-surface-500">
              From {result.answers.map((a) => BOARD_SOURCES[a.source].label.split(":")[0]).join(", ")}. Charts disagree by
              up to half a shoe size, so this shows the honest range.
            </p>
          </>
        ) : (
          <p className="text-surface-400">Enter an age, shoe size or height to see a deck width.</p>
        )}
        <Link
          href={`/tools/board-size?${params.toString()}`}
          className="mt-4 inline-flex items-center text-sm font-medium text-accent-400 hover:text-accent-300"
        >
          See every chart, plus snowboard &amp; wakesurf sizes &rarr;
        </Link>
      </div>
    </div>
  );
}
