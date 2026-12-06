"use client";

import { useState, type ReactNode } from "react";
import { api, ApiError, errorMessage } from "./api";
import { useCan } from "./context";
import { move, ReorderButtons, StatListEditor } from "./form-parts";
import { formatDate, useApi } from "./hooks";
import { ImageField } from "./media";
import { useToast } from "./overlay";
import type { StatValue, WebsiteSetting } from "./types";
import { Badge, Button, Card, ErrorState, Notice, PageHeader, Skeleton, TextArea, TextInput, Toggle } from "./ui";

/* Value shapes mirror src/server/modules/settings/schema.ts exactly. */
type Brand = { name: string; tagline: string | null; description: string | null; logoUrl: string | null; faviconUrl: string | null };
type Office = { city: string; country: string; address: string };
type TeamMember = { dept: string; name: string; role: string; email: string };
type ContactStep = { title: string; text: string };
type Contact = {
  email: string;
  phone: string | null;
  bookingUrl: string | null;
  offices: Office[];
  team: TeamMember[];
  steps: ContactStep[];
  emailPrompt: string | null;
  teamEyebrow: string | null;
  teamTitle: string | null;
  officesEyebrow: string | null;
  officesTitle: string | null;
};

/** What the website shows when a contact page field was never saved (mirrors CONTACT_PAGE_DEFAULTS in the website). */
const CONTACT_PAGE_DEFAULTS = {
  steps: [
    { title: "Tell us your goal", text: "A few lines about you and what you want coverage to achieve." },
    { title: "Get a media plan", text: "We reply within one business day with outlets, angles, and next steps." },
    { title: "Approve and go live", text: "You review and approve every piece of content before it is published." },
  ],
  emailPrompt: "Prefer email?",
  teamEyebrow: "Our team",
  teamTitle: "Talk to the right person directly",
  officesEyebrow: "Offices",
  officesTitle: "An international PR network with global reach",
};
type Social = { label: string; href: string }[];
type Cta = { label: string; href: string; finalTitle: string | null; finalButton: string | null };
type Footer = { text: string | null; copyright: string | null };
type Seo = { defaultTitle: string; titleTemplate: string; defaultDescription: string | null; ogImage: string | null };
type Analytics = { ga4Id: string; clarityId: string };
type Notifications = { leadEmails: string[] };

type Values = {
  brand: Brand;
  contact: Contact;
  social: Social;
  stats: StatValue[];
  cta: Cta;
  footer: Footer;
  seo: Seo;
  analytics: Analytics;
  notifications: Notifications;
};
type Key = keyof Values;

const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const s = (v: unknown) => (typeof v === "string" ? v : "");
const ns = (v: unknown) => (typeof v === "string" && v ? v : null);
const arr = (v: unknown) => (Array.isArray(v) ? v : []);

const NORMALIZE: { [K in Key]: (v: unknown) => Values[K] } = {
  brand: (v) => {
    const o = obj(v);
    return { name: s(o.name), tagline: ns(o.tagline), description: ns(o.description), logoUrl: ns(o.logoUrl), faviconUrl: ns(o.faviconUrl) };
  },
  contact: (v) => {
    const o = obj(v);
    return {
      email: s(o.email),
      phone: ns(o.phone),
      bookingUrl: ns(o.bookingUrl),
      offices: arr(o.offices).map((x) => ({ city: s(obj(x).city), country: s(obj(x).country), address: s(obj(x).address) })),
      team: arr(o.team).map((x) => ({ dept: s(obj(x).dept), name: s(obj(x).name), role: s(obj(x).role), email: s(obj(x).email) })),
      // Never saved → start from what the website shows today, so saving the card doesn't blank them.
      steps: Array.isArray(o.steps) ? o.steps.map((x) => ({ title: s(obj(x).title), text: s(obj(x).text) })) : CONTACT_PAGE_DEFAULTS.steps.map((x) => ({ ...x })),
      emailPrompt: ns(o.emailPrompt) ?? CONTACT_PAGE_DEFAULTS.emailPrompt,
      teamEyebrow: ns(o.teamEyebrow) ?? CONTACT_PAGE_DEFAULTS.teamEyebrow,
      teamTitle: ns(o.teamTitle) ?? CONTACT_PAGE_DEFAULTS.teamTitle,
      officesEyebrow: ns(o.officesEyebrow) ?? CONTACT_PAGE_DEFAULTS.officesEyebrow,
      officesTitle: ns(o.officesTitle) ?? CONTACT_PAGE_DEFAULTS.officesTitle,
    };
  },
  social: (v) => arr(v).map((x) => ({ label: s(obj(x).label), href: s(obj(x).href) })),
  stats: (v) => arr(v).map((x) => ({ value: s(obj(x).value), label: s(obj(x).label) })),
  cta: (v) => {
    const o = obj(v);
    return { label: s(o.label), href: s(o.href), finalTitle: ns(o.finalTitle), finalButton: ns(o.finalButton) };
  },
  footer: (v) => {
    const o = obj(v);
    return { text: ns(o.text), copyright: ns(o.copyright) };
  },
  seo: (v) => {
    const o = obj(v);
    return { defaultTitle: s(o.defaultTitle), titleTemplate: s(o.titleTemplate) || "%s | Pressiqa", defaultDescription: ns(o.defaultDescription), ogImage: ns(o.ogImage) };
  },
  analytics: (v) => {
    const o = obj(v);
    return { ga4Id: s(o.ga4Id), clarityId: s(o.clarityId) };
  },
  notifications: (v) => ({ leadEmails: arr(obj(v).leadEmails).map(String) }),
};

