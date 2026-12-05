"use client";

import { Fragment, useState } from "react";
import { useCan } from "./context";
import { formatDate, timeAgo, useApiList, useDebounced } from "./hooks";
import { Icon } from "./icons";
import type { AuditLog, UserRow } from "./types";
import { Badge, Button, cx, EmptyState, ErrorState, PageHeader, Pagination, TableSkeleton } from "./ui";

const ENTITY_TYPES = ["page", "service", "publication", "case_study", "testimonial", "blog_post", "blog_category", "blog_tag", "faq", "navigation_item", "setting", "media", "user", "session", "contact_submission", "featured_application", "newsletter_subscriber", "lead_note"];
const ACTIONS = ["create", "update", "delete", "publish", "unpublish", "reorder", "login", "login_failed", "logout", "password_change", "password_reset", "role_change", "export"];

const actionTone = (a: string) => (a === "delete" || a === "login_failed" ? "danger" : a === "create" ? "success" : a === "publish" ? "gold" : a === "export" || a.includes("password") || a === "role_change" ? "warn" : "neutral");

const show = (v: unknown) => (v === null || v === undefined || v === "" ? <span className="italic text-muted">empty</span> : typeof v === "object" ? <code className="break-all font-mono text-[11.5px]">{JSON.stringify(v)}</code> : String(v));

function Changes({ changes }: { changes: unknown }) {
  if (changes === null || changes === undefined) return <p className="text-[12.5px] text-muted">No field changes recorded.</p>;
  if (typeof changes === "object" && !Array.isArray(changes)) {
    const o = changes as Record<string, unknown>;
    // { before, after }
    if ("before" in o && "after" in o && Object.keys(o).length === 2) {
      const b = (o.before ?? {}) as Record<string, unknown>;
      const a = (o.after ?? {}) as Record<string, unknown>;
      const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]));
      return <DiffTable rows={keys.map((k) => [k, b[k], a[k]])} />;
    }
    // { field: { from, to } }
    const entries = Object.entries(o);
    if (entries.length && entries.every(([, v]) => v && typeof v === "object" && ("from" in (v as object) || "to" in (v as object)))) {
      return <DiffTable rows={entries.map(([k, v]) => [k, (v as { from?: unknown }).from, (v as { to?: unknown }).to])} />;
    }
  }
  return <pre className="max-h-80 overflow-auto rounded-md bg-night-2 p-3 font-mono text-[11.5px] text-fg-2 a-scroll-thin">{JSON.stringify(changes, null, 2)}</pre>;
}

