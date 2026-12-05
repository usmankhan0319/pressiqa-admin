"use client";

import { useEffect, useMemo, useState } from "react";
import { useCan } from "./context";
import { cleanStats, docDefaults, docFromApi, docToApi, DocumentEditor, str, type DocForm } from "./document-editor";
import { StatListEditor } from "./form-parts";
import { formatDate, useApi, useApiList } from "./hooks";
import { Icon } from "./icons";
import { ImageField } from "./media";
import { ResourceList, STATUS_FILTER, type Column } from "./resource-list";
import { RichTextEditor } from "./rich-text";
import type { BlogCategory, BlogPost, BlogTag, CaseStudy, Page, PageKind, Publication, Service, StatValue } from "./types";
import { Badge, ButtonLink, Card, cx, Field, Notice, SelectInput, StatusBadge, TextArea, TextInput, Toggle } from "./ui";

const isLive = (r: { status: string; publishedAt: string | null }) => r.status === "published" && (!r.publishedAt || new Date(r.publishedAt) <= new Date());
const updatedCol = <T extends { updatedAt: string }>(): Column<T> => ({ key: "updatedAt", label: "Updated", sort: "updatedAt", render: (r) => <span className="text-muted">{formatDate(r.updatedAt)}</span>, className: "whitespace-nowrap" });
const statusCol = <T extends { status: string }>(): Column<T> => ({ key: "status", label: "Status", sort: "status", render: (r) => <StatusBadge status={r.status} /> });
const bool = (v: unknown) => v === true;

/* ════════════════════════ PAGES ════════════════════════ */

const KIND_LABEL: Record<PageKind, string> = { page: "Page", industry: "Industry", location: "Location" };
const KIND_PREFIX: Record<PageKind, string> = { page: "/", industry: "/industries/", location: "/locations/" };

export function PagesList() {
  return (
    <ResourceList<Page>
      title="Pages"
      description="Static pages, legal pages, and the industry and location landing pages."
      resource="admin/pages"
      basePath="/admin/pages/"
      rowLabel={(r) => r.title}
      newLabel="New page"
      filters={[STATUS_FILTER, { key: "kind", label: "Kinds", options: (Object.keys(KIND_LABEL) as PageKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] })) }]}
      viewHref={(r) => (isLive(r) ? r.path : null)}
      columns={[
        { key: "title", label: "Title", sort: "title", render: (r) => r.title },
        { key: "path", label: "Path", sort: "path", render: (r) => <span className="font-mono text-[12.5px] text-fg-2">{r.path}</span> },
        { key: "kind", label: "Kind", sort: "kind", render: (r) => <Badge>{KIND_LABEL[r.kind] ?? r.kind}</Badge> },
        statusCol<Page>(),
        updatedCol<Page>(),
      ]}
    />
  );
}

type PageForm = DocForm & { kind: PageKind; path: string; bodyHtml: string };
const pageFromApi = (raw: Record<string, unknown>): PageForm => ({
  ...docFromApi(raw),
  kind: (str(raw.kind) as PageKind) ?? "page",
  path: str(raw.path) ?? "/",
  bodyHtml: str(raw.bodyHtml) ?? "",
});

