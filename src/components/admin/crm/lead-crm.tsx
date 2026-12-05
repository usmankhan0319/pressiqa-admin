"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { api, errorMessage } from "../api";
import type { Assignee, Attribution, CrmLeadType, LeadActivity } from "../cms-types";
import { useCan } from "../context";
import { formatDate, timeAgo, useApi } from "../hooks";
import { Icon, type IconName } from "../icons";
import { useToast } from "../overlay";
import { Segmented } from "../controls";
import { Button, cx, ErrorState, KeyValue, Spinner } from "../ui";
import { LEAD_STATUS_LABEL, type LeadStatus } from "../types";

/* CRM building blocks shared by the lead drawer and the form-submission drawer (CMS_API_CONTRACT.md §9). */

const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const s = (v: unknown) => (typeof v === "string" && v ? v : null);
const statusLabel = (v: unknown) => (typeof v === "string" ? (LEAD_STATUS_LABEL[v as LeadStatus] ?? v) : null);

/** Active users who can be assigned leads (leads.view). Shared by every CRM widget on a screen. */
export function useAssignees(enabled = true) {
  const can = useCan();
  return useApi<Assignee[]>(enabled && can("leads.view") ? "admin/crm/assignees" : null);
}

/* ── assignment ───────────────────────────── */

