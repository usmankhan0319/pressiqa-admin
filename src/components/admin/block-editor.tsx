"use client";

import { useId, useState } from "react";
import { BLOCK_FIELDS, BLOCK_LAYOUTS, type EntityKind, type FieldDef, type ItemField } from "./block-defs";
import type { Block, BlockStyle, Cta, Img } from "./cms-types";
import { Segmented } from "./controls";
import { move, ReorderButtons, StringListEditor } from "./form-parts";
import { useApiList, useDebounced } from "./hooks";
import { ImageField } from "./media";
import { RichTextEditor } from "./rich-text";
import { Badge, Button, Field, SearchInput, SelectInput, Spinner, TextArea, TextInput } from "./ui";

/* Properties + style panels for one page-builder block, generated from BLOCK_FIELDS. */

type Props = Record<string, unknown>;
type Errors = Record<string, string>;

const str = (v: unknown) => (typeof v === "string" ? v : "");

export function BlockPropsEditor({ block, onChange, errors, disabled }: { block: Block; onChange: (props: Props) => void; errors: Errors; disabled?: boolean }) {
  const p = block.props as Props;
  const set = (k: string, v: unknown) => onChange({ ...p, [k]: v });
  return (
    <fieldset disabled={disabled} className="space-y-4">
      {BLOCK_FIELDS[block.type].map((f) => {
        if ("when" in f && f.when && !f.when(p)) return null;
        return <FieldEditor key={f.key} field={f} value={p[f.key]} onChange={(v) => set(f.key, v)} error={errors[`props.${f.key}`]} errors={errors} blockId={block.id} disabled={disabled} />;
      })}
    </fieldset>
  );
}

function FieldEditor({ field: f, value, onChange, error, errors, blockId, disabled }: { field: FieldDef; value: unknown; onChange: (v: unknown) => void; error?: string; errors: Errors; blockId: string; disabled?: boolean }) {
  switch (f.kind) {
    case "text":
      return <TextInput label={f.label} value={str(value)} maxLength={f.max} required={f.required} onChange={(e) => onChange(e.target.value || (f.required ? "" : null))} error={error} hint={f.hint} />;
    case "textarea":
      return <TextArea label={f.label} value={str(value)} maxLength={f.max} required={f.required} rows={2} onChange={(e) => onChange(e.target.value || (f.required ? "" : null))} error={error} hint={f.hint} />;
    case "strings":
      return (
        <div>
          <StringListEditor label={f.label} value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} addLabel={f.addLabel} rows={f.rows} />
          {f.hint && <p className="a-hint">{f.hint}</p>}
          {error && <p className="a-error">{error}</p>}
        </div>
      );
    case "cta":
      return <CtaEditor label={f.label} value={(value as Cta) ?? null} onChange={onChange} errors={errors} path={`props.${f.key}`} />;
    case "image":
      return <ImgEditor label={f.label} value={(value as Img) ?? null} onChange={onChange} error={error ?? errors[`props.${f.key}.src`]} disabled={disabled} />;
    case "select":
      return (
        <SelectInput
          label={f.label}
          value={value === null || value === undefined ? "" : String(value)}
          onChange={(e) => onChange(f.numeric ? Number(e.target.value) : e.target.value)}
          options={f.options}
          error={error}
        />
      );
    case "number":
      return (
        <TextInput
          label={f.label}
          type="number"
          min={f.min}
          max={f.max}
          value={typeof value === "number" ? value : ""}
          onChange={(e) => onChange(e.target.value === "" ? f.min : Math.max(f.min, Math.min(f.max, Math.round(Number(e.target.value)))))}
          error={error}
          hint={`${f.min}–${f.max}`}
        />
      );
    case "entities":
      return <EntityPicker label={f.label} entity={f.entity} max={f.max} literal={f.literal} value={value as string[] | string} onChange={onChange} error={error} />;
    case "items":
      return <ItemsEditor field={f} value={Array.isArray(value) ? (value as Props[]) : []} onChange={onChange} errors={errors} blockId={blockId} />;
    case "category":
      return <CategorySelect label={f.label} value={typeof value === "number" ? value : null} onChange={onChange} error={error} />;
    case "form":
      return <FormSelect label={f.label} value={typeof value === "string" ? value : null} onChange={onChange} error={error} />;
    case "html":
      return <RichTextEditor label={f.label} value={str(value)} onChange={onChange} error={error} />;
  }
}

