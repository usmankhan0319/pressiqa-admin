"use client";

import { useState, type ReactNode } from "react";
import { PublishPanel, SeoPanel, SlugField, StatListEditor, validateSlug } from "./form-parts";
import { slugify } from "./hooks";
import { ImageField } from "./media";
import { EditorFrame, useRecordForm, type RecordFormOptions } from "./record-form";
import { cleanSections, normalizeSections, SectionsEditor } from "./sections-editor";
import type { ContentSection, ContentStatus, StatValue } from "./types";
import { Card, TextArea, TextInput } from "./ui";

/** Form shape of the shared document columns. */
export type DocForm = {
  slug: string;
  title: string;
  eyebrow: string | null;
  subtitle: string | null;
  heroImage: string | null;
  heroStats: StatValue[];
  sections: ContentSection[];
  seoTitle: string | null;
  seoDescription: string | null;
  ogImage: string | null;
  status: ContentStatus;
  publishedAt: string | null;
  sortOrder: number;
};

export const docDefaults = (): DocForm => ({
  slug: "",
  title: "",
  eyebrow: null,
  subtitle: null,
  heroImage: null,
  heroStats: [],
  sections: [],
  seoTitle: null,
  seoDescription: null,
  ogImage: null,
  status: "draft",
  publishedAt: null,
  sortOrder: 0,
});

export const cleanStats = (v: StatValue[]) => v.filter((s) => s.value.trim() && s.label.trim()).map((s) => ({ value: s.value.trim(), label: s.label.trim() }));

export const str = (v: unknown) => (typeof v === "string" ? v : null);

export function docFromApi(raw: Record<string, unknown>): DocForm {
  return {
    slug: str(raw.slug) ?? "",
    title: str(raw.title) ?? "",
    eyebrow: str(raw.eyebrow),
    subtitle: str(raw.subtitle),
    heroImage: str(raw.heroImage),
    heroStats: Array.isArray(raw.heroStats) ? (raw.heroStats as StatValue[]).map((s) => ({ value: s?.value ?? "", label: s?.label ?? "" })) : [],
    sections: normalizeSections(raw.sections),
    seoTitle: str(raw.seoTitle),
    seoDescription: str(raw.seoDescription),
    ogImage: str(raw.ogImage),
    status: (str(raw.status) as ContentStatus) ?? "draft",
    publishedAt: str(raw.publishedAt),
    sortOrder: typeof raw.sortOrder === "number" ? raw.sortOrder : 0,
  };
}

export function docToApi(f: DocForm): Record<string, unknown> {
  return {
    slug: f.slug,
    title: f.title.trim(),
    eyebrow: f.eyebrow || null,
    subtitle: f.subtitle || null,
    heroImage: f.heroImage || null,
    heroStats: cleanStats(f.heroStats),
    sections: cleanSections(f.sections),
    seoTitle: f.seoTitle || null,
    seoDescription: f.seoDescription || null,
    ogImage: f.ogImage || null,
    status: f.status,
    publishedAt: f.publishedAt,
    sortOrder: f.sortOrder,
  };
}

export function validateDoc(f: DocForm): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.title.trim()) e.title = "A title is required.";
  const s = validateSlug(f.slug);
  if (s) e.slug = s;
  if (f.status === "scheduled" && !f.publishedAt) e.publishedAt = "Pick a date and time for scheduled content.";
  return e;
}

type EditorProps<T extends DocForm> = {
  options: Omit<RecordFormOptions<T>, "validate"> & { validate?: (f: T) => Record<string, string> };
  heading: (f: T, isNew: boolean) => string;
  backLabel: string;
  /** Public URL prefix shown before the slug, e.g. "/services/". */
  slugPrefix?: string;
  /** Public path used for the SEO preview and "View on site". */
  publicPath: (f: T) => string | null;
  /** Fields that sit right under title/slug. */
  main?: (f: ReturnType<typeof useRecordForm<T>>) => ReactNode;
  /** Extra cards after the hero card (before sections). */
  afterHero?: (f: ReturnType<typeof useRecordForm<T>>) => ReactNode;
  /** Extra cards in the sidebar under Publishing. */
  sidebar?: (f: ReturnType<typeof useRecordForm<T>>) => ReactNode;
  /** Hide the structured sections editor (e.g. blog posts use the rich-text body instead). */
  sections?: boolean;
  /** Fallback meta description for the SEO preview. */
  descriptionFallback?: (f: T) => string | null;
};

