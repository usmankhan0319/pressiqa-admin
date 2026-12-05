"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { api, ApiError, errorMessage, mediaUrl } from "./api";
import type { MediaUsage, MediaUsageResult } from "./cms-types";
import { useCan } from "./context";
import { formatBytes, formatDate, useApi, useApiList, useDebounced } from "./hooks";
import { Icon } from "./icons";
import { DropZone, IMAGE_EXT, DOC_EXT, isImage, precheckFile, UploadQueue, useUploader } from "./media";
import { Drawer, useConfirm, useToast } from "./overlay";
import { siteHref } from "./site-url";
import type { MediaAsset } from "./types";
import { Badge, Button, cx, EmptyState, ErrorState, KeyValue, Notice, PageHeader, Pagination, SearchInput, Skeleton, Spinner, TextInput } from "./ui";

const FOLDER_RE = /^[a-z0-9]+(?:[-_][a-z0-9]+)*(?:\/[a-z0-9]+(?:[-_][a-z0-9]+)*)*$/;

export function MediaLibrary() {
  const can = useCan();
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState("");
  const [type, setType] = useState<"" | "image" | "document">("");
  const [tag, setTag] = useState("");
  const [page, setPage] = useState(1);
  const [uploadFolder, setUploadFolder] = useState("general");
  const [showUpload, setShowUpload] = useState(false);
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  const dq = useDebounced(q.trim(), 300);
  const dFolder = useDebounced(folder.trim().toLowerCase(), 400);
  const folderValid = !dFolder || FOLDER_RE.test(dFolder);

  const dTag = useDebounced(tag.trim().toLowerCase(), 400);
  // The tag filter needs the advanced search endpoint; plain browsing keeps the original list endpoint.
  const list = useApiList<MediaAsset>(dTag ? "admin/media/search" : "admin/media", {
    q: dq,
    tag: dTag || undefined,
    folder: folderValid ? dFolder : undefined,
    type: type || undefined,
    page,
    pageSize: 36,
  });
  const uploader = useUploader({
    folder: FOLDER_RE.test(uploadFolder) ? uploadFolder : undefined,
    onUploaded: () => {
      setPage(1);
      list.reload();
    },
  });
  const knownFolders = [...new Set(list.rows.map((m) => m.folder))].sort();
  const filtered = !!dq || !!dFolder || !!type || !!dTag;

  return (
    <div>
      <PageHeader
        title="Media Library"
        description="Images and documents used across the site. SVG uploads are not allowed."
        actions={
          can("media.write") ? (
            <Button variant="primary" icon={showUpload ? "close" : "upload"} onClick={() => setShowUpload((s) => !s)}>
              {showUpload ? "Close upload" : "Upload"}
            </Button>
          ) : undefined
        }
      />

      {showUpload && can("media.write") && (
        <div className="a-card mb-5 p-4">
          <div className="mb-3 max-w-xs">
            <TextInput
              label="Upload to folder"
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value.toLowerCase())}
              error={uploadFolder && !FOLDER_RE.test(uploadFolder) ? "Lowercase letters, numbers, - and _ (subfolders with /)." : undefined}
              hint="e.g. general, logos, blog/2026"
              list="media-folders"
            />
          </div>
          <DropZone onFiles={uploader.upload} disabled={!!uploadFolder && !FOLDER_RE.test(uploadFolder)} />
          <UploadQueue items={uploader.items} onDismiss={uploader.dismiss} />
        </div>
      )}

      <div className="a-card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3">
          <SearchInput
            className="w-full sm:w-64"
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Search file names and alt text…"
            label="Search media"
          />
          <div>
            <label className="sr-only" htmlFor="media-folder-filter">
              Folder
            </label>
            <input
              id="media-folder-filter"
              className="a-input w-44"
              placeholder="Any folder"
              list="media-folders"
              value={folder}
              onChange={(e) => {
                setFolder(e.target.value);
                setPage(1);
              }}
              aria-invalid={!folderValid || undefined}
            />
          </div>
          <div>
            <label className="sr-only" htmlFor="media-type-filter">
              File type
            </label>
            <select
              id="media-type-filter"
              className="a-select w-auto min-w-[140px]"
              value={type}
              onChange={(e) => {
                setType(e.target.value as typeof type);
                setPage(1);
              }}
            >
              <option value="">All types</option>
              <option value="image">Images</option>
              <option value="document">Documents</option>
            </select>
          </div>
          <div>
            <label className="sr-only" htmlFor="media-tag-filter">
              Tag
            </label>
            <input
              id="media-tag-filter"
              className="a-input w-36"
              placeholder="Any tag"
              value={tag}
              onChange={(e) => {
                setTag(e.target.value);
                setPage(1);
              }}
            />
          </div>
          {filtered && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQ("");
                setFolder("");
                setType("");
                setTag("");
                setPage(1);
              }}
            >
              Clear
            </Button>
          )}
          {!folderValid && <span className="a-error mt-0">Folder names use lowercase letters, numbers, - and _.</span>}
          <datalist id="media-folders">
            {knownFolders.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </div>

        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : list.loading && !list.rows.length ? (
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square" />
            ))}
          </div>
        ) : !list.rows.length ? (
          <EmptyState
            icon="media"
            title={filtered ? "No files match these filters" : "No media yet"}
            description={filtered ? "Try a different search, folder or type." : can("media.write") ? "Upload images and documents to use them across the site." : undefined}
            action={!filtered && can("media.write") && !showUpload ? <Button variant="primary" icon="upload" onClick={() => setShowUpload(true)}>Upload files</Button> : undefined}
          />
        ) : (
          <ul className={cx("grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6", list.loading && "opacity-60")}>
            {list.rows.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => setSelected(m)}
                  className="group block w-full overflow-hidden rounded-md border border-line bg-night-2 text-left transition-colors hover:border-line-strong focus-visible:border-[var(--a-accent)]"
                  aria-label={`Open details for ${m.filename}`}
                >
                  <span className="block aspect-square overflow-hidden bg-[repeating-conic-gradient(rgb(255_255_255/0.03)_0_25%,transparent_0_50%)] bg-[length:16px_16px]">
                    {isImage(m) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.thumbnailUrl || mediaUrl(m)} alt={m.altText ?? ""} loading="lazy" className="size-full object-contain transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none" />
                    ) : (
                      <span className="flex size-full flex-col items-center justify-center gap-2 text-muted">
                        <Icon name="file" size={30} />
                        <span className="text-[11px] font-semibold uppercase tracking-[0.1em]">{m.filename.split(".").pop()}</span>
                      </span>
                    )}
                  </span>
                  <span className="block border-t border-line px-2.5 py-2">
                    <span className="block truncate text-[12px] text-fg">{m.filename}</span>
                    <span className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-muted">
                      <span className="truncate">
                        {m.folder}
                        {m.version && m.version > 1 ? ` · v${m.version}` : ""}
                        {typeof m.usageCount === "number" && m.usageCount > 0 ? ` · used ${m.usageCount}×` : ""}
                      </span>
                      <span className="shrink-0 tabular-nums">{formatBytes(m.sizeBytes)}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Pagination meta={list.meta} onPage={setPage} />
      </div>

      <MediaDetail
        asset={selected}
        onClose={() => setSelected(null)}
        onSaved={(m) => {
          setSelected(m);
          list.setRows((rows) => rows.map((r) => (r.id === m.id ? m : r)));
        }}
        onDeleted={(id) => {
          setSelected(null);
          list.setRows((rows) => rows.filter((r) => r.id !== id));
          list.reload();
        }}
      />
    </div>
  );
}

