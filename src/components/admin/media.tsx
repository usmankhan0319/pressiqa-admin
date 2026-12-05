"use client";

import { useCallback, useRef, useState } from "react";
import { api, errorMessage, mediaUrl } from "./api";
import { useCan } from "./context";
import { formatBytes, useApiList, useDebounced } from "./hooks";
import { Icon } from "./icons";
import { Modal, useToast } from "./overlay";
import type { MediaAsset } from "./types";
import { Button, cx, EmptyState, ErrorState, Field, Pagination, SearchInput, Skeleton, Tabs } from "./ui";

/* ── upload rules (mirror the server) ───────────────────────────── */

const MB = 1024 * 1024;
export const IMAGE_EXT = ["jpg", "jpeg", "png", "webp", "avif", "gif"];
export const DOC_EXT = ["pdf", "docx", "xlsx", "pptx", "txt", "csv"];
export const IMAGE_MAX = 10 * MB;
export const DOC_MAX = 20 * MB;
export const ACCEPT = [...IMAGE_EXT, ...DOC_EXT].map((e) => `.${e}`).join(",");

export function precheckFile(f: File, imagesOnly = false): string | null {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "svg" || f.type === "image/svg+xml") return `${f.name}: SVG files are not allowed (they can carry scripts).`;
  const isImg = IMAGE_EXT.includes(ext);
  const isDoc = DOC_EXT.includes(ext);
  if (imagesOnly && !isImg) return `${f.name}: choose an image (JPG, PNG, WebP, AVIF or GIF).`;
  if (!isImg && !isDoc) return `${f.name}: this file type is not allowed.`;
  if (isImg && f.size > IMAGE_MAX) return `${f.name}: images can be at most 10 MB (this is ${formatBytes(f.size)}).`;
  if (isDoc && f.size > DOC_MAX) return `${f.name}: documents can be at most 20 MB (this is ${formatBytes(f.size)}).`;
  return null;
}

export const isImage = (m: { mimeType: string }) => m.mimeType.startsWith("image/");

/* ── upload queue (drag & drop + picker, with progress) ───────────────────────────── */

type UploadItem = { id: number; name: string; progress: number; error?: string; done?: boolean };

export function useUploader(opts: { folder?: string; imagesOnly?: boolean; onUploaded?: (m: MediaAsset) => void }) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const seq = useRef(0);
  const toast = useToast();
  const { folder, imagesOnly, onUploaded } = opts;

  const upload = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      for (const f of list) {
        const id = ++seq.current;
        const err = precheckFile(f, imagesOnly);
        if (err) {
          setItems((x) => [...x, { id, name: f.name, progress: 0, error: err }]);
          continue;
        }
        setItems((x) => [...x, { id, name: f.name, progress: 0 }]);
        const form = new FormData();
        form.append("file", f);
        if (folder) form.append("folder", folder);
        try {
          const asset = await api.upload<MediaAsset>("admin/media", form, (p) => setItems((x) => x.map((i) => (i.id === id ? { ...i, progress: p } : i))));
          setItems((x) => x.map((i) => (i.id === id ? { ...i, progress: 100, done: true } : i)));
          onUploaded?.(asset);
          setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 2500);
        } catch (e) {
          setItems((x) => x.map((i) => (i.id === id ? { ...i, error: errorMessage(e) } : i)));
          toast.error(`${f.name}: ${errorMessage(e)}`);
        }
      }
    },
    [folder, imagesOnly, onUploaded, toast],
  );
  const dismiss = (id: number) => setItems((x) => x.filter((i) => i.id !== id));
  return { items, upload, dismiss };
}

