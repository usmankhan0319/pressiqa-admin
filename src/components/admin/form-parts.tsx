"use client";

import { useId, useState } from "react";
import { useCan } from "./context";
import { fromLocalInput, SLUG_RE, slugify, toLocalInput } from "./hooks";
import { Icon } from "./icons";
import { ImageField } from "./media";
import { siteHref } from "./site-url";
import type { ContentStatus, StatValue } from "./types";
import { Button, Card, cx, Field, Notice, SelectInput, TextArea, TextInput } from "./ui";

const SITE_ORIGIN = "https://pressiqa.com";

/* ── slug ───────────────────────────── */

export function validateSlug(v: string): string | undefined {
  if (!v) return "A slug is required.";
  if (v.length > 200) return "Keep the slug under 200 characters.";
  if (!SLUG_RE.test(v)) return "Use lowercase letters, numbers and single hyphens only.";
  return undefined;
}

/**
 * Slug input that follows the title until the user edits it by hand.
 * `locked` (slug was touched or the record exists) stops auto-generation.
 */
export function SlugField({
  value,
  onChange,
  locked,
  onLock,
  prefix,
  error,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  locked: boolean;
  onLock: () => void;
  prefix?: string;
  error?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const local = value ? validateSlug(value) : undefined;
  return (
    <Field
      label="Slug"
      htmlFor={id}
      error={error ?? local}
      hint={locked ? "Changing the slug changes the public URL." : "Generated from the title. Edit to override."}
      required
    >
      <div className="flex min-w-0 items-stretch overflow-hidden rounded-md border border-line-strong bg-night-2 focus-within:border-[var(--a-accent)]">
        {prefix && <span className="hidden shrink-0 items-center border-r border-line px-2.5 text-[12.5px] text-muted sm:flex">{prefix}</span>}
        <input
          id={id}
          className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-[14px] text-fg outline-none"
          value={value}
          disabled={disabled}
          aria-invalid={error || local ? true : undefined}
          onChange={(e) => {
            onLock();
            onChange(e.target.value.toLowerCase().replace(/\s+/g, "-"));
          }}
          onBlur={(e) => onChange(slugify(e.target.value))}
        />
      </div>
    </Field>
  );
}

/* ── SEO panel ───────────────────────────── */

function Counter({ n, ideal, max }: { n: number; ideal: [number, number]; max: number }) {
  const tone = n === 0 ? "text-muted" : n > max ? "text-[var(--a-danger)]" : n >= ideal[0] && n <= ideal[1] ? "text-[var(--a-success)]" : "text-[var(--a-warn)]";
  return (
    <span className={cx("tabular-nums", tone)}>
      {n}/{ideal[1]}
    </span>
  );
}

export function SeoPanel({
  seoTitle,
  seoDescription,
  ogImage,
  fallbackTitle,
  fallbackDescription,
  path,
  onChange,
  errors = {},
  disabled,
}: {
  seoTitle: string | null;
  seoDescription: string | null;
  ogImage: string | null;
  fallbackTitle: string;
  fallbackDescription?: string | null;
  path: string;
  onChange: (patch: { seoTitle?: string | null; seoDescription?: string | null; ogImage?: string | null }) => void;
  errors?: Record<string, string>;
  disabled?: boolean;
}) {
  const t = seoTitle ?? "";
  const d = seoDescription ?? "";
  const shownTitle = (t || fallbackTitle || "Untitled").trim();
  const shownDesc = (d || fallbackDescription || "").trim();
  const crumbs = path.replace(/^\/|\/$/g, "").split("/").filter(Boolean);
  return (
    <Card title="Search & social" description="How this page appears in Google and when shared.">
      <div className="space-y-4">
        <TextInput
          label="SEO title"
          value={t}
          maxLength={300}
          onChange={(e) => onChange({ seoTitle: e.target.value || null })}
          placeholder={fallbackTitle}
          aside={<Counter n={t.length} ideal={[30, 60]} max={70} />}
          hint="Aim for 30–60 characters. Falls back to the title."
          error={errors.seoTitle}
          disabled={disabled}
        />
        <TextArea
          label="Meta description"
          value={d}
          maxLength={500}
          rows={3}
          onChange={(e) => onChange({ seoDescription: e.target.value || null })}
          aside={<Counter n={d.length} ideal={[120, 160]} max={170} />}
          hint="Aim for 120–160 characters: what the reader gets and why it matters."
          error={errors.seoDescription}
          disabled={disabled}
        />
        <ImageField label="Social share image (og:image)" value={ogImage} onChange={(v) => onChange({ ogImage: v })} hint="1200×630 works best." error={errors.ogImage} disabled={disabled} aspect="aspect-[1200/630]" />

        <div>
          <p className="a-label">Google preview</p>
          <div className="rounded-md border border-line bg-[#0b0e14] p-4" aria-label="Search result preview">
            <div className="flex items-center gap-2.5">
              <span className="grid size-7 place-items-center rounded-full bg-white/10 font-display text-[14px] text-gold">P</span>
              <div className="min-w-0 leading-tight">
                <p className="text-[13px] text-[#dadce0]">Pressiqa</p>
                <p className="truncate text-[12px] text-[#bdc1c6]">
                  {SITE_ORIGIN.replace("https://", "")}
                  {crumbs.length ? ` › ${crumbs.join(" › ")}` : ""}
                </p>
              </div>
            </div>
            <p className="mt-2 line-clamp-1 text-[19px] leading-snug text-[#99c3ff]">
              {shownTitle.length > 60 ? `${shownTitle.slice(0, 58)}…` : shownTitle}
              {shownTitle.toLowerCase().includes("pressiqa") ? "" : " | Pressiqa"}
            </p>
            <p className="mt-1 line-clamp-2 text-[13.5px] leading-[1.55] text-[#bdc1c6]">
              {shownDesc ? (shownDesc.length > 160 ? `${shownDesc.slice(0, 157)}…` : shownDesc) : <span className="italic text-[#8a8f98]">Add a meta description. Google may otherwise pick text from the page.</span>}
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ── publish panel ───────────────────────────── */

export function PublishPanel({
  status,
  publishedAt,
  onChange,
  errors = {},
  viewHref,
  extra,
}: {
  status: ContentStatus;
  publishedAt: string | null;
  onChange: (patch: { status?: ContentStatus; publishedAt?: string | null }) => void;
  errors?: Record<string, string>;
  viewHref?: string | null;
  extra?: React.ReactNode;
}) {
  const can = useCan();
  const allowed = can("content.publish");
  return (
    <Card title="Publishing">
      <div className="space-y-4">
        {!allowed && (
          <Notice tone="info">
            Your role can save drafts but not publish, schedule or archive. Ask a Content Manager or Administrator to publish.
          </Notice>
        )}
        <SelectInput
          label="Status"
          value={status}
          disabled={!allowed}
          onChange={(e) => {
            const s = e.target.value as ContentStatus;
            const patch: { status: ContentStatus; publishedAt?: string | null } = { status: s };
            if (s === "published" && !publishedAt) patch.publishedAt = new Date().toISOString();
            onChange(patch);
          }}
          options={[
            { value: "draft", label: "Draft" },
            { value: "published", label: "Published" },
            { value: "scheduled", label: "Scheduled" },
            { value: "archived", label: "Archived" },
          ]}
          error={errors.status}
        />
        <TextInput
          label={status === "scheduled" ? "Publish on" : "Publish date"}
          type="datetime-local"
          value={toLocalInput(publishedAt)}
          disabled={!allowed}
          onChange={(e) => onChange({ publishedAt: fromLocalInput(e.target.value) })}
          hint={
            status === "scheduled"
              ? "Goes live automatically at this time (your local timezone)."
              : status === "published"
                ? "Shown as the publish date. A future date keeps it hidden until then."
                : "Optional until you publish."
          }
          error={errors.publishedAt ?? (status === "scheduled" && !publishedAt ? "Pick a date and time for scheduled content." : undefined)}
        />
        {extra}
        {viewHref && (
          <a href={siteHref(viewHref)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[13px] text-accent-2 hover:underline">
            <Icon name="external" size={14} /> View on site
          </a>
        )}
      </div>
    </Card>
  );
}

/* ── value/label list (hero stats, results, settings stats) ───────────────────────────── */

export function StatListEditor({
  label,
  value,
  onChange,
  hint,
  disabled,
  valuePlaceholder = "2,500+",
  labelPlaceholder = "Clients served",
}: {
  label: string;
  value: StatValue[];
  onChange: (v: StatValue[]) => void;
  hint?: string;
  disabled?: boolean;
  valuePlaceholder?: string;
  labelPlaceholder?: string;
}) {
  const set = (i: number, patch: Partial<StatValue>) => onChange(value.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  return (
    <fieldset disabled={disabled}>
      <legend className="a-label">{label}</legend>
      <div className="space-y-2">
        {value.map((s, i) => (
          <div key={i} className="flex items-center gap-2">
            <input className="a-input w-32 shrink-0" value={s.value} onChange={(e) => set(i, { value: e.target.value })} placeholder={valuePlaceholder} aria-label={`${label} ${i + 1} value`} />
            <input className="a-input min-w-0 flex-1" value={s.label} onChange={(e) => set(i, { label: e.target.value })} placeholder={labelPlaceholder} aria-label={`${label} ${i + 1} label`} />
            <ReorderButtons index={i} count={value.length} onMove={(to) => onChange(move(value, i, to))} label={`${label} ${i + 1}`} />
            <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label={`Remove ${label} ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))} />
          </div>
        ))}
        <Button size="sm" icon="plus" onClick={() => onChange([...value, { value: "", label: "" }])}>
          Add
        </Button>
      </div>
      {hint && <p className="a-hint">{hint}</p>}
    </fieldset>
  );
}

/* ── list of strings (paragraphs) ───────────────────────────── */

export function StringListEditor({ label, value, onChange, addLabel = "Add paragraph", rows = 2 }: { label: string; value: string[]; onChange: (v: string[]) => void; addLabel?: string; rows?: number }) {
  return (
    <fieldset>
      <legend className="a-label">{label}</legend>
      <div className="space-y-2">
        {value.map((t, i) => (
          <div key={i} className="flex items-start gap-2">
            <textarea className="a-textarea min-h-0 flex-1" rows={rows} value={t} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`${label} ${i + 1}`} />
            <div className="flex flex-col gap-1">
              <ReorderButtons index={i} count={value.length} onMove={(to) => onChange(move(value, i, to))} label={`${label} ${i + 1}`} />
              <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label={`Remove ${label} ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))} />
            </div>
          </div>
        ))}
        <Button size="sm" icon="plus" onClick={() => onChange([...value, ""])}>
          {addLabel}
        </Button>
      </div>
    </fieldset>
  );
}

/* ── reorder helpers ───────────────────────────── */

export function move<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length) return arr;
  const next = arr.slice();
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

export function ReorderButtons({ index, count, onMove, label, disabled }: { index: number; count: number; onMove: (to: number) => void; label: string; disabled?: boolean }) {
  return (
    <span className="inline-flex shrink-0">
      <Button size="sm" variant="ghost" iconOnly icon="arrowUp" aria-label={`Move ${label} up`} disabled={disabled || index === 0} onClick={() => onMove(index - 1)} />
      <Button size="sm" variant="ghost" iconOnly icon="arrowDown" aria-label={`Move ${label} down`} disabled={disabled || index === count - 1} onClick={() => onMove(index + 1)} />
    </span>
  );
}

/* ── JSON textarea with validation ───────────────────────────── */

export function JsonEditor<T>({ label, value, onChange, validate, rows = 18, hint }: { label: string; value: T; onChange: (v: T) => void; validate?: (v: unknown) => string | null; rows?: number; hint?: string }) {
  const [text, setText] = useState(() => JSON.stringify(value, null, 2));
  const [err, setErr] = useState<string | null>(null);
  const id = useId();
  return (
    <Field label={label} htmlFor={id} error={err ?? undefined} hint={hint ?? "Changes apply when the JSON is valid."}>
      <textarea
        id={id}
        className="a-textarea font-mono text-[12.5px]"
        rows={rows}
        spellCheck={false}
        value={text}
        aria-invalid={err ? true : undefined}
        onChange={(e) => {
          setText(e.target.value);
          try {
            const parsed = JSON.parse(e.target.value) as unknown;
            const problem = validate?.(parsed) ?? null;
            setErr(problem);
            if (!problem) onChange(parsed as T);
          } catch (ex) {
            setErr(`Invalid JSON: ${(ex as Error).message}`);
          }
        }}
      />
    </Field>
  );
}