export function AssigneeSelect({
  leadType,
  leadId,
  value,
  currentName,
  onAssigned,
  id = "crm-assignee",
}: {
  leadType: CrmLeadType;
  leadId: string;
  value: string | null;
  currentName?: string | null;
  onAssigned: (assignedTo: string | null, assignee: Assignee | null) => void;
  id?: string;
}) {
  const can = useCan();
  const toast = useToast();
  const allowed = can("leads.assign");
  const people = useAssignees(allowed);
  const [busy, setBusy] = useState(false);

  if (!allowed)
    return (
      <div>
        <p className="a-label">Assignee</p>
        <p className="text-[13.5px] text-fg">{value ? (currentName ?? "Assigned") : "Unassigned"}</p>
      </div>
    );

  async function assign(next: string | null) {
    setBusy(true);
    try {
      await api.post("admin/crm/assign", { leadType, leadId, assignedTo: next });
      const who = next ? (people.data?.find((p) => p.id === next) ?? null) : null;
      onAssigned(next, who);
      toast.success(next ? `Assigned to ${who?.name ?? "teammate"}.` : "Lead unassigned.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const list = people.data ?? [];
  const missingCurrent = value && !list.some((p) => p.id === value);
  return (
    <div>
      <label className="a-label" htmlFor={id}>
        Assignee {busy && <Spinner size={11} className="ml-1 inline" />}
      </label>
      <select id={id} className="a-select" value={value ?? ""} disabled={busy || people.loading || !!people.error} onChange={(e) => void assign(e.target.value || null)}>
        <option value="">{people.loading ? "Loading…" : "Unassigned"}</option>
        {missingCurrent && <option value={value!}>{currentName ?? "Current assignee"}</option>}
        {list.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      {people.error && <p className="a-error">Could not load teammates: {people.error.message}</p>}
    </div>
  );
}

/* ── attribution ───────────────────────────── */

const ATTR_ROWS: { key: keyof Attribution; label: string }[] = [
  { key: "utm_source", label: "UTM source" },
  { key: "utm_medium", label: "UTM medium" },
  { key: "utm_campaign", label: "UTM campaign" },
  { key: "utm_term", label: "UTM term" },
  { key: "utm_content", label: "UTM content" },
  { key: "referrer", label: "Referrer" },
  { key: "landingPage", label: "Landing page" },
  { key: "page", label: "Submitted on" },
];

export function SourceInfo({ attribution, sourcePage }: { attribution: Attribution | null | undefined; sourcePage?: string | null }) {
  const a = obj(attribution) as Attribution;
  const rows = ATTR_ROWS.filter((r) => s(a[r.key]));
  return (
    <section>
      <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Source</h3>
      {rows.length === 0 && !sourcePage ? (
        <p className="py-2 text-[13px] text-muted">No source recorded. Leads captured before attribution tracking, or from visitors who block storage, have none.</p>
      ) : (
        <dl className="divide-y divide-line">
          {rows.map((r) => (
            <KeyValue key={r.key} label={r.label}>
              <span className="break-all">{a[r.key]}</span>
            </KeyValue>
          ))}
          {sourcePage && !rows.some((r) => r.key === "page") && <KeyValue label="Source page">{sourcePage}</KeyValue>}
        </dl>
      )}
    </section>
  );
}

/* ── activity timeline ───────────────────────────── */

const KIND: Record<LeadActivity["kind"], { icon: IconName; label: string; dot: string }> = {
  created: { icon: "plus", label: "Lead received", dot: "bg-[var(--a-gold)]" },
  status: { icon: "refresh", label: "Status changed", dot: "bg-[var(--a-accent)]" },
  assigned: { icon: "user", label: "Assignment", dot: "bg-[var(--a-accent)]" },
  note: { icon: "edit", label: "Note", dot: "bg-fg-2" },
  email: { icon: "mail", label: "Email logged", dot: "bg-fg-2" },
  export: { icon: "download", label: "Exported", dot: "bg-muted" },
  notification: { icon: "bell", label: "Notification", dot: "bg-muted" },
};

function describe(a: LeadActivity, people: Assignee[] | undefined): ReactNode {
  const d = obj(a.data);
  const nameOf = (v: unknown) => {
    const o = obj(v);
    return s(o.name) ?? (typeof v === "string" ? (people?.find((p) => p.id === v)?.name ?? null) : null);
  };
  switch (a.kind) {
    case "created": {
      const src = s(d.source) ?? s(d.form) ?? s(d.formKey);
      return src ? `Lead received via ${src}.` : "Lead received.";
    }
    case "status": {
      const from = statusLabel(d.from ?? d.previous ?? d.old);
      const to = statusLabel(d.to ?? d.status ?? d.new);
      return from && to ? (
        <>
          Status changed from <strong className="font-medium text-fg">{from}</strong> to <strong className="font-medium text-fg">{to}</strong>.
        </>
      ) : to ? (
        <>
          Status set to <strong className="font-medium text-fg">{to}</strong>.
        </>
      ) : (
        "Status changed."
      );
    }
    case "assigned": {
      const to = s(d.toName) ?? s(d.assigneeName) ?? nameOf(d.to ?? d.assignedTo ?? d.assignee);
      const cleared = (d.to ?? d.assignedTo ?? d.assignee) === null;
      return cleared ? "Unassigned." : to ? (
        <>
          Assigned to <strong className="font-medium text-fg">{to}</strong>.
        </>
      ) : (
        "Assignment changed."
      );
    }
    case "note":
    case "email":
      return <span className="whitespace-pre-wrap text-fg">{s(d.body) ?? s(d.text) ?? ""}</span>;
    case "export":
      return "Included in a CSV export.";
    case "notification": {
      const channel = s(d.type) ?? s(d.channel) ?? "notification";
      const target = s(d.to) ?? (Array.isArray(d.to) ? d.to.join(", ") : null) ?? s(d.url);
      const failed = d.ok === false || !!s(d.error);
      return (
        <>
          {failed ? "Failed to send" : "Sent"} {channel}
          {target ? ` to ${target}` : ""}
          {s(d.rule) ? ` (rule “${s(d.rule)}”)` : ""}.{failed && s(d.error) ? <span className="block text-[var(--a-danger)]">{s(d.error)}</span> : null}
        </>
      );
    }
  }
  return null;
}

export function ActivityTimeline({ leadType, leadId, refreshKey }: { leadType: CrmLeadType; leadId: string; refreshKey?: string }) {
  const can = useCan();
  const toast = useToast();
  const people = useAssignees();
  const list = useApi<LeadActivity[]>("admin/crm/activities", { leadType, leadId });
  // Status/assignment changes write activity rows server-side: refetch when the parent says the lead changed.
  const [seenKey, setSeenKey] = useState(refreshKey);
  if (seenKey !== refreshKey) {
    setSeenKey(refreshKey);
    list.reload();
  }
  const [kind, setKind] = useState<"note" | "email">("note");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  async function add(e: FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text) return;
    setSaving(true);
    try {
      const row = await api.post<LeadActivity>("admin/crm/activities", { leadType, leadId, kind, body: text });
      if (row && typeof row === "object" && "id" in row) list.setData((l) => [row, ...(l ?? [])]);
      else list.reload();
      setBody("");
      toast.success(kind === "note" ? "Note added." : "Email logged.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const rows = [...(Array.isArray(list.data) ? list.data : [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Activity</h3>
        <Button size="sm" variant="ghost" icon="refresh" onClick={list.reload} disabled={list.loading} aria-label="Refresh activity">
          Refresh
        </Button>
      </div>
      {can("leads.edit") && (
        <form onSubmit={add} className="mb-5 space-y-2 rounded-md border border-line bg-night-2/50 p-3">
          <Segmented
            label="Add to timeline"
            value={kind}
            onChange={setKind}
            options={[
              { value: "note", label: "Note" },
              { value: "email", label: "Logged email" },
            ]}
          />
          <label className="sr-only" htmlFor={`crm-body-${leadId}`}>
            {kind === "note" ? "Note" : "Email summary"}
          </label>
          <textarea
            id={`crm-body-${leadId}`}
            className="a-textarea"
            rows={3}
            maxLength={5000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={kind === "note" ? "Call outcome, next step…" : "Who you emailed and what was said…"}
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" variant="primary" loading={saving} disabled={!body.trim()}>
              {kind === "note" ? "Add note" : "Log email"}
            </Button>
          </div>
        </form>
      )}
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.loading && !list.data ? (
        <div className="flex justify-center py-6 text-muted">
          <Spinner />
        </div>
      ) : !rows.length ? (
        <p className="text-[13px] text-muted">No activity yet.</p>
      ) : (
        <ol className={cx("relative space-y-4 border-l border-line pl-5", list.loading && "opacity-60")}>
          {rows.map((a) => {
            const k = KIND[a.kind] ?? KIND.note;
            const actor = a.actor?.name ?? (a.actorId ? (people.data?.find((p) => p.id === a.actorId)?.name ?? "Former user") : "System");
            return (
              <li key={String(a.id)} className="relative">
                <span className={cx("absolute -left-[25px] top-1.5 size-2 rounded-full", k.dot)} aria-hidden="true" />
                <p className="flex flex-wrap items-center gap-x-1.5 text-[12px] text-muted">
                  <Icon name={k.icon} size={12} className="opacity-70" />
                  <span className="font-medium text-fg-2">{k.label}</span>·<span>{actor}</span>·
                  <time dateTime={a.createdAt} title={formatDate(a.createdAt, true)}>
                    {timeAgo(a.createdAt)}
                  </time>
                </p>
                <div className="mt-1 text-[13.5px] text-fg-2">{describe(a, people.data)}</div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