export function DropZone({ onFiles, imagesOnly, disabled, compact }: { onFiles: (f: FileList) => void; imagesOnly?: boolean; disabled?: boolean; compact?: boolean }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled && e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
      }}
      className={cx(
        "flex flex-col items-center justify-center rounded-md border border-dashed text-center transition-colors",
        compact ? "px-4 py-5" : "px-6 py-9",
        over ? "border-[var(--a-accent)] bg-[color-mix(in_srgb,var(--a-accent)_8%,transparent)]" : "border-line-strong bg-night-2/50",
        disabled && "opacity-50",
      )}
    >
      <Icon name="upload" size={20} className="mb-2 text-muted" />
      <p className="text-[13px] text-fg-2">
        Drag files here or{" "}
        <button type="button" disabled={disabled} className="font-medium text-accent-2 underline-offset-2 hover:underline" onClick={() => input.current?.click()}>
          browse
        </button>
      </p>
      <p className="mt-1 text-[11.5px] text-muted">
        {imagesOnly ? "JPG, PNG, WebP, AVIF, GIF up to 10 MB" : "Images (JPG, PNG, WebP, AVIF, GIF ≤ 10 MB) · Docs (PDF, DOCX, XLSX, PPTX, TXT, CSV ≤ 20 MB) · no SVG"}
      </p>
      <input
        ref={input}
        type="file"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose files to upload"
        accept={imagesOnly ? IMAGE_EXT.map((e) => `.${e}`).join(",") : ACCEPT}
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function UploadQueue({ items, onDismiss }: { items: UploadItem[]; onDismiss: (id: number) => void }) {
  if (!items.length) return null;
  return (
    <ul className="mt-3 space-y-1.5" aria-live="polite">
      {items.map((i) => (
        <li key={i.id} className="rounded-md border border-line bg-night-2 px-3 py-2 text-[12.5px]">
          <div className="flex items-center gap-2">
            <Icon name={i.error ? "alert" : i.done ? "check" : "upload"} size={14} className={i.error ? "text-[var(--a-danger)]" : i.done ? "text-[var(--a-success)]" : "text-muted"} />
            <span className="min-w-0 flex-1 truncate text-fg-2">{i.name}</span>
            {!i.error && !i.done && <span className="tabular-nums text-muted">{i.progress}%</span>}
            {(i.error || i.done) && (
              <button type="button" onClick={() => onDismiss(i.id)} className="text-muted hover:text-fg" aria-label={`Dismiss ${i.name}`}>
                <Icon name="close" size={13} />
              </button>
            )}
          </div>
          {i.error ? (
            <p className="mt-1 text-[12px] text-[#f3a29c]">{i.error}</p>
          ) : (
            !i.done && (
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/5" role="progressbar" aria-valuenow={i.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${i.name}`}>
                <div className="h-full bg-[var(--a-accent)] transition-[width]" style={{ width: `${i.progress}%` }} />
              </div>
            )
          )}
        </li>
      ))}
    </ul>
  );
}

/* ── media picker modal ───────────────────────────── */

