"use client";

import { useState } from "react";
import { api, errorMessage } from "./api";
import { useCan } from "./context";
import { str } from "./document-editor";
import { formatDate, useApiList } from "./hooks";
import { Icon } from "./icons";
import { ImageField } from "./media";
import { useToast } from "./overlay";
import { EditorFrame, useRecordForm } from "./record-form";
import { ResourceList } from "./resource-list";
import type { CaseStudy, Testimonial } from "./types";
import { Badge, Button, Card, Notice, SelectInput, TextArea, TextInput, Toggle } from "./ui";

function ApproveButton({ row }: { row: Testimonial }) {
  const can = useCan();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [approved, setApproved] = useState(row.isApproved);
  if (!can("content.publish")) return approved ? <Badge tone="success">Approved</Badge> : <Badge>Hidden</Badge>;
  return (
    <Button
      size="sm"
      variant={approved ? "ghost" : "secondary"}
      icon={approved ? "eyeOff" : "check"}
      aria-label={`${approved ? "Hide" : "Approve"} testimonial from ${row.authorName}`}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const res = await api.patch<Testimonial>(`admin/testimonials/${row.id}`, { isApproved: !approved });
          setApproved(res?.isApproved ?? !approved);
          toast.success(approved ? "Hidden from the site." : "Approved and visible on the site.");
        } catch (e) {
          toast.error(errorMessage(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      {approved ? (
        <>
          <Badge tone="success">Approved</Badge>
          <span className="sr-only">Hide</span>
        </>
      ) : (
        "Approve"
      )}
    </Button>
  );
}

export function TestimonialsList() {
  return (
    <ResourceList<Testimonial>
      title="Testimonials"
      description="Client quotes and video testimonials. Only approved ones appear on the site."
      resource="admin/testimonials"
      basePath="/admin/testimonials/"
      rowLabel={(r) => r.authorName}
      newLabel="New testimonial"
      reorderable
      defaultSort={{ sort: "sortOrder", order: "asc" }}
      searchPlaceholder="Search by author, company or quote…"
      filters={[{ key: "approved", label: "Approval", options: [{ value: "1", label: "Approved" }, { value: "0", label: "Hidden / pending" }] }]}
      columns={[
        {
          key: "author",
          label: "Author",
          sort: "authorName",
          render: (r) => (
            <span className="inline-flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-white/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.avatarUrl ? <img src={r.avatarUrl} alt="" className="size-full object-cover" /> : <Icon name="user" size={14} className="text-muted" />}
              </span>
              <span className="min-w-0">
                <span className="block truncate">{r.authorName}</span>
                {r.authorTitle && <span className="block truncate text-[12px] font-normal text-muted">{r.authorTitle}</span>}
              </span>
            </span>
          ),
        },
        { key: "company", label: "Company", sort: "company", render: (r) => r.company ?? <span className="text-muted">—</span> },
        { key: "type", label: "Type", render: (r) => (r.videoUrl ? <Badge tone="accent">Video</Badge> : <Badge>Quote</Badge>) },
        { key: "approved", label: "Visibility", sort: "isApproved", render: (r) => <ApproveButton row={r} /> },
        { key: "updatedAt", label: "Updated", sort: "updatedAt", render: (r) => <span className="text-muted">{formatDate(r.updatedAt)}</span> },
      ]}
    />
  );
}

type TestimonialForm = {
  authorName: string;
  authorTitle: string | null;
  company: string | null;
  quote: string | null;
  videoUrl: string | null;
  posterUrl: string | null;
  logoUrl: string | null;
  avatarUrl: string | null;
  category: string | null;
  caseStudyId: string | null;
  isApproved: boolean;
  sortOrder: number;
};

const defaults: TestimonialForm = {
  authorName: "",
  authorTitle: null,
  company: null,
  quote: null,
  videoUrl: null,
  posterUrl: null,
  logoUrl: null,
  avatarUrl: null,
  category: null,
  caseStudyId: null,
  isApproved: false,
  sortOrder: 0,
};

const fromApi = (raw: Record<string, unknown>): TestimonialForm => ({
  authorName: str(raw.authorName) ?? "",
  authorTitle: str(raw.authorTitle),
  company: str(raw.company),
  quote: str(raw.quote),
  videoUrl: str(raw.videoUrl),
  posterUrl: str(raw.posterUrl),
  logoUrl: str(raw.logoUrl),
  avatarUrl: str(raw.avatarUrl),
  category: str(raw.category),
  caseStudyId: str(raw.caseStudyId),
  isApproved: raw.isApproved === true,
  sortOrder: typeof raw.sortOrder === "number" ? raw.sortOrder : 0,
});

export function TestimonialEditor({ id }: { id: string }) {
  const can = useCan();
  const f = useRecordForm<TestimonialForm>({
    resource: "admin/testimonials",
    id,
    basePath: "/admin/testimonials/",
    entityLabel: "Testimonial",
    defaults,
    fromApi,
    toApi: (x) => ({ ...x, authorName: x.authorName.trim() }),
    validate: (x) => {
      const e: Record<string, string> = {};
      if (!x.authorName.trim()) e.authorName = "The author's name is required.";
      if (!x.quote?.trim() && !x.videoUrl?.trim()) e.quote = "Add a quote or a video.";
      return e;
    },
  });
  const cases = useApiList<CaseStudy>("admin/case-studies", { pageSize: 100, sort: "title", order: "asc" });
  const form = f.form;

  return (
    <EditorFrame title={f.isNew ? "New testimonial" : form.authorName || "Testimonial"} backHref="/admin/testimonials/" backLabel="Testimonials" form={f}>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <Notice tone="gold">Publish only real testimonials the client has agreed to share, in their own words.</Notice>
          <Card title="Author">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput label="Name" value={form.authorName} onChange={(e) => f.set("authorName", e.target.value)} error={f.errors.authorName} required maxLength={160} />
              <TextInput label="Title" value={form.authorTitle ?? ""} onChange={(e) => f.set("authorTitle", e.target.value || null)} placeholder="Founder & CEO" error={f.errors.authorTitle} maxLength={200} />
              <TextInput label="Company" value={form.company ?? ""} onChange={(e) => f.set("company", e.target.value || null)} error={f.errors.company} maxLength={160} />
              <TextInput label="Category" value={form.category ?? ""} onChange={(e) => f.set("category", e.target.value || null)} placeholder="e.g. Startups" error={f.errors.category} maxLength={80} />
            </div>
          </Card>
          <Card title="Testimonial">
            <div className="space-y-4">
              <TextArea label="Quote" value={form.quote ?? ""} onChange={(e) => f.set("quote", e.target.value || null)} rows={5} error={f.errors.quote} hint="Required unless a video is provided." />
              <TextInput label="Video URL" type="url" value={form.videoUrl ?? ""} onChange={(e) => f.set("videoUrl", e.target.value || null)} placeholder="https://… (MP4 or a /media/ path)" error={f.errors.videoUrl} />
              <div className="grid gap-4 md:grid-cols-2">
                <ImageField label="Video poster" value={form.posterUrl} onChange={(v) => f.set("posterUrl", v)} error={f.errors.posterUrl} />
                <ImageField label="Company logo" value={form.logoUrl} onChange={(v) => f.set("logoUrl", v)} error={f.errors.logoUrl} aspect="aspect-[3/2]" />
                <ImageField label="Avatar" value={form.avatarUrl} onChange={(v) => f.set("avatarUrl", v)} error={f.errors.avatarUrl} aspect="aspect-square" />
              </div>
            </div>
          </Card>
        </div>
        <div className="min-w-0 space-y-6 lg:sticky lg:top-20">
          <Card title="Visibility">
            <div className="space-y-4">
              <Toggle
                label="Approved"
                description={can("content.publish") ? "Approved testimonials appear on the public site." : "Only Content Managers and Administrators can approve or hide testimonials."}
                checked={form.isApproved}
                disabled={!can("content.publish")}
                onChange={(v) => f.set("isApproved", v)}
              />
              <SelectInput
                label="Linked case study"
                value={form.caseStudyId ?? ""}
                onChange={(e) => f.set("caseStudyId", e.target.value || null)}
                placeholder="None"
                options={cases.rows.map((c) => ({ value: c.id, label: c.title }))}
                hint={cases.error ? `Could not load case studies: ${cases.error.message}` : undefined}
                error={f.errors.caseStudyId}
              />
              <TextInput label="Sort order" type="number" min={0} value={form.sortOrder} onChange={(e) => f.set("sortOrder", Math.max(0, Math.round(Number(e.target.value) || 0)))} hint="Lower numbers come first. You can also drag to reorder from the list." />
            </div>
          </Card>
        </div>
      </div>
    </EditorFrame>
  );
}