function CtaEditor({ label, value, onChange, errors, path }: { label: string; value: Cta; onChange: (v: Cta) => void; errors: Errors; path: string }) {
  const id = useId();
  if (!value)
    return (
      <div>
        <p className="a-label">{label}</p>
        <Button size="sm" icon="plus" onClick={() => onChange({ label: "", href: "/" })}>
          Add button
        </Button>
      </div>
    );
  return (
    <fieldset className="rounded-md border border-line p-3">
      <legend className="a-label px-1">{label}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextInput id={`${id}-l`} label="Label" value={value.label} maxLength={80} onChange={(e) => onChange({ ...value, label: e.target.value })} error={errors[`${path}.label`]} required />
        <TextInput id={`${id}-h`} label="Link" value={value.href} onChange={(e) => onChange({ ...value, href: e.target.value.trim() })} error={errors[`${path}.href`]} hint="https://… or /path/" required />
      </div>
      <Button size="sm" variant="ghost" className="mt-2" icon="trash" onClick={() => onChange(null)}>
        Remove button
      </Button>
    </fieldset>
  );
}

function ImgEditor({ label, value, onChange, error, disabled }: { label: string; value: Img; onChange: (v: Img) => void; error?: string; disabled?: boolean }) {
  return (
    <div className="space-y-2">
      <ImageField label={label} value={value?.src ?? null} onChange={(src) => onChange(src ? { src, alt: value?.alt ?? "" } : null)} error={error} disabled={disabled} />
      {value && <TextInput label={`${label}: alt text`} value={value.alt} maxLength={300} onChange={(e) => onChange({ ...value, alt: e.target.value })} hint="Describe the image. Leave empty only if decorative." />}
    </div>
  );
}

