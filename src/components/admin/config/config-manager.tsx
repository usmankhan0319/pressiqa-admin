"use client";

import { useState, type ReactNode } from "react";
import { api, ApiError, errorMessage } from "../api";
import type { ConfigPayload, FeatureToggles, MaintenanceConfig, SiteConfig } from "../cms-types";
import { useCan } from "../context";
import { useApi, useUnsavedChanges } from "../hooks";
import { Icon } from "../icons";
import { useConfirm, useToast } from "../overlay";
import { Badge, Button, Card, ErrorState, Notice, PageHeader, Skeleton, TextArea, TextInput, Toggle } from "../ui";

/* Site configuration (CMS_API_CONTRACT.md §8). Three keys, each saved on its own with PUT /admin/config/:key {value}.
   Secrets are never part of this screen: they live in environment variables. */

type Key = "site" | "features" | "maintenance";
type Values = { site: SiteConfig; features: FeatureToggles; maintenance: MaintenanceConfig };

const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const nstr = (v: unknown) => (typeof v === "string" && v ? v : null);

const NORMALIZE: { [K in Key]: (v: unknown) => Values[K] } = {
  site: (v) => {
    const o = obj(v);
    return { title: str(o.title), description: nstr(o.description), phone: nstr(o.phone), address: nstr(o.address) };
  },
  features: (v) => {
    const o = obj(v);
    const b = (k: string) => o[k] !== false;
    return { newsletter: b("newsletter"), getFeatured: b("getFeatured"), blog: b("blog"), testimonials: b("testimonials"), caseStudies: b("caseStudies") };
  },
  maintenance: (v) => {
    const o = obj(v);
    const n = typeof o.retryAfterMinutes === "number" ? o.retryAfterMinutes : 60;
    return { enabled: o.enabled === true, title: str(o.title, "We'll be right back"), message: str(o.message), retryAfterMinutes: n };
  },
};

const FEATURES: { key: keyof FeatureToggles; label: string; description: string }[] = [
  { key: "newsletter", label: "Newsletter sign-up", description: "Shows the newsletter form in the footer and accepts subscriptions." },
  { key: "getFeatured", label: "Get Featured", description: "The Get Featured application page and its navigation links." },
  { key: "blog", label: "Blog", description: "Blog listing, articles and blog sections. Off: blog routes return 404." },
  { key: "testimonials", label: "Testimonials", description: "Testimonial sections and the testimonials page." },
  { key: "caseStudies", label: "Case studies", description: "Case study pages and case study sections." },
];