function PathField({ form, set, error, isNew }: { form: PageForm; set: (p: Partial<PageForm>) => void; error?: string; isNew: boolean }) {
  const suggested = `${KIND_PREFIX[form.kind]}${form.slug ? `${form.slug}/` : ""}`;
  const [follow, setFollow] = useState(isNew);
  const value = follow ? suggested : form.path;
  const needsSync = follow && form.path !== suggested;
  useEffect(() => {
    if (needsSync) set({ path: suggested });
  }, [needsSync, suggested, set]);
  return (
    <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
      <SelectInput
        label="Kind"
        value={form.kind}
        onChange={(e) => set({ kind: e.target.value as PageKind })}
        options={(Object.keys(KIND_LABEL) as PageKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
      />
      <TextInput
        label="Public path"
        value={value}
        onChange={(e) => {
          setFollow(false);
          set({ path: e.target.value.toLowerCase() });
        }}
        error={error}
        required
        hint={follow ? "Follows kind and slug. Edit to set a custom path (start and end with /)." : form.path !== suggested ? `Suggested: ${suggested}` : "Starts and ends with /, e.g. /about-us/. The home page is /."}
        className="font-mono"
      />
    </div>
  );
}

export function PageEditor({ id }: { id: string }) {
  return (
    <DocumentEditor<PageForm>
      options={{
        resource: "admin/pages",
        id,
        basePath: "/admin/pages/",
        entityLabel: "Page",
        defaults: { ...docDefaults(), kind: "page", path: "/", bodyHtml: "" },
        fromApi: pageFromApi,
        toApi: (f) => ({ ...docToApi(f), kind: f.kind, path: f.path, bodyHtml: f.bodyHtml || null }),
        validate: (f): Record<string, string> => (/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$/.test(f.path) ? {} : { path: "Use a path that starts and ends with “/”, e.g. /about-us/." }),
      }}
      heading={(f, isNew) => (isNew ? "New page" : f.title || "Untitled page")}
      backLabel="Pages"
      publicPath={(f) => f.path}
      main={(f) => (
        <>
          <PathField form={f.form} set={(p) => f.patch(p)} error={f.errors.path} isNew={f.isNew} />
          {!f.isNew && (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-night-2 px-3.5 py-3">
              <Icon name="blocks" size={16} className="text-gold-2" />
              <p className="min-w-0 flex-1 text-[13px] text-fg-2">Build this page visually with blocks, drafts, preview and scheduled publishing.</p>
              <ButtonLink href={`/admin/pages/${id}/builder/`} size="sm" variant="primary" icon="blocks">
                Open page builder
              </ButtonLink>
            </div>
          )}
        </>
      )}
      afterHero={(f) => (
        <Card title="Body" description="Long-form HTML body, used by legal pages (privacy, terms). Leave empty for section-based pages.">
          <RichTextEditor label="Page body" value={f.form.bodyHtml} onChange={(v) => f.set("bodyHtml", v)} error={f.errors.bodyHtml} />
        </Card>
      )}
    />
  );
}

/* ════════════════════════ SERVICES ════════════════════════ */

export function ServicesList() {
  return (
    <ResourceList<Service>
      title="Services"
      description="Service pages and the cards that link to them."
      resource="admin/services"
      basePath="/admin/services/"
      rowLabel={(r) => r.name || r.title}
      newLabel="New service"
      reorderable
      defaultSort={{ sort: "sortOrder", order: "asc" }}
      filters={[STATUS_FILTER]}
      viewHref={(r) => (isLive(r) ? `/services/${r.slug}/` : null)}
      columns={[
        { key: "name", label: "Service", sort: "name", render: (r) => r.name || r.title },
        { key: "slug", label: "Slug", sort: "slug", render: (r) => <span className="font-mono text-[12.5px] text-fg-2">{r.slug}</span> },
        { key: "featured", label: "Featured", render: (r) => (r.isFeatured ? <Badge tone="gold">Featured</Badge> : <span className="text-muted">—</span>) },
        statusCol<Service>(),
        { key: "sortOrder", label: "Order", sort: "sortOrder", render: (r) => <span className="tabular-nums text-muted">{r.sortOrder}</span> },
        updatedCol<Service>(),
      ]}
    />
  );
}

type ServiceForm = DocForm & { name: string; summary: string | null; icon: string | null; cardImage: string | null; isFeatured: boolean };

export function ServiceEditor({ id }: { id: string }) {
  return (
    <DocumentEditor<ServiceForm>
      options={{
        resource: "admin/services",
        id,
        basePath: "/admin/services/",
        entityLabel: "Service",
        defaults: { ...docDefaults(), name: "", summary: null, icon: null, cardImage: null, isFeatured: false },
        fromApi: (raw) => ({ ...docFromApi(raw), name: str(raw.name) ?? "", summary: str(raw.summary), icon: str(raw.icon), cardImage: str(raw.cardImage), isFeatured: bool(raw.isFeatured) }),
        toApi: (f) => ({ ...docToApi(f), name: f.name.trim(), summary: f.summary || null, icon: f.icon || null, cardImage: f.cardImage || null, isFeatured: f.isFeatured }),
        validate: (f) => {
          const e: Record<string, string> = {};
          if (!f.name.trim()) e.name = "A short service name is required.";
          if (f.icon && !/^[a-z0-9-]*$/.test(f.icon)) e.icon = "Lowercase letters, numbers and hyphens.";
          return e;
        },
      }}
      heading={(f, isNew) => (isNew ? "New service" : f.name || f.title || "Untitled service")}
      backLabel="Services"
      slugPrefix="/services/"
      publicPath={(f) => (f.slug ? `/services/${f.slug}/` : null)}
      descriptionFallback={(f) => f.summary}
      main={(f) => (
        <>
          <TextInput label="Name" value={f.form.name} onChange={(e) => f.set("name", e.target.value)} hint="Short name used on cards and menus, e.g. “Crisis PR”." error={f.errors.name} required maxLength={120} />
          <TextArea label="Summary" value={f.form.summary ?? ""} onChange={(e) => f.set("summary", e.target.value || null)} rows={3} hint="One or two sentences for service cards." error={f.errors.summary} />
        </>
      )}
      afterHero={(f) => (
        <Card title="Card">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput label="Icon key" value={f.form.icon ?? ""} onChange={(e) => f.set("icon", e.target.value || null)} hint="Optional icon name used by the site, e.g. “megaphone”." error={f.errors.icon} maxLength={40} />
            </div>
            <ImageField label="Card image" value={f.form.cardImage} onChange={(v) => f.set("cardImage", v)} error={f.errors.cardImage} />
            <Toggle label="Featured service" description="Highlighted on the home page and service overview." checked={f.form.isFeatured} onChange={(v) => f.set("isFeatured", v)} />
          </div>
        </Card>
      )}
    />
  );
}

/* ════════════════════════ PUBLICATIONS ════════════════════════ */

export function PublicationsList() {
  return (
    <ResourceList<Publication>
      title="Publications"
      description="Media outlets, their “get featured in” landing pages and the public showcase strip."
      resource="admin/publications"
      basePath="/admin/publications/"
      rowLabel={(r) => r.name || r.title}
      newLabel="New publication"
      reorderable
      defaultSort={{ sort: "sortOrder", order: "asc" }}
      filters={[
        STATUS_FILTER,
        { key: "verified", label: "Verification", options: [{ value: "1", label: "Verified" }, { value: "0", label: "Not verified" }] },
        { key: "showcase", label: "Showcase", options: [{ value: "1", label: "In showcase" }, { value: "0", label: "Not in showcase" }] },
      ]}
      viewHref={(r) => (isLive(r) ? `/magazines/${r.slug}/` : null)}
      columns={[
        {
          key: "name",
          label: "Publication",
          sort: "name",
          render: (r) => (
            <span className="inline-flex items-center gap-2.5">
              <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded bg-white/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.logoUrl ? <img src={r.logoUrl} alt="" className="max-h-full max-w-full object-contain" /> : <Icon name="publication" size={14} className="text-muted" />}
              </span>
              {r.name || r.title}
            </span>
          ),
        },
        { key: "verified", label: "Verified", render: (r) => (r.isVerified ? <Badge tone="success">Verified</Badge> : <Badge>Unverified</Badge>) },
        { key: "showcase", label: "Showcase", render: (r) => (r.showInShowcase ? (r.isVerified ? <Badge tone="gold">Shown</Badge> : <Badge tone="warn">Hidden until verified</Badge>) : <span className="text-muted">—</span>) },
        statusCol<Publication>(),
        updatedCol<Publication>(),
      ]}
    />
  );
}

type PublicationForm = DocForm & { name: string; description: string | null; logoUrl: string | null; websiteUrl: string | null; isVerified: boolean; showInShowcase: boolean };

function PublicationFlags({ f }: { f: { form: PublicationForm; set: <K extends keyof PublicationForm>(k: K, v: PublicationForm[K]) => void } }) {
  const can = useCan();
  return (
    <Card title="Verification & showcase">
      <div className="space-y-4">
        <Notice tone="gold">The public “featured in” strip only shows publications that are both verified and in the showcase. Verify only outlets where coverage has actually been published.</Notice>
        <Toggle
          label="Verified"
          description={can("content.publish") ? "Confirmed that client coverage has run in this outlet." : "Only Content Managers and Administrators can change verification."}
          checked={f.form.isVerified}
          disabled={!can("content.publish")}
          onChange={(v) => f.set("isVerified", v)}
        />
        <Toggle label="Show in showcase" description="Include in the “featured in” logo strip (once verified)." checked={f.form.showInShowcase} onChange={(v) => f.set("showInShowcase", v)} />
        {f.form.showInShowcase && !f.form.isVerified && <p className="text-[12.5px] text-[var(--a-warn)]">Not shown publicly until it is verified.</p>}
      </div>
    </Card>
  );
}

export function PublicationEditor({ id }: { id: string }) {
  return (
    <DocumentEditor<PublicationForm>
      options={{
        resource: "admin/publications",
        id,
        basePath: "/admin/publications/",
        entityLabel: "Publication",
        defaults: { ...docDefaults(), name: "", description: null, logoUrl: null, websiteUrl: null, isVerified: false, showInShowcase: false },
        fromApi: (raw) => ({
          ...docFromApi(raw),
          name: str(raw.name) ?? "",
          description: str(raw.description),
          logoUrl: str(raw.logoUrl),
          websiteUrl: str(raw.websiteUrl),
          isVerified: bool(raw.isVerified),
          showInShowcase: bool(raw.showInShowcase),
        }),
        toApi: (f) => ({ ...docToApi(f), name: f.name.trim(), description: f.description || null, logoUrl: f.logoUrl || null, websiteUrl: f.websiteUrl || null, isVerified: f.isVerified, showInShowcase: f.showInShowcase }),
        validate: (f) => {
          const e: Record<string, string> = {};
          if (!f.name.trim()) e.name = "The outlet name is required.";
          if (f.websiteUrl && !/^https?:\/\/\S+$/i.test(f.websiteUrl)) e.websiteUrl = "Use a full https:// URL.";
          return e;
        },
      }}
      heading={(f, isNew) => (isNew ? "New publication" : f.name || f.title || "Untitled publication")}
      backLabel="Publications"
      slugPrefix="/magazines/"
      publicPath={(f) => (f.slug ? `/magazines/${f.slug}/` : null)}
      descriptionFallback={(f) => f.description}
      main={(f) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Outlet name" value={f.form.name} onChange={(e) => f.set("name", e.target.value)} error={f.errors.name} required maxLength={120} placeholder="Forbes" />
            <TextInput label="Website URL" type="url" value={f.form.websiteUrl ?? ""} onChange={(e) => f.set("websiteUrl", e.target.value || null)} error={f.errors.websiteUrl} placeholder="https://" />
          </div>
          <TextArea label="Description" value={f.form.description ?? ""} onChange={(e) => f.set("description", e.target.value || null)} rows={3} error={f.errors.description} />
          <ImageField label="Logo" value={f.form.logoUrl} onChange={(v) => f.set("logoUrl", v)} hint="Transparent PNG or WebP on a dark background. SVG is not accepted." error={f.errors.logoUrl} aspect="aspect-[3/2]" />
        </>
      )}
      sidebar={(f) => <PublicationFlags f={f} />}
    />
  );
}

