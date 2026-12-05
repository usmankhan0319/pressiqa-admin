"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, errorMessage } from "./api";
import { COLOR_KEYS, FONT_OPTIONS, type ColorKey, type DraftState, type ThemePreset, type ThemeTokens } from "./cms-types";
import { useCan } from "./context";
import { ColorField, contrastRatio, HEX_RE, PreviewFrame, RangeField, Segmented } from "./controls";
import { useApi, useUnsavedChanges } from "./hooks";
import { Icon } from "./icons";
import { Modal, useConfirm, useToast } from "./overlay";
import { DraftNotice, startPreview, WorkflowBar } from "./revisions";
import { SITE_ORIGIN } from "./site-url";
import { Badge, Button, Card, cx, EmptyState, ErrorState, Notice, PageHeader, SelectInput, Skeleton, Tabs, TextInput, Toggle } from "./ui";

/* Theme Studio (CMS_API_CONTRACT.md §4): presets + draft/publish of tokens + live preview via postMessage. */

type Snapshot = { name: string; mode: "dark" | "light"; tokens: ThemeTokens };

/** Message the website's preview listener accepts (only in Draft Mode, and only from the admin origin, ADMIN_URL). */
export const THEME_PREVIEW_MESSAGE = "pressiqa:theme-preview";

const COLOR_LABEL: Record<ColorKey, string> = {
  background: "Background",
  background2: "Background (alt)",
  surface: "Surface",
  raised: "Raised surface",
  text: "Text",
  text2: "Secondary text",
  muted: "Muted text",
  accent: "Accent",
  accent2: "Accent (light)",
  highlight: "Highlight",
  highlight2: "Highlight (light)",
  border: "Border",
  borderStrong: "Border (strong)",
  buttonBg: "Button background",
  buttonText: "Button text",
  buttonHoverBg: "Button hover",
  ivory: "Ivory",
  ink: "Ink",
};

/** Pairs checked for WCAG contrast (foreground key, background key, minimum ratio). */
const CONTRAST_CHECKS: [ColorKey, ColorKey, number][] = [
  ["text", "background", 4.5],
  ["text2", "background", 4.5],
  ["muted", "background", 3],
  ["text", "surface", 4.5],
  ["buttonText", "buttonBg", 4.5],
  ["ink", "ivory", 4.5],
];

