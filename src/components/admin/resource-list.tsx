"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { api, errorMessage } from "./api";
import { useCan } from "./context";
import { move } from "./form-parts";
import { useApiList, useDebounced } from "./hooks";
import { Icon } from "./icons";
import { useConfirm, useToast } from "./overlay";
import { siteHref } from "./site-url";
import { Button, ButtonLink, cx, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, SortHeader, TableSkeleton } from "./ui";

export type Column<T> = {
  key: string;
  label: string;
  /** API sort field; omit for unsortable columns. */
  sort?: string;
  render: (row: T) => ReactNode;
  className?: string;
};

export type FilterDef = { key: string; label: string; options: { value: string; label: string }[] };

type Props<T extends { id: string }> = {
  title: string;
  description?: ReactNode;
  /** API path, e.g. "admin/services". */
  resource: string;
  /** Admin path, e.g. "/admin/services/". Rows link to `${basePath}${id}/`. */
  basePath: string;
  columns: Column<T>[];
  rowLabel: (row: T) => string;
  filters?: FilterDef[];
  defaultSort?: { sort: string; order: "asc" | "desc" };
  reorderable?: boolean;
  viewHref?: (row: T) => string | null;
  newLabel?: string;
  searchPlaceholder?: string;
  headerExtra?: ReactNode;
  emptyHint?: string;
};

export const STATUS_FILTER: FilterDef = {
  key: "status",
  label: "Status",
  options: [
    { value: "draft", label: "Draft" },
    { value: "published", label: "Published" },
    { value: "scheduled", label: "Scheduled" },
    { value: "archived", label: "Archived" },
  ],
};