function ItemsEditor({ field, value, onChange, errors }: { field: Extract<FieldDef, { kind: "items" }>; value: Props[]; onChange: (v: Props[]) => void; errors: Errors; blockId: string }) {
  const blank = () => Object.fromEntries(field.fields.map((x) => [x.key, x.required ? "" : null]));
  const setItem = (i: number, k: string, v: unknown) => onChange(value.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  const listErr = errors[`props.${field.key}`];
  return (
    <fieldset>
      <legend className="a-label">
        {field.label} <span className="font-normal text-muted">({value.length}/{field.max})</span>
      </legend>
      {listErr && <p className="a-error mb-2">{listErr}</p>}
      <ol className="space-y-2">
        {value.map((it, i) => (
          <li key={i} className="rounded-md border border-line p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-muted">
                {field.label} {i + 1}
              </span>
              <span className="flex">
                <ReorderButtons index={i} count={value.length} onMove={(to) => onChange(move(value, i, to))} label={`${field.label} ${i + 1}`} />
                <Button
                  size="sm"
                  variant="ghost"
                  iconOnly
                  icon="trash"
                  aria-label={`Remove ${field.label} ${i + 1}`}
                  disabled={!!field.min && value.length <= field.min}
                  onClick={() => onChange(value.filter((_, j) => j !== i))}
                />
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {field.fields.map((sf) => (
                <ItemFieldInput key={sf.key} f={sf} value={it[sf.key]} onChange={(v) => setItem(i, sf.key, v)} error={errors[`props.${field.key}.${i}.${sf.key}`]} />
              ))}
            </div>
          </li>
        ))}
      </ol>
      <Button size="sm" icon="plus" className="mt-2" disabled={value.length >= field.max} onClick={() => onChange([...value, blank()])}>
        {field.addLabel}
      </Button>
    </fieldset>
  );
}

function ItemFieldInput({ f, value, onChange, error }: { f: ItemField; value: unknown; onChange: (v: unknown) => void; error?: string }) {
  const v = str(value);
  const norm = (s: string) => (s ? s : f.required ? "" : null);
  if (f.kind === "image") return <ImageField label={f.label} value={v || null} onChange={(s) => onChange(s ?? "")} error={error} />;
  if (f.kind === "textarea") return <TextArea label={f.label} rows={2} value={v} onChange={(e) => onChange(norm(e.target.value))} error={error} required={f.required} />;
  return <TextInput label={f.label} value={v} onChange={(e) => onChange(norm(f.kind === "url" ? e.target.value.trim() : e.target.value))} error={error} required={f.required} hint={f.kind === "url" ? "https://… or /path/" : undefined} />;
}

/* ── entity pickers ───────────────────────────── */

const ENTITY_API: Record<EntityKind, { path: string; label: (r: Props) => string; noun: string }> = {
  services: { path: "admin/services", label: (r) => str(r.name) || str(r.title), noun: "services" },
  caseStudies: { path: "admin/case-studies", label: (r) => str(r.title) || str(r.clientName), noun: "case studies" },
  testimonials: { path: "admin/testimonials", label: (r) => [str(r.authorName), str(r.company)].filter(Boolean).join(" · "), noun: "testimonials" },
  publications: { path: "admin/publications", label: (r) => str(r.name) || str(r.title), noun: "publications" },
  faqs: { path: "admin/faqs", label: (r) => str(r.question), noun: "FAQs" },
  blogPosts: { path: "admin/blog-posts", label: (r) => str(r.title), noun: "posts" },
};

function EntityPicker({
  label,
  entity,
  max,
  literal,
  value,
  onChange,
  error,
}: {
  label: string;
  entity: EntityKind;
  max: number;
  literal?: { value: string; label: string };
  value: string[] | string | undefined;
  onChange: (v: string[] | string) => void;
  error?: string;
}) {
  const def = ENTITY_API[entity];
  const isLiteral = !!literal && value === literal.value;
  const ids = Array.isArray(value) ? value : [];
  const [q, setQ] = useState("");
  const dq = useDebounced(q.trim());
  const list = useApiList<Props & { id: string }>(isLiteral ? null : def.path, { q: dq, pageSize: 50 });
  const [known, setKnown] = useState<Record<string, string>>({});
  const nameOf = (id: string) => known[id] ?? def.label(list.rows.find((r) => r.id === id) ?? {}) ?? "";

  function add(r: Props & { id: string }) {
    if (ids.includes(r.id) || ids.length >= max) return;
    setKnown((k) => ({ ...k, [r.id]: def.label(r) }));
    onChange([...ids, r.id]);
  }

  return (
    <Field label={label} error={error}>
      {literal && (
        <Segmented
          label={`${label}: source`}
          value={isLiteral ? "literal" : "pick"}
          onChange={(v) => onChange(v === "literal" ? literal.value : [])}
          options={[
            { value: "literal", label: literal.label },
            { value: "pick", label: "Choose specific" },
          ]}
        />
      )}
      {!isLiteral && (
        <div className="mt-2 space-y-2">
          {ids.length > 0 ? (
            <ol className="space-y-1">
              {ids.map((id, i) => (
                <li key={id} className="flex items-center gap-2 rounded-md border border-line bg-night-2 px-2.5 py-1.5 text-[13px]">
                  <span className="min-w-0 flex-1 truncate">{nameOf(id) || <span className="font-mono text-[11.5px] text-muted">{id}</span>}</span>
                  <ReorderButtons index={i} count={ids.length} onMove={(to) => onChange(move(ids, i, to))} label={nameOf(id) || `item ${i + 1}`} />
                  <Button size="sm" variant="ghost" iconOnly icon="close" aria-label={`Remove ${nameOf(id) || "item"}`} onClick={() => onChange(ids.filter((x) => x !== id))} />
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[12.5px] text-muted">Nothing selected yet.</p>
          )}
          <SearchInput value={q} onChange={setQ} placeholder={`Search ${def.noun}…`} label={`Search ${def.noun}`} />
          <div className="max-h-48 overflow-y-auto rounded-md border border-line a-scroll-thin">
            {list.error ? (
              <p className="p-3 text-[12.5px] text-[var(--a-danger)]" role="alert">
                Could not load {def.noun}: {list.error.message}
              </p>
            ) : list.loading && !list.rows.length ? (
              <div className="flex justify-center p-3 text-muted">
                <Spinner />
              </div>
            ) : (
              <ul>
                {list.rows
                  .filter((r) => !ids.includes(r.id))
                  .map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[13px] text-fg-2 hover:bg-white/[0.04] hover:text-fg disabled:opacity-40"
                        onClick={() => add(r)}
                        disabled={ids.length >= max}
                      >
                        <span className="truncate">{def.label(r) || r.id}</span>
                        {typeof r.status === "string" && r.status !== "published" && <Badge>{r.status}</Badge>}
                      </button>
                    </li>
                  ))}
                {!list.rows.length && <li className="p-3 text-[12.5px] text-muted">No matches.</li>}
              </ul>
            )}
          </div>
          <p className="a-hint">
            {ids.length}/{max} selected.
          </p>
        </div>
      )}
    </Field>
  );
}

function CategorySelect({ label, value, onChange, error }: { label: string; value: number | null; onChange: (v: number | null) => void; error?: string }) {
  const list = useApiList<{ id: number; name: string }>("admin/blog-categories", { pageSize: 100 });
  if (list.error) return <Field label={label} error={`Could not load categories: ${list.error.message}`}>{null}</Field>;
  return (
    <SelectInput
      label={label}
      value={value === null ? "" : String(value)}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      placeholder={list.loading ? "Loading…" : "Choose a category"}
      options={list.rows.map((c) => ({ value: String(c.id), label: c.name }))}
      error={error}
    />
  );
}

function FormSelect({ label, value, onChange, error }: { label: string; value: string | null; onChange: (v: string | null) => void; error?: string }) {
  const list = useApiList<{ id: string; name: string; purpose: string; status: string }>("admin/forms", { pageSize: 100 });
  return (
    <SelectInput
      label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      placeholder="Default contact form"
      options={list.rows.map((f) => ({ value: f.id, label: `${f.name}${f.status !== "published" ? ` (${f.status})` : ""}` }))}
      error={error ?? (list.error ? `Could not load forms: ${list.error.message}` : undefined)}
      hint="Forms are managed in the form builder. Unpublished forms do not render on the public site."
    />
  );
}

/* ── style panel ───────────────────────────── */

const PADS = [
  { value: "none", label: "None" },
  { value: "sm", label: "S" },
  { value: "md", label: "M" },
  { value: "lg", label: "L" },
  { value: "xl", label: "XL" },
] as const;

export function BlockStyleEditor({ block, onChange, errors, disabled }: { block: Block; onChange: (style: BlockStyle) => void; errors: Errors; disabled?: boolean }) {
  const s = block.style;
  const set = <K extends keyof BlockStyle>(k: K, v: BlockStyle[K]) => onChange({ ...s, [k]: v });
  const layouts = BLOCK_LAYOUTS[block.type];
  return (
    <fieldset disabled={disabled} className="space-y-4">
      <SelectInput
        label="Background"
        value={s.background}
        onChange={(e) => set("background", e.target.value as BlockStyle["background"])}
        options={[
          { value: "none", label: "None (page background)" },
          { value: "surface", label: "Surface" },
          { value: "raised", label: "Raised" },
          { value: "ivory", label: "Ivory (light)" },
          { value: "accent-glow", label: "Accent glow" },
          { value: "image", label: "Image" },
        ]}
        error={errors["style.background"]}
      />
      {s.background === "image" && (
        <ImageField label="Background image" value={s.backgroundImage ?? null} onChange={(v) => set("backgroundImage", v)} error={errors["style.backgroundImage"]} />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Segmented label="Space above" value={s.paddingTop} onChange={(v) => set("paddingTop", v)} options={[...PADS]} disabled={disabled} />
        <Segmented label="Space below" value={s.paddingBottom} onChange={(v) => set("paddingBottom", v)} options={[...PADS]} disabled={disabled} />
      </div>
      <Segmented
        label="Width"
        value={s.width}
        onChange={(v) => set("width", v)}
        disabled={disabled}
        options={[
          { value: "narrow", label: "Narrow" },
          { value: "default", label: "Default" },
          { value: "wide", label: "Wide" },
          { value: "full", label: "Full" },
        ]}
      />
      <Segmented
        label="Alignment"
        value={s.align}
        onChange={(v) => set("align", v)}
        disabled={disabled}
        options={[
          { value: "left", label: "Left" },
          { value: "center", label: "Center" },
        ]}
      />
      {layouts.length > 0 && (
        <Segmented
          label="Layout"
          value={s.layout ?? layouts[0]}
          onChange={(v) => set("layout", v)}
          disabled={disabled}
          options={layouts.map((l) => ({ value: l, label: l.charAt(0).toUpperCase() + l.slice(1).replace("-", " ") }))}
        />
      )}
      <TextInput
        label="Anchor"
        value={s.anchor ?? ""}
        maxLength={60}
        onChange={(e) => set("anchor", e.target.value.toLowerCase() || null)}
        hint="Optional id for links like /page/#pricing. Lowercase letters, numbers and hyphens."
        error={errors["style.anchor"]}
      />
    </fieldset>
  );
}
