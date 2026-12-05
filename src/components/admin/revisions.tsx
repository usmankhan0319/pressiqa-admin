"use client";

import { useState, type ReactNode } from "react";
import { api, errorMessage } from "./api";
import { ENTITY_MODULE, type EntityType, type Revision, type RevisionCompare, type RevisionState } from "./cms-types";
import { useCan } from "./context";
import { formatDate, fromLocalInput, timeAgo, toLocalInput, useApi } from "./hooks";
import { Drawer, Modal, useConfirm, useToast } from "./overlay";
import { siteHref } from "./site-url";
import type { Permission } from "./types";
import { Badge, Button, cx, EmptyState, ErrorState, Notice, Spinner, TextInput } from "./ui";

/* Draft / preview / publish / schedule workflow and version history (CMS_API_CONTRACT.md §2). */

/** `can` for the permission module that guards an entity type (theme + site_chrome use theme.manage for edit and publish). */
export function useEntityCan(entityType: EntityType) {
  const can = useCan();
  const m = ENTITY_MODULE[entityType];
  const chk = (a: string) => can(`${m}.${a}` as Permission);
  if (m === "theme") return { view: chk("view"), edit: chk("manage"), publish: chk("manage") };
  return { view: chk("view"), edit: chk("edit"), publish: chk("publish") };
}

const stateTone: Record<RevisionState, "neutral" | "accent" | "success" | "warn"> = { draft: "warn", scheduled: "accent", published: "success", superseded: "neutral" };
export function RevisionStateBadge({ state }: { state: RevisionState | string }) {
  return (
    <Badge tone={stateTone[state as RevisionState] ?? "neutral"} dot>
      {String(state).charAt(0).toUpperCase() + String(state).slice(1)}
    </Badge>
  );
}

/**
 * Asks the backend for a signed preview URL and returns it as an absolute URL on the website
 * (SITE_URL), which enables Draft Mode there. A site-relative answer is resolved against SITE_URL.
 */
export async function startPreview(entityType: EntityType, entityId: string): Promise<string> {
  const res = await api.post<{ url: string }>("admin/preview", { entityType, entityId });
  if (!res || typeof res.url !== "string") throw new Error("The preview endpoint did not return a URL.");
  return siteHref(res.url);
}

/** The website's exit-preview route (SPLIT_CONTRACT.md §6): disables Draft Mode there, then redirects. */
export const exitPreviewHref = (redirect = "/") => siteHref(`/api/preview/exit/?redirect=${encodeURIComponent(redirect)}`);

/**
 * Action bar for a versioned entity. The caller owns "Save draft" (it knows the data); this bar handles
 * preview, publish, schedule, unschedule, discard and history against the revisions API.
 */