export function DocumentEditor<T extends DocForm>(p: EditorProps<T>) {
  const f = useRecordForm<T>({
    ...p.options,
    validate: (form) => ({ ...validateDoc(form), ...(p.options.validate?.(form) ?? {}) }),
  });
  const [slugLocked, setSlugLocked] = useState(!f.isNew);
  const form = f.form;
  const path = p.publicPath(form) ?? `${p.slugPrefix ?? "/"}${form.slug ? `${form.slug}/` : ""}`;
  const isLive = form.status === "published" && (!form.publishedAt || new Date(form.publishedAt) <= new Date());
  const viewHref = !f.isNew && isLive && !f.dirty ? p.publicPath(form) : null;

  const setTitle = (title: string) => {
    const next: Partial<DocForm> = { title };
    if (!slugLocked) next.slug = slugify(title);
    f.patch(next as Partial<T>);
  };

  return (
    <EditorFrame title={p.heading(form, f.isNew)} backHref={p.options.basePath} backLabel={p.backLabel} form={f}>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <Card title="Basics">
            <div className="space-y-4">
              <TextInput label="Title" value={form.title} onChange={(e) => setTitle(e.target.value)} error={f.errors.title} required maxLength={300} />
              <SlugField
                value={form.slug}
                onChange={(slug) => f.set("slug", slug as T["slug"])}
                locked={slugLocked}
                onLock={() => setSlugLocked(true)}
                prefix={p.slugPrefix}
                error={f.errors.slug}
              />
              {p.main?.(f)}
            </div>
          </Card>

          <Card title="Hero" description="The top of the page.">
            <div className="space-y-4">
              <TextInput label="Eyebrow" value={form.eyebrow ?? ""} maxLength={120} onChange={(e) => f.set("eyebrow", (e.target.value || null) as T["eyebrow"])} hint="Short label above the headline." error={f.errors.eyebrow} />
              <TextArea label="Subtitle" value={form.subtitle ?? ""} rows={3} onChange={(e) => f.set("subtitle", (e.target.value || null) as T["subtitle"])} error={f.errors.subtitle} />
              <ImageField label="Hero image" value={form.heroImage} onChange={(v) => f.set("heroImage", v as T["heroImage"])} error={f.errors.heroImage} />
              <StatListEditor label="Hero stats" value={form.heroStats} onChange={(v) => f.set("heroStats", v as T["heroStats"])} hint="Only use figures you can verify." />
            </div>
          </Card>

          {p.afterHero?.(f)}

          {p.sections !== false && <SectionsEditor value={form.sections} onChange={(v) => f.set("sections", v as T["sections"])} />}
        </div>

        <div className="min-w-0 space-y-6 lg:sticky lg:top-20">
          <PublishPanel
            status={form.status}
            publishedAt={form.publishedAt}
            onChange={(x) => f.patch(x as Partial<T>)}
            errors={f.errors}
            viewHref={viewHref}
          />
          {p.sidebar?.(f)}
          <SeoPanel
            seoTitle={form.seoTitle}
            seoDescription={form.seoDescription}
            ogImage={form.ogImage}
            fallbackTitle={form.title}
            fallbackDescription={p.descriptionFallback?.(form) ?? form.subtitle}
            path={path}
            onChange={(x) => f.patch(x as Partial<T>)}
            errors={f.errors}
          />
        </div>
      </div>
    </EditorFrame>
  );
}
