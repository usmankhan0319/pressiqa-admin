"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, apiUrl, errorMessage } from "./api";
import { useCan } from "./context";
import { formatDate, timeAgo, useApi, useApiList, useDebounced } from "./hooks";
import { Icon } from "./icons";
import type { Attribution } from "./cms-types";
import { ActivityTimeline, AssigneeSelect, SourceInfo } from "./crm/lead-crm";
import { Drawer, useConfirm, useToast } from "./overlay";
import {
  Badge,
  Button,
  cx,
  EmptyState,
  ErrorState,
  KeyValue,
  LeadStatusBadge,
  PageHeader,
  Pagination,
  SearchInput,
  SortHeader,
  Spinner,
  TableSkeleton,
  Tabs,
} from "./ui";
import {
  LEAD_STATUS_LABEL,
  LEAD_STATUSES,
  type AnyLead,
  type ContactLead,
  type FeaturedLead,
  type LeadStatus,
  type LeadType,
  type NewsletterLead,
} from "./types";

type Assignee = { id: string; name: string; email?: string } | null;
type Row = AnyLead & { assignee?: Assignee };

const TABS: { value: LeadType; label: string }[] = [
  { value: "contact", label: "Contact" },
  { value: "featured", label: "Get Featured" },
  { value: "newsletter", label: "Newsletter" },
];

const isType = (v: string | null): v is LeadType => v === "contact" || v === "featured" || v === "newsletter";

/** CRM pipeline status: newsletter subscribers keep it in `leadStatus`. */
const pipelineStatus = (type: LeadType, r: Row): LeadStatus => (type === "newsletter" ? (r as NewsletterLead).leadStatus : (r as ContactLead).status);

function leadName(type: LeadType, r: Row) {
  if (type === "contact") {
    const c = r as ContactLead;
    return [c.firstName, c.lastName].filter(Boolean).join(" ");
  }
  if (type === "featured") return (r as FeaturedLead).fullName;
  return (r as NewsletterLead).email;
}

/* ── list ───────────────────────────── */

