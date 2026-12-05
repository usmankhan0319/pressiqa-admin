"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError, errorMessage } from "./api";
import { useCan } from "./context";
import { formatDate, useUnsavedChanges } from "./hooks";
import { Icon } from "./icons";
import { useConfirm, useToast } from "./overlay";
import { Button, ErrorState, Notice, Skeleton } from "./ui";

/** Keys the API owns; never sent back in a create/update body. */
const READ_ONLY = new Set(["id", "createdAt", "updatedAt", "deletedAt", "createdBy", "updatedBy", "category", "tags", "publications", "caseStudy", "children", "author"]);
/** Fields that need content.publish to change (stripped for users without it). */
const PUBLISH_FIELDS = ["status", "publishedAt", "isApproved", "isVerified"];

export type RecordFormOptions<T> = {
  /** API path, e.g. "admin/services". */
  resource: string;
  /** Record id, or "new". */
  id: string;
  /** Admin list path, e.g. "/admin/services/". */
  basePath: string;
  defaults: T;
  /** Normalize the API record into the form shape (fill nulls, map relation shapes). */
  fromApi?: (raw: Record<string, unknown>) => T;
  /** Build the request body from the form (defaults to all non read-only keys). */
  toApi?: (form: T) => Record<string, unknown>;
  /** Client-side validation; return {field: message}. */
  validate?: (form: T) => Record<string, string>;
  entityLabel: string;
};

function stableStringify(v: unknown) {
  return JSON.stringify(v, (_k, val) => (val && typeof val === "object" && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b))) : val));
}

