"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, errorMessage } from "./api";
import { BLOCK_ICON, blockSummary, defaultStyle, newBlockId } from "./block-defs";
import { BlockPropsEditor, BlockStyleEditor } from "./block-editor";
import type { Block, BlockCatalogEntry, BlockType, BuilderPayload } from "./cms-types";
import { useCan } from "./context";
import { PreviewFrame } from "./controls";
import { formatDate, timeAgo, useApi, useUnsavedChanges } from "./hooks";
import { Icon } from "./icons";
import { Modal, useConfirm, useToast } from "./overlay";
import { DraftNotice, exitPreviewHref, startPreview, useEntityCan, WorkflowBar } from "./revisions";
import { SortableList } from "./sortable";
import { Badge, Button, cx, EmptyState, ErrorState, Notice, Skeleton, StatusBadge, Tabs, TextInput, Toggle } from "./ui";

const MAX_BLOCKS = 60;
const AUTOSAVE_MS = 2000;

/** Catalog rows may carry a full `defaultBlock` (contract) or `defaultProps` + `layouts` (schema export). */
type CatalogRow = Partial<BlockCatalogEntry> & { type: BlockType; label: string; description: string; defaultProps?: Record<string, unknown>; layouts?: string[] };

function blockFromCatalog(c: CatalogRow): Block {
  const base = c.defaultBlock ? (JSON.parse(JSON.stringify(c.defaultBlock)) as Block) : null;
  return {
    id: newBlockId(),
    type: c.type,
    enabled: true,
    name: null,
    style: base?.style ?? defaultStyle(c.type),
    props: base?.props ?? JSON.parse(JSON.stringify(c.defaultProps ?? {})),
  };
}

/** Map a 422 `details` object (`blocks.3.props.heading`) to per-block field errors keyed by block id. */
function blockErrors(e: unknown, blocks: Block[]): { byBlock: Record<string, Record<string, string>>; general: string[] } {
  const byBlock: Record<string, Record<string, string>> = {};
  const general: string[] = [];
  if (!(e instanceof ApiError) || e.status !== 422 || !e.details || typeof e.details !== "object") return { byBlock, general };
  for (const [k, v] of Object.entries(e.details as Record<string, unknown>)) {
    const msg = typeof v === "string" ? v : Array.isArray(v) ? v.join(" ") : "Invalid value.";
    const m = /^blocks\.(\d+)\.(.+)$/.exec(k);
    const b = m ? blocks[Number(m[1])] : undefined;
    if (b && m) (byBlock[b.id] ??= {})[m[2]] = msg;
    else general.push(`${k}: ${msg}`);
  }
  return { byBlock, general };
}

/* ── loader ───────────────────────────── */

export function PageBuilder({ pageId }: { pageId: string }) {
  const payload = useApi<BuilderPayload>(`admin/pages/${pageId}/builder`);
  const catalog = useApi<CatalogRow[]>("admin/page-builder/blocks");
  const [generation, setGeneration] = useState(0);

  if (payload.error)
    return (
      <div className="a-card">
        <ErrorState error={payload.error} onRetry={payload.reload} />
      </div>
    );
  if (payload.loading || !payload.data)
    return (
      <div aria-busy="true">
        <Skeleton className="mb-3 h-3 w-24" />
        <Skeleton className="mb-8 h-9 w-80" />
        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <Skeleton className="h-[480px]" />
          <Skeleton className="h-[480px]" />
        </div>
      </div>
    );
  return (
    <BuilderWorkspace
      key={generation}
      pageId={pageId}
      data={payload.data}
      catalog={catalog.data}
      catalogError={catalog.error}
      onReloadCatalog={catalog.reload}
      onReload={() => {
        payload.reload();
        setGeneration((g) => g + 1);
      }}
    />
  );
}

/* ── workspace ───────────────────────────── */