function useSection<K extends Key>(k: K, initial: Values[K], onSaved: (v: Values[K]) => void) {
  const toast = useToast();
  const [value, setValue] = useState<Values[K]>(initial);
  const [base, setBase] = useState(() => JSON.stringify(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(value) !== base;

  async function save(next: Values[K] = value, message = "Saved.") {
    setSaving(true);
    setErrors({});
    try {
      const res = await api.put<unknown>(`admin/config/${k}`, { value: next });
      // The API may return the stored value, or the whole config.
      const raw = res && typeof res === "object" && k in (res as object) ? (res as Record<string, unknown>)[k] : (obj(res).value ?? res ?? next);
      const nv = NORMALIZE[k](raw && typeof raw === "object" ? raw : next) as Values[K];
      setValue(nv);
      setBase(JSON.stringify(nv));
      onSaved(nv);
      toast.success(message);
      return true;
    } catch (e) {
      if (e instanceof ApiError) {
        const out: Record<string, string> = {};
        for (const [p, m] of Object.entries(e.fieldErrors)) out[p.replace(/^value\./, "")] = m;
        setErrors(out);
      }
      toast.error(errorMessage(e));
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { value, setValue, dirty, errors, saving, save, reset: () => setValue(JSON.parse(base) as Values[K]) };
}

function SectionCard({ title, description, badge, writable, dirty, saving, onSave, onReset, children, general }: { title: string; description: string; badge?: ReactNode; writable: boolean; dirty: boolean; saving: boolean; onSave: () => void; onReset: () => void; children: ReactNode; general?: string }) {
  return (
    <Card
      title={
        <span className="flex flex-wrap items-center gap-2">
          {title}
          {badge}
        </span>
      }
      description={description}
      actions={
        writable && (
          <>
            {dirty && (
              <Button size="sm" variant="ghost" onClick={onReset}>
                Discard
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={onSave} loading={saving} disabled={!dirty}>
              Save
            </Button>
          </>
        )
      }
    >
      <fieldset disabled={!writable} className="min-w-0 space-y-4">
        {general && <Notice tone="danger">{general}</Notice>}
        {children}
        {dirty && <p className="text-[12px] text-[var(--a-warn)]">Unsaved changes</p>}
      </fieldset>
    </Card>
  );
}

function ConfigForms({ data, writable, onSaved }: { data: ConfigPayload; writable: boolean; onSaved: (k: Key, v: unknown) => void }) {
  const confirm = useConfirm();
  const site = useSection("site", NORMALIZE.site(data.site), (v) => onSaved("site", v));
  const features = useSection("features", NORMALIZE.features(data.features), (v) => onSaved("features", v));
  const maint = useSection("maintenance", NORMALIZE.maintenance(data.maintenance), (v) => onSaved("maintenance", v));
  useUnsavedChanges(site.dirty || features.dirty || maint.dirty);

  const s = site.value;
  const m = maint.value;
  const live = NORMALIZE.maintenance(data.maintenance).enabled;

  async function saveMaintenance() {
    const turningOn = m.enabled && !live;
    if (turningOn) {
      const ok = await confirm({
        title: "Turn on maintenance mode?",
        message: "Visitors will see the maintenance page (HTTP 503) instead of the website until you turn it off. Signed-in admins still see the site.",
        confirmLabel: "Turn on",
        tone: "danger",
      });
      if (!ok) return;
    }
    await maint.save(m, turningOn ? "Maintenance mode is on." : m.enabled ? "Maintenance page updated." : live ? "Maintenance mode is off. The site is live." : "Saved.");
  }

  return (
    <div className="space-y-6">
      <SectionCard
        title="Maintenance mode"
        description="Take the public site offline for visitors. Admins with a session still see the site."
        badge={live ? <Badge tone="danger" dot>Site offline</Badge> : <Badge tone="success" dot>Site live</Badge>}
        writable={writable}
        dirty={maint.dirty}
        saving={maint.saving}
        onSave={() => void saveMaintenance()}
        onReset={maint.reset}
        general={maint.errors.value}
      >
        {live && (
          <Notice tone="danger">
            The public website is currently showing the maintenance page to every visitor.
          </Notice>
        )}
        <Toggle label="Maintenance mode" description="Turned on and saved: visitors get a 503 page with Retry-After." checked={m.enabled} onChange={(enabled) => maint.setValue({ ...m, enabled })} />
        <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
          <TextInput label="Page title" value={m.title} maxLength={120} required error={maint.errors.title} onChange={(e) => maint.setValue({ ...m, title: e.target.value })} />
          <TextInput
            label="Retry after (minutes)"
            type="number"
            min={1}
            max={1440}
            value={m.retryAfterMinutes}
            error={maint.errors.retryAfterMinutes}
            hint="1–1440. Sent to browsers and search engines."
            onChange={(e) => maint.setValue({ ...m, retryAfterMinutes: Math.max(1, Math.min(1440, Math.round(Number(e.target.value) || 1))) })}
          />
        </div>
        <TextArea label="Message" rows={3} value={m.message} maxLength={1000} error={maint.errors.message} onChange={(e) => maint.setValue({ ...m, message: e.target.value })} hint="Plain text shown on the maintenance page." />
      </SectionCard>

      <SectionCard
        title="Features"
        description="Switch whole sections of the website on or off. Off hides navigation items and sections, and their pages return 404."
        writable={writable}
        dirty={features.dirty}
        saving={features.saving}
        onSave={() => void features.save(features.value, "Features saved.")}
        onReset={features.reset}
        general={features.errors.value}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <Toggle key={f.key} label={f.label} description={f.description} checked={features.value[f.key]} onChange={(v) => features.setValue({ ...features.value, [f.key]: v })} />
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="Site"
        description="Basic site details used across the website."
        writable={writable}
        dirty={site.dirty}
        saving={site.saving}
        onSave={() => void site.save(site.value, "Site details saved.")}
        onReset={site.reset}
        general={site.errors.value}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Site title" value={s.title} maxLength={120} required error={site.errors.title} onChange={(e) => site.setValue({ ...s, title: e.target.value })} />
          <TextInput label="Phone" value={s.phone ?? ""} maxLength={40} error={site.errors.phone} onChange={(e) => site.setValue({ ...s, phone: e.target.value || null })} />
        </div>
        <TextArea label="Description" rows={3} value={s.description ?? ""} maxLength={500} error={site.errors.description} onChange={(e) => site.setValue({ ...s, description: e.target.value || null })} />
        <TextArea label="Address" rows={2} value={s.address ?? ""} maxLength={300} error={site.errors.address} onChange={(e) => site.setValue({ ...s, address: e.target.value || null })} />
      </SectionCard>
    </div>
  );
}

function EnvStatus({ env }: { env: Record<string, boolean> | undefined }) {
  const entries = env ? Object.entries(env).filter(([, v]) => typeof v === "boolean") : [];
  return (
    <Card title="Secrets & environment" description="Passwords, API keys and signing secrets are never stored in the database or editable here.">
      <div className="space-y-3 text-[13px] text-fg-2">
        <p className="flex gap-2">
          <Icon name="lock" size={15} className="mt-[2px] shrink-0 text-muted" />
          SMTP credentials, the database URL, salts, CRON_SECRET and webhook signing keys are set as environment variables on the server. Ask whoever deploys the site to change them.
        </p>
        {entries.length > 0 ? (
          <ul className="divide-y divide-line rounded-md border border-line">
            {entries.map(([k, set]) => (
              <li key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="font-mono text-[12.5px] text-fg">{k}</span>
                {set ? <Badge tone="success">Set</Badge> : <Badge tone="warn">Not set</Badge>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12px] text-muted">The server does not report environment status.</p>
        )}
      </div>
    </Card>
  );
}

export function ConfigManager() {
  const can = useCan();
  const writable = can("settings.manage");
  const q = useApi<ConfigPayload>("admin/config");

  return (
    <div>
      <PageHeader title="Configuration" description="Site details, feature switches and maintenance mode. Each section saves on its own and applies to the public site on the next page load." />
      {!writable && (
        <Notice tone="info" className="mb-5">
          Read-only: changing configuration needs the settings.manage permission.
        </Notice>
      )}
      {q.error ? (
        <div className="a-card">
          <ErrorState error={q.error} onRetry={q.reload} />
        </div>
      ) : q.loading || !q.data ? (
        <div className="space-y-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <ConfigForms data={q.data} writable={writable} onSaved={(k, v) => q.setData((d) => (d ? { ...d, [k]: v } : d))} />
          <EnvStatus env={q.data.env} />
        </div>
      )}
    </div>
  );
}