export function useRecordForm<T extends Record<string, unknown>>(o: RecordFormOptions<T>) {
  const isNew = o.id === "new";
  const can = useCan();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [form, setForm] = useState<T>(o.defaults);
  const [savedForm, setSavedForm] = useState<T>(o.defaults);
  const saved = useMemo(() => stableStringify(savedForm), [savedForm]);
  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [meta, setMeta] = useState<{ updatedAt?: string; createdAt?: string } | null>(null);
  const [tick, setTick] = useState(0);
  const { resource, id, fromApi } = o;

  useEffect(() => {
    if (isNew) return;
    const ctrl = new AbortController();
    api
      .get<Record<string, unknown>>(`${resource}/${id}`, { signal: ctrl.signal })
      .then((raw) => {
        const f = fromApi ? fromApi(raw) : (raw as T);
        setForm(f);
        setSavedForm(f);
        setMeta({ updatedAt: raw.updatedAt as string | undefined, createdAt: raw.createdAt as string | undefined });
        setLoadError(null);
        setLoading(false);
      })
      .catch((e) => {
        if ((e as Error).name === "AbortError") return;
        setLoadError(e);
        setLoading(false);
      });
    return () => ctrl.abort();
    // fromApi is a module-level function in every caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNew, resource, id, tick]);

  const dirty = useMemo(() => stableStringify(form) !== saved, [form, saved]);
  useUnsavedChanges(dirty && !saving);

  const set = <K extends keyof T>(k: K, v: T[K]) => setForm((f) => ({ ...f, [k]: v }));
  const patch = (p: Partial<T>) => setForm((f) => ({ ...f, ...p }));

  async function save(): Promise<boolean> {
    const local = o.validate?.(form) ?? {};
    if (Object.keys(local).length) {
      setErrors(local);
      toast.error("Some fields need attention.");
      return false;
    }
    setErrors({});
    setSaving(true);
    try {
      const build = (x: T) => (o.toApi ? o.toApi(x) : Object.fromEntries(Object.entries(x).filter(([k]) => !READ_ONLY.has(k))));
      let body = build(form);
      if (!isNew) {
        // PATCH only what changed, so untouched legacy data is never re-validated or rewritten.
        const before = build(savedForm);
        body = Object.fromEntries(Object.entries(body).filter(([k, v]) => stableStringify(v) !== stableStringify(before[k])));
      }
      if (!can("content.publish")) body = Object.fromEntries(Object.entries(body).filter(([k]) => !PUBLISH_FIELDS.includes(k)));
      const res = isNew ? await api.post<Record<string, unknown>>(o.resource, body) : await api.patch<Record<string, unknown>>(`${o.resource}/${o.id}`, body);
      const next = res && typeof res === "object" ? (o.fromApi ? o.fromApi(res) : (res as T)) : form;
      setForm(next);
      setSavedForm(next);
      if (res && typeof res === "object") setMeta({ updatedAt: res.updatedAt as string | undefined, createdAt: res.createdAt as string | undefined });
      toast.success(isNew ? `${o.entityLabel} created.` : "Changes saved.");
      if (isNew && res && typeof res === "object" && typeof res.id !== "undefined") {
        router.replace(`${o.basePath}${String(res.id)}/`);
      }
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.fieldErrors);
      if (e instanceof ApiError && e.status === 409) setErrors((x) => ({ ...x, ...e.fieldErrors, slug: x.slug ?? e.message }));
      toast.error(errorMessage(e));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    const ok = await confirm({ title: `Delete this ${o.entityLabel.toLowerCase()}?`, message: "It will be removed from the site and the admin." });
    if (!ok) return;
    try {
      await api.del(`${o.resource}/${o.id}`);
      setSavedForm(form);
      toast.success("Deleted.");
      router.replace(o.basePath);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return { form, setForm, set, patch, errors, setErrors, isNew, loading, loadError, reload: () => setTick((t) => t + 1), saving, dirty, save, remove, meta };
}

export type FrameState = {
  loading: boolean;
  loadError: unknown;
  reload: () => void;
  meta: { updatedAt?: string; createdAt?: string } | null;
  dirty: boolean;
  isNew: boolean;
  saving: boolean;
  errors: Record<string, string>;
  save: () => Promise<boolean>;
  remove: () => Promise<void>;
};

/** Header + action bar shared by every editor. */
export function EditorFrame({
  title,
  backHref,
  backLabel,
  form,
  children,
  canDelete = true,
  actions,
}: {
  title: string;
  backHref: string;
  backLabel: string;
  form: FrameState;
  children: ReactNode;
  canDelete?: boolean;
  actions?: ReactNode;
}) {
  const can = useCan();
  const writable = can("content.write");
  if (form.loading)
    return (
      <div aria-busy="true">
        <Skeleton className="mb-3 h-3 w-24" />
        <Skeleton className="mb-8 h-9 w-80" />
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <Skeleton className="h-96" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  if (form.loadError)
    return (
      <div className="a-card">
        <ErrorState error={form.loadError} onRetry={form.reload} />
      </div>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void form.save();
      }}
      noValidate
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link href={backHref} className="mb-2 inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-fg">
            <Icon name="chevronLeft" size={13} /> {backLabel}
          </Link>
          <h1 className="truncate font-display text-[30px] leading-[1.1] text-fg sm:text-[34px]">{title}</h1>
          {form.meta?.updatedAt && <p className="mt-1 text-[12px] text-muted">Last saved {formatDate(form.meta.updatedAt, true)}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {form.dirty && <span className="text-[12px] text-[var(--a-warn)]">Unsaved changes</span>}
          {actions}
          {!form.isNew && canDelete && can("content.delete") && (
            <Button variant="danger" icon="trash" onClick={form.remove}>
              Delete
            </Button>
          )}
          {writable && (
            <Button type="submit" variant="primary" loading={form.saving} disabled={!form.dirty && !form.isNew}>
              {form.isNew ? "Create" : "Save changes"}
            </Button>
          )}
        </div>
      </div>
      {!writable && (
        <Notice tone="info" className="mb-5">
          Read-only: your role can view content but not edit it.
        </Notice>
      )}
      {Object.keys(form.errors).length > 0 && (
        <Notice tone="danger" className="mb-5">
          <span role="alert">
            Please fix: {Object.entries(form.errors)
              .slice(0, 4)
              .map(([k, v]) => `${k} – ${v}`)
              .join("; ")}
          </span>
        </Notice>
      )}
      <fieldset disabled={!writable} className="min-w-0">
        {children}
      </fieldset>
    </form>
  );
}
