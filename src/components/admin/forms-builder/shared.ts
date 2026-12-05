/**
 * Form-builder helpers (CMS_API_CONTRACT.md §6). Types come from ../cms-types; this file only adds
 * normalisation, defaults and client-side checks that mirror the server's zod rules. The server stays the
 * authority: its 422 `details` use the same dotted paths (`fields.3.key`) as the errors produced here.
 */
import { LOCKED_FIELDS, type CmsForm, type FieldType, type FormField, type FormPurpose, type FormSettings } from "../cms-types";

export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: "Short text",
  email: "Email",
  phone: "Phone",
  textarea: "Paragraph",
  number: "Number",
  select: "Dropdown",
  radio: "Radio buttons",
  checkbox: "Checkboxes",
  date: "Date",
  file: "File upload",
};

export const PURPOSE_LABEL: Record<FormPurpose, string> = { contact: "Contact", featured: "Get Featured", custom: "Custom" };

export const isChoice = (t: FieldType) => t === "select" || t === "radio" || t === "checkbox";
export const hasLength = (t: FieldType) => t === "text" || t === "textarea" || t === "email" || t === "phone";

export const FIELD_KEY_RE = /^[a-z][a-z0-9_]*$/;
export const FORM_KEY_RE = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_FILE_MB = 10;

export const DEFAULT_SETTINGS: FormSettings = {
  successTitle: "Thank you",
  successMessage: "We received your message and will get back to you shortly.",
  submitLabel: "Send",
  notifyEmails: [],
  notifyWebhook: null,
  storeIn: "auto",
};

export function isLocked(purpose: FormPurpose, key: string) {
  return (LOCKED_FIELDS[purpose] ?? []).includes(key);
}

function shortId() {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "").slice(0, 12);
  return Math.random().toString(36).slice(2, 14);
}

/** Derive a snake_case key from a label. */
export function toFieldKey(label: string) {
  const k = label
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return /^[a-z]/.test(k) ? k : k ? `f_${k}` : "";
}

export function newField(type: FieldType, taken: string[]): FormField {
  let n = taken.length + 1;
  let key = `${type}_${n}`;
  while (taken.includes(key)) key = `${type}_${++n}`;
  return {
    id: `fld_${shortId()}`,
    key,
    type,
    label: FIELD_TYPE_LABEL[type],
    placeholder: null,
    help: null,
    required: false,
    width: "full",
    options: isChoice(type) && type !== "checkbox" ? [{ label: "Option 1", value: "option_1" }] : [],
    validation: type === "file" ? { accept: "documents", maxSizeMb: 5 } : {},
  };
}

/** Keep only the validation rules and options that make sense for a type (used when the type changes). */
export function adaptToType(f: FormField, type: FieldType): FormField {
  const v = f.validation ?? {};
  const validation: FormField["validation"] = {};
  if (hasLength(type)) {
    if (v.minLength !== undefined) validation.minLength = v.minLength;
    if (v.maxLength !== undefined) validation.maxLength = v.maxLength;
  }
  if (type === "text" && v.pattern) validation.pattern = v.pattern;
  if (type === "number") {
    if (v.min !== undefined) validation.min = v.min;
    if (v.max !== undefined) validation.max = v.max;
  }
  if (type === "file") {
    validation.accept = v.accept ?? "documents";
    validation.maxSizeMb = v.maxSizeMb ?? 5;
  }
  const options = isChoice(type) ? (f.options.length || type === "checkbox" ? f.options : [{ label: "Option 1", value: "option_1" }]) : [];
  return { ...f, type, validation, options, placeholder: type === "file" || isChoice(type) ? null : f.placeholder };
}