function DiffTable({ rows }: { rows: [string, unknown, unknown][] }) {
  if (!rows.length) return <p className="text-[12.5px] text-muted">No field changes recorded.</p>;
  return (
    <dl className="grid gap-2">
      {rows.map(([k, from, to]) => (
        <div key={k} className="grid gap-1 rounded-md border border-line bg-night-2/60 px-3 py-2 sm:grid-cols-[160px_1fr]">
          <dt className="font-mono text-[12px] text-fg-2">{k}</dt>
          <dd className="flex min-w-0 flex-wrap items-baseline gap-2 text-[12.5px]">
            <span className="min-w-0 break-words text-[#f3a29c] line-through decoration-[#f3a29c]/50">{show(from)}</span>
            <Icon name="chevronRight" size={12} className="shrink-0 text-muted" />
            <span className="min-w-0 break-words text-[#9fdcbc]">{show(to)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function AuditLogView() {
  const can = useCan();
  const [page, setPage] = useState(1);
  const [f, setF] = useState({ actorId: "", entityType: "", action: "", from: "", to: "" });
  const [open, setOpen] = useState<number | null>(null);
  const df = useDebounced(f, 250);
  const list = useApiList<AuditLog>("admin/audit-logs", { page, pageSize: 50, ...df });
  const users = useApiList<UserRow>(can("users.manage") ? "admin/users" : null, { pageSize: 100 });
  const set = (p: Partial<typeof f>) => {
    setF((x) => ({ ...x, ...p }));
    setPage(1);
  };
  const filtered = Object.values(f).some(Boolean);
  const actorName = (l: AuditLog) => l.actor?.name ?? l.actorName ?? users.rows.find((u) => u.id === l.actorId)?.name ?? (l.actorId ? "Unknown user" : "System");

  return (
    <div>
      <PageHeader title="Audit log" description="Every sign-in, change, publish, export and permission change, newest first." />
      <div className="a-card overflow-hidden">
        <div className="flex flex-wrap items-end gap-2.5 border-b border-line p-3">
          {can("users.manage") && (
            <div>
              <label className="a-label" htmlFor="audit-actor">
                Actor
              </label>
              <select id="audit-actor" className="a-select w-auto min-w-[160px]" value={f.actorId} onChange={(e) => set({ actorId: e.target.value })}>
                <option value="">Everyone</option>
                {users.rows.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="a-label" htmlFor="audit-entity">
              Entity
            </label>
            <select id="audit-entity" className="a-select w-auto min-w-[160px]" value={f.entityType} onChange={(e) => set({ entityType: e.target.value })}>
              <option value="">All entities</option>
              {ENTITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="a-label" htmlFor="audit-action">
              Action
            </label>
            <select id="audit-action" className="a-select w-auto min-w-[140px]" value={f.action} onChange={(e) => set({ action: e.target.value })}>
              <option value="">All actions</option>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {a.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="a-label" htmlFor="audit-from">
              From
            </label>
            <input id="audit-from" type="date" className="a-input w-auto" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} />
          </div>
          <div>
            <label className="a-label" htmlFor="audit-to">
              To
            </label>
            <input id="audit-to" type="date" className="a-input w-auto" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
          </div>
          {filtered && (
            <Button size="sm" variant="ghost" onClick={() => set({ actorId: "", entityType: "", action: "", from: "", to: "" })}>
              Clear
            </Button>
          )}
        </div>
        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : list.loading && !list.rows.length ? (
          <TableSkeleton cols={5} />
        ) : !list.rows.length ? (
          <EmptyState icon="audit" title={filtered ? "No entries match" : "No activity yet"} />
        ) : (
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr>
                  <th scope="col" className="w-0">
                    <span className="sr-only">Details</span>
                  </th>
                  <th scope="col">Time</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Action</th>
                  <th scope="col">Entity</th>
                  <th scope="col">Summary</th>
                </tr>
              </thead>
              <tbody className={cx(list.loading && "opacity-60")}>
                {list.rows.map((l) => {
                  const isOpen = open === l.id;
                  return (
                    <Fragment key={l.id}>
                      <tr>
                        <td>
                          <Button size="sm" variant="ghost" iconOnly icon={isOpen ? "chevronDown" : "chevronRight"} aria-expanded={isOpen} aria-label={isOpen ? "Hide changes" : "Show changes"} onClick={() => setOpen(isOpen ? null : l.id)} />
                        </td>
                        <td className="whitespace-nowrap text-[12.5px] text-fg-2" title={formatDate(l.createdAt, true)}>
                          {timeAgo(l.createdAt)}
                        </td>
                        <td className="whitespace-nowrap">{actorName(l)}</td>
                        <td>
                          <Badge tone={actionTone(l.action)}>{l.action.replace(/_/g, " ")}</Badge>
                        </td>
                        <td className="whitespace-nowrap text-[12.5px] text-fg-2">
                          {l.entityType.replace(/_/g, " ")}
                          {l.entityId && <span className="ml-1 font-mono text-[11px] text-muted">{l.entityId.slice(0, 8)}</span>}
                        </td>
                        <td className="min-w-[240px] text-[13px]">{l.summary ?? "—"}</td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td />
                          <td colSpan={5} className="bg-night-2/40">
                            <p className="mb-2 text-[11.5px] text-muted">
                              {formatDate(l.createdAt, true)}
                              {l.ip ? ` · IP ${l.ip}` : ""}
                              {l.entityId ? ` · id ${l.entityId}` : ""}
                            </p>
                            <Changes changes={l.changes} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={list.meta} onPage={setPage} />
      </div>
    </div>
  );
}
