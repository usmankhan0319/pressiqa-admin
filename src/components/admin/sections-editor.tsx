"use client";

import { useState } from "react";
import { JsonEditor, move, ReorderButtons, StatListEditor, StringListEditor } from "./form-parts";
import { Icon } from "./icons";
import { ImageField } from "./media";
import { useConfirm } from "./overlay";
import type { ContentItem, ContentSection } from "./types";
import { Button, Card, cx, SelectInput, TextInput, Toggle } from "./ui";

export const emptySection = (): ContentSection => ({ heading: "", intro: [], items: [], images: [], cta: null, stats: [], cls: "" });
const emptyItem = (): ContentItem => ({ title: "", level: "h3", text: [], image: null, href: null, stat: null });
const LEVELS = ["", "h2", "h3", "h4", "h5", "h6", "p", "li"];

/** Drop blank rows the API would reject (empty stats, images, CTA) before saving. */
export function cleanSections(v: ContentSection[]): ContentSection[] {
  return v.map((s) => ({
    ...s,
    intro: s.intro.filter((t) => t.trim()),
    images: s.images.filter((x) => x && x.trim()),
    stats: s.stats.filter((x) => x.value.trim() && x.label.trim()),
    cta: s.cta && s.cta.label.trim() && s.cta.href.trim() ? s.cta : null,
    cls: s.cls.trim(),
    items: s.items.map((it) => ({ ...it, level: LEVELS.includes(it.level) ? it.level : "", text: it.text.filter((t) => t.trim()) })),
  }));
}

/** Coerce whatever the API returned into the full section shape the public templates expect. */
export function normalizeSections(v: unknown): ContentSection[] {
  if (!Array.isArray(v)) return [];
  return v.map((raw) => {
    const s = (raw ?? {}) as Partial<ContentSection>;
    return {
      heading: s.heading ?? "",
      intro: Array.isArray(s.intro) ? s.intro.map(String) : [],
      items: Array.isArray(s.items)
        ? s.items.map((it) => ({
            title: it?.title ?? "",
            level: it?.level ?? "h3",
            text: Array.isArray(it?.text) ? it.text.map(String) : [],
            image: it?.image ?? null,
            href: it?.href ?? null,
            stat: it?.stat ?? null,
          }))
        : [],
      images: Array.isArray(s.images) ? s.images.map(String) : [],
      cta: s.cta && typeof s.cta === "object" ? { label: s.cta.label ?? "", href: s.cta.href ?? "" } : null,
      stats: Array.isArray(s.stats) ? s.stats.map((x) => ({ value: x?.value ?? "", label: x?.label ?? "" })) : [],
      cls: s.cls ?? "",
    };
  });
}

function validateSections(v: unknown): string | null {
  if (!Array.isArray(v)) return "Sections must be a JSON array.";
  for (const [i, s] of v.entries()) {
    if (!s || typeof s !== "object" || Array.isArray(s)) return `Section ${i + 1} must be an object.`;
    const o = s as Record<string, unknown>;
    if (o.heading !== undefined && typeof o.heading !== "string") return `Section ${i + 1}: "heading" must be a string.`;
    for (const k of ["intro", "items", "images", "stats"]) if (o[k] !== undefined && !Array.isArray(o[k])) return `Section ${i + 1}: "${k}" must be an array.`;
    if (o.cta !== undefined && o.cta !== null && typeof o.cta !== "object") return `Section ${i + 1}: "cta" must be an object or null.`;
  }
  return null;
}

function ItemEditor({ item, onChange, onRemove, index, count, onMove }: { item: ContentItem; onChange: (i: ContentItem) => void; onRemove: () => void; index: number; count: number; onMove: (to: number) => void }) {
  const set = (p: Partial<ContentItem>) => onChange({ ...item, ...p });
  return (
    <div className="rounded-md border border-line bg-night-2/60 p-3.5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Item {index + 1}</p>
        <span className="flex items-center">
          <ReorderButtons index={index} count={count} onMove={onMove} label={`item ${index + 1}`} />
          <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label={`Remove item ${index + 1}`} onClick={onRemove} />
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
        <TextInput label="Title" value={item.title} onChange={(e) => set({ title: e.target.value })} />
        <SelectInput
          label="Level"
          value={LEVELS.includes(item.level) ? item.level : ""}
          onChange={(e) => set({ level: e.target.value })}
          options={LEVELS.map((l) => ({ value: l, label: l || "Default" }))}
        />
      </div>
      <div className="mt-3">
        <StringListEditor label="Text paragraphs" value={item.text} onChange={(text) => set({ text })} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <TextInput label="Link (href)" value={item.href ?? ""} onChange={(e) => set({ href: e.target.value || null })} placeholder="/services/…/" />
        <TextInput label="Stat" value={item.stat ?? ""} onChange={(e) => set({ stat: e.target.value || null })} placeholder="e.g. 3x" />
      </div>
      <div className="mt-3">
        <ImageField label="Image" value={item.image} onChange={(image) => set({ image })} aspect="aspect-square" />
      </div>
    </div>
  );
}

