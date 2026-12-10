"use client";

import { useId, type ReactNode } from "react";

export const inputClass =
  "w-full rounded-lg border border-surface-600 bg-surface-800 px-3 py-3 text-lg text-white placeholder-surface-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30";
export const labelClass = "block text-sm font-medium text-surface-200";

export type TagKind = "official" | "community" | "ratio" | "estimate" | "design" | "history" | "reference" | "self_report";

const TAG_STYLE: Record<TagKind, string> = {
  history: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200",
  official: "border-amber-400/40 bg-amber-400/10 text-amber-200",
  community: "border-accent-400/40 bg-accent-400/10 text-accent-200",
  ratio: "border-surface-500 bg-surface-700/60 text-surface-200",
  estimate: "border-dashed border-rainbow-pink/60 bg-rainbow-pink/10 text-pink-200",
  design: "border-primary-400/40 bg-primary-400/10 text-primary-200",
  reference: "border-sky-400/40 bg-sky-400/10 text-sky-200",
  /** "You told us": a self-reported entry (Phase 2c). */
  self_report: "border-violet-400/40 bg-violet-400/10 text-violet-200",
};

/**
 * Every number on the page carries one of these (spec §9 acceptance). With `href` (a "Reference" badge's
 * link to its source on the methodology page) the badge is a link; without it, the markup is unchanged.
 */
export function Tag({ kind, children, href }: { kind: TagKind; children: ReactNode; href?: string }) {
  const className = `inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${TAG_STYLE[kind]}`;
  if (href) {
    return (
      <a href={href} className={`${className} underline-offset-2 hover:underline`}>
        {children}
      </a>
    );
  }
  return <span className={className}>{children}</span>;
}

export function NumberField({
  label,
  value,
  onChange,
  suffix,
  placeholder,
  decimal = false,
  hint,
  required = true,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  placeholder?: string;
  decimal?: boolean;
  hint?: string;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        {!required && <span className="font-normal text-surface-400"> (optional)</span>}
      </label>
      <div className="relative mt-1">
        <input
          id={id}
          type="text"
          inputMode={decimal ? "decimal" : "numeric"}
          pattern={decimal ? "[0-9]*[.,]?[0-9]*" : "[0-9]*"}
          autoComplete="off"
          enterKeyHint="next"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value.replace(",", "."))}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={`${inputClass} ${suffix ? "pr-14" : ""}`}
        />
        {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-surface-400">{suffix}</span>}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-surface-400">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Minutes and seconds as two numeric boxes: phone keypads have no ":" key. */
export function TimeField({ label, min, sec, onChange }: { label: string; min: string; sec: string; onChange: (min: string, sec: string) => void }) {
  const id = useId();
  return (
    <fieldset>
      <legend className={labelClass}>{label}</legend>
      <div className="mt-1 flex items-center gap-2">
        <label htmlFor={`${id}-m`} className="sr-only">
          Minutes
        </label>
        <input
          id={`${id}-m`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="mm"
          value={min}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 2), sec)}
          className={`${inputClass} w-24 text-center`}
        />
        <span className="text-2xl font-bold text-surface-400" aria-hidden="true">
          :
        </span>
        <label htmlFor={`${id}-s`} className="sr-only">
          Seconds
        </label>
        <input
          id={`${id}-s`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="ss"
          value={sec}
          onChange={(e) => onChange(min, e.target.value.replace(/\D/g, "").slice(0, 2))}
          className={`${inputClass} w-24 text-center`}
        />
      </div>
    </fieldset>
  );
}

export function SelectField<T extends string | number>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  hint?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <select
        id={id}
        value={String(value)}
        onChange={(e) => {
          const picked = options.find((o) => String(o.value) === e.target.value);
          if (picked) onChange(picked.value);
        }}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={`${inputClass} mt-1 appearance-none bg-[length:1.25rem] bg-[right_0.75rem_center] bg-no-repeat pr-10`}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='%2394a3b8'%3e%3cpath fill-rule='evenodd' d='M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z'/%3e%3c/svg%3e\")",
        }}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-surface-400">
          {hint}
        </p>
      )}
    </div>
  );
}

/** A two-or-three way segmented control (radio group). */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | undefined;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <fieldset>
      <legend className={labelClass}>{label}</legend>
      <div className="mt-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <label
            key={o.value}
            className={`flex cursor-pointer items-center justify-center rounded-lg border px-3 py-3 text-center text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-primary-500/40 ${
              value === o.value ? "border-accent-400 bg-accent-500/15 text-white" : "border-surface-600 bg-surface-800 text-surface-300 hover:border-surface-500"
            }`}
          >
            <input type="radio" name={id} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm text-surface-200">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 rounded border-surface-500 bg-surface-800 text-accent-500 focus:ring-2 focus:ring-accent-500/40"
      />
      <span>{children}</span>
    </label>
  );
}