export function MediaPicker({
  open,
  onClose,
  onSelect,
  imagesOnly = true,
  title = "Choose an image",
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string, asset?: MediaAsset) => void;
  imagesOnly?: boolean;
  title?: string;
}) {
  const can = useCan();
  const [tab, setTab] = useState<"library" | "upload" | "url">("library");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [url, setUrl] = useState("");
  const [urlErr, setUrlErr] = useState<string | null>(null);
  const dq = useDebounced(q);
  const list = useApiList<MediaAsset>(open && tab === "library" ? "admin/media" : null, { q: dq, page, pageSize: 24, type: imagesOnly ? "image" : undefined });
  const uploader = useUploader({
    imagesOnly,
    onUploaded: (m) => {
      onSelect(mediaUrl(m), m);
      onClose();
    },
  });

  function applyUrl() {
    const v = url.trim();
    if (!v) return setUrlErr("Paste a URL.");
    if (!/^https?:\/\//i.test(v) && !v.startsWith("/")) return setUrlErr("Use an absolute https:// URL or a site path starting with /.");
    if (/\.svg(\?|#|$)/i.test(v)) return setUrlErr("SVG images are not allowed.");
    onSelect(v);
    setUrl("");
    setUrlErr(null);
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={title} size="xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          label="Image source"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "library", label: "Library" },
            ...(can("media.write") ? [{ value: "upload" as const, label: "Upload" }] : []),
            { value: "url", label: "Paste URL" },
          ]}
        />
        {tab === "library" && (
          <SearchInput
            className="w-full sm:w-64"
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder="Search media…"
            label="Search media"
          />
        )}
      </div>

      {tab === "library" &&
        (list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : list.loading && !list.rows.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square" />
            ))}
          </div>
        ) : !list.rows.length ? (
          <EmptyState icon="image" title={dq ? "No matches" : "No media yet"} description={dq ? "Try a different search." : "Upload files or paste a URL."} />
        ) : (
          <>
            <ul className={cx("grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6", list.loading && "opacity-60")}>
              {list.rows.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(mediaUrl(m), m);
                      onClose();
                    }}
                    className="group block w-full overflow-hidden rounded-md border border-line bg-night-2 text-left hover:border-[var(--a-accent)] focus-visible:border-[var(--a-accent)]"
                  >
                    <span className="block aspect-square overflow-hidden bg-[repeating-conic-gradient(rgb(255_255_255/0.03)_0_25%,transparent_0_50%)] bg-[length:16px_16px]">
                      {isImage(m) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.thumbnailUrl || mediaUrl(m)} alt={m.altText ?? ""} loading="lazy" className="size-full object-contain transition-transform group-hover:scale-[1.02]" />
                      ) : (
                        <span className="grid size-full place-items-center text-muted">
                          <Icon name="file" size={28} />
                        </span>
                      )}
                    </span>
                    <span className="block truncate px-2 py-1.5 text-[11.5px] text-fg-2">{m.filename}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="-mx-5 mt-4">
              <Pagination meta={list.meta} onPage={setPage} />
            </div>
          </>
        ))}

      {tab === "upload" && (
        <>
          <DropZone onFiles={uploader.upload} imagesOnly={imagesOnly} />
          <UploadQueue items={uploader.items} onDismiss={uploader.dismiss} />
        </>
      )}

      {tab === "url" && (
        <div className="max-w-xl space-y-3">
          <Field label="Image URL" htmlFor="media-url" error={urlErr ?? undefined} hint="An absolute https:// URL, or a path on this site such as /media/2026/12/logo.webp">
            <input
              id="media-url"
              className="a-input"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyUrl();
                }
              }}
              placeholder="https://"
              aria-invalid={urlErr ? true : undefined}
            />
          </Field>
          <Button variant="primary" onClick={applyUrl}>
            Use this URL
          </Button>
        </div>
      )}
    </Modal>
  );
}

/** Text field + preview + "Choose" button that opens the Media Picker. */
export function ImageField({
  label,
  value,
  onChange,
  hint,
  error,
  disabled,
  aspect = "aspect-[16/9]",
}: {
  label: string;
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  hint?: string;
  error?: string;
  disabled?: boolean;
  aspect?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = `img-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <div className="flex gap-3">
        <div className={cx("relative w-28 shrink-0 overflow-hidden rounded-md border border-line bg-night-2", aspect)}>
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className="absolute inset-0 size-full object-cover" />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-muted">
              <Icon name="image" size={18} />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <input id={id} className="a-input" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} placeholder="https:// or /media/…" disabled={disabled} aria-invalid={error ? true : undefined} />
          <div className="flex gap-2">
            <Button size="sm" icon="image" onClick={() => setOpen(true)} disabled={disabled}>
              Choose
            </Button>
            {value && (
              <Button size="sm" variant="ghost" onClick={() => onChange(null)} disabled={disabled}>
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>
      <MediaPicker open={open} onClose={() => setOpen(false)} onSelect={(u) => onChange(u)} />
    </Field>
  );
}