/* ════════════════════════ CASE STUDIES ════════════════════════ */

export function CaseStudiesList() {
  return (
    <ResourceList<CaseStudy>
      title="Case Studies"
      description="Client results. Only verified, factual outcomes."
      resource="admin/case-studies"
      basePath="/admin/case-studies/"
      rowLabel={(r) => r.title}
      newLabel="New case study"
      filters={[STATUS_FILTER, { key: "featured", label: "Featured", options: [{ value: "1", label: "Featured" }, { value: "0", label: "Not featured" }] }]}
      viewHref={(r) => (isLive(r) ? `/case-studies/${r.slug}/` : null)}
      columns={[
        { key: "title", label: "Title", sort: "title", render: (r) => r.title },
        { key: "client", label: "Client", sort: "clientName", render: (r) => <span className="text-fg-2">{r.clientName}</span> },
        { key: "category", label: "Category", sort: "category", render: (r) => r.category ?? <span className="text-muted">—</span> },
        { key: "featured", label: "Featured", render: (r) => (r.isFeatured ? <Badge tone="gold">Featured</Badge> : <span className="text-muted">—</span>) },
        statusCol<CaseStudy>(),
        updatedCol<CaseStudy>(),
      ]}
    />
  );
}

type CaseStudyForm = DocForm & {
  clientName: string;
  clientRole: string | null;
  category: string | null;
  industry: string | null;
  results: StatValue[];
  isFeatured: boolean;
  publicationIds: string[];
};