function BuilderWorkspace({
  pageId,
  data,
  catalog,
  catalogError,
  onReloadCatalog,
  onReload,
}: {
  pageId: string;
  data: BuilderPayload;
  catalog: CatalogRow[] | undefined;
  catalogError: Error | null;
  onReloadCatalog: () => void;
  onReload: () => void;
}) {
  const perms = useEntityCan("page");
  const toast = useToast();
  const confirm = useConfirm();
  const initial = useMemo(() => (Array.isArray(data.draft?.data?.blocks) ? data.draft!.data!.blocks! : (data.liveBlocks ?? [])), [data]);
  const [blocks, setBlocks] = useState<Block[]>(initial);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(initial));
  const [draft, setDraft] = useState(data.draft);
  const [selected, setSelected] = useState<string | null>(initial[0]?.id ?? null);
  const [panel, setPanel] = useState<"content" | "style">("content");
  const [errors, setErrors] = useState<Record<string, Record<string, string>>>({});
  const [generalErrors, setGeneralErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [autosave, setAutosave] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const savingRef = useRef(false);

  const json = useMemo(() => JSON.stringify(blocks), [blocks]);
  const dirty = json !== savedJson;
  const editable = perms.edit;
  useUnsavedChanges(dirty);

  // Enable Draft Mode once and load the public page in the preview iframe.
  useEffect(() => {
    if (!perms.view) return;
    let cancelled = false;
    startPreview("page", pageId)
      .then((url) => !cancelled && setPreviewSrc(url))
      .catch((e) => !cancelled && setPreviewError(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [pageId, perms.view]);

  const save = useCallback(async (): Promise<boolean> => {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    const sent = blocks;
    const sentJson = JSON.stringify(sent);
    try {
      await api.put(`admin/pages/${pageId}/builder`, { blocks: sent });
      setSavedJson(sentJson);
      setErrors({});
      setGeneralErrors([]);
      setLastSaved(new Date().toISOString());
      setPreviewVersion((v) => v + 1);
      // Refresh the draft metadata (version, state) without touching local edits.
      api
        .get<BuilderPayload>(`admin/pages/${pageId}/builder`)
        .then((p) => setDraft(p.draft))
        .catch(() => {});
      return true;
    } catch (e) {
      const { byBlock, general } = blockErrors(e, sent);
      setErrors(byBlock);
      setGeneralErrors(general);
      const first = Object.keys(byBlock)[0];
      if (first) setSelected(first);
      toast.error(e instanceof ApiError && e.status === 422 ? "Some blocks need fixing before the draft can be saved." : errorMessage(e));
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [blocks, pageId, toast]);

  // Autosave the draft shortly after edits stop (only when there are no unresolved validation errors).
  useEffect(() => {
    if (!autosave || !editable || !dirty || Object.keys(errors).length) return;
    const t = setTimeout(() => void save(), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [json, autosave, editable, dirty, errors, save]);

  const sel = blocks.find((b) => b.id === selected) ?? null;
  const update = (id: string, patch: Partial<Block>) => {
    setBlocks((bs) => bs.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    if (errors[id])
      setErrors((all) => {
        const next = { ...all };
        delete next[id];
        return next;
      });
  };

  function insert(b: Block) {
    if (blocks.length >= MAX_BLOCKS) return toast.error(`A page can have at most ${MAX_BLOCKS} blocks.`);
    setBlocks((bs) => {
      const at = selected ? bs.findIndex((x) => x.id === selected) + 1 : bs.length;
      const next = bs.slice();
      next.splice(at > 0 ? at : bs.length, 0, b);
      return next;
    });
    setSelected(b.id);
    setPanel("content");
  }

  function duplicate(b: Block) {
    insert({ ...(JSON.parse(JSON.stringify(b)) as Block), id: newBlockId(), name: b.name ? `${b.name} (copy)` : null });
    toast.info("Block duplicated.");
  }

  async function remove(b: Block) {
    const ok = await confirm({ title: `Remove this ${labelOf(b)} block?`, message: "It is removed from the draft. You can restore an older version from History.", confirmLabel: "Remove block" });
    if (!ok) return;
    setBlocks((bs) => bs.filter((x) => x.id !== b.id));
    if (selected === b.id) setSelected(null);
  }

  const labelOf = (b: Block) => catalog?.find((c) => c.type === b.type)?.label ?? b.type;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link href={`/admin/pages/${pageId}/`} className="mb-2 inline-flex items-center gap-1 text-[12.5px] text-muted hover:text-fg">
            <Icon name="chevronLeft" size={13} /> Page details
          </Link>
          <h1 className="truncate font-display text-[30px] leading-[1.1] text-fg sm:text-[34px]">{data.page.title || "Untitled page"}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted">
            <span className="font-mono">{data.page.path}</span>
            <StatusBadge status={data.page.status} />
            {saving ? "Saving draft…" : lastSaved ? `Draft saved ${timeAgo(lastSaved)}` : data.page.updatedAt ? `Live updated ${formatDate(data.page.updatedAt, true)}` : null}
          </p>
        </div>
        <WorkflowBar
          entityType="page"
          entityId={pageId}
          draft={draft}
          dirty={dirty}
          saving={saving}
          onSaveDraft={save}
          onChanged={onReload}
          extra={
            <Button size="sm" variant="ghost" icon="settings" onClick={() => setSettingsOpen(true)}>
              Page settings
            </Button>
          }
        />
      </div>

      <DraftNotice draft={draft} />
      {!blocks.length && !data.liveBlocks?.length && (
        <Notice tone="info" className="mb-4">
          This page has no blocks, so the public site renders its legacy sections. Add a block to switch it to the builder once published.
        </Notice>
      )}
      {generalErrors.length > 0 && (
        <Notice tone="danger" className="mb-4">
          <span role="alert">{generalErrors.join(" · ")}</span>
        </Notice>
      )}

      <div className={cx("grid items-start gap-5", showPreview ? "xl:grid-cols-[300px_minmax(0,1fr)_minmax(0,1fr)]" : "lg:grid-cols-[320px_minmax(0,1fr)]")}>
        {/* block list */}
        <section className="a-card min-w-0" aria-label="Blocks">
          <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="text-[14px] font-semibold text-fg">
              Blocks <span className="font-normal text-muted">({blocks.length}/{MAX_BLOCKS})</span>
            </h2>
            {editable && (
              <Button size="sm" variant="primary" icon="plus" onClick={() => setAddOpen(true)} disabled={blocks.length >= MAX_BLOCKS}>
                Add
              </Button>
            )}
          </header>
          <div className="p-3">
            {!blocks.length ? (
              <EmptyState icon="blocks" title="No blocks yet" description={editable ? "Add your first block to start building." : undefined} />
            ) : (
              <SortableList
                label="Page blocks"
                items={blocks}
                disabled={!editable}
                getKey={(b) => b.id}
                getLabel={(b) => `${labelOf(b)}${b.name ? ` “${b.name}”` : ""}`}
                onReorder={setBlocks}
                renderItem={(b, i, handle) => (
                  <div
                    className={cx(
                      "flex items-center gap-1.5 rounded-md border px-1.5 py-1.5",
                      selected === b.id ? "border-[var(--a-accent)] bg-[color-mix(in_srgb,var(--a-accent)_8%,transparent)]" : "border-line bg-night-2",
                      !b.enabled && "opacity-60",
                      errors[b.id] && "border-[var(--a-danger)]",
                    )}
                  >
                    {handle}
                    <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setSelected(b.id)} aria-current={selected === b.id ? "true" : undefined}>
                      <span className="grid size-7 shrink-0 place-items-center rounded border border-line-strong font-display text-[14px] text-gold-2" aria-hidden="true">
                        {BLOCK_ICON[b.type]}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-medium text-fg">
                          {i + 1}. {b.name || labelOf(b)}
                        </span>
                        <span className="block truncate text-[11.5px] text-muted">{blockSummary(b) || labelOf(b)}</span>
                      </span>
                    </button>
                    {errors[b.id] && <Icon name="alert" size={14} className="shrink-0 text-[var(--a-danger)]" aria-label="Has errors" />}
                    {!b.enabled && <Badge>Hidden</Badge>}
                  </div>
                )}
              />
            )}
          </div>
          {editable && (
            <footer className="border-t border-line px-4 py-3">
              <Toggle checked={autosave} onChange={setAutosave} label="Autosave draft" description="Saves the draft 2 seconds after you stop editing. Nothing goes live until you publish." />
            </footer>
          )}
        </section>

        {/* properties */}
        <section className="a-card min-w-0" aria-label="Block properties">
          {!sel ? (
            <EmptyState icon="edit" title="Select a block" description="Choose a block on the left to edit its content and style." />
          ) : (
            <>
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <div className="min-w-0">
                  <h2 className="truncate text-[14px] font-semibold text-fg">{labelOf(sel)}</h2>
                  <p className="text-[12px] text-muted">{catalog?.find((c) => c.type === sel.type)?.description}</p>
                </div>
                {editable && (
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" icon={sel.enabled ? "eyeOff" : "eye"} onClick={() => update(sel.id, { enabled: !sel.enabled })} aria-pressed={!sel.enabled}>
                      {sel.enabled ? "Hide" : "Show"}
                    </Button>
                    <Button size="sm" variant="ghost" icon="duplicate" onClick={() => duplicate(sel)} disabled={blocks.length >= MAX_BLOCKS}>
                      Duplicate
                    </Button>
                    <Button size="sm" variant="ghost" icon="trash" onClick={() => remove(sel)}>
                      Remove
                    </Button>
                  </div>
                )}
              </header>
              <div className="space-y-4 p-4">
                {!sel.enabled && <Notice tone="warn">This block is hidden. It stays in the draft but is not rendered on the site.</Notice>}
                {errors[sel.id] && (
                  <Notice tone="danger">
                    <span role="alert">
                      {Object.entries(errors[sel.id])
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(" · ")}
                    </span>
                  </Notice>
                )}
                <TextInput
                  label="Block name (admin only)"
                  value={sel.name ?? ""}
                  maxLength={80}
                  disabled={!editable}
                  onChange={(e) => update(sel.id, { name: e.target.value || null })}
                  hint="Helps you find the block in this list. Not shown on the site."
                />
                <Tabs
                  label="Block panel"
                  value={panel}
                  onChange={setPanel}
                  tabs={[
                    { value: "content", label: "Content" },
                    { value: "style", label: "Style" },
                  ]}
                />
                <div key={`${sel.id}-${panel}`}>
                  {panel === "content" ? (
                    <BlockPropsEditor block={sel} onChange={(props) => update(sel.id, { props })} errors={errors[sel.id] ?? {}} disabled={!editable} />
                  ) : (
                    <BlockStyleEditor block={sel} onChange={(style) => update(sel.id, { style })} errors={errors[sel.id] ?? {}} disabled={!editable} />
                  )}
                </div>
              </div>
            </>
          )}
        </section>

        {/* live preview */}
        {showPreview && (
          <section className="a-card min-w-0 xl:sticky xl:top-20" aria-label="Live preview">
            <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="text-[14px] font-semibold text-fg">Live preview (draft)</h2>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" iconOnly icon="refresh" aria-label="Reload preview" onClick={() => setPreviewVersion((v) => v + 1)} disabled={!previewSrc} />
                {previewSrc && (
                  <a className="a-btn a-btn-ghost a-btn-sm" href={previewSrc} target="_blank" rel="noopener noreferrer">
                    <Icon name="external" size={14} /> Open
                  </a>
                )}
              </div>
            </header>
            <div className="h-[70vh] p-2">
              {previewError ? (
                <ErrorState error={new Error(`Preview could not be enabled: ${previewError}`)} />
              ) : (
                <PreviewFrame src={previewSrc} version={previewVersion} title="Draft preview of this page" className="h-full w-full rounded-md border border-line bg-white" />
              )}
            </div>
            <p className="border-t border-line px-4 py-2 text-[11.5px] text-muted">
              Shows the last saved draft; it reloads after each save. {dirty && "You have unsaved edits."}{" "}
              <a href={exitPreviewHref(data.page.path)} className="text-accent-2 hover:underline" target="_blank" rel="noopener noreferrer">
                Exit preview mode
              </a>
            </p>
          </section>
        )}
      </div>
      <div className="mt-3 flex justify-end">
        <Button size="sm" variant="ghost" icon={showPreview ? "eyeOff" : "eye"} onClick={() => setShowPreview((s) => !s)}>
          {showPreview ? "Hide preview" : "Show preview"}
        </Button>
      </div>

      <AddBlockModal open={addOpen} onClose={() => setAddOpen(false)} catalog={catalog} error={catalogError} onRetry={onReloadCatalog} onPick={(c) => insert(blockFromCatalog(c))} />
      <PageSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} page={data.page} draftPath={(draft?.data as { path?: string } | undefined)?.path} onChanged={onReload} />
    </div>
  );
}

/* ── add block ───────────────────────────── */

function AddBlockModal({ open, onClose, catalog, error, onRetry, onPick }: { open: boolean; onClose: () => void; catalog?: CatalogRow[]; error: Error | null; onRetry: () => void; onPick: (c: CatalogRow) => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Add a block" description="It is inserted after the selected block." size="lg">
      {error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : !catalog ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {catalog.map((c) => (
            <li key={c.type}>
              <button
                type="button"
                onClick={() => {
                  onPick(c);
                  onClose();
                }}
                className="flex h-full w-full items-start gap-3 rounded-md border border-line bg-night-2 p-3.5 text-left hover:border-[var(--a-accent)] focus-visible:border-[var(--a-accent)]"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded border border-line-strong font-display text-[17px] text-gold-2" aria-hidden="true">
                  {BLOCK_ICON[c.type] ?? "·"}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-medium text-fg">{c.label}</span>
                  <span className="mt-0.5 block text-[12.5px] text-muted">{c.description}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/* ── page settings: path/slug (into the draft), duplicate, unpublish ───────────────────────────── */

const PATH_RE = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$/;

function PageSettingsModal({ open, onClose, page, draftPath, onChanged }: { open: boolean; onClose: () => void; page: BuilderPayload["page"]; draftPath?: string; onChanged: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Page settings" size="md">
      {open && <PageSettingsBody page={page} draftPath={draftPath} onClose={onClose} onChanged={onChanged} />}
    </Modal>
  );
}

function PageSettingsBody({ page, draftPath, onClose, onChanged }: { page: BuilderPayload["page"]; draftPath?: string; onClose: () => void; onChanged: () => void }) {
  const can = useCan();
  const perms = useEntityCan("page");
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [path, setPath] = useState(draftPath ?? page.path);
  const [pathErr, setPathErr] = useState<string | null>(null);
  const [dupPath, setDupPath] = useState(`${page.path === "/" ? "/home" : page.path.replace(/\/$/, "")}-copy/`);
  const [dupTitle, setDupTitle] = useState(`${page.title} (copy)`);
  const [dupErr, setDupErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function savePath() {
    if (!PATH_RE.test(path)) return setPathErr("Use a path that starts and ends with “/”, e.g. /about-us/.");
    setPathErr(null);
    setBusy("path");
    try {
      const segs = path.split("/").filter(Boolean);
      await api.put("admin/revisions/draft", { entityType: "page", entityId: page.id, data: { path, slug: segs[segs.length - 1] ?? page.slug }, note: "Path change" });
      toast.success("New path saved to the draft. It goes live when you publish.");
      onChanged();
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setPathErr("Another page already uses this path.");
      else setPathErr(e instanceof ApiError ? (Object.values(e.fieldErrors)[0] ?? e.message) : errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function duplicatePage() {
    if (!PATH_RE.test(dupPath)) return setDupErr("Use a path that starts and ends with “/”.");
    setDupErr(null);
    setBusy("dup");
    try {
      const res = await api.post<{ id: string }>(`admin/pages/${page.id}/duplicate`, { path: dupPath, title: dupTitle || undefined });
      toast.success("Page duplicated as a draft.");
      if (res?.id) router.push(`/admin/pages/${res.id}/builder/`);
      else onClose();
    } catch (e) {
      setDupErr(e instanceof ApiError && e.status === 409 ? "That path is taken." : errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function unpublish(status: "draft" | "archived") {
    const ok = await confirm({ title: status === "archived" ? "Archive this page?" : "Unpublish this page?", message: "Visitors will no longer see it. The content and history are kept.", confirmLabel: status === "archived" ? "Archive" : "Unpublish" });
    if (!ok) return;
    setBusy(status);
    try {
      await api.post("admin/revisions/unpublish", { entityType: "page", entityId: page.id, status });
      toast.success(status === "archived" ? "Page archived." : "Page unpublished.");
      onChanged();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h3 className="text-[13px] font-semibold text-fg">Public path</h3>
        <TextInput label="Path" className="font-mono" value={path} onChange={(e) => setPath(e.target.value.toLowerCase())} error={pathErr ?? undefined} disabled={!perms.edit} hint="Saved into the draft; the URL changes when the draft is published. The last segment becomes the slug." />
        {perms.edit && (
          <Button size="sm" variant="primary" loading={busy === "path"} disabled={path === (draftPath ?? page.path)} onClick={savePath}>
            Save path to draft
          </Button>
        )}
      </section>
      {can("pages.create") && (
        <section className="space-y-3 border-t border-line pt-5">
          <h3 className="text-[13px] font-semibold text-fg">Duplicate page</h3>
          <TextInput label="New title" value={dupTitle} maxLength={300} onChange={(e) => setDupTitle(e.target.value)} />
          <TextInput label="New path" className="font-mono" value={dupPath} onChange={(e) => setDupPath(e.target.value.toLowerCase())} error={dupErr ?? undefined} />
          <Button size="sm" icon="duplicate" loading={busy === "dup"} onClick={duplicatePage}>
            Duplicate as draft
          </Button>
        </section>
      )}
      {perms.publish && page.status === "published" && (
        <section className="space-y-3 border-t border-line pt-5">
          <h3 className="text-[13px] font-semibold text-fg">Take offline</h3>
          <div className="flex gap-2">
            <Button size="sm" variant="danger" loading={busy === "draft"} onClick={() => unpublish("draft")}>
              Unpublish
            </Button>
            <Button size="sm" variant="ghost" loading={busy === "archived"} onClick={() => unpublish("archived")}>
              Archive
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