export function LeadsManager() {
  const can = useCan();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const tabParam = sp.get("tab");
  const type: LeadType = isType(tabParam) ? tabParam : "contact";

  const [q, setQ] = useState("");
  // Deep links from the dashboard: ?status=new and ?id=<lead id>.
  const [status, setStatus] = useState(() => {
    const v = sp.get("status") ?? "";
    return (LEAD_STATUSES as string[]).includes(v) ? v : "";
  });
  const [subStatus, setSubStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ sort: string; order: "asc" | "desc" }>({ sort: "createdAt", order: "desc" });
  const [openId, setOpenId] = useState<string | null>(() => sp.get("id"));
  const dq = useDebounced(q.trim(), 300);

  // Only send params the strict list schema accepts for this lead type.
  const filters: Record<string, string> = {};
  if (dq) filters.q = dq;
  if (status) filters[type === "newsletter" ? "leadStatus" : "status"] = status;
  if (type === "newsletter" && subStatus) filters.status = subStatus;
  if (from) filters.from = from;
  if (to) filters.to = to;
  const dateError = from && to && from > to ? "The start date is after the end date." : null;

  const list = useApiList<Row>(dateError ? null : `admin/leads/${type}`, { ...filters, page, pageSize: 25, sort: sort.sort, order: sort.order });

  function switchTab(t: LeadType) {
    const next = new URLSearchParams(sp.toString());
    next.set("tab", t);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    setStatus("");
    setSubStatus("");
    setPage(1);
    setOpenId(null);
    setSort({ sort: "createdAt", order: "desc" });
  }

  const onSort = (field: string) => {
    setSort((s) => (s.sort === field ? { sort: field, order: s.order === "asc" ? "desc" : "asc" } : { sort: field, order: field === "createdAt" ? "desc" : "asc" }));
    setPage(1);
  };

  const filtered = Object.keys(filters).length > 0;
  const exportHref = apiUrl(`admin/leads/${type}/export`, { ...filters, sort: sort.sort, order: sort.order });
  const nameSort = type === "contact" ? "firstName" : type === "featured" ? "fullName" : "email";
  const statusSort = type === "newsletter" ? "leadStatus" : "status";

  return (
    <div>
      <PageHeader
        title="Leads"
        description="Contact submissions, Get Featured applications and newsletter subscribers. This is personal data: handle it carefully."
        actions={
          can("leads.export") ? (
            <a href={exportHref} download className={cx("a-btn a-btn-secondary", dateError && "pointer-events-none opacity-50")} aria-disabled={dateError ? true : undefined}>
              <Icon name="download" size={15} /> Export CSV
            </a>
          ) : undefined
        }
      />

      <div className="mb-4">
        <Tabs label="Lead type" value={type} onChange={switchTab} tabs={TABS} />
      </div>

      <div className="a-card overflow-hidden">
        <div className="flex flex-wrap items-end gap-2.5 border-b border-line p-3">
          <SearchInput
            className="w-full sm:w-64"
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder={type === "newsletter" ? "Search email or source…" : "Search name, email, company…"}
            label="Search leads"
          />
          <div>
            <label className="sr-only" htmlFor="lead-status">
              Lead status
            </label>
            <select
              id="lead-status"
              className="a-select w-auto min-w-[150px]"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {LEAD_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          {type === "newsletter" && (
            <div>
              <label className="sr-only" htmlFor="sub-status">
                Subscription
              </label>
              <select
                id="sub-status"
                className="a-select w-auto min-w-[150px]"
                value={subStatus}
                onChange={(e) => {
                  setSubStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Subscribed &amp; unsubscribed</option>
                <option value="subscribed">Subscribed</option>
                <option value="unsubscribed">Unsubscribed</option>
              </select>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <label className="sr-only" htmlFor="lead-from">
              From date
            </label>
            <input
              id="lead-from"
              type="date"
              className="a-input w-auto"
              value={from}
              max={to || undefined}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              aria-invalid={dateError ? true : undefined}
            />
            <span className="text-[12px] text-muted">to</span>
            <label className="sr-only" htmlFor="lead-to">
              To date
            </label>
            <input
              id="lead-to"
              type="date"
              className="a-input w-auto"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
              aria-invalid={dateError ? true : undefined}
            />
          </div>
          {filtered && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQ("");
                setStatus("");
                setSubStatus("");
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
          <EmptyState icon="leads" title={filtered ? "No leads match these filters" : "No leads yet"} description={filtered ? "Try a different search, status or date range." : "New submissions from the website will appear here."} />
        ) : (
          <div className="a-table-wrap">
            <table className="a-table a-table-stack">
              <thead>
                <tr>
                  <th scope="col">
                    <SortHeader label={type === "newsletter" ? "Email" : "Name"} field={nameSort} sort={sort.sort} order={sort.order} onSort={onSort} />
                  </th>
                  {type !== "newsletter" && (
                    <th scope="col">
                      <SortHeader label="Email" field="email" sort={sort.sort} order={sort.order} onSort={onSort} />
                    </th>
                  )}
                  {type !== "newsletter" ? (
                    <th scope="col">
                      <SortHeader label="Company" field="company" sort={sort.sort} order={sort.order} onSort={onSort} />
                    </th>
                  ) : (
                    <th scope="col">Source</th>
                  )}
                  {type === "contact" && <th scope="col">Service</th>}
                  {type === "featured" && <th scope="col">Targets</th>}
                  {type === "newsletter" && (
                    <th scope="col">
                      <SortHeader label="Subscription" field="status" sort={sort.sort} order={sort.order} onSort={onSort} />
                    </th>
                  )}
                  <th scope="col">
                    <SortHeader label="Status" field={statusSort} sort={sort.sort} order={sort.order} onSort={onSort} />
                  </th>
                  {type !== "newsletter" && <th scope="col">Assignee</th>}
                  <th scope="col">
                    <SortHeader label="Received" field="createdAt" sort={sort.sort} order={sort.order} onSort={onSort} />
                  </th>
                </tr>
              </thead>
              <tbody className={cx(list.loading && "opacity-60")}>
                {list.rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <button type="button" onClick={() => setOpenId(r.id)} className="text-left font-medium text-fg hover:text-accent-2">
                        {leadName(type, r) || "—"}
                      </button>
                    </td>
                    {type !== "newsletter" && (
                      <td data-label="Email" className="break-all text-fg-2">
                        {(r as ContactLead).email}
                      </td>
                    )}
                    {type !== "newsletter" ? (
                      <td data-label="Company" className="text-fg-2">
                        {(r as ContactLead).company ?? "—"}
                      </td>
                    ) : (
                      <td data-label="Source" className="max-w-[220px] truncate text-fg-2">
                        {(r as NewsletterLead).source ?? "—"}
                      </td>
                    )}
                    {type === "contact" && (
                      <td data-label="Service" className="text-fg-2">
                        {(r as ContactLead).service ?? "—"}
                      </td>
                    )}
                    {type === "featured" && (
                      <td data-label="Targets" className="max-w-[220px] truncate text-fg-2">
                        {(r as FeaturedLead).targetPublications?.join(", ") || "—"}
                      </td>
                    )}
                    {type === "newsletter" && (
                      <td data-label="Subscription">
                        <Badge tone={(r as NewsletterLead).status === "subscribed" ? "success" : "neutral"}>{(r as NewsletterLead).status === "subscribed" ? "Subscribed" : "Unsubscribed"}</Badge>
                      </td>
                    )}
                    <td data-label="Status">
                      <LeadStatusBadge status={pipelineStatus(type, r)} />
                    </td>
                    {type !== "newsletter" && (
                      <td data-label="Assignee" className="text-fg-2">
                        {r.assignee?.name ?? "—"}
                      </td>
                    )}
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

      <LeadDrawer
        type={type}
        id={openId}
        onClose={() => setOpenId(null)}
        onChanged={(row) => list.setRows((rows) => rows.map((x) => (x.id === row.id ? { ...x, ...row } : x)))}
        onDeleted={(id) => {
          list.setRows((rows) => rows.filter((x) => x.id !== id));
          list.reload();
        }}
      />
    </div>
  );
}

/* ── detail drawer ───────────────────────────── */

function LeadDrawer({ type, id, onClose, onChanged, onDeleted }: { type: LeadType; id: string | null; onClose: () => void; onChanged: (r: Row) => void; onDeleted: (id: string) => void }) {
  const lead = useApi<Row>(id ? `admin/leads/${type}/${id}` : null);
  const r = lead.data && lead.data.id === id ? lead.data : undefined;
  return (
    <Drawer open={!!id} onClose={onClose} title={r ? leadName(type, r) || "Lead" : "Lead"} width="max-w-2xl">
      {lead.error ? (
        <ErrorState error={lead.error} onRetry={lead.reload} />
      ) : !r ? (
        <div className="flex justify-center py-16 text-muted">
          <Spinner size={20} />
        </div>
      ) : (
        <LeadDetail
          key={r.id}
          type={type}
          lead={r}
          onChanged={(row) => {
            lead.setData(() => row);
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

function LeadDetail({ type, lead, onChanged, onDeleted }: { type: LeadType; lead: Row; onChanged: (r: Row) => void; onDeleted: () => void }) {
  const can = useCan();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  // Bumped after status/assignment changes so the CRM timeline refetches the rows the database wrote.
  const [activityKey, setActivityKey] = useState(0);

  async function update(body: Record<string, unknown>, label: string) {
    setBusy(label);
    try {
      const row = await api.patch<Row>(`admin/leads/${type}/${lead.id}`, body);
      onChanged({ ...lead, ...(row && typeof row === "object" ? row : body) } as Row);
      setActivityKey((k) => k + 1);
      toast.success("Lead updated.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    const ok = await confirm({ title: "Delete this lead?", message: "The lead and its personal data will be removed from the admin." });
    if (!ok) return;
    try {
      await api.del(`admin/leads/${type}/${lead.id}`);
      toast.success("Lead deleted.");
      onDeleted();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const status = pipelineStatus(type, lead);
  const writable = can("leads.write");

  return (
    <div className="space-y-6 px-5 py-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="a-label" htmlFor="lead-detail-status">
            Status
          </label>
          <select
            id="lead-detail-status"
            className="a-select"
            value={status}
            disabled={!writable || !!busy}
            onChange={(e) => update(type === "newsletter" ? { leadStatus: e.target.value } : { status: e.target.value }, "status")}
          >
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LEAD_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        {type === "newsletter" ? (
          <div>
            <label className="a-label" htmlFor="lead-detail-sub">
              Subscription
            </label>
            <select
              id="lead-detail-sub"
              className="a-select"
              value={(lead as NewsletterLead).status}
              disabled={!writable || !!busy}
              onChange={(e) => update({ status: e.target.value }, "sub")}
            >
              <option value="subscribed">Subscribed</option>
              <option value="unsubscribed">Unsubscribed</option>
            </select>
          </div>
        ) : (
          <AssigneeSelect
            id="lead-detail-assignee"
            leadType={type}
            leadId={lead.id}
            value={lead.assignedTo ?? null}
            currentName={lead.assignee?.name}
            onAssigned={(assignedTo, who) => {
              onChanged({ ...lead, assignedTo, assignee: who ? { id: who.id, name: who.name, email: who.email } : null } as Row);
              setActivityKey((k) => k + 1);
            }}
          />
        )}
      </div>

      <section>
        <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Details</h3>
        <dl className="divide-y divide-line">
          <LeadFields type={type} lead={lead} />
        </dl>
      </section>

      <SourceInfo attribution={(lead as { attribution?: Attribution | null }).attribution} sourcePage={type === "newsletter" ? null : (lead as ContactLead).sourcePage} />

      <ActivityTimeline leadType={type} leadId={lead.id} refreshKey={String(activityKey)} />

      {can("leads.delete") && (
        <div className="border-t border-line pt-4">
          <Button variant="danger" icon="trash" onClick={remove}>
            Delete lead
          </Button>
        </div>
      )}
    </div>
  );
}

const mail = (e: string) => (
  <a href={`mailto:${e}`} className="text-accent-2 hover:underline">
    {e}
  </a>
);

function LeadFields({ type, lead }: { type: LeadType; lead: Row }) {
  if (type === "newsletter") {
    const n = lead as NewsletterLead;
    return (
      <>
        <KeyValue label="Email">{mail(n.email)}</KeyValue>
        <KeyValue label="Source">{n.source}</KeyValue>
        <KeyValue label="Consent given">{formatDate(n.consentAt, true)}</KeyValue>
        <KeyValue label="Unsubscribed">{n.unsubscribedAt ? formatDate(n.unsubscribedAt, true) : null}</KeyValue>
        <KeyValue label="First subscribed">{formatDate(n.createdAt, true)}</KeyValue>
      </>
    );
  }
  const common = (l: ContactLead | FeaturedLead) => (
    <>
      <KeyValue label="Source page">{l.sourcePage}</KeyValue>
      <KeyValue label="Received">{formatDate(l.createdAt, true)}</KeyValue>
      <KeyValue label="Last updated">{formatDate(l.updatedAt, true)}</KeyValue>
      <KeyValue label="Browser">{l.userAgent ? <span className="text-[12px] text-fg-2">{l.userAgent}</span> : null}</KeyValue>
    </>
  );
  if (type === "contact") {
    const c = lead as ContactLead;
    return (
      <>
        <KeyValue label="Name">{[c.firstName, c.lastName].filter(Boolean).join(" ")}</KeyValue>
        <KeyValue label="Email">{mail(c.email)}</KeyValue>
        <KeyValue label="Phone">{c.phone}</KeyValue>
        <KeyValue label="Company">{c.company}</KeyValue>
        <KeyValue label="Service">{c.service}</KeyValue>
        <KeyValue label="Budget">{c.budget}</KeyValue>
        <KeyValue label="Message">
          <p className="whitespace-pre-wrap">{c.message}</p>
        </KeyValue>
        {common(c)}
      </>
    );
  }
  const f = lead as FeaturedLead;
  return (
    <>
      <KeyValue label="Name">{f.fullName}</KeyValue>
      <KeyValue label="Email">{mail(f.email)}</KeyValue>
      <KeyValue label="Phone">{f.phone}</KeyValue>
      <KeyValue label="Company">{f.company}</KeyValue>
      <KeyValue label="Job title">{f.jobTitle}</KeyValue>
      <KeyValue label="Website">
        {f.website ? (
          <a href={f.website} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-accent-2 hover:underline">
            {f.website}
          </a>
        ) : null}
      </KeyValue>
      <KeyValue label="Target publications">
        {f.targetPublications?.length ? (
          <span className="flex flex-wrap gap-1.5">
            {f.targetPublications.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </span>
        ) : null}
      </KeyValue>
      <KeyValue label="Story">
        <p className="whitespace-pre-wrap">{f.story}</p>
      </KeyValue>
      <KeyValue label="Budget">{f.budget}</KeyValue>
      <KeyValue label="Timeline">{f.timeline}</KeyValue>
      {common(f)}
    </>
  );
}