/** Drop empty rows from lists before sending (the server requires every row field). */
const CLEAN: Partial<{ [K in Key]: (v: Values[K]) => Values[K] }> = {
  contact: (v) => ({
    ...v,
    offices: v.offices.filter((o) => o.city || o.country || o.address),
    team: v.team.filter((t) => t.dept || t.name || t.role || t.email),
    steps: v.steps.filter((x) => x.title || x.text),
  }),
  social: (v) => v.filter((x) => x.label || x.href),
  stats: (v) => v.filter((x) => x.value || x.label),
  notifications: (v) => ({ leadEmails: v.leadEmails.map((e) => e.trim()).filter(Boolean) }),
};

const META: { key: Key; title: string; description: string; privateOnly?: boolean }[] = [
  { key: "brand", title: "Brand", description: "Company name, tagline and logos." },
  { key: "contact", title: "Contact", description: "Email, phone, booking link, the contact page steps and headings, offices and the team list." },
  { key: "social", title: "Social links", description: "Profiles linked in the footer." },
  { key: "stats", title: "Headline stats", description: "Figures shown across the site. Only use numbers you can verify." },
  { key: "cta", title: "Call to action", description: "Primary button and the final CTA band at the bottom of pages." },
  { key: "footer", title: "Footer", description: "Footer text and copyright line." },
  { key: "seo", title: "SEO defaults", description: "Used when a page has no SEO fields of its own." },
  { key: "analytics", title: "Analytics", description: "Measurement IDs. Leave empty to disable." },
  { key: "notifications", title: "Lead notifications", description: "Who gets an email when a new lead arrives. Internal only, never public.", privateOnly: true },
];