export function ThemeStudio() {
  const can = useCan();
  const manage = can("theme.manage");
  const toast = useToast();
  const confirm = useConfirm();
  const presets = useApi<ThemePreset[]>("admin/themes");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const list = useMemo(() => presets.data ?? [], [presets.data]);
  const selected = list.find((p) => p.id === selectedId) ?? list.find((p) => p.isActive) ?? list[0] ?? null;

  async function act(label: string, fn: () => Promise<unknown>) {
    try {
      await fn();
      toast.success(label);
      presets.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function rename(p: ThemePreset) {
    const name = window.prompt("New name for this preset", p.name)?.trim();
    if (!name || name === p.name) return;
    await act("Preset renamed.", () => api.patch(`admin/themes/${p.id}`, { name }));
  }

  async function remove(p: ThemePreset) {
    const ok = await confirm({ title: `Delete “${p.name}”?`, message: "The preset and its draft are removed. System and active presets cannot be deleted." });
    if (ok) await act("Preset deleted.", () => api.del(`admin/themes/${p.id}`));
    if (ok && selectedId === p.id) setSelectedId(null);
  }

  async function duplicate(p: ThemePreset) {
    try {
      const res = await api.post<ThemePreset>(`admin/themes/${p.id}/duplicate`, { name: `${p.name} copy` });
      toast.success("Preset duplicated.");
      presets.reload();
      if (res?.id) setSelectedId(res.id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Appearance"
        title="Theme Studio"
        description="Colours, typography and layout tokens for the public site. Edit a preset as a draft, preview it live, then publish to activate it."
        actions={
          manage && (
            <Button variant="primary" icon="plus" onClick={() => setCreateOpen(true)}>
              New preset
            </Button>
          )
        }
      />
      {presets.error ? (
        <div className="a-card">
          <ErrorState error={presets.error} onRetry={presets.reload} />
        </div>
      ) : presets.loading && !presets.data ? (
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <Skeleton className="h-80" />
          <Skeleton className="h-[600px]" />
        </div>
      ) : !list.length ? (
        <div className="a-card">
          <EmptyState icon="palette" title="No presets" description={manage ? "Create your first preset." : "Ask an administrator to create one."} />
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <Card title="Presets" bodyClassName="p-2">
            <ul className="space-y-1">
              {list.map((p) => (
                <li key={p.id}>
                  <div className={cx("rounded-md border px-3 py-2.5", selected?.id === p.id ? "border-[var(--a-accent)] bg-[color-mix(in_srgb,var(--a-accent)_8%,transparent)]" : "border-transparent hover:bg-white/[0.03]")}>
                    <button type="button" className="flex w-full items-center gap-2.5 text-left" onClick={() => setSelectedId(p.id)} aria-current={selected?.id === p.id ? "true" : undefined}>
                      <span className="flex shrink-0 overflow-hidden rounded border border-line" aria-hidden="true">
                        {(["background", "surface", "accent", "text"] as const).map((k) => (
                          <span key={k} className="block size-4" style={{ background: HEX_RE.test(p.tokens?.colors?.[k] ?? "") ? p.tokens.colors[k] : "transparent" }} />
                        ))}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-fg">{p.name}</span>
                      <Icon name={p.mode === "light" ? "sun" : "moon"} size={14} className="text-muted" aria-label={p.mode} />
                    </button>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {p.isActive && (
                        <Badge tone="success" dot>
                          Active
                        </Badge>
                      )}
                      {p.isSystem && <Badge>System</Badge>}
                    </div>
                    {manage && selected?.id === p.id && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {!p.isActive && (
                          <Button size="sm" variant="ghost" icon="check" onClick={() => act("Preset activated. The site uses it now.", () => api.post(`admin/themes/${p.id}/activate`, {}))}>
                            Activate
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" icon="duplicate" onClick={() => duplicate(p)}>
                          Duplicate
                        </Button>
                        <Button size="sm" variant="ghost" icon="edit" onClick={() => rename(p)}>
                          Rename
                        </Button>
                        {!p.isSystem && !p.isActive && (
                          <Button size="sm" variant="ghost" icon="trash" onClick={() => remove(p)}>
                            Delete
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          {selected && <PresetEditorLoader key={selected.id} preset={selected} onChanged={presets.reload} />}
        </div>
      )}
      <CreatePresetModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(p) => {
          presets.reload();
          setSelectedId(p.id);
        }}
      />
    </div>
  );
}

function CreatePresetModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (p: ThemePreset) => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"dark" | "light">("dark");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function create() {
    if (!name.trim()) return setErr("A name is required.");
    setBusy(true);
    try {
      const p = await api.post<ThemePreset>("admin/themes", { name: name.trim(), mode });
      toast.success("Preset created from the default tokens for that mode.");
      onCreated(p);
      setName("");
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="New theme preset" size="sm">
      <div className="space-y-4">
        <TextInput label="Name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} error={err ?? undefined} required data-autofocus />
        <Segmented
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "dark", label: "Dark" },
            { value: "light", label: "Light" },
          ]}
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={create}>
            Create
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ── editor ───────────────────────────── */

function PresetEditorLoader({ preset, onChanged }: { preset: ThemePreset; onChanged: () => void }) {
  const state = useApi<DraftState<Snapshot>>("admin/revisions/draft", { entityType: "theme", entityId: preset.id });
  const [gen, setGen] = useState(0);
  if (state.error)
    return (
      <div className="a-card">
        <ErrorState error={state.error} onRetry={state.reload} />
      </div>
    );
  if (state.loading || !state.data) return <Skeleton className="h-[600px]" />;
  const fallback: Snapshot = { name: preset.name, mode: preset.mode, tokens: preset.tokens };
  const base: Snapshot = { ...fallback, ...((state.data.live ?? {}) as Partial<Snapshot>), ...((state.data.draft?.data ?? {}) as Partial<Snapshot>) };
  return (
    <PresetEditor
      key={gen}
      preset={preset}
      initial={base}
      draft={state.data.draft}
      onReload={() => {
        state.reload();
        onChanged();
        setGen((g) => g + 1);
      }}
    />
  );
}

function PresetEditor({ preset, initial, draft: initialDraft, onReload }: { preset: ThemePreset; initial: Snapshot; draft: DraftState["draft"]; onReload: () => void }) {
  const can = useCan();
  const manage = can("theme.manage");
  const toast = useToast();
  const [snap, setSnap] = useState<Snapshot>(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [draft, setDraft] = useState(initialDraft);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"colors" | "typography" | "layout">("colors");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const json = JSON.stringify(snap);
  const dirty = json !== saved;
  useUnsavedChanges(dirty);
  const t = snap.tokens;

  useEffect(() => {
    let cancelled = false;
    startPreview("theme", preset.id)
      .then((u) => !cancelled && setPreviewSrc(u))
      .catch((e) => !cancelled && setPreviewErr(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [preset.id]);

  // Push unsaved tokens to the preview iframe; only the website's origin may receive them.
  const post = useCallback(() => {
    const w = frame.current?.contentWindow;
    if (!w) return;
    w.postMessage({ type: THEME_PREVIEW_MESSAGE, mode: snap.mode, tokens: snap.tokens }, SITE_ORIGIN);
  }, [snap]);
  useEffect(() => {
    const id = setTimeout(post, 150);
    return () => clearTimeout(id);
  }, [post]);

  const setColors = (k: ColorKey, v: string) => setSnap((s) => ({ ...s, tokens: { ...s.tokens, colors: { ...s.tokens.colors, [k]: v } } }));
  const setTypo = <K extends keyof ThemeTokens["typography"]>(k: K, v: ThemeTokens["typography"][K]) => setSnap((s) => ({ ...s, tokens: { ...s.tokens, typography: { ...s.tokens.typography, [k]: v } } }));
  const setLayout = <K extends keyof ThemeTokens["layout"]>(k: K, v: ThemeTokens["layout"][K]) => setSnap((s) => ({ ...s, tokens: { ...s.tokens, layout: { ...s.tokens.layout, [k]: v } } }));
  const setGlow = (patch: Partial<ThemeTokens["gradients"]["heroGlow"]>) =>
    setSnap((s) => ({ ...s, tokens: { ...s.tokens, gradients: { heroGlow: { ...s.tokens.gradients.heroGlow, ...patch } } } }));

  const invalidColor = COLOR_KEYS.some((k) => !HEX_RE.test(t.colors[k])) || !HEX_RE.test(t.gradients.heroGlow.color);

  async function saveDraft(): Promise<boolean> {
    if (invalidColor) {
      toast.error("Fix the invalid colours first.");
      return false;
    }
    setSaving(true);
    try {
      const rev = await api.put<DraftState["draft"]>("admin/revisions/draft", { entityType: "theme", entityId: preset.id, data: snap });
      setSaved(JSON.stringify(snap));
      setFieldErrors({});
      if (rev && typeof rev === "object" && "id" in rev) setDraft(rev);
      setPreviewVersion((v) => v + 1);
      toast.success("Theme draft saved.");
      return true;
    } catch (e) {
      const fe = (e as { fieldErrors?: Record<string, string> }).fieldErrors ?? {};
      setFieldErrors(fe);
      toast.error(errorMessage(e));
      return false;
    } finally {
      setSaving(false);
    }
  }

  const contrast = CONTRAST_CHECKS.map(([fg, bg, min]) => ({ fg, bg, min, ratio: contrastRatio(t.colors[fg], t.colors[bg]) })).filter((c) => c.ratio !== null && c.ratio < c.min);
  const warnFor = (k: ColorKey) => {
    const c = contrast.find((x) => x.fg === k);
    return c ? `Low contrast on ${COLOR_LABEL[c.bg].toLowerCase()}: ${c.ratio!.toFixed(2)}:1 (aim for ${c.min}:1).` : null;
  };

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-display text-[26px] text-fg">{snap.name}</h2>
          <p className="text-[12.5px] text-muted">{preset.isActive ? "Active preset: publishing updates the live site." : "Publishing applies this preset and makes it the active theme."}</p>
        </div>
        <WorkflowBar entityType="theme" entityId={preset.id} draft={draft} dirty={dirty} saving={saving} onSaveDraft={saveDraft} onChanged={onReload} publishLabel="Publish & activate" />
      </div>
      <DraftNotice draft={draft} />
      {Object.keys(fieldErrors).length > 0 && (
        <Notice tone="danger">
          <span role="alert">
            {Object.entries(fieldErrors)
              .slice(0, 6)
              .map(([k, v]) => `${k}: ${v}`)
              .join(" · ")}
          </span>
        </Notice>
      )}

      <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <fieldset disabled={!manage} className="min-w-0 space-y-5">
          <Card>
            <div className="flex flex-wrap items-end gap-4">
              <Segmented
                label="Mode"
                value={snap.mode}
                onChange={(mode) => setSnap((s) => ({ ...s, mode }))}
                disabled={!manage}
                options={[
                  { value: "dark", label: "Dark" },
                  { value: "light", label: "Light" },
                ]}
              />
              <p className="text-[12px] text-muted">Mode tells the site which base styles to use. Adjust colours to match it.</p>
            </div>
          </Card>
          <Tabs
            label="Token group"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "colors", label: "Colours" },
              { value: "typography", label: "Typography" },
              { value: "layout", label: "Layout" },
            ]}
          />
          {tab === "colors" && (
            <Card title="Colours" description="Hex values only. Contrast is checked against WCAG AA.">
              {contrast.length > 0 && (
                <Notice tone="warn" className="mb-4">
                  {contrast.length} colour pair(s) have low contrast. Text may be hard to read.
                </Notice>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {COLOR_KEYS.map((k) => (
                  <ColorField key={k} label={COLOR_LABEL[k]} value={t.colors[k]} onChange={(v) => setColors(k, v)} disabled={!manage} warning={warnFor(k)} />
                ))}
              </div>
              <div className="mt-6 space-y-4 border-t border-line pt-5">
                <Toggle checked={t.gradients.heroGlow.enabled} onChange={(v) => setGlow({ enabled: v })} label="Hero glow" description="Soft gradient behind hero sections." disabled={!manage} />
                {t.gradients.heroGlow.enabled && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <ColorField label="Glow colour" value={t.gradients.heroGlow.color} onChange={(v) => setGlow({ color: v })} disabled={!manage} />
                    <RangeField label="Intensity" value={t.gradients.heroGlow.intensity} min={0} max={1} step={0.05} onChange={(v) => setGlow({ intensity: v })} disabled={!manage} format={(v) => `${Math.round(v * 100)}%`} />
                  </div>
                )}
              </div>
            </Card>
          )}
          {tab === "typography" && (
            <Card title="Typography" description="Fonts come from an allow-list loaded by the site.">
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  {(["headingFont", "bodyFont"] as const).map((k) => (
                    <div key={k}>
                      <SelectInput label={k === "headingFont" ? "Heading font" : "Body font"} value={t.typography[k]} onChange={(e) => setTypo(k, e.target.value as ThemeTokens["typography"][typeof k])} options={FONT_OPTIONS.map((f) => ({ value: f, label: f }))} />
                      <p className="mt-2 truncate rounded-md border border-line bg-night-2 px-3 py-2 text-[20px] text-fg" style={{ fontFamily: `"${t.typography[k]}", serif` }}>
                        The quick brown fox
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-[12px] text-muted">The samples use the font only if your browser already has it; the preview on the right shows the real rendering.</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <RangeField label="Base size" value={t.typography.baseSize} min={14} max={20} step={1} unit="px" onChange={(v) => setTypo("baseSize", v)} />
                  <RangeField label="Type scale" value={t.typography.scale} min={1.1} max={1.5} step={0.01} onChange={(v) => setTypo("scale", Math.round(v * 100) / 100)} format={(v) => `×${v.toFixed(2)}`} />
                  <RangeField label="Heading weight" value={t.typography.headingWeight} min={300} max={700} step={100} onChange={(v) => setTypo("headingWeight", v)} />
                  <RangeField label="Body weight" value={t.typography.bodyWeight} min={300} max={600} step={100} onChange={(v) => setTypo("bodyWeight", v)} />
                  <RangeField label="Line height" value={t.typography.lineHeight} min={1.3} max={2} step={0.05} onChange={(v) => setTypo("lineHeight", Math.round(v * 100) / 100)} format={(v) => v.toFixed(2)} />
                  <RangeField label="Heading letter spacing" value={t.typography.headingLetterSpacing} min={-0.05} max={0.05} step={0.005} onChange={(v) => setTypo("headingLetterSpacing", Math.round(v * 1000) / 1000)} format={(v) => `${v.toFixed(3)}em`} />
                  <RangeField label="Body letter spacing" value={t.typography.bodyLetterSpacing} min={-0.05} max={0.05} step={0.005} onChange={(v) => setTypo("bodyLetterSpacing", Math.round(v * 1000) / 1000)} format={(v) => `${v.toFixed(3)}em`} />
                </div>
              </div>
            </Card>
          )}
          {tab === "layout" && (
            <Card title="Layout">
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <RangeField label="Container width" value={t.layout.containerWidth} min={1040} max={1600} step={20} unit="px" onChange={(v) => setLayout("containerWidth", v)} />
                  <RangeField label="Section spacing" value={t.layout.sectionSpacing} min={0.5} max={2} step={0.05} onChange={(v) => setLayout("sectionSpacing", Math.round(v * 100) / 100)} format={(v) => `×${v.toFixed(2)}`} />
                  <RangeField label="Corner radius" value={t.layout.radius} min={0} max={24} step={1} unit="px" onChange={(v) => setLayout("radius", v)} />
                </div>
                <Segmented label="Button shape" value={t.layout.buttonShape} onChange={(v) => setLayout("buttonShape", v)} disabled={!manage} options={[{ value: "square", label: "Square" }, { value: "rounded", label: "Rounded" }, { value: "pill", label: "Pill" }]} />
                <Segmented label="Shadows" value={t.layout.shadow} onChange={(v) => setLayout("shadow", v)} disabled={!manage} options={[{ value: "none", label: "None" }, { value: "soft", label: "Soft" }, { value: "medium", label: "Medium" }]} />
                <Segmented label="Cards" value={t.layout.cardStyle} onChange={(v) => setLayout("cardStyle", v)} disabled={!manage} options={[{ value: "bordered", label: "Bordered" }, { value: "filled", label: "Filled" }, { value: "plain", label: "Plain" }]} />
                <Segmented label="Image ratio" value={t.layout.imageRatio} onChange={(v) => setLayout("imageRatio", v)} disabled={!manage} options={[{ value: "4:3", label: "4:3" }, { value: "16:10", label: "16:10" }, { value: "1:1", label: "1:1" }, { value: "3:4", label: "3:4" }]} />
              </div>
            </Card>
          )}
        </fieldset>

        <section className="a-card min-w-0 2xl:sticky 2xl:top-20" aria-label="Live theme preview">
          <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h3 className="text-[14px] font-semibold text-fg">Live preview</h3>
            <Button size="sm" variant="ghost" iconOnly icon="refresh" aria-label="Reload preview" onClick={() => setPreviewVersion((v) => v + 1)} disabled={!previewSrc} />
          </header>
          <div className="h-[70vh] p-2">
            {previewErr ? (
              <ErrorState error={new Error(`Preview could not be enabled: ${previewErr}`)} />
            ) : (
              <PreviewFrame src={previewSrc} version={previewVersion} frameRef={frame} onLoad={post} title="Public site with the draft theme" className="h-full w-full rounded-md border border-line bg-white" />
            )}
          </div>
          <p className="border-t border-line px-4 py-2 text-[11.5px] text-muted">Unsaved changes are sent to the preview instantly; the saved draft is used after a reload.</p>
        </section>
      </div>
    </div>
  );
}
