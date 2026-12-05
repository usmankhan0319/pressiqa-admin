"use client";

import { useEffect, useState, type ReactNode } from "react";
import { api, errorMessage } from "./api";
import type { AnimationSettings, AppearancePayload, FooterSettings, HeaderSettings, SiteChrome } from "./cms-types";
import { useCan } from "./context";
import { PreviewFrame, RangeField, Segmented } from "./controls";
import { move, ReorderButtons } from "./form-parts";
import { useApi, useUnsavedChanges } from "./hooks";
import { ImageField } from "./media";
import { NavigationManager } from "./navigation";
import { useToast } from "./overlay";
import { DraftNotice, startPreview, WorkflowBar } from "./revisions";
import { Button, Card, ErrorState, Notice, PageHeader, Skeleton, TextArea, TextInput, Toggle } from "./ui";

/* Animation panel + header/footer builder (CMS_API_CONTRACT.md §5). Both edit the `site_chrome` draft. */

type Section = keyof SiteChrome;

function useChrome() {
  const q = useApi<AppearancePayload>("admin/appearance");
  return q;
}

/** Shared editor state for one or more site_chrome sections. */
function ChromeEditor({ sections, title, description, children, previewPath = "/" }: { sections: Section[]; title: string; description: string; previewPath?: string; children: (s: { value: SiteChrome; set: <K extends Section>(k: K, v: SiteChrome[K]) => void; errors: Record<string, string>; disabled: boolean }) => ReactNode }) {
  const q = useChrome();
  const [gen, setGen] = useState(0);
  return (
    <div>
      <PageHeader eyebrow="Appearance" title={title} description={description} />
      {q.error ? (
        <div className="a-card">
          <ErrorState error={q.error} onRetry={q.reload} />
        </div>
      ) : q.loading || !q.data ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Skeleton className="h-[520px]" />
          <Skeleton className="h-[520px]" />
        </div>
      ) : (
        <ChromeWorkspace
          key={gen}
          data={q.data}
          sections={sections}
          previewPath={previewPath}
          onReload={() => {
            q.reload();
            setGen((g) => g + 1);
          }}
        >
          {children}
        </ChromeWorkspace>
      )}
    </div>
  );
}