const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const nstr = (v: unknown) => (typeof v === "string" && v ? v : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export function normalizeField(raw: unknown): FormField {
  const o = obj(raw);
  const type = (str(o.type, "text") as FieldType) || "text";
  const val = obj(o.validation);
  const validation: FormField["validation"] = {};
  for (const k of ["minLength", "maxLength", "min", "max", "maxSizeMb"] as const) {
    const n = num(val[k]);
    if (n !== undefined) validation[k] = n;
  }
  if (val.pattern === "url" || val.pattern === "phone" || val.pattern === "postal") validation.pattern = val.pattern;
  if (val.accept === "images" || val.accept === "documents" || val.accept === "pdf") validation.accept = val.accept;
  return {
    id: str(o.id) || `fld_${shortId()}`,
    key: str(o.key),
    type,
    label: str(o.label),
    placeholder: nstr(o.placeholder),
    help: nstr(o.help),
    required: o.required === true,
    width: o.width === "half" ? "half" : "full",
    options: Array.isArray(o.options) ? o.options.map((x) => ({ label: str(obj(x).label), value: str(obj(x).value) })) : [],
    validation,
  };
}

export function normalizeSettings(raw: unknown): FormSettings {
  const o = obj(raw);
  return {
    successTitle: str(o.successTitle, DEFAULT_SETTINGS.successTitle),
    successMessage: str(o.successMessage, DEFAULT_SETTINGS.successMessage),
    submitLabel: str(o.submitLabel, DEFAULT_SETTINGS.submitLabel),
    notifyEmails: Array.isArray(o.notifyEmails) ? o.notifyEmails.map(String) : [],
    notifyWebhook: nstr(o.notifyWebhook),
    storeIn: "auto",
  };
}

export function normalizeForm(raw: unknown): CmsForm {
  const o = obj(raw);
  const purpose = o.purpose === "contact" || o.purpose === "featured" ? o.purpose : "custom";
  return {
    id: str(o.id),
    key: str(o.key),
    name: str(o.name),
    purpose,
    fields: Array.isArray(o.fields) ? o.fields.map(normalizeField) : [],
    settings: normalizeSettings(o.settings),
    status: str(o.status, "draft"),
    createdAt: str(o.createdAt),
    updatedAt: str(o.updatedAt),
  };
}

/** The editable part of a form (what POST/PATCH send). */
export type FormDraft = { key: string; name: string; purpose: FormPurpose; fields: FormField[]; settings: FormSettings };

/** Clean values before sending: trim, drop empty optional strings and blank option rows. */
export function cleanDraft(d: FormDraft): FormDraft {
  return {
    ...d,
    key: d.key.trim(),
    name: d.name.trim(),
    fields: d.fields.map((f) => ({
      ...f,
      key: f.key.trim(),
      label: f.label.trim(),
      placeholder: f.placeholder?.trim() || null,
      help: f.help?.trim() || null,
      required: isLocked(d.purpose, f.key) ? true : f.required,
      options: isChoice(f.type) ? f.options.filter((o) => o.label.trim() || o.value.trim()).map((o) => ({ label: o.label.trim(), value: o.value.trim() })) : [],
    })),
    settings: {
      ...d.settings,
      successTitle: d.settings.successTitle.trim(),
      successMessage: d.settings.successMessage.trim(),
      submitLabel: d.settings.submitLabel.trim(),
      notifyEmails: d.settings.notifyEmails.map((e) => e.trim()).filter(Boolean),
      notifyWebhook: d.settings.notifyWebhook?.trim() || null,
    },
  };
}

export function validateDraft(d: FormDraft): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.name) e.name = "A name is required.";
  if (!d.key) e.key = "A key is required.";
  else if (!FORM_KEY_RE.test(d.key)) e.key = "Lowercase letters, numbers, hyphens or underscores.";
  if (!d.fields.length) e.fields = "Add at least one field.";
  const seen = new Map<string, number>();
  d.fields.forEach((f, i) => {
    const p = `fields.${i}`;
    if (!f.label) e[`${p}.label`] = "A label is required.";
    if (!f.key) e[`${p}.key`] = "A key is required.";
    else if (!FIELD_KEY_RE.test(f.key)) e[`${p}.key`] = "snake_case: start with a letter, then a–z, 0–9 or _.";
    else if (f.key === "website_url") e[`${p}.key`] = "website_url is reserved for spam protection.";
    else if (seen.has(f.key)) e[`${p}.key`] = `Duplicate key (also used by field ${seen.get(f.key)! + 1}).`;
    else seen.set(f.key, i);
    const v = f.validation;
    if (v.minLength !== undefined && v.maxLength !== undefined && v.minLength > v.maxLength) e[`${p}.validation.maxLength`] = "Max length is below min length.";
    if (v.min !== undefined && v.max !== undefined && v.min > v.max) e[`${p}.validation.max`] = "Max is below min.";
    if (f.type === "file" && (v.maxSizeMb === undefined || v.maxSizeMb <= 0 || v.maxSizeMb > MAX_FILE_MB)) e[`${p}.validation.maxSizeMb`] = `Between 0.1 and ${MAX_FILE_MB} MB.`;
    if ((f.type === "select" || f.type === "radio") && f.options.length === 0) e[`${p}.options`] = "Add at least one option.";
    const values = new Set<string>();
    f.options.forEach((o, j) => {
      if (!o.label) e[`${p}.options.${j}.label`] = "Label required.";
      if (!o.value) e[`${p}.options.${j}.value`] = "Value required.";
      else if (values.has(o.value)) e[`${p}.options.${j}.value`] = "Duplicate value.";
      values.add(o.value);
    });
  });
  for (const k of LOCKED_FIELDS[d.purpose] ?? []) if (!d.fields.some((f) => f.key === k)) e.fields = `The ${PURPOSE_LABEL[d.purpose]} form must keep the “${k}” field.`;
  if (!d.settings.successTitle) e["settings.successTitle"] = "Required.";
  if (!d.settings.successMessage) e["settings.successMessage"] = "Required.";
  if (!d.settings.submitLabel) e["settings.submitLabel"] = "Required.";
  d.settings.notifyEmails.forEach((m, i) => {
    if (!EMAIL_RE.test(m)) e[`settings.notifyEmails.${i}`] = `“${m}” is not a valid email address.`;
  });
  if (d.settings.notifyWebhook && !/^https:\/\/[^\s]+$/i.test(d.settings.notifyWebhook)) e["settings.notifyWebhook"] = "Must be an https:// URL.";
  return e;
}

/** First error at or under a dotted path. */
export function errAt(errors: Record<string, string>, path: string): string | undefined {
  return errors[path] ?? Object.entries(errors).find(([k]) => k.startsWith(`${path}.`))?.[1];
}

/** Display a submitted value. */
export function showValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (Array.isArray(v)) return v.map(showValue).join(", ");
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/** Map an option value to its label for choice fields. */
export function labelFor(field: FormField | undefined, v: unknown): string {
  if (!field || !isChoice(field.type) || !field.options.length) return showValue(v);
  const one = (x: unknown) => field.options.find((o) => o.value === x)?.label ?? showValue(x);
  return Array.isArray(v) ? v.map(one).join(", ") : one(v);
}

export function csvCell(v: string) {
  return /[",\n\r]/.test(v) || /^[=+\-@\t]/.test(v) ? `"${(/^[=+\-@\t]/.test(v) ? "'" : "") + v.replace(/"/g, '""')}"` : v;
}
