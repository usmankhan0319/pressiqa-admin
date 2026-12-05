"use client";

import { useId, type ReactNode } from "react";
import { Field } from "./ui";

/* Shared inputs for the advanced CMS screens (theme, animation, header/footer, builder style panel). */

export const HEX_RE = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/** WCAG relative luminance of `#rrggbb[aa]` (alpha ignored). */
export function luminance(hex: string): number | null {
  if (!HEX_RE.test(hex)) return null;
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function contrastRatio(a: string, b: string): number | null {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return null;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function ColorField({ label, value, onChange, disabled, hint, warning }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; hint?: ReactNode; warning?: string | null }) {
  const id = useId();
  const valid = HEX_RE.test(value);
  return (
    <Field label={label} htmlFor={id} error={!valid ? "Use a hex colour: #rrggbb or #rrggbbaa." : (warning ?? undefined)} hint={hint}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-line bg-night-2 p-1 disabled:cursor-not-allowed"
          value={valid ? value.slice(0, 7) : "#000000"}
          disabled={disabled}
          onChange={(e) => onChange(value.length === 9 && valid ? e.target.value + value.slice(7) : e.target.value)}
        />
        <input id={id} className="a-input font-mono" value={value} onChange={(e) => onChange(e.target.value.trim())} disabled={disabled} maxLength={9} aria-invalid={!valid || undefined} spellCheck={false} />
      </div>
    </Field>
  );
}

export function RangeField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = "",
  disabled,
  hint,
  format,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  hint?: ReactNode;
  format?: (v: number) => string;
}) {
  const id = useId();
  const shown = format ? format(value) : `${value}${unit}`;
  return (
    <Field label={label} htmlFor={id} hint={hint} aside={<span className="tabular-nums text-fg-2">{shown}</span>}>
      <input
        id={id}
        type="range"
        className="w-full accent-[var(--a-accent)]"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : min}
        disabled={disabled}
        aria-valuetext={shown}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </Field>
  );
}

/** Segmented radio group for small enums. */
export function Segmented<T extends string>({ label, value, onChange, options, disabled }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; disabled?: boolean }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-labelledby={id}>
      <p id={id} className="a-label">
        {label}
      </p>
      <div className="inline-flex max-w-full flex-wrap gap-0.5 rounded-md border border-line bg-night-2 p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={
              value === o.value
                ? "h-7 rounded-[5px] bg-raised px-2.5 text-[12.5px] font-medium text-fg shadow-[inset_0_0_0_1px_var(--a-line-strong)]"
                : "h-7 rounded-[5px] px-2.5 text-[12.5px] text-muted hover:text-fg disabled:opacity-50"
            }
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Public-site preview iframe that can be reloaded by bumping `version`. */
export function PreviewFrame({ src, version, title, onLoad, frameRef, className }: { src: string | null; version: number; title: string; onLoad?: () => void; frameRef?: React.Ref<HTMLIFrameElement>; className?: string }) {
  if (!src)
    return <div className="grid h-full min-h-[420px] place-items-center rounded-md border border-dashed border-line p-6 text-center text-[13px] text-muted">Preview is not available yet.</div>;
  return (
    <iframe
      key={version}
      ref={frameRef}
      src={src}
      title={title}
      onLoad={onLoad}
      className={className ?? "h-full min-h-[560px] w-full rounded-md border border-line bg-white"}
      sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
    />
  );
}