export function WorkflowBar({
  entityType,
  entityId,
  draft,
  dirty,
  saving,
  onSaveDraft,
  onChanged,
  onPreviewUrl,
  extra,
  publishLabel = "Publish",
  preview: previewEnabled = true,
}: {
  entityType: EntityType;
  entityId: string;
  draft: Revision | null | undefined;
  dirty: boolean;
  saving: boolean;
  /** Persist local edits into the open draft; resolves false on failure. */
  onSaveDraft: () => Promise<boolean>;
  /** Called after publish/schedule/discard/restore so the caller reloads. */
  onChanged: () => void;
  /** When given, preview loads into the caller's iframe instead of a new tab. */
  onPreviewUrl?: (url: string) => void;
  extra?: ReactNode;
  publishLabel?: string;
  /** Hide Preview for entities without a public page (e.g. forms). */
  preview?: boolean;
}) {
  const perms = useEntityCan(entityType);
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const body = { entityType, entityId };

  async function run(label: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(label);
    try {
      await fn();
      toast.success(ok);
      onChanged();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function ensureSaved() {
    if (!dirty) return true;
    return onSaveDraft();
  }

  async function preview(openTab: boolean) {
    // Open the tab synchronously so pop-up blockers allow it, then point it at the preview URL.
    const win = openTab ? window.open("about:blank", "_blank") : null;
    if (win) win.opener = null;
    setBusy("preview");
    try {
      if (!(await ensureSaved())) {
        win?.close();
        return;
      }
      const url = await startPreview(entityType, entityId);
      if (win) win.location.href = url;
      else onPreviewUrl?.(url);
    } catch (e) {
      win?.close();
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function publish() {
    if (!(await ensureSaved())) return;
    const ok = await confirm({ title: "Publish now?", message: "The draft replaces what visitors see right now.", confirmLabel: publishLabel, tone: "primary" });
    if (!ok) return;
    await run("publish", () => api.post("admin/revisions/publish", body), "Published. The public site updates on the next load.");
  }

  async function discard() {
    const ok = await confirm({ title: "Discard the draft?", message: "Your unpublished changes are deleted. The live version stays as it is.", confirmLabel: "Discard draft" });
    if (!ok) return;
    await run("discard", () => api.del("admin/revisions/draft", { query: body }), "Draft discarded.");
  }

  const hasDraft = !!draft && (draft.state === "draft" || draft.state === "scheduled");
  const scheduled = draft?.state === "scheduled";

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {dirty ? (
          <span className="text-[12px] text-[var(--a-warn)]">Unsaved changes</span>
        ) : scheduled ? (
          <Badge tone="accent" dot>
            Scheduled {draft?.scheduledFor ? formatDate(draft.scheduledFor, true) : ""}
          </Badge>
        ) : hasDraft ? (
          <Badge tone="warn" dot>
            Unpublished draft
          </Badge>
        ) : (
          <Badge tone="success" dot>
            Matches live
          </Badge>
        )}
        {extra}
        <Button size="sm" variant="ghost" icon="history" onClick={() => setHistoryOpen(true)}>
          History
        </Button>
        {perms.view && previewEnabled && (
          <Button size="sm" icon="eye" loading={busy === "preview"} onClick={() => preview(true)} title="Open a protected preview of the draft in a new tab">
            Preview
          </Button>
        )}
        {perms.edit && hasDraft && !dirty && (
          <Button size="sm" variant="ghost" icon="trash" loading={busy === "discard"} onClick={discard}>
            Discard draft
          </Button>
        )}
        {perms.edit && (
          <Button size="sm" variant={perms.publish ? "secondary" : "primary"} loading={saving} disabled={!dirty} onClick={() => void onSaveDraft()}>
            Save draft
          </Button>
        )}
        {perms.publish && scheduled && (
          <Button size="sm" variant="ghost" icon="calendar" loading={busy === "unschedule"} onClick={() => run("unschedule", () => api.post("admin/revisions/unschedule", body), "Schedule cancelled. The draft is kept.")}>
            Unschedule
          </Button>
        )}
        {perms.publish && (
          <Button size="sm" icon="calendar" onClick={() => setScheduleOpen(true)} disabled={!hasDraft && !dirty}>
            Schedule
          </Button>
        )}
        {perms.publish && (
          <Button size="sm" variant="primary" loading={busy === "publish"} onClick={publish} disabled={!hasDraft && !dirty}>
            {publishLabel}
          </Button>
        )}
      </div>
      {!perms.edit && perms.view && <p className="mt-1 text-[12px] text-muted">Read-only: your role can view and preview but not edit.</p>}
      {perms.edit && !perms.publish && <p className="mt-1 text-[12px] text-muted">Your role can save drafts. Ask a publisher to publish or schedule them.</p>}

      <ScheduleModal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        initial={draft?.scheduledFor ?? null}
        onSchedule={async (iso) => {
          if (!(await ensureSaved())) return false;
          return run("schedule", () => api.post("admin/revisions/schedule", { ...body, scheduledFor: iso }), `Scheduled for ${formatDate(iso, true)}.`);
        }}
      />
      <RevisionsDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} entityType={entityType} entityId={entityId} onRestored={onChanged} />
    </>
  );
}

function ScheduleModal({ open, onClose, initial, onSchedule }: { open: boolean; onClose: () => void; initial: string | null; onSchedule: (iso: string) => Promise<boolean> }) {
  return (
    <Modal open={open} onClose={onClose} title="Schedule publishing" description="The draft goes live automatically at this time (your local timezone)." size="sm">
      {open && <ScheduleBody initial={initial} onClose={onClose} onSchedule={onSchedule} />}
    </Modal>
  );
}

function ScheduleBody({ initial, onClose, onSchedule }: { initial: string | null; onClose: () => void; onSchedule: (iso: string) => Promise<boolean> }) {
  const [value, setValue] = useState(() => toLocalInput(initial ?? new Date(Date.now() + 3600_000).toISOString()));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    const iso = fromLocalInput(value);
    if (!iso) return setErr("Pick a date and time.");
    if (new Date(iso).getTime() <= Date.now() + 30_000) return setErr("Pick a time in the future.");
    setErr(null);
    setBusy(true);
    const ok = await onSchedule(iso);
    setBusy(false);
    if (ok) onClose();
  }
  return (
    <div className="space-y-4">
      <TextInput label="Publish on" type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} error={err ?? undefined} required />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" loading={busy} onClick={submit}>
          Schedule
        </Button>
      </div>
    </div>
  );
}

/* ── history + diff + restore ───────────────────────────── */

export function RevisionsDrawer({ open, onClose, entityType, entityId, onRestored }: { open: boolean; onClose: () => void; entityType: EntityType; entityId: string; onRestored: () => void }) {
  return (
    <Drawer open={open} onClose={onClose} title="Version history" width="max-w-2xl">
      {open && <RevisionsBody entityType={entityType} entityId={entityId} onRestored={onRestored} onClose={onClose} />}
    </Drawer>
  );
}

