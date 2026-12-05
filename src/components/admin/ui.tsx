"use client";

import Link from "next/link";
import {
  forwardRef,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Icon, type IconName } from "./icons";
import type { ContentStatus, LeadStatus, PageMeta } from "./types";
import { LEAD_STATUS_LABEL } from "./types";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ── buttons ───────────────────────────── */

type Variant = "primary" | "accent" | "secondary" | "ghost" | "danger";
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: "md" | "sm";
  icon?: IconName;
  iconOnly?: boolean;
  loading?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = "secondary", size = "md", icon, iconOnly, loading, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx("a-btn", `a-btn-${variant}`, size === "sm" && "a-btn-sm", iconOnly && "a-btn-icon", className)}
      {...rest}
    >
      {loading ? <Spinner size={14} /> : icon ? <Icon name={icon} size={size === "sm" ? 14 : 15} /> : null}
      {iconOnly ? null : children}
    </button>
  );
});

export function ButtonLink({
  href,
  variant = "secondary",
  size = "md",
  icon,
  children,
  className,
  external,
  ...rest
}: { href: string; variant?: Variant; size?: "md" | "sm"; icon?: IconName; children: ReactNode; className?: string; external?: boolean; "aria-label"?: string }) {
  const cls = cx("a-btn", `a-btn-${variant}`, size === "sm" && "a-btn-sm", className);
  if (external)
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls} {...rest}>
        {icon && <Icon name={icon} size={size === "sm" ? 14 : 15} />}
        {children}
      </a>
    );
  return (
    <Link href={href} className={cls} {...rest}>
      {icon && <Icon name={icon} size={size === "sm" ? 14 : 15} />}
      {children}
    </Link>
  );
}

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={cx("animate-spin motion-reduce:animate-none", className)} aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/* ── form fields ───────────────────────────── */

