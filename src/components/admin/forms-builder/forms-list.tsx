"use client";

import Link from "next/link";
import { useState } from "react";
import { useCan } from "../context";
import { formatDate, timeAgo, useApiList } from "../hooks";
import { Badge, ButtonLink, EmptyState, ErrorState, PageHeader, SearchInput, StatusBadge, TableSkeleton } from "../ui";
import { normalizeForm, PURPOSE_LABEL } from "./shared";

export function FormsList() {
  const can = useCan();
  const [q, setQ] = useState("");
  // The contract lists forms without paging params; search filters client-side.
  const list = useApiList<unknown>("admin/forms", {});
  const forms = list.rows.map(normalizeForm);
  const needle = q.trim().toLowerCase();
  const rows = needle ? forms.filter((f) => f.name.toLowerCase().includes(needle) || f.key.includes(needle)) : forms;

  return (
    <div>
      <PageHeader
        title="Forms"
        description="Build the forms visitors fill in: fields, validation, success message and who gets notified. Contact and Get Featured are core forms; their submissions stay in Leads."
        actions={
          can("forms.create") ? (
            <ButtonLink href="/admin/forms/new/" variant="primary" icon="plus">
              New form
            </ButtonLink>
          ) : undefined
        }
      />
      <div className="a-card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3">
          <SearchInput className="w-full sm:w-64" value={q} onChange={setQ} placeholder="Search name or key…" label="Search forms" />
          {list.loading && list.rows.length > 0 && <span className="ml-auto text-[12px] text-muted">Updating…</span>}
        </div>
        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : list.loading && !list.rows.length ? (
          <TableSkeleton cols={5} />
        ) : !rows.length ? (
          <EmptyState
            icon="form"
            title={needle ? "No forms match this search" : "No forms yet"}
            description={needle ? "Try another name or key." : "Create a form, then add it to a page with the Contact form block."}
            action={
              !needle && can("forms.create") ? (
                <ButtonLink href="/admin/forms/new/" variant="primary" icon="plus">
                  New form
                </ButtonLink>
              ) : undefined
            }
          />
        ) : (
          <div className="a-table-wrap">
            <table className="a-table a-table-stack">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Key</th>
                  <th scope="col">Purpose</th>
                  <th scope="col">Fields</th>
                  <th scope="col">Status</th>
                  <th scope="col">Updated</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <Link href={`/admin/forms/${f.id}/`} className="font-medium text-fg hover:text-accent-2">
                        {f.name || "Untitled form"}
                      </Link>
                    </td>
                    <td data-label="Key" className="font-mono text-[12.5px] text-fg-2">
                      {f.key}
                    </td>
                    <td data-label="Purpose">
                      <Badge tone={f.purpose === "custom" ? "neutral" : "gold"}>{PURPOSE_LABEL[f.purpose]}</Badge>
                    </td>
                    <td data-label="Fields" className="tabular-nums text-fg-2">
                      {f.fields.length}
                    </td>
                    <td data-label="Status">
                      {f.status === "published" ? (
                        <Badge tone="success" dot>
                          Enabled
                        </Badge>
                      ) : f.status === "draft" ? (
                        <Badge dot>Disabled</Badge>
                      ) : (
                        <StatusBadge status={f.status} />
                      )}
                    </td>
                    <td data-label="Updated" className="whitespace-nowrap text-fg-2" title={formatDate(f.updatedAt, true)}>
                      {timeAgo(f.updatedAt)}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <span className="inline-flex gap-1.5">
                        {can("leads.view") &&
                          (f.purpose === "custom" ? (
                            <ButtonLink size="sm" variant="ghost" href={`/admin/forms/${f.id}/submissions/`} icon="leads">
                              Submissions
                            </ButtonLink>
                          ) : (
                            <ButtonLink size="sm" variant="ghost" href={`/admin/leads/?tab=${f.purpose}`} icon="leads">
                              Leads
                            </ButtonLink>
                          ))}
                        <ButtonLink size="sm" variant="ghost" href={`/admin/forms/${f.id}/`} icon="edit">
                          {can("forms.edit") ? "Edit" : "View"}
                        </ButtonLink>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