function SectionEditor({ section, onChange }: { section: ContentSection; onChange: (s: ContentSection) => void }) {
  const set = (p: Partial<ContentSection>) => onChange({ ...section, ...p });
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <TextInput label="Heading" value={section.heading} onChange={(e) => set({ heading: e.target.value })} />
        <TextInput label="Style class (cls)" value={section.cls} onChange={(e) => set({ cls: e.target.value })} hint="Layout hint used by the templates" />
      </div>
      <StringListEditor label="Intro paragraphs" value={section.intro} onChange={(intro) => set({ intro })} rows={3} />

      <fieldset>
        <legend className="a-label">Items</legend>
        <div className="space-y-3">
          {section.items.map((it, i) => (
            <ItemEditor
              key={i}
              item={it}
              index={i}
              count={section.items.length}
              onMove={(to) => set({ items: move(section.items, i, to) })}
              onChange={(n) => set({ items: section.items.map((x, j) => (j === i ? n : x)) })}
              onRemove={() => set({ items: section.items.filter((_, j) => j !== i) })}
            />
          ))}
          <Button size="sm" icon="plus" onClick={() => set({ items: [...section.items, emptyItem()] })}>
            Add item
          </Button>
        </div>
      </fieldset>

      <fieldset>
        <legend className="a-label">Images</legend>
        <div className="space-y-3">
          {section.images.map((src, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <ImageField label={`Image ${i + 1}`} value={src} onChange={(v) => set({ images: v ? section.images.map((x, j) => (j === i ? v : x)) : section.images.filter((_, j) => j !== i) })} />
              </div>
            </div>
          ))}
          <Button size="sm" icon="plus" onClick={() => set({ images: [...section.images, ""] })}>
            Add image
          </Button>
        </div>
      </fieldset>

      <StatListEditor label="Stats" value={section.stats} onChange={(stats) => set({ stats })} />

      <div className="space-y-3">
        <Toggle label="Call to action button" checked={!!section.cta} onChange={(on) => set({ cta: on ? { label: "", href: "" } : null })} />
        {section.cta && (
          <div className="grid gap-3 sm:grid-cols-2">
            <TextInput label="Button label" value={section.cta.label} onChange={(e) => set({ cta: { ...section.cta!, label: e.target.value } })} />
            <TextInput label="Button link" value={section.cta.href} onChange={(e) => set({ cta: { ...section.cta!, href: e.target.value } })} placeholder="/contact-us/" />
          </div>
        )}
      </div>
    </div>
  );
}

/** Structured editor for the `sections` JSON, with an advanced raw JSON mode. */
export function SectionsEditor({ value, onChange, disabled }: { value: ContentSection[]; onChange: (v: ContentSection[]) => void; disabled?: boolean }) {
  const [open, setOpen] = useState<number | null>(value.length ? 0 : null);
  const [json, setJson] = useState(false);
  const [jsonKey, setJsonKey] = useState(0);
  const confirm = useConfirm();

  return (
    <Card
      title="Page sections"
      description="Body blocks rendered in order by the public templates."
      actions={
        <Toggle
          label="Advanced: edit JSON"
          checked={json}
          onChange={(v) => {
            setJson(v);
            setJsonKey((k) => k + 1);
          }}
        />
      }
    >
      <fieldset disabled={disabled} className="min-w-0">
        {json ? (
          <JsonEditor key={jsonKey} label="Sections JSON" value={value} onChange={(v) => onChange(normalizeSections(v))} validate={validateSections} rows={22} />
        ) : (
          <div className="space-y-2.5">
            {value.length === 0 && <p className="rounded-md border border-dashed border-line-strong px-4 py-6 text-center text-[13px] text-muted">No sections yet.</p>}
            {value.map((s, i) => {
              const isOpen = open === i;
              return (
                <div key={i} className={cx("rounded-md border bg-night-2/40", isOpen ? "border-line-strong" : "border-line")}>
                  <div className="flex items-center gap-2 px-3 py-2">
                    <button type="button" onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-2.5 py-1 text-left">
                      <Icon name={isOpen ? "chevronDown" : "chevronRight"} size={14} className="shrink-0 text-muted" />
                      <span className="shrink-0 font-mono text-[11.5px] text-muted">{String(i + 1).padStart(2, "0")}</span>
                      <span className="truncate text-[13.5px] font-medium text-fg">{s.heading || <span className="italic text-muted">Untitled section</span>}</span>
                      <span className="hidden shrink-0 text-[11.5px] text-muted sm:inline">
                        {[s.items.length && `${s.items.length} items`, s.stats.length && `${s.stats.length} stats`, s.cta && "CTA"].filter(Boolean).join(" · ")}
                      </span>
                    </button>
                    <ReorderButtons
                      index={i}
                      count={value.length}
                      label={`section ${i + 1}`}
                      onMove={(to) => {
                        onChange(move(value, i, to));
                        if (open === i) setOpen(to);
                      }}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      iconOnly
                      icon="trash"
                      aria-label={`Remove section ${i + 1}`}
                      onClick={async () => {
                        if (await confirm({ title: "Remove this section?", message: `“${s.heading || "Untitled section"}” and its items will be removed when you save.`, confirmLabel: "Remove" })) {
                          onChange(value.filter((_, j) => j !== i));
                          setOpen(null);
                        }
                      }}
                    />
                  </div>
                  {isOpen && (
                    <div className="border-t border-line px-4 py-4">
                      <SectionEditor section={s} onChange={(n) => onChange(value.map((x, j) => (j === i ? n : x)))} />
                    </div>
                  )}
                </div>
              );
            })}
            <Button
              icon="plus"
              onClick={() => {
                onChange([...value, emptySection()]);
                setOpen(value.length);
              }}
            >
              Add section
            </Button>
          </div>
        )}
      </fieldset>
    </Card>
  );
}