function Rows<T>({ label, rows, onChange, empty, render, addLabel, max }: { label: string; rows: T[]; onChange: (r: T[]) => void; empty: T; render: (row: T, set: (p: Partial<T>) => void, i: number) => ReactNode; addLabel: string; max?: number }) {
  return (
    <fieldset>
      <legend className="a-label">{label}</legend>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-md border border-line bg-night-2/50 p-2.5 sm:flex-row sm:items-start">
            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">{render(r, (p) => onChange(rows.map((x, j) => (j === i ? { ...x, ...p } : x))), i)}</div>
            <span className="flex shrink-0 items-center self-end sm:self-center">
              <ReorderButtons index={i} count={rows.length} label={`${label} ${i + 1}`} onMove={(to) => onChange(move(rows, i, to))} />
              <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label={`Remove ${label} ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))} />
            </span>
          </div>
        ))}
        <Button size="sm" icon="plus" disabled={max !== undefined && rows.length >= max} onClick={() => onChange([...rows, { ...empty }])}>
          {max !== undefined && rows.length >= max ? `${addLabel} (max ${max})` : addLabel}
        </Button>
      </div>
    </fieldset>
  );
}

const cell = (label: string, value: string, onChange: (v: string) => void, extra?: { type?: string; placeholder?: string; error?: string }) => (
  <div className="min-w-0">
    <input className="a-input" aria-label={label} placeholder={extra?.placeholder ?? label} type={extra?.type} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={extra?.error ? true : undefined} />
  </div>
);

function KeyForm<K extends Key>({ k, value, set, err }: { k: K; value: Values[K]; set: (v: Values[K]) => void; err: (f: string) => string | undefined }) {
  switch (k) {
    case "brand": {
      const v = value as Brand;
      const p = (x: Partial<Brand>) => set({ ...v, ...x } as Values[K]);
      return (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Company name" value={v.name} maxLength={80} onChange={(e) => p({ name: e.target.value })} error={err("name")} required />
            <TextInput label="Tagline" value={v.tagline ?? ""} maxLength={200} onChange={(e) => p({ tagline: e.target.value || null })} error={err("tagline")} />
          </div>
          <TextArea label="Description" value={v.description ?? ""} maxLength={1000} rows={3} onChange={(e) => p({ description: e.target.value || null })} error={err("description")} />
          <div className="grid gap-4 md:grid-cols-2">
            <ImageField label="Logo" value={v.logoUrl} onChange={(x) => p({ logoUrl: x })} error={err("logoUrl")} aspect="aspect-[3/1]" />
            <ImageField label="Favicon" value={v.faviconUrl} onChange={(x) => p({ faviconUrl: x })} error={err("faviconUrl")} aspect="aspect-square" />
          </div>
        </div>
      );
    }
    case "contact": {
      const v = value as Contact;
      const p = (x: Partial<Contact>) => set({ ...v, ...x } as Values[K]);
      return (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <TextInput label="Email" type="email" value={v.email} onChange={(e) => p({ email: e.target.value })} error={err("email")} required />
            <TextInput label="Phone" value={v.phone ?? ""} maxLength={40} onChange={(e) => p({ phone: e.target.value || null })} error={err("phone")} />
            <TextInput label="Booking URL" value={v.bookingUrl ?? ""} onChange={(e) => p({ bookingUrl: e.target.value || null })} error={err("bookingUrl")} placeholder="https:// or /contact-us/#book" />
          </div>
          <TextInput
            label="Line before the email address"
            value={v.emailPrompt ?? ""}
            maxLength={120}
            onChange={(e) => p({ emailPrompt: e.target.value || null })}
            error={err("emailPrompt")}
            hint={`Contact page, e.g. "${CONTACT_PAGE_DEFAULTS.emailPrompt}" Empty uses that default.`}
          />
          <Rows
            label="Contact page steps"
            addLabel="Add step"
            max={6}
            rows={v.steps}
            empty={{ title: "", text: "" }}
            onChange={(steps) => p({ steps })}
            render={(r, sr, i) => (
              <>
                {cell("Step title", r.title, (x) => sr({ title: x }), { error: err(`steps.${i}.title`) })}
                <div className="min-w-0 sm:col-span-1 lg:col-span-3">{cell("Step text", r.text, (x) => sr({ text: x }), { error: err(`steps.${i}.text`) })}</div>
              </>
            )}
          />
          <p className="-mt-3 text-[12.5px] text-muted">Shown under the contact page headline, numbered in this order. Remove every step to hide the list.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Offices section label" value={v.officesEyebrow ?? ""} maxLength={60} onChange={(e) => p({ officesEyebrow: e.target.value || null })} error={err("officesEyebrow")} placeholder={CONTACT_PAGE_DEFAULTS.officesEyebrow} />
            <TextInput label="Offices section heading" value={v.officesTitle ?? ""} maxLength={160} onChange={(e) => p({ officesTitle: e.target.value || null })} error={err("officesTitle")} placeholder={CONTACT_PAGE_DEFAULTS.officesTitle} />
          </div>
          <Rows
            label="Offices"
            addLabel="Add office"
            rows={v.offices}
            empty={{ city: "", country: "", address: "" }}
            onChange={(offices) => p({ offices })}
            render={(r, sr, i) => (
              <>
                {cell("City", r.city, (x) => sr({ city: x }), { error: err(`offices.${i}.city`) })}
                {cell("Country", r.country, (x) => sr({ country: x }), { error: err(`offices.${i}.country`) })}
                <div className="min-w-0 sm:col-span-2">{cell("Address", r.address, (x) => sr({ address: x }), { error: err(`offices.${i}.address`) })}</div>
              </>
            )}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Team section label" value={v.teamEyebrow ?? ""} maxLength={60} onChange={(e) => p({ teamEyebrow: e.target.value || null })} error={err("teamEyebrow")} placeholder={CONTACT_PAGE_DEFAULTS.teamEyebrow} />
            <TextInput label="Team section heading" value={v.teamTitle ?? ""} maxLength={160} onChange={(e) => p({ teamTitle: e.target.value || null })} error={err("teamTitle")} placeholder={CONTACT_PAGE_DEFAULTS.teamTitle} />
          </div>
          <Rows
            label="Team"
            addLabel="Add person"
            rows={v.team}
            empty={{ dept: "", name: "", role: "", email: "" }}
            onChange={(team) => p({ team })}
            render={(r, sr, i) => (
              <>
                {cell("Department", r.dept, (x) => sr({ dept: x }), { error: err(`team.${i}.dept`) })}
                {cell("Name", r.name, (x) => sr({ name: x }), { error: err(`team.${i}.name`) })}
                {cell("Role", r.role, (x) => sr({ role: x }), { error: err(`team.${i}.role`) })}
                {cell("Email", r.email, (x) => sr({ email: x }), { type: "email", error: err(`team.${i}.email`) })}
              </>
            )}
          />
        </div>
      );
    }
    case "social": {
      const v = value as Social;
      return (
        <Rows
          label="Profiles"
          addLabel="Add link"
          rows={v}
          empty={{ label: "", href: "" }}
          onChange={(x) => set(x as Values[K])}
          render={(r, sr, i) => (
            <>
              {cell("Label", r.label, (x) => sr({ label: x }), { placeholder: "LinkedIn", error: err(`${i}.label`) })}
              <div className="min-w-0 sm:col-span-1 lg:col-span-3">{cell("URL", r.href, (x) => sr({ href: x }), { placeholder: "https://", error: err(`${i}.href`) })}</div>
            </>
          )}
        />
      );
    }
    case "stats":
      return <StatListEditor label="Stats" value={value as StatValue[]} onChange={(x) => set(x as Values[K])} hint="Value up to 40 characters, label up to 120." />;
    case "cta": {
      const v = value as Cta;
      const p = (x: Partial<Cta>) => set({ ...v, ...x } as Values[K]);
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Button label" value={v.label} maxLength={60} onChange={(e) => p({ label: e.target.value })} error={err("label")} required />
          <TextInput label="Button link" value={v.href} onChange={(e) => p({ href: e.target.value })} error={err("href")} placeholder="/contact-us/" required />
          <TextInput label="Final CTA title" value={v.finalTitle ?? ""} maxLength={200} onChange={(e) => p({ finalTitle: e.target.value || null })} error={err("finalTitle")} />
          <TextInput label="Final CTA button" value={v.finalButton ?? ""} maxLength={60} onChange={(e) => p({ finalButton: e.target.value || null })} error={err("finalButton")} />
        </div>
      );
    }
    case "footer": {
      const v = value as Footer;
      const p = (x: Partial<Footer>) => set({ ...v, ...x } as Values[K]);
      return (
        <div className="space-y-4">
          <TextArea label="Footer text" value={v.text ?? ""} maxLength={1000} rows={3} onChange={(e) => p({ text: e.target.value || null })} error={err("text")} />
          <TextInput label="Copyright line" value={v.copyright ?? ""} maxLength={200} onChange={(e) => p({ copyright: e.target.value || null })} error={err("copyright")} />
        </div>
      );
    }
    case "seo": {
      const v = value as Seo;
      const p = (x: Partial<Seo>) => set({ ...v, ...x } as Values[K]);
      return (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Default title" value={v.defaultTitle} maxLength={300} onChange={(e) => p({ defaultTitle: e.target.value })} error={err("defaultTitle")} required />
            <TextInput label="Title template" value={v.titleTemplate} maxLength={120} onChange={(e) => p({ titleTemplate: e.target.value })} error={err("titleTemplate")} hint="%s is replaced by the page title." required />
          </div>
          <TextArea label="Default description" value={v.defaultDescription ?? ""} maxLength={500} rows={3} onChange={(e) => p({ defaultDescription: e.target.value || null })} error={err("defaultDescription")} />
          <ImageField label="Default share image" value={v.ogImage} onChange={(x) => p({ ogImage: x })} error={err("ogImage")} aspect="aspect-[1200/630]" />
        </div>
      );
    }
    case "analytics": {
      const v = value as Analytics;
      const p = (x: Partial<Analytics>) => set({ ...v, ...x } as Values[K]);
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Google Analytics 4 ID" value={v.ga4Id} onChange={(e) => p({ ga4Id: e.target.value.trim().toUpperCase() })} placeholder="G-XXXXXXX" error={err("ga4Id")} />
          <TextInput label="Microsoft Clarity ID" value={v.clarityId} onChange={(e) => p({ clarityId: e.target.value.trim().toLowerCase() })} error={err("clarityId")} />
        </div>
      );
    }
    case "notifications": {
      const v = value as Notifications;
      return (
        <TextArea
          label="Lead notification emails"
          value={v.leadEmails.join("\n")}
          rows={4}
          onChange={(e) => set({ leadEmails: e.target.value.split(/[\n,]/).map((x) => x.trimStart()) } as Values[K])}
          hint="One address per line (up to 20)."
          error={err("leadEmails")}
        />
      );
    }
  }
  return null;
}

function SettingCard<K extends Key>({ meta, row, writable, onSaved }: { meta: (typeof META)[number] & { key: K }; row: WebsiteSetting | undefined; writable: boolean; onSaved: (r: WebsiteSetting) => void }) {
  const toast = useToast();
  const initial = NORMALIZE[meta.key](row?.value);
  const initialPublic = meta.privateOnly ? false : (row?.isPublic ?? true);
  const [value, setValue] = useState<Values[K]>(initial as Values[K]);
  const [isPublic, setIsPublic] = useState(initialPublic);
  const [base, setBase] = useState(() => JSON.stringify([initial, initialPublic]));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify([value, isPublic]) !== base;

  const err = (f: string) => errors[`value.${f}`] ?? Object.entries(errors).find(([k]) => k.startsWith(`value.${f}.`))?.[1];

  async function save() {
    setSaving(true);
    setErrors({});
    const clean = (CLEAN[meta.key] as ((v: Values[K]) => Values[K]) | undefined)?.(value) ?? value;
    try {
      const res = await api.put<WebsiteSetting>(`admin/settings/${meta.key}`, meta.privateOnly ? { value: clean } : { value: clean, isPublic });
      const nv = NORMALIZE[meta.key](res?.value ?? clean) as Values[K];
      const np = meta.privateOnly ? false : (res?.isPublic ?? isPublic);
      setValue(nv);
      setIsPublic(np);
      setBase(JSON.stringify([nv, np]));
      if (res) onSaved(res);
      toast.success(`${meta.title} saved.`);
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fieldErrors);
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const general = errors.value ?? errors.isPublic;
  return (
    <Card
      title={
        <span className="flex flex-wrap items-center gap-2">
          {meta.title}
          {meta.privateOnly ? <Badge tone="warn">Private</Badge> : isPublic ? <Badge tone="success">Public</Badge> : <Badge>Private</Badge>}
          {!row && <Badge tone="neutral">Not set</Badge>}
        </span>
      }
      description={meta.description}
      actions={
        writable && (
          <Button variant="primary" size="sm" onClick={save} loading={saving} disabled={!dirty}>
            Save
          </Button>
        )
      }
    >
      <fieldset disabled={!writable} className="min-w-0 space-y-4">
        {general && <Notice tone="danger">{general}</Notice>}
        <KeyForm k={meta.key} value={value} set={setValue} err={err} />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          {meta.privateOnly ? (
            <p className="text-[12px] text-muted">Never sent to the public site.</p>
          ) : (
            <Toggle label="Public" description="Available to the public website. Turn off for internal-only values." checked={isPublic} onChange={setIsPublic} />
          )}
          <p className="text-[12px] text-muted">
            {dirty ? <span className="text-[var(--a-warn)]">Unsaved changes</span> : row?.updatedAt ? `Updated ${formatDate(row.updatedAt, true)}` : null}
          </p>
        </div>
      </fieldset>
    </Card>
  );
}

export function SettingsManager() {
  const can = useCan();
  const writable = can("settings.write");
  const q = useApi<WebsiteSetting[]>("admin/settings");
  const rows = Array.isArray(q.data) ? q.data : [];
  const byKey = new Map(rows.map((r) => [r.key, r]));

  return (
    <div>
      <PageHeader title="Settings" description="Site-wide values used by the public website. Each section saves on its own." />
      {!writable && (
        <Notice tone="info" className="mb-5">
          Read-only: changing settings needs the settings.write permission (Administrators).
        </Notice>
      )}
      {q.error ? (
        <div className="a-card">
          <ErrorState error={q.error} onRetry={q.reload} />
        </div>
      ) : q.loading && !q.data ? (
        <div className="space-y-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {META.map((m) => (
            <SettingCard key={m.key} meta={m} row={byKey.get(m.key)} writable={writable} onSaved={(r) => q.setData((d) => (Array.isArray(d) ? [...d.filter((x) => x.key !== r.key), r] : [r]))} />
          ))}
        </div>
      )}
    </div>
  );
}
