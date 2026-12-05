"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type Query } from "./api";
import type { PageMeta } from "./types";

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

type Loaded<T> = { key: string; data?: T; meta?: PageMeta; error: ApiError | Error | null };

/** Fetch a single resource; `path` null skips the request. Loading is derived from the request key. */
export function useApi<T>(path: string | null, query?: Query) {
  const [tick, setTick] = useState(0);
  const key = path ? JSON.stringify([path, query ?? {}, tick]) : null;
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const [override, setOverride] = useState<{ key: string; data: T | undefined } | null>(null);

  useEffect(() => {
    if (!key) return;
    const [p, q] = JSON.parse(key) as [string, Query];
    const ctrl = new AbortController();
    api
      .get<T>(p, { query: q, signal: ctrl.signal })
      .then((data) => setLoaded({ key, data, error: null }))
      .catch((error) => {
        if ((error as Error).name === "AbortError") return;
        setLoaded({ key, error });
      });
    return () => ctrl.abort();
  }, [key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const fresh = loaded && loaded.key === key ? loaded : null;
  const base = fresh?.data ?? (loaded?.data as T | undefined);
  const data = override && override.key === loaded?.key ? override.data : base;
  const setData = useCallback(
    (fn: (d: T | undefined) => T | undefined) =>
      setOverride((o) => {
        const cur = o && o.key === loaded?.key ? o.data : loaded?.data;
        return { key: loaded?.key ?? "", data: fn(cur) };
      }),
    [loaded],
  );
  return { data, error: fresh?.error ?? null, loading: !!key && !fresh, reload, setData };
}

/** Fetch a paginated list endpoint. */
export function useApiList<T>(path: string | null, query: Query) {
  const [tick, setTick] = useState(0);
  const key = path ? JSON.stringify([path, query, tick]) : null;
  const [loaded, setLoaded] = useState<Loaded<T[]> | null>(null);
  const [override, setOverride] = useState<{ key: string; rows: T[] } | null>(null);

  useEffect(() => {
    if (!key) return;
    const [p, q] = JSON.parse(key) as [string, Query];
    const ctrl = new AbortController();
    api
      .list<T>(p, { query: q, signal: ctrl.signal })
      .then(({ data, meta }) => setLoaded({ key, data, meta, error: null }))
      .catch((error) => {
        if ((error as Error).name === "AbortError") return;
        setLoaded({ key, error });
      });
    return () => ctrl.abort();
  }, [key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const fresh = loaded && loaded.key === key ? loaded : null;
  // Keep showing the previous rows while the next page loads (no flash of empty table).
  const baseRows = loaded?.data ?? [];
  const rows = override && override.key === loaded?.key ? override.rows : baseRows;
  const setRows = useCallback(
    (fn: (rows: T[]) => T[]) =>
      setOverride((o) => {
        const cur = o && o.key === loaded?.key ? o.rows : (loaded?.data ?? []);
        return { key: loaded?.key ?? "", rows: fn(cur) };
      }),
    [loaded],
  );
  return { rows, meta: loaded?.meta, error: fresh?.error ?? null, loading: !!key && !fresh, reload, setRows };
}

/**
 * Warn before leaving with unsaved edits: browser unload, and in-app link clicks
 * (Next's App Router has no route-change event, so internal anchor clicks are intercepted).
 */
export function useUnsavedChanges(dirty: boolean, message = "You have unsaved changes. Leave this page and discard them?") {
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      if (!window.confirm(message)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const onPop = () => {
      // Back/forward already happened; nothing reliable to cancel here, but the unload guard covers reloads.
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, [dirty, message]);
}

export function slugify(s: string) {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function formatDate(iso: string | null | undefined, withTime = false) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
}

export function timeAgo(iso: string | null | undefined) {
  if (!iso) return "";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return formatDate(iso);
}

/** ISO string ⇄ value for <input type="datetime-local"> in the browser's timezone. */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}
export function fromLocalInput(v: string) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