export function Field({
  label,
  hint,
  error,
  children,
  className,
  htmlFor,
  required,
  aside,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
  required?: boolean;
  aside?: ReactNode;
}) {
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="a-label">
          {label}
          {required && (
            <span className="ml-0.5 text-[var(--a-gold)]" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {aside && <span className="text-[11.5px] text-muted">{aside}</span>}
      </div>
      {children}
      {error ? (
        <p className="a-error" role="alert" id={htmlFor ? `${htmlFor}-d` : undefined}>
          {error}
        </p>
      ) : hint ? (
        <p className="a-hint" id={htmlFor ? `${htmlFor}-d` : undefined}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type Common = { label: ReactNode; hint?: ReactNode; error?: string; className?: string; aside?: ReactNode };

export function TextInput({ label, hint, error, className, aside, id, required, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={fid} required={required} aside={aside}>
      <input
        id={fid}
        className="a-input"
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${fid}-d` : undefined}
        required={required}
        {...rest}
      />
    </Field>
  );
}

export function TextArea({ label, hint, error, className, aside, id, required, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={fid} required={required} aside={aside}>
      <textarea
        id={fid}
        className="a-textarea"
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${fid}-d` : undefined}
        required={required}
        {...rest}
      />
    </Field>
  );
}

export function SelectInput({
  label,
  hint,
  error,
  className,
  aside,
  id,
  options,
  placeholder,
  ...rest
}: Common & SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={fid} aside={aside}>
      <select id={fid} className="a-select" aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${fid}-d` : undefined} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
}) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={cx("flex items-start gap-3", disabled && "opacity-60")}>
      <button
        id={fid}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${fid}-desc` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:cursor-not-allowed",
          checked ? "border-[var(--a-accent)] bg-[var(--a-accent)]" : "border-line-strong bg-night-2",
        )}
      >
        <span
          className={cx(
            "inline-block size-3.5 rounded-full bg-fg shadow transition-transform motion-reduce:transition-none",
            checked ? "translate-x-[18px]" : "translate-x-[2px]",
          )}
        />
        <span className="sr-only">{typeof label === "string" ? label : "Toggle"}</span>
      </button>
      <div className="min-w-0">
        <label htmlFor={fid} className="block cursor-pointer text-[13.5px] font-medium text-fg">
          {label}
        </label>
        {description && (
          <p id={`${fid}-desc`} className="mt-0.5 text-[12px] text-muted">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

export const SearchInput = forwardRef<HTMLInputElement, { value: string; onChange: (v: string) => void; placeholder?: string; label?: string; className?: string }>(
  function SearchInput({ value, onChange, placeholder = "Search…", label = "Search", className }, ref) {
    return (
      <div className={cx("relative", className)}>
        <label className="sr-only" htmlFor="admin-list-search">
          {label}
        </label>
        <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          ref={ref}
          id="admin-list-search"
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="a-input pl-9"
          autoComplete="off"
        />
      </div>
    );
  },
);

/* ── badges ───────────────────────────── */

type Tone = "neutral" | "gold" | "accent" | "success" | "warn" | "danger";
const toneCls: Record<Tone, string> = {
  neutral: "border-line-strong text-fg-2 bg-white/[0.03]",
  gold: "border-[color-mix(in_srgb,var(--a-gold)_40%,transparent)] text-gold-2 bg-[color-mix(in_srgb,var(--a-gold)_10%,transparent)]",
  accent: "border-[color-mix(in_srgb,var(--a-accent)_45%,transparent)] text-accent-2 bg-[color-mix(in_srgb,var(--a-accent)_12%,transparent)]",
  success: "border-[color-mix(in_srgb,var(--a-success)_40%,transparent)] text-[#9fdcbc] bg-[color-mix(in_srgb,var(--a-success)_10%,transparent)]",
  warn: "border-[color-mix(in_srgb,var(--a-warn)_40%,transparent)] text-[#ecca8a] bg-[color-mix(in_srgb,var(--a-warn)_10%,transparent)]",
  danger: "border-[color-mix(in_srgb,var(--a-danger)_40%,transparent)] text-[#f3a29c] bg-[color-mix(in_srgb,var(--a-danger)_10%,transparent)]",
};

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cx("inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2 text-[11.5px] font-medium", toneCls[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

const statusTone: Record<ContentStatus, Tone> = { draft: "neutral", scheduled: "accent", published: "success", archived: "warn" };
export function StatusBadge({ status }: { status: ContentStatus | string }) {
  const s = status as ContentStatus;
  return (
    <Badge tone={statusTone[s] ?? "neutral"} dot>
      {String(status).charAt(0).toUpperCase() + String(status).slice(1)}
    </Badge>
  );
}

const leadTone: Record<LeadStatus, Tone> = { new: "gold", contacted: "accent", qualified: "accent", in_progress: "warn", converted: "success", closed: "neutral" };
export function LeadStatusBadge({ status }: { status: LeadStatus | string }) {
  const s = status as LeadStatus;
  return (
    <Badge tone={leadTone[s] ?? "neutral"} dot>
      {LEAD_STATUS_LABEL[s] ?? String(status)}
    </Badge>
  );
}

/* ── layout ───────────────────────────── */

export function PageHeader({ title, eyebrow, description, actions }: { title: string; eyebrow?: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">{eyebrow}</p>}
        <h1 className="font-display text-[32px] leading-[1.1] text-fg sm:text-[36px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[13.5px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, description, actions, children, className, bodyClassName }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cx("a-card", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            {title && <h2 className="text-[14px] font-semibold text-fg">{title}</h2>}
            {description && <p className="mt-0.5 text-[12.5px] text-muted">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Notice({ tone = "info", children, className }: { tone?: "info" | "warn" | "danger" | "gold"; children: ReactNode; className?: string }) {
  const map = {
    info: "border-[color-mix(in_srgb,var(--a-accent)_35%,transparent)] bg-[color-mix(in_srgb,var(--a-accent)_7%,transparent)] text-fg-2",
    warn: "border-[color-mix(in_srgb,var(--a-warn)_35%,transparent)] bg-[color-mix(in_srgb,var(--a-warn)_7%,transparent)] text-fg-2",
    danger: "border-[color-mix(in_srgb,var(--a-danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--a-danger)_8%,transparent)] text-fg-2",
    gold: "border-[color-mix(in_srgb,var(--a-gold)_35%,transparent)] bg-[color-mix(in_srgb,var(--a-gold)_7%,transparent)] text-fg-2",
  } as const;
  const icon: IconName = tone === "info" ? "info" : tone === "gold" ? "star" : "alert";
  return (
    <div className={cx("flex gap-2.5 rounded-md border px-3.5 py-2.5 text-[13px]", map[tone], className)}>
      <Icon name={icon} size={15} className="mt-[2px] shrink-0 opacity-80" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function EmptyState({ title, description, action, icon = "file" }: { title: string; description?: ReactNode; action?: ReactNode; icon?: IconName }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 grid size-11 place-items-center rounded-lg border border-line bg-raised text-muted">
        <Icon name={icon} size={20} />
      </span>
      <p className="text-[14.5px] font-medium text-fg">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : "Something went wrong.";
  const status = (error as { status?: number } | null)?.status;
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center" role="alert">
      <span className="mb-4 grid size-11 place-items-center rounded-lg border border-[color-mix(in_srgb,var(--a-danger)_40%,transparent)] text-[var(--a-danger)]">
        <Icon name="alert" size={20} />
      </span>
      <p className="text-[14.5px] font-medium text-fg">{status === 403 ? "You do not have access to this" : status === 404 ? "Not available yet" : "Could not load this"}</p>
      <p className="mt-1 max-w-md text-[13px] text-muted">{msg}</p>
      {onRetry && (
        <Button className="mt-5" size="sm" icon="refresh" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("a-skeleton", className)} aria-hidden="true" />;
}

export function TableSkeleton({ rows = 6, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-3 p-5" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-4">
          {Array.from({ length: cols }).map((__, j) => (
            <Skeleton key={j} className={cx("h-4", j === 0 ? "flex-[2]" : "flex-1")} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function Pagination({ meta, onPage }: { meta?: PageMeta; onPage: (p: number) => void }) {
  if (!meta || meta.total === 0) return null;
  const from = (meta.page - 1) * meta.pageSize + 1;
  const to = Math.min(meta.total, meta.page * meta.pageSize);
  return (
    <nav className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[12.5px] text-muted" aria-label="Pagination">
      <span>
        {from.toLocaleString()}–{to.toLocaleString()} of {meta.total.toLocaleString()}
      </span>
      <div className="flex items-center gap-1.5">
        <Button size="sm" variant="ghost" icon="chevronLeft" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} aria-label="Previous page">
          Prev
        </Button>
        <span className="px-1.5 tabular-nums text-fg-2">
          {meta.page} / {meta.totalPages}
        </span>
        <Button size="sm" variant="ghost" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)} aria-label="Next page">
          Next
          <Icon name="chevronRight" size={14} />
        </Button>
      </div>
    </nav>
  );
}

/** Sortable column header button. */
export function SortHeader({ label, field, sort, order, onSort }: { label: string; field: string; sort?: string; order?: "asc" | "desc"; onSort: (field: string) => void }) {
  const active = sort === field;
  return (
    <button
      type="button"
      onClick={() => onSort(field)}
      className={cx("inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-fg", active && "text-fg")}
      aria-label={`Sort by ${label}${active ? (order === "asc" ? ", ascending" : ", descending") : ""}`}
    >
      {label}
      <Icon name={active && order === "asc" ? "chevronUp" : "chevronDown"} size={12} className={active ? "opacity-100" : "opacity-35"} />
    </button>
  );
}

/** Simple segmented tabs. */
export function Tabs<T extends string>({ value, onChange, tabs, label }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-md border border-line bg-night-2 p-0.5 a-scroll-thin">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          type="button"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cx(
            "h-8 whitespace-nowrap rounded-[5px] px-3.5 text-[13px] font-medium transition-colors",
            value === t.value ? "bg-raised text-fg shadow-[inset_0_0_0_1px_var(--a-line-strong)]" : "text-muted hover:text-fg",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[150px_1fr] sm:gap-4">
      <dt className="text-[12.5px] text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-[13.5px] text-fg">{children ?? "—"}</dd>
    </div>
  );
}