function ChromeWorkspace({
  data,
  sections,
  onReload,
  children,
}: {
  data: AppearancePayload;
  sections: Section[];
  previewPath: string;
  onReload: () => void;
  children: (s: { value: SiteChrome; set: <K extends Section>(k: K, v: SiteChrome[K]) => void; errors: Record<string, string>; disabled: boolean }) => ReactNode;
}) {
  const can = useCan();
  const manage = can("theme.manage");
  const toast = useToast();
  const initial: SiteChrome = { ...data.live, ...(data.draft?.data ?? {}) } as SiteChrome;
  const [value, setValue] = useState<SiteChrome>(initial);
  const [saved, setSaved] = useState<SiteChrome>(initial);
  const [draft, setDraft] = useState(data.draft);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const dirtySections = sections.filter((s) => JSON.stringify(value[s]) !== JSON.stringify(saved[s]));
  const dirty = dirtySections.length > 0;
  useUnsavedChanges(dirty);

  useEffect(() => {
    let cancelled = false;
    startPreview("site_chrome", "main")
      .then((u) => !cancelled && setPreviewSrc(u))
      .catch((e) => !cancelled && setPreviewErr(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveDraft(): Promise<boolean> {
    setSaving(true);
    const errs: Record<string, string> = {};
    let ok = true;
    for (const s of dirtySections) {
      try {
        const rev = await api.put<AppearancePayload["draft"]>(`admin/appearance/${s}`, { value: value[s] });
        setSaved((x) => ({ ...x, [s]: value[s] }));
        if (rev && typeof rev === "object" && "id" in rev) setDraft(rev);
      } catch (e) {
        ok = false;
        const fe = (e as { fieldErrors?: Record<string, string> }).fieldErrors ?? {};
        for (const [k, v] of Object.entries(fe)) errs[`${s}.${k.replace(/^value\./, "")}`] = v;
        toast.error(`${s.charAt(0).toUpperCase() + s.slice(1)}: ${errorMessage(e)}`);
      }
    }
    setErrors(errs);
    setSaving(false);
    if (ok) {
      toast.success("Draft saved. Publish to make it live.");
      setPreviewVersion((v) => v + 1);
    }
    return ok;
  }

  const set = <K extends Section>(k: K, v: SiteChrome[K]) => setValue((x) => ({ ...x, [k]: v }));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-3">
        <WorkflowBar entityType="site_chrome" entityId="main" draft={draft} dirty={dirty} saving={saving} onSaveDraft={saveDraft} onChanged={onReload} />
      </div>
      <DraftNotice draft={draft} />
      {!manage && <Notice className="mb-4">Read-only: changing the site appearance needs the theme permission.</Notice>}
      {Object.keys(errors).length > 0 && (
        <Notice tone="danger" className="mb-4">
          <span role="alert">
            {Object.entries(errors)
              .map(([k, v]) => `${k}: ${v}`)
              .join(" · ")}
          </span>
        </Notice>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">{children({ value, set, errors, disabled: !manage })}</div>
        <section className="a-card min-w-0 xl:sticky xl:top-20" aria-label="Live preview">
          <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="text-[14px] font-semibold text-fg">Preview (saved draft)</h2>
            <Button size="sm" variant="ghost" iconOnly icon="refresh" aria-label="Reload preview" onClick={() => setPreviewVersion((v) => v + 1)} disabled={!previewSrc} />
          </header>
          <div className="h-[70vh] p-2">
            {previewErr ? (
              <ErrorState error={new Error(`Preview could not be enabled: ${previewErr}`)} />
            ) : (
              <PreviewFrame src={previewSrc} version={previewVersion} title="Public site with the draft appearance" className="h-full w-full rounded-md border border-line bg-white" />
            )}
          </div>
          <p className="border-t border-line px-4 py-2 text-[11.5px] text-muted">Save the draft to see changes here. Visitors keep seeing the live version until you publish.</p>
        </section>
      </div>
    </>
  );
}

/* ── animation ───────────────────────────── */

export function AnimationPanel() {
  return (
    <ChromeEditor sections={["animation"]} title="Animation" description="Motion across the public site. Visitors who ask their device for reduced motion never get animations, whatever you set here.">
      {({ value, set, disabled }) => {
        const a = value.animation;
        const s = (patch: Partial<AnimationSettings>) => set("animation", { ...a, ...patch });
        return (
          <fieldset disabled={disabled} className="space-y-6">
            <Card title="Global">
              <div className="space-y-5">
                <Toggle checked={a.enabled} onChange={(v) => s({ enabled: v })} label="Animations enabled" description="Turn off to make the whole site static." disabled={disabled} />
                <RangeField label="Speed" value={a.durationScale} min={0.5} max={2} step={0.05} onChange={(v) => s({ durationScale: Math.round(v * 100) / 100 })} format={(v) => `${v.toFixed(2)}× duration`} hint="Below 1 is faster, above 1 is slower." disabled={disabled || !a.enabled} />
                <Segmented
                  label="Easing"
                  value={a.easing}
                  onChange={(v) => s({ easing: v })}
                  disabled={disabled || !a.enabled}
                  options={[
                    { value: "quint", label: "Quint (editorial)" },
                    { value: "cubic", label: "Cubic" },
                    { value: "linear", label: "Linear" },
                    { value: "spring-soft", label: "Soft spring" },
                  ]}
                />
              </div>
            </Card>
            <Card title="Effects">
              <div className="space-y-5">
                <Segmented
                  label="Entrance"
                  value={a.entrance}
                  onChange={(v) => s({ entrance: v })}
                  disabled={disabled || !a.enabled}
                  options={[
                    { value: "fade-up", label: "Fade up" },
                    { value: "fade", label: "Fade" },
                    { value: "scale", label: "Scale" },
                    { value: "blur", label: "Blur" },
                    { value: "none", label: "None" },
                  ]}
                />
                <Segmented
                  label="Hover"
                  value={a.hover}
                  onChange={(v) => s({ hover: v })}
                  disabled={disabled || !a.enabled}
                  options={[
                    { value: "lift", label: "Lift" },
                    { value: "glow", label: "Glow" },
                    { value: "underline", label: "Underline" },
                    { value: "none", label: "None" },
                  ]}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      ["scrollReveal", "Reveal on scroll", "Sections animate in as they enter the screen."],
                      ["heroReveal", "Hero reveal", "Headline animation at the top of pages."],
                      ["parallax", "Parallax", "Background layers move at different speeds."],
                      ["counters", "Counting numbers", "Stats count up when visible."],
                      ["marquee", "Logo marquee", "Publication logos scroll continuously."],
                      ["pageTransitions", "Page transitions", "Fade between pages."],
                    ] as const
                  ).map(([k, label, desc]) => (
                    <Toggle key={k} checked={a[k]} onChange={(v) => s({ [k]: v } as Partial<AnimationSettings>)} label={label} description={desc} disabled={disabled || !a.enabled} />
                  ))}
                </div>
              </div>
            </Card>
            <Card title="Turn off on phones" description="Heavier effects can be disabled on small screens.">
              <div className="grid gap-4 sm:grid-cols-3">
                {(
                  [
                    ["parallax", "Parallax"],
                    ["scrollReveal", "Reveal on scroll"],
                    ["counters", "Counting numbers"],
                  ] as const
                ).map(([k, label]) => (
                  <Toggle key={k} checked={a.disableOnMobile[k]} onChange={(v) => s({ disableOnMobile: { ...a.disableOnMobile, [k]: v } })} label={label} disabled={disabled || !a.enabled} />
                ))}
              </div>
            </Card>
          </fieldset>
        );
      }}
    </ChromeEditor>
  );
}

/* ── header & footer ───────────────────────────── */

export function HeaderFooterBuilder() {
  const can = useCan();
  return (
    <>
      <ChromeEditor sections={["header", "footer"]} title="Header & Footer" description="Logo, layout and call-to-action of the site header, and what the footer shows.">
        {({ value, set, errors, disabled }) => (
          <fieldset disabled={disabled} className="space-y-6">
            <HeaderCard value={value.header} onChange={(v) => set("header", v)} errors={errors} disabled={disabled} />
            <FooterCard value={value.footer} onChange={(v) => set("footer", v)} errors={errors} disabled={disabled} />
          </fieldset>
        )}
      </ChromeEditor>
      {can("navigation.view") || can("content.read") ? (
        <div className="mt-8 border-t border-line pt-8">
          <NavigationManager embedded />
        </div>
      ) : null}
    </>
  );
}

function HeaderCard({ value: h, onChange, errors, disabled }: { value: HeaderSettings; onChange: (v: HeaderSettings) => void; errors: Record<string, string>; disabled: boolean }) {
  const s = (p: Partial<HeaderSettings>) => onChange({ ...h, ...p });
  const e = (k: string) => errors[`header.${k}`];
  return (
    <Card title="Header">
      <div className="space-y-5">
        <ImageField label="Logo" value={h.logoUrl} onChange={(v) => s({ logoUrl: v })} error={e("logoUrl")} disabled={disabled} hint="Leave empty to use the text wordmark. PNG or WebP." aspect="aspect-[3/1]" />
        <TextInput label="Logo alt text" value={h.logoAlt} maxLength={120} onChange={(ev) => s({ logoAlt: ev.target.value })} error={e("logoAlt")} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <RangeField label="Logo width" value={h.logoWidth} min={40} max={400} unit="px" onChange={(v) => s({ logoWidth: v })} disabled={disabled} />
          <RangeField label="Logo height" value={h.logoHeight} min={16} max={200} unit="px" onChange={(v) => s({ logoHeight: v })} disabled={disabled} />
          <RangeField label="Header height" value={h.height} min={56} max={96} unit="px" onChange={(v) => s({ height: v })} disabled={disabled} />
        </div>
        <Toggle checked={h.showWordmark} onChange={(v) => s({ showWordmark: v })} label="Show wordmark next to the logo" disabled={disabled} />
        <Segmented label="Background" value={h.background} onChange={(v) => s({ background: v })} disabled={disabled} options={[{ value: "transparent", label: "Transparent" }, { value: "solid", label: "Solid" }, { value: "blur", label: "Frosted blur" }]} />
        <Segmented label="Sticky" value={h.sticky} onChange={(v) => s({ sticky: v })} disabled={disabled} options={[{ value: "always", label: "Always" }, { value: "on-scroll-up", label: "When scrolling up" }, { value: "never", label: "Never" }]} />
        <Segmented label="Mobile menu" value={h.mobileMenu} onChange={(v) => s({ mobileMenu: v })} disabled={disabled} options={[{ value: "fullscreen", label: "Full screen" }, { value: "drawer", label: "Drawer" }]} />
        <div className="space-y-3 rounded-md border border-line p-4">
          <Toggle checked={h.showCta} onChange={(v) => s({ showCta: v })} label="Show call-to-action button" disabled={disabled} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Button label" value={h.ctaLabel} maxLength={40} onChange={(ev) => s({ ctaLabel: ev.target.value })} error={e("ctaLabel")} required />
            <TextInput label="Button link" value={h.ctaHref} onChange={(ev) => s({ ctaHref: ev.target.value.trim() })} error={e("ctaHref")} hint="https://… or /path/" required />
          </div>
        </div>
      </div>
    </Card>
  );
}

function FooterCard({ value: f, onChange, errors, disabled }: { value: FooterSettings; onChange: (v: FooterSettings) => void; errors: Record<string, string>; disabled: boolean }) {
  const s = (p: Partial<FooterSettings>) => onChange({ ...f, ...p });
  const e = (k: string) => errors[`footer.${k}`];
  const links = f.legalLinks ?? [];
  return (
    <Card title="Footer">
      <div className="space-y-5">
        <ImageField label="Footer logo" value={f.logoUrl} onChange={(v) => s({ logoUrl: v })} error={e("logoUrl")} disabled={disabled} aspect="aspect-[3/1]" />
        <TextArea label="Description" value={f.description ?? ""} maxLength={1000} rows={3} onChange={(ev) => s({ description: ev.target.value || null })} error={e("description")} />
        <RangeField label="Link columns" value={f.columns} min={2} max={5} onChange={(v) => s({ columns: v })} disabled={disabled} />
        <Segmented label="Background" value={f.background} onChange={(v) => s({ background: v })} disabled={disabled} options={[{ value: "night", label: "Night" }, { value: "surface", label: "Surface" }, { value: "ivory", label: "Ivory" }]} />
        <fieldset>
          <legend className="a-label">Show</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["newsletter", "Newsletter signup"],
                ["offices", "Offices"],
                ["contacts", "Contact details"],
                ["social", "Social links"],
                ["legal", "Legal links"],
                ["wordmark", "Large wordmark"],
              ] as const
            ).map(([k, label]) => (
              <Toggle key={k} checked={f.show[k]} onChange={(v) => s({ show: { ...f.show, [k]: v } })} label={label} disabled={disabled} />
            ))}
          </div>
          <p className="a-hint">Offices, contacts and social links come from Settings.</p>
        </fieldset>
        <TextInput label="Copyright line" value={f.copyright ?? ""} maxLength={200} onChange={(ev) => s({ copyright: ev.target.value || null })} error={e("copyright")} hint="Leave empty for the default “© year Pressiqa”." />
        <fieldset>
          <legend className="a-label">Legal links ({links.length}/10)</legend>
          <div className="space-y-2">
            {links.map((l, i) => (
              <div key={i} className="flex items-start gap-2">
                <input className="a-input min-w-0 flex-1" value={l.label} maxLength={60} placeholder="Privacy policy" aria-label={`Legal link ${i + 1} label`} onChange={(ev) => s({ legalLinks: links.map((x, j) => (j === i ? { ...x, label: ev.target.value } : x)) })} />
                <input className="a-input min-w-0 flex-1" value={l.href} placeholder="/privacy-policy/" aria-label={`Legal link ${i + 1} link`} onChange={(ev) => s({ legalLinks: links.map((x, j) => (j === i ? { ...x, href: ev.target.value.trim() } : x)) })} />
                <ReorderButtons index={i} count={links.length} onMove={(to) => s({ legalLinks: move(links, i, to) })} label={`legal link ${i + 1}`} disabled={disabled} />
                <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label={`Remove legal link ${i + 1}`} onClick={() => s({ legalLinks: links.filter((_, j) => j !== i) })} />
              </div>
            ))}
            {Object.entries(errors)
              .filter(([k]) => k.startsWith("footer.legalLinks"))
              .map(([k, v]) => (
                <p key={k} className="a-error">
                  {k.replace("footer.legalLinks.", "Link ")}: {v}
                </p>
              ))}
            <Button size="sm" icon="plus" disabled={links.length >= 10} onClick={() => s({ legalLinks: [...links, { label: "", href: "/" }] })}>
              Add legal link
            </Button>
          </div>
        </fieldset>
      </div>
    </Card>
  );
}
