"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, apiUrl, errorMessage, type Query } from "../api";
import type { FormField, FormSubmission } from "../cms-types";
import { useCan } from "../context";
import { ActivityTimeline, AssigneeSelect, SourceInfo, useAssignees } from "../crm/lead-crm";
import { formatBytes, formatDate, timeAgo, useApi, useApiList, useDebounced } from "../hooks";
import { Icon } from "../icons";
import { Drawer, useConfirm, useToast } from "../overlay";
import { Button, cx, EmptyState, ErrorState, KeyValue, LeadStatusBadge, Notice, PageHeader, Pagination, SearchInput, Spinner, TableSkeleton } from "../ui";
import { LEAD_STATUS_LABEL, LEAD_STATUSES, type LeadStatus } from "../types";
import { labelFor, normalizeForm, showValue } from "./shared";

type Sub = FormSubmission;
type FileRow = NonNullable<Sub["files"]>[number] & { field?: string };

const fileName = (f: FileRow) => f.name ?? f.filename ?? "file";
const fileSize = (f: FileRow) => f.size ?? f.sizeBytes;

export function SubmissionsManager({ formId }: { formId: string }) {
  const can = useCan();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const formQ = useApi<unknown>(can("forms.view") ? `admin/forms/${formId}` : null);
  const form = formQ.data ? normalizeForm(formQ.data) : null;
  const people = useAssignees();

  const [q, setQ] = useState("");
  const [status, setStatus] = useState(() => {
    const v = sp.get("status") ?? "";
    return (LEAD_STATUSES as string[]).includes(v) ? v : "";
  });
  const [assignedTo, setAssignedTo] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const openId = sp.get("id");
  const dq = useDebounced(q.trim(), 300);

  const filters: Record<string, string> = {};
  if (dq) filters.q = dq;
  if (status) filters.status = status;
  if (assignedTo) filters.assignedTo = assignedTo;
  if (from) filters.from = from;
  if (to) filters.to = to;
  const dateError = from && to && from > to ? "The start date is after the end date." : null;
  const query: Query = { ...filters, page: page > 1 ? page : undefined };
  const list = useApiList<Sub>(dateError ? null : `admin/forms/${formId}/submissions`, query);
  const filtered = Object.keys(filters).length > 0;

  const setOpen = (id: string | null) => {
    const next = new URLSearchParams(sp.toString());
    if (id) next.set("id", id);
    else next.delete("id");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const fields = form?.fields ?? [];
  const preview = fields.filter((f) => f.type !== "file" && f.type !== "textarea").slice(0, 2);
  const assigneeName = (r: Sub) => r.assignee?.name ?? (r.assignedTo ? (people.data?.find((p) => p.id === r.assignedTo)?.name ?? "Assigned") : "—");

  // Server-side export: applies the same filters, and is audit-logged and recorded on each lead's timeline.
  const exportHref = apiUrl(`admin/forms/${formId}/submissions/export`, filters);

  return (
    <div>
      <Link href={`/admin/forms/${can("forms.view") ? `${formId}/` : ""}`} className="mb-2 inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-fg">
        <Icon name="chevronLeft" size={13} /> {form ? form.name : "Forms"}
      </Link>
      <PageHeader
        title="Submissions"
        description={form ? `Everything sent through “${form.name}”. This is personal data: handle it carefully.` : "Submissions of this form. This is personal data: handle it carefully."}
        actions={
          can("leads.export") ? (
            <a
              href={exportHref}
              download
              className={cx("a-btn a-btn-secondary", (!!dateError || !list.rows.length) && "pointer-events-none opacity-50")}
              aria-disabled={dateError || !list.rows.length ? true : undefined}
            >
              <Icon name="download" size={15} /> Export CSV
            </a>
          ) : undefined
        }
      />

      {form && form.purpose !== "custom" && (
        <Notice tone="info" className="mb-4">
          This is the {form.purpose} form: its submissions are stored as leads. Open them in{" "}
          <Link className="text-accent-2 hover:underline" href={`/admin/leads/?tab=${form.purpose}`}>
            Leads
          </Link>
          .
        </Notice>
      )}
      {formQ.error && (
        <Notice tone="warn" className="mb-4">
          Could not load the form definition ({formQ.error.message}). Values are shown by field key.
        </Notice>
      )}

      <div className="a-card overflow-hidden">
        <div className="flex flex-wrap items-end gap-2.5 border-b border-line p-3">
          <SearchInput
            className="w-full sm:w-64"
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Search submissions…"
            label="Search submissions"
          />
          <div>
            <label className="sr-only" htmlFor="sub-status">
              Status
            </label>
            <select
              id="sub-status"
              className="a-select w-auto min-w-[150px]"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {LEAD_STATUSES.map((x) => (
                <option key={x} value={x}>
                  {LEAD_STATUS_LABEL[x]}
                </option>
              ))}
            </select>
          </div>
          {people.data && people.data.length > 0 && (
            <div>
              <label className="sr-only" htmlFor="sub-assignee">
                Assignee
              </label>
              <select
                id="sub-assignee"
                className="a-select w-auto min-w-[150px]"
                value={assignedTo}
                onChange={(e) => {
                  setAssignedTo(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Any assignee</option>
                {people.data.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <label className="sr-only" htmlFor="sub-from">
              From date
            </label>
            <input id="sub-from" type="date" className="a-input w-auto" value={from} max={to || undefined} onChange={(e) => (setFrom(e.target.value), setPage(1))} aria-invalid={dateError ? true : undefined} />
            <span className="text-[12px] text-muted">to</span>
            <label className="sr-only" htmlFor="sub-to">
              To date
            </label>
            <input id="sub-to" type="date" className="a-input w-auto" value={to} min={from || undefined} onChange={(e) => (setTo(e.target.value), setPage(1))} aria-invalid={dateError ? true : undefined} />
          </div>
          {filtered && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQ("");
                setStatus("");
                setAssignedTo("");
                setFrom("");
                setTo("");
                setPage(1);
              }}
            >
              Clear
            </Button>
          )}
          {list.loading && list.rows.length > 0 && <span className="ml-auto self-center text-[12px] text-muted">Updating…</span>}
        </div>
        {dateError && <p className="a-error px-4 pt-3">{dateError}</p>}

        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : list.loading && !list.rows.length ? (
          <TableSkeleton cols={5} />
        ) : !list.rows.length ? (
          <EmptyState icon="leads" title={filtered ? "No submissions match these filters" : "No submissions yet"} description={filtered ? "Try a different search, status or date range." : "Submissions appear here once the form is enabled and used on the site."} />
        ) : (
          <div className="a-table-wrap">
            <table className="a-table a-table-stack">
              <thead>
                <tr>
                  <th scope="col">Submission</th>
                  {preview.map((f) => (
                    <th key={f.id} scope="col">
                      {f.label}
                    </th>
                  ))}
                  <th scope="col">Status</th>
                  <th scope="col">Assignee</th>
                  <th scope="col">Received</th>
                </tr>
              </thead>
              <tbody className={cx(list.loading && "opacity-60")}>
                {list.rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <button type="button" onClick={() => setOpen(r.id)} className="text-left font-medium text-fg hover:text-accent-2">
                        {submissionTitle(r, fields)}
                      </button>
                    </td>
                    {preview.map((f) => (
                      <td key={f.id} data-label={f.label} className="max-w-[240px] truncate text-fg-2">
                        {labelFor(f, r.data?.[f.key]) || "—"}
                      </td>
                    ))}
                    <td data-label="Status">
                      <LeadStatusBadge status={r.status} />
                    </td>
                    <td data-label="Assignee" className="text-fg-2">
                      {assigneeName(r)}
                    </td>
                    <td data-label="Received" className="whitespace-nowrap text-fg-2" title={formatDate(r.createdAt, true)}>
                      {timeAgo(r.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={list.meta} onPage={setPage} />
      </div>

      <SubmissionDrawer
        id={openId}
        fields={fields}
        onClose={() => setOpen(null)}
        onChanged={(row) => list.setRows((rows) => rows.map((x) => (x.id === row.id ? { ...x, ...row } : x)))}
        onDeleted={(id) => {
          list.setRows((rows) => rows.filter((x) => x.id !== id));
          list.reload();
        }}
      />
    </div>
  );
}

function submissionTitle(r: Sub, fields: FormField[]) {
  const d = r.data ?? {};
  const pick = (k: string) => (typeof d[k] === "string" && d[k] ? (d[k] as string) : null);
  const name = pick("full_name") ?? ([pick("first_name"), pick("last_name")].filter(Boolean).join(" ") || null) ?? pick("name");
  const email = pick("email") ?? (fields.find((f) => f.type === "email") ? pick(fields.find((f) => f.type === "email")!.key) : null);
  return name ?? email ?? `#${r.id.slice(0, 8)}`;
}

function SubmissionDrawer({ id, fields, onClose, onChanged, onDeleted }: { id: string | null; fields: FormField[]; onClose: () => void; onChanged: (r: Sub) => void; onDeleted: (id: string) => void }) {
  const q = useApi<Sub>(id ? `admin/forms/submissions/${id}` : null);
  const r = q.data && q.data.id === id ? q.data : undefined;
  return (
    <Drawer open={!!id} onClose={onClose} title={r ? submissionTitle(r, fields) : "Submission"} width="max-w-2xl">
      {q.error ? (
        <ErrorState error={q.error} onRetry={q.reload} />
      ) : !r ? (
        <div className="flex justify-center py-16 text-muted">
          <Spinner size={20} />
        </div>
      ) : (
        <SubmissionDetail
          key={r.id}
          sub={r}
          fields={fields}
          onChanged={(row) => {
            q.setData(() => row);
            onChanged(row);
          }}
          onDeleted={() => {
            onDeleted(r.id);
            onClose();
          }}
        />
      )}
    </Drawer>
  );
}

function SubmissionDetail({ sub, fields, onChanged, onDeleted }: { sub: Sub; fields: FormField[]; onChanged: (r: Sub) => void; onDeleted: () => void }) {
  const can = useCan();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  async function setStatus(status: LeadStatus) {
    setBusy(true);
    try {
      const row = await api.patch<Sub>(`admin/forms/submissions/${sub.id}`, { status });
      onChanged({ ...sub, ...(row && typeof row === "object" ? row : {}), status });
      setVersion((v) => v + 1);
      toast.success("Status updated.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const ok = await confirm({ title: "Delete this submission?", message: "The submission, its personal data and its attachments will be removed from the admin." });
    if (!ok) return;
    try {
      await api.del(`admin/forms/submissions/${sub.id}`);
      toast.success("Submission deleted.");
      onDeleted();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const data = sub.data ?? {};
  const files = (sub.files ?? []) as FileRow[];
  const known = new Set(fields.map((f) => f.key));
  const extra = Object.keys(data).filter((k) => !known.has(k));

  const fileList = (list: FileRow[]) =>
    list.length ? (
      <ul className="space-y-1">
        {list.map((f) => (
          <li key={f.id}>
            <a href={apiUrl(`admin/forms/submissions/${sub.id}/files/${f.id}`)} className="inline-flex items-center gap-1.5 break-all text-accent-2 hover:underline" download>
              <Icon name="download" size={13} /> {fileName(f)}
            </a>
            {fileSize(f) ? <span className="ml-1.5 text-[12px] text-muted">{formatBytes(fileSize(f)!)}</span> : null}
          </li>
        ))}
      </ul>
    ) : null;

  return (
    <div className="space-y-6 px-5 py-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="a-label" htmlFor="sub-detail-status">
            Status
          </label>
          <select id="sub-detail-status" className="a-select" value={sub.status} disabled={!can("leads.edit") || busy} onChange={(e) => void setStatus(e.target.value as LeadStatus)}>
            {LEAD_STATUSES.map((x) => (
              <option key={x} value={x}>
                {LEAD_STATUS_LABEL[x]}
              </option>
            ))}
          </select>
        </div>
        <AssigneeSelect
          id="sub-detail-assignee"
          leadType="form"
          leadId={sub.id}
          value={sub.assignedTo}
          currentName={sub.assignee?.name}
          onAssigned={(assignedTo, who) => {
            onChanged({ ...sub, assignedTo, assignee: who ? { id: who.id, name: who.name } : null });
            setVersion((v) => v + 1);
          }}
        />
      </div>

      <section>
        <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Answers</h3>
        <dl className="divide-y divide-line">
          {fields.map((f) => (
            <KeyValue key={f.id} label={f.label || f.key}>
              {f.type === "file" ? (
                fileList(files.filter((x) => (x.field ?? x.fieldKey) === f.key))
              ) : f.type === "email" && typeof data[f.key] === "string" && data[f.key] ? (
                <a href={`mailto:${String(data[f.key])}`} className="text-accent-2 hover:underline">
                  {String(data[f.key])}
                </a>
              ) : labelFor(f, data[f.key]) ? (
                <span className="whitespace-pre-wrap">{labelFor(f, data[f.key])}</span>
              ) : null}
            </KeyValue>
          ))}
          {extra.map((k) => (
            <KeyValue key={k} label={k}>
              <span className="whitespace-pre-wrap">{showValue(data[k]) || null}</span>
            </KeyValue>
          ))}
          {files.some((x) => !known.has(x.field ?? x.fieldKey ?? "")) && <KeyValue label="Attachments">{fileList(files.filter((x) => !known.has(x.field ?? x.fieldKey ?? "")))}</KeyValue>}
          <KeyValue label="Received">{formatDate(sub.createdAt, true)}</KeyValue>
          <KeyValue label="Browser">{sub.userAgent ? <span className="text-[12px] text-fg-2">{sub.userAgent}</span> : null}</KeyValue>
        </dl>
      </section>

      <SourceInfo attribution={sub.attribution} />

      <ActivityTimeline leadType="form" leadId={sub.id} refreshKey={String(version)} />

      {can("leads.delete") && (
        <div className="border-t border-line pt-4">
          <Button variant="danger" icon="trash" onClick={remove}>
            Delete submission
          </Button>
        </div>
      )}
    </div>
  );
}
