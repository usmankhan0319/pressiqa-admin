"use client";

import { str } from "./document-editor";
import { useState } from "react";
import { useApi, useApiList, useDebounced } from "./hooks";
import { EditorFrame, useRecordForm } from "./record-form";
import { ResourceList } from "./resource-list";
import type { Faq, FaqOwnerType } from "./types";
import { Badge, Card, SearchInput, SelectInput, TextArea, TextInput, Toggle } from "./ui";

export const OWNER_LABEL: Record<FaqOwnerType, string> = {
  global: "Global (home page)",
  page: "Page",
  service: "Service",
  publication: "Publication",
  case_study: "Case study",
  blog_post: "Blog post",
};
const OWNER_RESOURCE: Partial<Record<FaqOwnerType, string>> = {
  page: "admin/pages",
  service: "admin/services",
  publication: "admin/publications",
  case_study: "admin/case-studies",
  blog_post: "admin/blog-posts",
};

export function FaqsList() {
  return (
    <ResourceList<Faq>
      title="FAQs"
      description="Questions shown on the home page (global) or attached to a specific page, service or other document. Filter by owner type to reorder that group."
      resource="admin/faqs"
      basePath="/admin/faqs/"
      rowLabel={(r) => r.question.slice(0, 80)}
      newLabel="New FAQ"
      reorderable
      defaultSort={{ sort: "sortOrder", order: "asc" }}
      searchPlaceholder="Search questions and answers…"
      filters={[
        { key: "ownerType", label: "Owners", options: (Object.keys(OWNER_LABEL) as FaqOwnerType[]).map((k) => ({ value: k, label: OWNER_LABEL[k] })) },
        { key: "visible", label: "Visibility", options: [{ value: "1", label: "Visible" }, { value: "0", label: "Hidden" }] },
      ]}
      columns={[
        { key: "question", label: "Question", sort: "question", render: (r) => <span className="line-clamp-2 max-w-[520px]">{r.question}</span> },
        { key: "owner", label: "Owner", sort: "ownerType", render: (r) => <Badge>{OWNER_LABEL[r.ownerType] ?? r.ownerType}</Badge> },
        { key: "visible", label: "Visibility", render: (r) => (r.isVisible ? <Badge tone="success">Visible</Badge> : <Badge>Hidden</Badge>) },
        { key: "sortOrder", label: "Order", sort: "sortOrder", render: (r) => <span className="tabular-nums text-muted">{r.sortOrder}</span> },
      ]}
    />
  );
}

type FaqForm = { question: string; answer: string; ownerType: FaqOwnerType; ownerId: string | null; sortOrder: number; isVisible: boolean };

const fromApi = (raw: Record<string, unknown>): FaqForm => ({
  question: str(raw.question) ?? "",
  answer: str(raw.answer) ?? "",
  ownerType: (str(raw.ownerType) as FaqOwnerType) ?? "global",
  ownerId: str(raw.ownerId),
  sortOrder: typeof raw.sortOrder === "number" ? raw.sortOrder : 0,
  isVisible: raw.isVisible !== false,
});

function OwnerSelect({ type, value, onChange, error }: { type: FaqOwnerType; value: string | null; onChange: (v: string | null) => void; error?: string }) {
  const resource = OWNER_RESOURCE[type] ?? null;
  const [q, setQ] = useState("");
  const dq = useDebounced(q.trim());
  const list = useApiList<OwnerRow>(resource, { pageSize: 50, sort: "title", order: "asc", q: dq });
  // Make sure the current owner is listed even when it is outside the first page of results.
  const current = useApi<OwnerRow>(resource && value ? `${resource}/${value}` : null);
  if (!resource) return null;
  const rows = current.data && !list.rows.some((r) => r.id === current.data!.id) ? [current.data, ...list.rows] : list.rows;
  const label = (r: OwnerRow) => (r.name ? r.name : r.title) + (r.path ? ` (${r.path})` : "");
  return (
    <div className="space-y-2">
      <SearchInput value={q} onChange={setQ} placeholder={`Search ${OWNER_LABEL[type].toLowerCase()}s…`} label={`Search ${OWNER_LABEL[type].toLowerCase()}s`} />
      <SelectInput
        label={`Which ${OWNER_LABEL[type].toLowerCase()}`}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        placeholder={list.loading ? "Loading…" : "Choose…"}
        options={rows.map((r) => ({ value: r.id, label: label(r) }))}
        error={error ?? (list.error ? `Could not load: ${list.error.message}` : undefined)}
        hint={list.meta && list.meta.total > rows.length ? `Showing ${rows.length} of ${list.meta.total}. Search to narrow down.` : undefined}
      />
    </div>
  );
}

type OwnerRow = { id: string; title: string; name?: string; path?: string };

export function FaqEditor({ id }: { id: string }) {
  const f = useRecordForm<FaqForm>({
    resource: "admin/faqs",
    id,
    basePath: "/admin/faqs/",
    entityLabel: "FAQ",
    defaults: { question: "", answer: "", ownerType: "global", ownerId: null, sortOrder: 0, isVisible: true },
    fromApi,
    toApi: (x) => ({ ...x, question: x.question.trim(), answer: x.answer.trim(), ownerId: x.ownerType === "global" ? null : x.ownerId }),
    validate: (x) => {
      const e: Record<string, string> = {};
      if (!x.question.trim()) e.question = "A question is required.";
      if (!x.answer.trim()) e.answer = "An answer is required.";
      if (x.ownerType !== "global" && !x.ownerId) e.ownerId = "Choose which document this FAQ belongs to.";
      return e;
    },
  });
  const form = f.form;
  return (
    <EditorFrame title={f.isNew ? "New FAQ" : "Edit FAQ"} backHref="/admin/faqs/" backLabel="FAQs" form={f}>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card title="Question & answer" className="min-w-0">
          <div className="space-y-4">
            <TextInput label="Question" value={form.question} onChange={(e) => f.set("question", e.target.value)} error={f.errors.question} required maxLength={1000} />
            <TextArea label="Answer" value={form.answer} onChange={(e) => f.set("answer", e.target.value)} rows={8} error={f.errors.answer} required hint="Plain text. Line breaks are kept." />
          </div>
        </Card>
        <Card title="Placement" className="min-w-0">
          <div className="space-y-4">
            <SelectInput
              label="Owner"
              value={form.ownerType}
              onChange={(e) => f.patch({ ownerType: e.target.value as FaqOwnerType, ownerId: null })}
              options={(Object.keys(OWNER_LABEL) as FaqOwnerType[]).map((k) => ({ value: k, label: OWNER_LABEL[k] }))}
              error={f.errors.ownerType}
              hint="Global FAQs appear on the home page."
            />
            <OwnerSelect key={form.ownerType} type={form.ownerType} value={form.ownerId} onChange={(v) => f.set("ownerId", v)} error={f.errors.ownerId} />
            <Toggle label="Visible" description="Hidden FAQs stay in the admin but are not shown on the site." checked={form.isVisible} onChange={(v) => f.set("isVisible", v)} />
            <TextInput label="Order" type="number" min={0} value={form.sortOrder} onChange={(e) => f.set("sortOrder", Math.max(0, Math.round(Number(e.target.value) || 0)))} hint="Lower numbers first. Or filter by owner in the list and use Reorder." />
          </div>
        </Card>
      </div>
    </EditorFrame>
  );
}
