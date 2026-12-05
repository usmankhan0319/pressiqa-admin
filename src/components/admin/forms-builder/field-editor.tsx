"use client";

import { useId, type ReactNode } from "react";
import { FIELD_TYPES, type FieldType, type FormField, type FormPurpose } from "../cms-types";
import { Segmented } from "../controls";
import { move, ReorderButtons } from "../form-parts";
import { Icon } from "../icons";
import { Badge, Button, cx, Field, SelectInput, TextInput, Toggle } from "../ui";
import { adaptToType, errAt, FIELD_TYPE_LABEL, hasLength, isChoice, isLocked, MAX_FILE_MB, toFieldKey } from "./shared";

type Props = {
  field: FormField;
  index: number;
  count: number;
  /** Locked core fields are identified by key; their key input is read-only so they can't be unlocked by renaming. */
  purpose: FormPurpose;
  open: boolean;
  onToggle: () => void;
  onChange: (f: FormField) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  handle: ReactNode;
  errors: Record<string, string>;
  disabled: boolean;
  picked: boolean;
};

const optNum = (v: string): number | undefined => (v.trim() === "" || !Number.isFinite(Number(v)) ? undefined : Number(v));

export function FieldCard({ field: f, index, count, purpose, open, onToggle, onChange, onMove, onRemove, onDuplicate, handle, errors, disabled, picked }: Props) {
  const base = `fields.${index}`;
  const err = (p: string) => errAt(errors, `${base}.${p}`);
  const locked = isLocked(purpose, f.key);
  const hasError = Object.keys(errors).some((k) => k === base || k.startsWith(`${base}.`));
  const bodyId = useId();
  const set = (p: Partial<FormField>) => onChange({ ...f, ...p });
  const setVal = (p: Partial<FormField["validation"]>) => {
    const next = { ...f.validation, ...p };
    for (const k of Object.keys(next) as (keyof FormField["validation"])[]) if (next[k] === undefined) delete next[k];
    onChange({ ...f, validation: next });
  };
  const name = f.label || f.key || `Field ${index + 1}`;

  return (
    <div className={cx("rounded-md border bg-night-2/50", hasError ? "border-[color-mix(in_srgb,var(--a-danger)_55%,transparent)]" : "border-line", picked && "shadow-[0_0_0_2px_var(--a-accent)]")}>
      <div className="flex items-center gap-2 px-2 py-2">
        {handle}
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={bodyId} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <Icon name={open ? "chevronDown" : "chevronRight"} size={14} className="shrink-0 text-muted" />
          <span className="min-w-0 truncate text-[13.5px] font-medium text-fg">{name}</span>
          <span className="hidden truncate font-mono text-[11.5px] text-muted sm:inline">{f.key}</span>
        </button>
        <span className="hidden shrink-0 items-center gap-1.5 md:flex">
          <Badge>{FIELD_TYPE_LABEL[f.type]}</Badge>
          {(f.required || locked) && <Badge tone="gold">Required</Badge>}
          {locked && (
            <Badge tone="accent">
              <Icon name="lock" size={11} /> Core
            </Badge>
          )}
          {f.width === "half" && <Badge>Half</Badge>}
        </span>
        <ReorderButtons index={index} count={count} label={name} onMove={onMove} disabled={disabled} />
        <Button size="sm" variant="ghost" iconOnly icon="duplicate" aria-label={`Duplicate ${name}`} onClick={onDuplicate} disabled={disabled || locked} title={locked ? "Core fields can't be duplicated" : undefined} />
        <Button
          size="sm"
          variant="ghost"
          iconOnly
          icon="trash"
          aria-label={`Remove ${name}`}
          onClick={onRemove}
          disabled={disabled || locked}
          title={locked ? "Core fields of this form can't be removed" : undefined}
        />
      </div>

      {open && (
        <div id={bodyId} className="space-y-4 border-t border-line px-4 py-4">
          {locked && <p className="text-[12px] text-muted">Core field of the {purpose} form: you can relabel and reorder it, but its key, type and required flag are fixed.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label="Label"
              value={f.label}
              maxLength={200}
              required
              error={err("label")}
              onChange={(e) => {
                const label = e.target.value;
                // The key follows the label until it is edited by hand (only for brand-new keys like text_3).
                const auto = !locked && /^[a-z]+_\d+$/.test(f.key) ? toFieldKey(label) : null;
                set(auto ? { label, key: auto } : { label });
              }}
            />
            <TextInput
              label="Key"
              value={f.key}
              maxLength={60}
              required
              readOnly={locked}
              className="font-mono"
              error={err("key")}
              hint="snake_case. Submitted values and CSV columns use it."
              onChange={(e) => set({ key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })}
            />
            <SelectInput
              label="Type"
              value={f.type}
              disabled={locked}
              error={err("type")}
              onChange={(e) => onChange(adaptToType(f, e.target.value as FieldType))}
              options={FIELD_TYPES.map((t) => ({ value: t, label: FIELD_TYPE_LABEL[t] }))}
            />
            <Segmented
              label="Width"
              value={f.width}
              onChange={(width) => set({ width })}
              disabled={disabled}
              options={[
                { value: "full", label: "Full row" },
                { value: "half", label: "Half row" },
              ]}
            />
            {!isChoice(f.type) && f.type !== "file" && f.type !== "date" && (
              <TextInput label="Placeholder" value={f.placeholder ?? ""} maxLength={200} error={err("placeholder")} onChange={(e) => set({ placeholder: e.target.value || null })} />
            )}
            <TextInput label="Help text" value={f.help ?? ""} maxLength={500} error={err("help")} onChange={(e) => set({ help: e.target.value || null })} hint="Shown under the field." />
          </div>

          <Toggle
            label="Required"
            description={locked ? "Core fields are always required." : f.type === "checkbox" && !f.options.length ? "The visitor must tick the box (e.g. consent)." : "The form can't be sent without it."}
            checked={locked || f.required}
            disabled={disabled || locked}
            onChange={(required) => set({ required })}
          />

          <ValidationRules field={f} err={err} setVal={setVal} />

          {isChoice(f.type) && <OptionsEditor field={f} err={err} onChange={(options) => set({ options })} disabled={disabled} />}
        </div>
      )}
    </div>
  );
}

function ValidationRules({ field: f, err, setVal }: { field: FormField; err: (p: string) => string | undefined; setVal: (p: Partial<FormField["validation"]>) => void }) {
  const v = f.validation;
  const rows: ReactNode[] = [];
  if (hasLength(f.type)) {
    rows.push(
      <TextInput key="minL" label="Min length" type="number" min={0} max={10000} value={v.minLength ?? ""} error={err("validation.minLength")} onChange={(e) => setVal({ minLength: optNum(e.target.value) })} />,
      <TextInput key="maxL" label="Max length" type="number" min={1} max={10000} value={v.maxLength ?? ""} error={err("validation.maxLength")} onChange={(e) => setVal({ maxLength: optNum(e.target.value) })} />,
    );
  }
  if (f.type === "text") {
    rows.push(
      <SelectInput
        key="pattern"
        label="Format"
        value={v.pattern ?? ""}
        error={err("validation.pattern")}
        placeholder="Any text"
        onChange={(e) => setVal({ pattern: (e.target.value || undefined) as FormField["validation"]["pattern"] })}
        options={[
          { value: "url", label: "Web address (URL)" },
          { value: "phone", label: "Phone number" },
          { value: "postal", label: "Postal code" },
        ]}
      />,
    );
  }
  if (f.type === "number") {
    rows.push(
      <TextInput key="min" label="Minimum" type="number" value={v.min ?? ""} error={err("validation.min")} onChange={(e) => setVal({ min: optNum(e.target.value) })} />,
      <TextInput key="max" label="Maximum" type="number" value={v.max ?? ""} error={err("validation.max")} onChange={(e) => setVal({ max: optNum(e.target.value) })} />,
    );
  }
  if (f.type === "file") {
    rows.push(
      <SelectInput
        key="accept"
        label="Allowed files"
        value={v.accept ?? "documents"}
        error={err("validation.accept")}
        onChange={(e) => setVal({ accept: e.target.value as FormField["validation"]["accept"] })}
        options={[
          { value: "documents", label: "Documents (PDF, DOCX, XLSX, PPTX, TXT, CSV)" },
          { value: "pdf", label: "PDF only" },
          { value: "images", label: "Images (JPG, PNG, WebP, AVIF, GIF)" },
        ]}
      />,
      <TextInput
        key="size"
        label="Max size (MB)"
        type="number"
        min={0.1}
        max={MAX_FILE_MB}
        step={0.5}
        value={v.maxSizeMb ?? ""}
        error={err("validation.maxSizeMb")}
        hint={`Up to ${MAX_FILE_MB} MB. Files are checked by content on the server and stored privately.`}
        onChange={(e) => setVal({ maxSizeMb: optNum(e.target.value) })}
      />,
    );
  }
  if (!rows.length) return null;
  return (
    <fieldset>
      <legend className="a-label">Validation</legend>
      <div className="grid gap-3 sm:grid-cols-2">{rows}</div>
    </fieldset>
  );
}

function OptionsEditor({ field: f, err, onChange, disabled }: { field: FormField; err: (p: string) => string | undefined; onChange: (o: FormField["options"]) => void; disabled: boolean }) {
  const opts = f.options;
  const set = (i: number, p: Partial<FormField["options"][number]>) => onChange(opts.map((o, j) => (j === i ? { ...o, ...p } : o)));
  return (
    <Field
      label="Options"
      error={err("options") && !opts.length ? err("options") : undefined}
      hint={f.type === "checkbox" ? "No options = a single tick box (yes/no). Add options for a multi-select list." : "The label is shown; the value is stored."}
    >
      <div className="space-y-2">
        {opts.map((o, i) => (
          <div key={i} className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
              <div>
                <input
                  className="a-input"
                  aria-label={`Option ${i + 1} label`}
                  placeholder="Label"
                  value={o.label}
                  maxLength={200}
                  aria-invalid={err(`options.${i}.label`) ? true : undefined}
                  onChange={(e) => {
                    const label = e.target.value;
                    const auto = !o.value || o.value === toFieldKey(o.label) || /^option_\d+$/.test(o.value);
                    set(i, auto ? { label, value: toFieldKey(label) || o.value } : { label });
                  }}
                />
                {err(`options.${i}.label`) && <p className="a-error">{err(`options.${i}.label`)}</p>}
              </div>
              <div>
                <input
                  className="a-input font-mono"
                  aria-label={`Option ${i + 1} value`}
                  placeholder="value"
                  value={o.value}
                  maxLength={200}
                  aria-invalid={err(`options.${i}.value`) ? true : undefined}
                  onChange={(e) => set(i, { value: e.target.value })}
                />
                {err(`options.${i}.value`) && <p className="a-error">{err(`options.${i}.value`)}</p>}
              </div>
            </div>
            <span className="flex shrink-0 items-center self-end sm:self-start">
              <ReorderButtons index={i} count={opts.length} label={`option ${o.label || i + 1}`} onMove={(to) => onChange(move(opts, i, to))} disabled={disabled} />
              <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label={`Remove option ${o.label || i + 1}`} onClick={() => onChange(opts.filter((_, j) => j !== i))} disabled={disabled} />
            </span>
          </div>
        ))}
        <Button size="sm" icon="plus" disabled={disabled || opts.length >= 100} onClick={() => onChange([...opts, { label: `Option ${opts.length + 1}`, value: `option_${opts.length + 1}` }])}>
          Add option
        </Button>
      </div>
    </Field>
  );
}