function caseFromApi(raw: Record<string, unknown>): CaseStudyForm {
  let ids: string[] = [];
  if (Array.isArray(raw.publicationIds)) ids = raw.publicationIds.map(String);
  else if (Array.isArray(raw.publications)) ids = (raw.publications as { id?: string; publicationId?: string }[]).map((p) => p.id ?? p.publicationId ?? "").filter(Boolean);
  return {
    ...docFromApi(raw),
    clientName: str(raw.clientName) ?? "",
    clientRole: str(raw.clientRole),
    category: str(raw.category),
    industry: str(raw.industry),
    results: Array.isArray(raw.results) ? (raw.results as StatValue[]).map((s) => ({ value: s?.value ?? "", label: s?.label ?? "" })) : [],
    isFeatured: bool(raw.isFeatured),
    publicationIds: ids,
  };
}

function PublicationMultiSelect({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  const list = useApiList<Publication>("admin/publications", { pageSize: 100, sort: "name", order: "asc" });
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return list.rows.filter((p) => !t || (p.name || p.title).toLowerCase().includes(t));
  }, [list.rows, q]);
  const selected = list.rows.filter((p) => value.includes(p.id));
  return (
    <Field label="Publications featured in" htmlFor="cs-pubs-search" hint="Only outlets where this client's coverage actually ran.">
      {selected.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {selected.map((p) => (
            <span key={p.id} className="inline-flex h-7 items-center gap-1.5 rounded border border-line-strong bg-raised pl-2.5 pr-1 text-[12.5px] text-fg">
              {p.name || p.title}
              <button type="button" className="grid size-5 place-items-center rounded text-muted hover:bg-white/10 hover:text-fg" aria-label={`Remove ${p.name || p.title}`} onClick={() => onChange(value.filter((x) => x !== p.id))}>
                <Icon name="close" size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      <input id="cs-pubs-search" className="a-input" placeholder="Filter publications…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-2 max-h-56 overflow-y-auto rounded-md border border-line a-scroll-thin" role="group" aria-label="Publications">
        {list.error ? (
          <p className="px-3 py-3 text-[12.5px] text-[#f3a29c]">Could not load publications: {list.error.message}</p>
        ) : list.loading ? (
          <p className="px-3 py-3 text-[12.5px] text-muted">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="px-3 py-3 text-[12.5px] text-muted">No publications.</p>
        ) : (
          shown.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-2.5 border-b border-line px-3 py-2 text-[13px] last:border-b-0 hover:bg-white/[0.03]">
              <input type="checkbox" className="a-check" checked={value.includes(p.id)} onChange={(e) => onChange(e.target.checked ? [...value, p.id] : value.filter((x) => x !== p.id))} />
              <span className="min-w-0 flex-1 truncate text-fg-2">{p.name || p.title}</span>
              {p.isVerified ? <Badge tone="success">Verified</Badge> : <Badge>Unverified</Badge>}
            </label>
          ))
        )}
      </div>
    </Field>
  );
}

export function CaseStudyEditor({ id }: { id: string }) {
  return (
    <DocumentEditor<CaseStudyForm>
      options={{
        resource: "admin/case-studies",
        id,
        basePath: "/admin/case-studies/",
        entityLabel: "Case study",
        defaults: { ...docDefaults(), clientName: "", clientRole: null, category: null, industry: null, results: [], isFeatured: false, publicationIds: [] },
        fromApi: caseFromApi,
        toApi: (f) => ({
          ...docToApi(f),
          clientName: f.clientName.trim(),
          clientRole: f.clientRole || null,
          category: f.category || null,
          industry: f.industry || null,
          results: cleanStats(f.results),
          isFeatured: f.isFeatured,
          publicationIds: f.publicationIds,
        }),
        validate: (f): Record<string, string> => (f.clientName.trim() ? {} : { clientName: "The client name is required." }),
      }}
      heading={(f, isNew) => (isNew ? "New case study" : f.title || "Untitled case study")}
      backLabel="Case studies"
      slugPrefix="/case-studies/"
      publicPath={(f) => (f.slug ? `/case-studies/${f.slug}/` : null)}
      main={(f) => (
        <>
          <Notice tone="gold">
            Only enter <strong className="font-semibold text-fg">verified, factual outcomes</strong> the client has approved: real publications, real figures, real quotes. No estimates, projections or invented results.
          </Notice>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Client name" value={f.form.clientName} onChange={(e) => f.set("clientName", e.target.value)} error={f.errors.clientName} required maxLength={160} />
            <TextInput label="Client role" value={f.form.clientRole ?? ""} onChange={(e) => f.set("clientRole", e.target.value || null)} placeholder="Founder & CEO, Acme" error={f.errors.clientRole} maxLength={200} />
            <TextInput label="Category" value={f.form.category ?? ""} onChange={(e) => f.set("category", e.target.value || null)} placeholder="e.g. Startup PR" error={f.errors.category} maxLength={80} />
            <TextInput label="Industry" value={f.form.industry ?? ""} onChange={(e) => f.set("industry", e.target.value || null)} placeholder="e.g. Fintech" error={f.errors.industry} maxLength={80} />
          </div>
        </>
      )}
      afterHero={(f) => (
        <Card title="Results & coverage">
          <div className="space-y-5">
            <StatListEditor label="Results" value={f.form.results} onChange={(v) => f.set("results", v)} valuePlaceholder="12" labelPlaceholder="Tier-1 features" hint="Verified figures only. Empty rows are ignored." />
            <PublicationMultiSelect value={f.form.publicationIds} onChange={(v) => f.set("publicationIds", v)} />
            <Toggle label="Featured case study" description="Highlighted on the home page and case study index." checked={f.form.isFeatured} onChange={(v) => f.set("isFeatured", v)} />
          </div>
        </Card>
      )}
    />
  );
}

/* ════════════════════════ BLOG ════════════════════════ */

export function BlogList() {
  const cats = useApiList<BlogCategory>("admin/blog-categories", { pageSize: 100 });
  return (
    <ResourceList<BlogPost>
      title="Blog"
      description="Articles, drafts and scheduled posts."
      resource="admin/blog-posts"
      basePath="/admin/blog/"
      rowLabel={(r) => r.title}
      newLabel="New post"
      defaultSort={{ sort: "updatedAt", order: "desc" }}
      headerExtra={
        <ButtonLink href="/admin/blog/taxonomy/" icon="tag">
          Categories &amp; tags
        </ButtonLink>
      }
      filters={[STATUS_FILTER, ...(cats.rows.length ? [{ key: "categoryId", label: "Categories", options: cats.rows.map((c) => ({ value: String(c.id), label: c.name })) }] : [])]}
      viewHref={(r) => (isLive(r) ? `/blog/${r.slug}/` : null)}
      columns={[
        { key: "title", label: "Title", sort: "title", render: (r) => r.title },
        { key: "category", label: "Category", render: (r) => r.category?.name ?? <span className="text-muted">—</span> },
        { key: "author", label: "Author", sort: "authorName", render: (r) => r.authorName ?? <span className="text-muted">—</span> },
        statusCol<BlogPost>(),
        {
          key: "publishedAt",
          label: "Publish date",
          sort: "publishedAt",
          render: (r) => <span className={cx("whitespace-nowrap", r.status === "scheduled" ? "text-accent-2" : "text-muted")}>{formatDate(r.publishedAt, r.status === "scheduled")}</span>,
        },
        updatedCol<BlogPost>(),
      ]}
    />
  );
}

type BlogForm = DocForm & {
  excerpt: string | null;
  contentHtml: string;
  categoryId: number | null;
  authorName: string | null;
  authorImage: string | null;
  readMinutes: number | null;
  tags: string[];
};

function blogFromApi(raw: Record<string, unknown>): BlogForm {
  const tags = Array.isArray(raw.tags) ? (raw.tags as (BlogTag | { tag?: BlogTag })[]).map((t) => ("name" in t ? t.name : (t.tag?.name ?? ""))).filter(Boolean) : [];
  return {
    ...docFromApi(raw),
    excerpt: str(raw.excerpt),
    contentHtml: str(raw.contentHtml) ?? "",
    categoryId: typeof raw.categoryId === "number" ? raw.categoryId : null,
    authorName: str(raw.authorName),
    authorImage: str(raw.authorImage),
    readMinutes: typeof raw.readMinutes === "number" ? raw.readMinutes : null,
    tags,
  };
}

function estimateMinutes(html: string) {
  const words = html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  return words ? Math.max(1, Math.round(words / 230)) : null;
}

function TagInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState("");
  const all = useApiList<BlogTag>("admin/blog-tags", { pageSize: 100 });
  const t = text.trim().toLowerCase();
  const suggestions = t ? all.rows.filter((x) => x.name.toLowerCase().includes(t) && !value.some((v) => v.toLowerCase() === x.name.toLowerCase())).slice(0, 6) : [];
  const add = (name: string) => {
    const n = name.trim().replace(/,$/, "");
    if (!n || value.some((v) => v.toLowerCase() === n.toLowerCase())) return setText("");
    onChange([...value, n.slice(0, 80)]);
    setText("");
  };
  return (
    <Field label="Tags" htmlFor="post-tags" hint="Press Enter or comma to add. New tags are created when you save.">
      <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-line-strong bg-night-2 px-2 py-1.5 focus-within:border-[var(--a-accent)]">
        {value.map((tag) => (
          <span key={tag} className="inline-flex h-6 items-center gap-1 rounded bg-raised pl-2 pr-0.5 text-[12.5px] text-fg">
            {tag}
            <button type="button" className="grid size-5 place-items-center rounded text-muted hover:text-fg" aria-label={`Remove tag ${tag}`} onClick={() => onChange(value.filter((x) => x !== tag))}>
              <Icon name="close" size={11} />
            </button>
          </span>
        ))}
        <input
          id="post-tags"
          className="min-w-[120px] flex-1 bg-transparent px-1 text-[13.5px] text-fg outline-none"
          value={text}
          list="post-tag-suggestions"
          onChange={(e) => {
            const v = e.target.value;
            if (v.endsWith(",")) add(v);
            else setText(v);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(text);
            } else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => text.trim() && add(text)}
          placeholder={value.length ? "" : "Add a tag…"}
        />
      </div>
      {suggestions.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {suggestions.map((s) => (
            <button key={s.id} type="button" className="h-6 rounded border border-line px-2 text-[12px] text-fg-2 hover:border-line-strong hover:text-fg" onMouseDown={(e) => e.preventDefault()} onClick={() => add(s.name)}>
              + {s.name}
            </button>
          ))}
        </div>
      )}
    </Field>
  );
}