function RevisionsBody({ entityType, entityId, onRestored, onClose }: { entityType: EntityType; entityId: string; onRestored: () => void; onClose: () => void }) {
  const perms = useEntityCan(entityType);
  const toast = useToast();
  const confirm = useConfirm();
  const list = useApi<Revision[]>("admin/revisions", { entityType, entityId });
  const [picked, setPicked] = useState<string[]>([]);
  const [restoring, setRestoring] = useState<string | null>(null);
  const rows = list.data ?? [];

  function toggle(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]));
  }

  async function restore(r: Revision) {
    const ok = await confirm({
      title: `Restore version ${r.version}?`,
      message: "Its content is copied into the open draft (replacing unpublished changes). Nothing goes live until you publish.",
      confirmLabel: "Restore into draft",
      tone: "primary",
    });
    if (!ok) return;
    setRestoring(r.id);
    try {
      await api.post(`admin/revisions/${r.id}/restore`, {});
      toast.success(`Version ${r.version} restored into the draft. Review it, then publish.`);
      onRestored();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setRestoring(null);
    }
  }

  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
  if (list.loading && !list.data)
    return (
      <div className="flex justify-center py-16 text-muted">
        <Spinner size={20} />
      </div>
    );
  if (!rows.length) return <EmptyState icon="history" title="No versions yet" description="Versions appear after the first draft is saved or the item is published." />;

  // Sort oldest→newest for a stable a/b order in the comparison.
  const [a, b] = picked.map((id) => rows.find((r) => r.id === id)).filter(Boolean).sort((x, y) => x!.version - y!.version) as Revision[];

  return (
    <div className="space-y-5 px-5 py-5">
      <p className="text-[13px] text-muted">Select two versions to compare them. Restoring copies a version into the draft; it never publishes by itself.</p>
      {a && b && <DiffSummary a={a} b={b} />}
      <ol className="divide-y divide-line rounded-md border border-line">
        {rows.map((r) => (
          <li key={r.id} className={cx("flex flex-wrap items-start gap-3 px-3.5 py-3", picked.includes(r.id) && "bg-white/[0.03]")}>
            <input type="checkbox" className="mt-1" checked={picked.includes(r.id)} onChange={() => toggle(r.id)} aria-label={`Select version ${r.version} to compare`} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-[13.5px] text-fg">
                <span className="font-medium">Version {r.version}</span>
                <RevisionStateBadge state={r.state} />
              </p>
              <p className="mt-0.5 text-[12px] text-muted">
                {r.author?.name ?? "Unknown author"} · <time dateTime={r.updatedAt ?? r.createdAt}>{formatDate(r.updatedAt ?? r.createdAt, true)}</time>
                {r.publishedAt && ` · published ${timeAgo(r.publishedAt)}`}
                {r.state === "scheduled" && r.scheduledFor && ` · goes live ${formatDate(r.scheduledFor, true)}`}
              </p>
              {r.note && <p className="mt-1 text-[12.5px] text-fg-2">“{r.note}”</p>}
            </div>
            {perms.edit && r.state !== "draft" && (
              <Button size="sm" icon="undo" loading={restoring === r.id} onClick={() => restore(r)}>
                Restore
              </Button>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function short(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string") return v.length > 80 ? `${v.slice(0, 80)}…` : v || "“”";
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return `${v.length} item${v.length === 1 ? "" : "s"}`;
  return `${Object.keys(v as object).length} fields`;
}

function DiffSummary({ a, b }: { a: Revision; b: Revision }) {
  const cmp = useApi<RevisionCompare>("admin/revisions/compare", { a: a.id, b: b.id });
  return (
    <section className="rounded-md border border-line-strong bg-night-2 p-4" aria-live="polite">
      <h3 className="mb-2 text-[13px] font-semibold text-fg">
        Changes from version {a.version} to version {b.version}
      </h3>
      {cmp.error ? (
        <ErrorState error={cmp.error} onRetry={cmp.reload} />
      ) : !cmp.data ? (
        <Spinner />
      ) : Object.keys(cmp.data.changes ?? {}).length === 0 ? (
        <p className="text-[13px] text-muted">No differences.</p>
      ) : (
        <>
          <p className="mb-2 text-[12.5px] text-muted">{Object.keys(cmp.data.changes).length} field(s) changed.</p>
          <table className="w-full text-left text-[12.5px]">
            <thead className="text-muted">
              <tr>
                <th className="py-1 pr-3 font-medium">Field</th>
                <th className="py-1 pr-3 font-medium">v{a.version}</th>
                <th className="py-1 font-medium">v{b.version}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {Object.entries(cmp.data.changes).map(([k, c]) => (
                <tr key={k} className="align-top">
                  <td className="py-1.5 pr-3 font-mono text-fg">{k}</td>
                  <td className="py-1.5 pr-3 text-[#f3a29c]">{short(c.from)}</td>
                  <td className="py-1.5 text-[#9fdcbc]">{short(c.to)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

/** Notice shown when an entity has a scheduled or open draft. */
export function DraftNotice({ draft }: { draft: Revision | null | undefined }) {
  if (!draft) return null;
  if (draft.state === "scheduled")
    return (
      <Notice tone="info" className="mb-4">
        A draft is scheduled to go live {draft.scheduledFor ? formatDate(draft.scheduledFor, true) : "soon"}. Editing it keeps the schedule.
      </Notice>
    );
  return (
    <Notice tone="gold" className="mb-4">
      You are editing an unpublished draft (version {draft.version}, saved {timeAgo(draft.updatedAt ?? draft.createdAt)}). Visitors still see the live version.
    </Notice>
  );
}