export function ResourceList<T extends { id: string }>(p: Props<T>) {
  const can = useCan();
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(p.defaultSort ?? { sort: "updatedAt", order: "desc" as const });
  const [reordering, setReordering] = useState(false);
  const dq = useDebounced(q.trim(), 300);

  const list = useApiList<T>(reordering ? null : p.resource, { q: dq, page, pageSize: 20, sort: sort.sort, order: sort.order, ...filters });

  const onSort = (field: string) => {
    setSort((s) => (s.sort === field ? { sort: field, order: s.order === "asc" ? "desc" : "asc" } : { sort: field, order: field === "updatedAt" || field === "publishedAt" || field === "createdAt" ? "desc" : "asc" }));
    setPage(1);
  };

  async function remove(row: T) {
    const ok = await confirm({ title: `Delete “${p.rowLabel(row)}”?`, message: "It will be removed from the site and the admin. This cannot be undone from the dashboard." });
    if (!ok) return;
    try {
      await api.del(`${p.resource}/${row.id}`);
      list.setRows((rows) => rows.filter((r) => r.id !== row.id));
      toast.success("Deleted.");
      list.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const filtered = !!dq || Object.values(filters).some(Boolean);

  return (
    <div>
      <PageHeader
        title={p.title}
        description={p.description}
        actions={
          <>
            {p.headerExtra}
            {p.reorderable && can("content.write") && (
              <Button icon={reordering ? "close" : "grip"} onClick={() => setReordering((r) => !r)}>
                {reordering ? "Done reordering" : "Reorder"}
              </Button>
            )}
            {can("content.write") && !reordering && (
              <ButtonLink href={`${p.basePath}new/`} variant="primary" icon="plus">
                {p.newLabel ?? "New"}
              </ButtonLink>
            )}
          </>
        }
      />

      {reordering ? (
        <ReorderPanel<T> resource={p.resource} rowLabel={p.rowLabel} onDone={() => setReordering(false)} query={Object.fromEntries(Object.entries(filters).filter(([, v]) => v))} />
      ) : (
        <div className="a-card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3">
            <SearchInput
              className="w-full sm:w-72"
              value={q}
              onChange={(v) => {
                setQ(v);
                setPage(1);
              }}
              placeholder={p.searchPlaceholder ?? `Search ${p.title.toLowerCase()}…`}
              label={`Search ${p.title.toLowerCase()}`}
            />
            {p.filters?.map((f) => (
              <div key={f.key}>
                <label className="sr-only" htmlFor={`filter-${f.key}`}>
                  {f.label}
                </label>
                <select
                  id={`filter-${f.key}`}
                  className="a-select w-auto min-w-[150px]"
                  value={filters[f.key] ?? ""}
                  onChange={(e) => {
                    setFilters((x) => ({ ...x, [f.key]: e.target.value }));
                    setPage(1);
                  }}
                >
                  <option value="">All {f.label.toLowerCase()}</option>
                  {f.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            {filtered && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setQ("");
                  setFilters({});
                  setPage(1);
                }}
              >
                Clear
              </Button>
            )}
            {list.loading && list.rows.length > 0 && <span className="ml-auto text-[12px] text-muted">Updating…</span>}
          </div>

          {list.error ? (
            <ErrorState error={list.error} onRetry={list.reload} />
          ) : list.loading && !list.rows.length ? (
            <TableSkeleton cols={Math.min(p.columns.length + 1, 5)} />
          ) : !list.rows.length ? (
            <EmptyState
              title={filtered ? "Nothing matches these filters" : `No ${p.title.toLowerCase()} yet`}
              description={filtered ? "Try a different search or clear the filters." : p.emptyHint}
              action={
                !filtered && can("content.write") ? (
                  <ButtonLink href={`${p.basePath}new/`} variant="primary" icon="plus">
                    {p.newLabel ?? "New"}
                  </ButtonLink>
                ) : undefined
              }
            />
          ) : (
            <div className="a-table-wrap">
              <table className="a-table a-table-stack">
                <thead>
                  <tr>
                    {p.columns.map((c) => (
                      <th key={c.key} scope="col" className={c.className}>
                        {c.sort ? <SortHeader label={c.label} field={c.sort} sort={sort.sort} order={sort.order} onSort={onSort} /> : c.label}
                      </th>
                    ))}
                    <th scope="col" className="w-0 text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className={cx(list.loading && "opacity-60")}>
                  {list.rows.map((row) => {
                    const view = p.viewHref?.(row);
                    return (
                      <tr key={row.id}>
                        {p.columns.map((c, i) => (
                          <td key={c.key} data-label={i === 0 ? undefined : c.label} className={c.className}>
                            {i === 0 ? (
                              <Link href={`${p.basePath}${row.id}/`} className="font-medium text-fg hover:text-accent-2">
                                {c.render(row)}
                              </Link>
                            ) : (
                              c.render(row)
                            )}
                          </td>
                        ))}
                        <td className="whitespace-nowrap text-right">
                          <span className="inline-flex items-center gap-0.5">
                            {view && (
                              <a href={siteHref(view)} target="_blank" rel="noopener noreferrer" className="a-btn a-btn-ghost a-btn-sm a-btn-icon" aria-label={`View “${p.rowLabel(row)}” on site`} title="View on site">
                                <Icon name="external" size={14} />
                              </a>
                            )}
                            <Link href={`${p.basePath}${row.id}/`} className="a-btn a-btn-ghost a-btn-sm a-btn-icon" aria-label={`Edit “${p.rowLabel(row)}”`} title={can("content.write") ? "Edit" : "Open"}>
                              <Icon name={can("content.write") ? "edit" : "eye"} size={14} />
                            </Link>
                            {can("content.delete") && <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label={`Delete “${p.rowLabel(row)}”`} title="Delete" onClick={() => remove(row)} />}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination meta={list.meta} onPage={setPage} />
        </div>
      )}
    </div>
  );
}

/** Loads every row in sortOrder, lets the user drag or use arrows, then saves with PUT …/order. */
function ReorderPanel<T extends { id: string }>({ resource, rowLabel, onDone, query }: { resource: string; rowLabel: (r: T) => string; onDone: () => void; query?: Record<string, string> }) {
  const toast = useToast();
  const list = useApiList<T>(resource, { page: 1, pageSize: 100, sort: "sortOrder", order: "asc", ...query });
  const [order, setOrder] = useState<T[] | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const rows = order ?? list.rows;
  const dirty = order !== null;

  async function save() {
    setSaving(true);
    try {
      await api.put(`${resource}/order`, { ids: rows.map((r) => r.id) });
      toast.success("Order saved.");
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="a-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <p className="text-[13px] text-muted">Drag rows or use the arrows, then save. This order is used on the public site.</p>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={saving} disabled={!dirty}>
            Save order
          </Button>
        </div>
      </div>
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <TableSkeleton cols={2} />
      ) : !rows.length ? (
        <EmptyState title="Nothing to reorder" />
      ) : (
        <ol>
          {rows.map((r, i) => (
            <li
              key={r.id}
              draggable
              onDragStart={(e) => {
                setDrag(i);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (drag === null || drag === i) return;
                setOrder(move(rows, drag, i));
                setDrag(i);
              }}
              onDragEnd={() => setDrag(null)}
              className={cx("flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0", drag === i && "bg-white/[0.04]")}
            >
              <Icon name="grip" size={16} className="shrink-0 cursor-grab text-muted" />
              <span className="w-7 shrink-0 font-mono text-[12px] text-muted">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-[13.5px] text-fg">{rowLabel(r)}</span>
              <span className="inline-flex">
                <Button size="sm" variant="ghost" iconOnly icon="arrowUp" aria-label={`Move ${rowLabel(r)} up`} disabled={i === 0} onClick={() => setOrder(move(rows, i, i - 1))} />
                <Button size="sm" variant="ghost" iconOnly icon="arrowDown" aria-label={`Move ${rowLabel(r)} down`} disabled={i === rows.length - 1} onClick={() => setOrder(move(rows, i, i + 1))} />
              </span>
            </li>
          ))}
        </ol>
      )}
      {list.meta && list.meta.total > 100 && <p className="border-t border-line px-4 py-2 text-[12px] text-muted">Showing the first 100 items.</p>}
    </div>
  );
}

export { ReorderPanel };