function MediaDetail({ asset, onClose, onSaved, onDeleted }: { asset: MediaAsset | null; onClose: () => void; onSaved: (m: MediaAsset) => void; onDeleted: (id: string) => void }) {
  return (
    <Drawer open={!!asset} onClose={onClose} title={asset?.filename ?? "File"} width="max-w-lg">
      {asset && <MediaDetailBody key={`${asset.id}-${asset.updatedAt}`} asset={asset} onSaved={onSaved} onDeleted={onDeleted} />}
    </Drawer>
  );
}

function MediaDetailBody({ asset, onSaved, onDeleted }: { asset: MediaAsset; onSaved: (m: MediaAsset) => void; onDeleted: (id: string) => void }) {
  const can = useCan();
  const toast = useToast();
  const confirm = useConfirm();
  const [altText, setAltText] = useState(asset.altText ?? "");
  const [filename, setFilename] = useState(asset.filename);
  const [folder, setFolder] = useState(asset.folder);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const writable = can("media.write");
  const url = mediaUrl(asset);
  const dirty = altText !== (asset.altText ?? "") || filename !== asset.filename || folder !== asset.folder;

  async function save() {
    const e: Record<string, string> = {};
    if (!filename.trim()) e.filename = "A file name is required.";
    if (!FOLDER_RE.test(folder)) e.folder = "Lowercase letters, numbers, - and _ (subfolders with /).";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const res = await api.patch<MediaAsset>(`admin/media/${asset.id}`, { altText: altText.trim() || null, filename: filename.trim(), folder });
      onSaved(res && typeof res === "object" ? res : { ...asset, altText: altText.trim() || null, filename: filename.trim(), folder });
      toast.success("File details saved.");
    } catch (err) {
      const fe = (err as { fieldErrors?: Record<string, string> }).fieldErrors;
      if (fe) setErrors(fe);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    // Public URL as visitors see it (the website also serves /media/**).
    const abs = siteHref(url);
    try {
      await navigator.clipboard.writeText(abs);
      toast.success("URL copied.");
    } catch {
      toast.error("Could not copy. Select the URL and copy it manually.");
    }
  }

  const usage = useApi<MediaUsageResult>(`admin/media/${asset.id}/usage`);
  const blockedByPublished = !!usage.data?.usages.some((u) => u.status === "published");

  async function remove() {
    const ok = await confirm({
      title: `Delete “${asset.filename}”?`,
      message: usage.data?.count
        ? `This file is used in ${usage.data.count} place(s). The server refuses to delete files used by published content. This cannot be undone from the dashboard.`
        : "This cannot be undone from the dashboard.",
    });
    if (!ok) return;
    try {
      await api.del(`admin/media/${asset.id}`);
      toast.success("File deleted.");
      onDeleted(asset.id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const d = err.details as { usages?: MediaUsage[] } | MediaUsage[] | undefined;
        const usages = Array.isArray(d) ? d : d?.usages;
        if (usages) usage.setData(() => ({ count: usages.length, usages }));
        toast.error("This file is still used by published content. Replace or remove those references first.");
      } else toast.error(errorMessage(err));
    }
  }


  return (
    <div className="space-y-5 px-5 py-5">
      <div className="overflow-hidden rounded-md border border-line bg-[repeating-conic-gradient(rgb(255_255_255/0.03)_0_25%,transparent_0_50%)] bg-[length:16px_16px]">
        {isImage(asset) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={asset.altText ?? ""} className="mx-auto max-h-[320px] w-auto object-contain" />
        ) : (
          <div className="flex flex-col items-center gap-2 py-12 text-muted">
            <Icon name="file" size={36} />
            <a href={url} target="_blank" rel="noopener noreferrer" className="text-[13px] text-accent-2 hover:underline">
              Open file
            </a>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <input className="a-input min-w-0 flex-1 font-mono text-[12px]" value={url} readOnly aria-label="File URL" onFocus={(e) => e.currentTarget.select()} />
        <Button icon="copy" onClick={copy}>
          Copy URL
        </Button>
      </div>

      <fieldset disabled={!writable} className="space-y-4">
        {isImage(asset) && (
          <TextInput
            label="Alt text"
            value={altText}
            maxLength={300}
            onChange={(e) => setAltText(e.target.value)}
            hint="Describe the image for screen readers and search engines. Leave empty only for decorative images."
            error={errors.altText}
          />
        )}
        <TextInput label="File name" value={filename} maxLength={255} onChange={(e) => setFilename(e.target.value)} error={errors.filename} required />
        <TextInput label="Folder" value={folder} maxLength={120} onChange={(e) => setFolder(e.target.value.toLowerCase())} error={errors.folder} hint="e.g. general, logos, blog/2026" list="media-folders" />
        {writable && (
          <div className="flex justify-end">
            <Button variant="primary" onClick={save} loading={saving} disabled={!dirty}>
              Save details
            </Button>
          </div>
        )}
      </fieldset>

      <dl className="divide-y divide-line border-t border-line pt-2">
        <KeyValue label="Type">
          <Badge>{asset.mimeType}</Badge>
        </KeyValue>
        <KeyValue label="Size">{formatBytes(asset.sizeBytes)}</KeyValue>
        {asset.width && asset.height ? (
          <KeyValue label="Dimensions">
            {asset.width} × {asset.height}px
          </KeyValue>
        ) : null}
        <KeyValue label="Original name">{asset.originalName}</KeyValue>
        <KeyValue label="Uploaded">{formatDate(asset.createdAt, true)}</KeyValue>
        {asset.version ? <KeyValue label="Version">{`v${asset.version}${asset.version > 1 ? ` · replaced ${formatDate(asset.updatedAt, true)}` : ""}`}</KeyValue> : null}
        {asset.checksum ? (
          <KeyValue label="Checksum">
            <span className="font-mono text-[11.5px] text-fg-2">{asset.checksum.slice(0, 16)}…</span>
          </KeyValue>
        ) : null}
      </dl>

      {can("media.edit") && <ReplaceFile asset={asset} onSaved={onSaved} />}
      <TagsEditor asset={asset} onSaved={onSaved} />
      <UsageList usage={usage} />

      {can("media.delete") && (
        <div className="border-t border-line pt-4">
          {blockedByPublished && (
            <Notice tone="warn" className="mb-3">
              Used by published content, so it cannot be deleted. Replace the file instead, or remove it from the items listed above.
            </Notice>
          )}
          <Button variant="danger" icon="trash" onClick={remove} disabled={blockedByPublished}>
            Delete file
          </Button>
        </div>
      )}
    </div>
  );
}

/* ── advanced media: replace, tags, usage (CMS_API_CONTRACT.md §7) ───────────────────────────── */

const USAGE_LINK: Record<string, (id: string) => string> = {
  page: (id) => `/admin/pages/${id}/`,
  service: (id) => `/admin/services/${id}/`,
  publication: (id) => `/admin/publications/${id}/`,
  case_study: (id) => `/admin/case-studies/${id}/`,
  blog_post: (id) => `/admin/blog/${id}/`,
  testimonial: (id) => `/admin/testimonials/${id}/`,
  faq: (id) => `/admin/faqs/${id}/`,
  theme: () => "/admin/theme/",
  setting: () => "/admin/settings/",
  site_chrome: () => "/admin/appearance/header-footer/",
  form: (id) => `/admin/forms/${id}/`,
};

function ReplaceFile({ asset, onSaved }: { asset: MediaAsset; onSaved: (m: MediaAsset) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const image = isImage(asset);

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const problem = precheckFile(f, image);
    if (problem) return toast.error(problem);
    if (image !== f.type.startsWith("image/")) return toast.error(image ? "Replace an image with another image." : "Replace a document with another document.");
    const form = new FormData();
    form.append("file", f);
    setPct(0);
    try {
      const m = await api.upload<MediaAsset>(`admin/media/${asset.id}/file`, form, setPct, undefined, "PUT");
      onSaved(m && typeof m === "object" ? m : asset);
      toast.success("File replaced. Existing links keep working and now show the new version.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPct(null);
    }
  }

  return (
    <section className="border-t border-line pt-4">
      <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Replace file</h3>
      <p className="mb-3 text-[12.5px] text-muted">Upload a new version. The id and URL stay the same, so every page using this file updates.</p>
      <input ref={input} type="file" className="sr-only" accept={(image ? IMAGE_EXT : DOC_EXT).map((x) => `.${x}`).join(",")} onChange={onPick} aria-label="Choose a replacement file" />
      <Button icon="upload" onClick={() => input.current?.click()} loading={pct !== null}>
        {pct !== null ? `Uploading ${pct}%` : "Upload new version"}
      </Button>
    </section>
  );
}

function TagsEditor({ asset, onSaved }: { asset: MediaAsset; onSaved: (m: MediaAsset) => void }) {
  const can = useCan();
  const toast = useToast();
  const [tags, setTags] = useState<string[]>(asset.tags ?? []);
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(tags) !== JSON.stringify(asset.tags ?? []);
  const writable = can("media.edit");

  function add() {
    const t = input.trim().toLowerCase().replace(/\s+/g, "-");
    setInput("");
    if (!t || tags.includes(t) || tags.length >= 20) return;
    setTags([...tags, t.slice(0, 40)]);
  }

  async function save() {
    setSaving(true);
    try {
      const m = await api.put<MediaAsset>(`admin/media/${asset.id}/tags`, { tags });
      onSaved(m && typeof m === "object" && "id" in m ? m : { ...asset, tags });
      toast.success("Tags saved.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="border-t border-line pt-4">
      <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Tags</h3>
      <div className="flex flex-wrap gap-1.5">
        {tags.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded border border-line-strong px-2 py-0.5 text-[12px] text-fg-2">
            {t}
            {writable && (
              <button type="button" className="text-muted hover:text-fg" aria-label={`Remove tag ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))}>
                <Icon name="close" size={11} />
              </button>
            )}
          </span>
        ))}
        {!tags.length && <span className="text-[12.5px] text-muted">No tags.</span>}
      </div>
      {writable && (
        <div className="mt-2 flex gap-2">
          <input
            className="a-input min-w-0 flex-1"
            value={input}
            maxLength={40}
            placeholder="Add a tag and press Enter"
            aria-label="New tag"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                add();
              }
            }}
          />
          <Button variant="primary" onClick={save} loading={saving} disabled={!dirty}>
            Save tags
          </Button>
        </div>
      )}
    </section>
  );
}

function UsageList({ usage }: { usage: ReturnType<typeof useApi<MediaUsageResult>> }) {
  return (
    <section className="border-t border-line pt-4">
      <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">Where it is used</h3>
      {usage.error ? (
        <ErrorState error={usage.error} onRetry={usage.reload} />
      ) : !usage.data ? (
        <Spinner />
      ) : !usage.data.usages.length ? (
        <p className="text-[12.5px] text-muted">Not referenced by any content, settings or theme.</p>
      ) : (
        <ul className="divide-y divide-line rounded-md border border-line">
          {usage.data.usages.map((u, i) => {
            const href = USAGE_LINK[u.entityType]?.(u.entityId);
            return (
              <li key={`${u.entityType}-${u.entityId}-${u.field ?? ""}-${i}`} className="flex items-center gap-2 px-3 py-2 text-[13px]">
                <Badge>{u.entityType.replace("_", " ")}</Badge>
                {href ? (
                  <a href={href} className="min-w-0 flex-1 truncate text-accent-2 hover:underline">
                    {u.label}
                  </a>
                ) : (
                  <span className="min-w-0 flex-1 truncate text-fg">{u.label}</span>
                )}
                {u.field && <span className="font-mono text-[11px] text-muted">{u.field}</span>}
                {u.status && <Badge tone={u.status === "published" ? "success" : "neutral"}>{u.status}</Badge>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