function CategorySelect({ value, onChange, error }: { value: number | null; onChange: (v: number | null) => void; error?: string }) {
  const cats = useApi<BlogCategory[]>("admin/blog-categories", { pageSize: 100 });
  return (
    <SelectInput
      label="Category"
      value={value === null ? "" : String(value)}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      placeholder={cats.error ? "Categories unavailable" : "No category"}
      options={(cats.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
      error={error}
      hint={cats.error ? cats.error.message : undefined}
    />
  );
}

export function BlogEditor({ id }: { id: string }) {
  return (
    <DocumentEditor<BlogForm>
      options={{
        resource: "admin/blog-posts",
        id,
        basePath: "/admin/blog/",
        entityLabel: "Post",
        defaults: { ...docDefaults(), excerpt: null, contentHtml: "", categoryId: null, authorName: null, authorImage: null, readMinutes: null, tags: [] },
        fromApi: blogFromApi,
        toApi: (f) => ({
          ...docToApi(f),
          excerpt: f.excerpt || null,
          contentHtml: f.contentHtml,
          categoryId: f.categoryId,
          authorName: f.authorName || null,
          authorImage: f.authorImage || null,
          readMinutes: f.readMinutes,
          tags: f.tags,
        }),
        validate: (f) => {
          const e: Record<string, string> = {};
          if (f.readMinutes !== null && (f.readMinutes < 1 || f.readMinutes > 600)) e.readMinutes = "Between 1 and 600 minutes.";
          if ((f.status === "published" || f.status === "scheduled") && !f.contentHtml.trim()) e.contentHtml = "Write the article before publishing.";
          return e;
        },
      }}
      heading={(f, isNew) => (isNew ? "New post" : f.title || "Untitled post")}
      backLabel="Blog"
      slugPrefix="/blog/"
      sections={false}
      publicPath={(f) => (f.slug ? `/blog/${f.slug}/` : null)}
      descriptionFallback={(f) => f.excerpt}
      main={(f) => <TextArea label="Excerpt" value={f.form.excerpt ?? ""} onChange={(e) => f.set("excerpt", e.target.value || null)} rows={3} hint="Shown on blog cards and as the default meta description." error={f.errors.excerpt} maxLength={1000} />}
      afterHero={(f) => (
        <Card title="Article">
          <RichTextEditor label="Article body" value={f.form.contentHtml} onChange={(v) => f.set("contentHtml", v)} error={f.errors.contentHtml} placeholder="Write the article…" />
        </Card>
      )}
      sidebar={(f) => (
        <Card title="Post details">
          <div className="space-y-4">
            <CategorySelect value={f.form.categoryId} onChange={(v) => f.set("categoryId", v)} error={f.errors.categoryId} />
            <TagInput value={f.form.tags} onChange={(v) => f.set("tags", v)} />
            <TextInput label="Author name" value={f.form.authorName ?? ""} onChange={(e) => f.set("authorName", e.target.value || null)} error={f.errors.authorName} maxLength={120} />
            <ImageField label="Author image" value={f.form.authorImage} onChange={(v) => f.set("authorImage", v)} aspect="aspect-square" error={f.errors.authorImage} />
            <TextInput
              label="Read time (minutes)"
              type="number"
              min={1}
              max={600}
              value={f.form.readMinutes ?? ""}
              onChange={(e) => f.set("readMinutes", e.target.value ? Math.round(Number(e.target.value)) : null)}
              error={f.errors.readMinutes}
              hint={(() => {
                const est = estimateMinutes(f.form.contentHtml);
                return est ? `Estimated from the text: about ${est} min.` : undefined;
              })()}
            />
          </div>
        </Card>
      )}
    />
  );
}

