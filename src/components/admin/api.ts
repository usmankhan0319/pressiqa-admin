/**
 * Typed same-origin client for the Shehriqa REST API (v1).
 * Unwraps the `{data, meta}` envelope, throws `ApiError` for `{error:{code,message,details}}`
 * and sends the browser to the login page when the session is gone (401).
 */
import type { PageMeta } from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** 422 details as `{field: message}` (empty object for other errors). */
  get fieldErrors(): Record<string, string> {
    if (this.status !== 422 || !this.details || typeof this.details !== "object") return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.details as Record<string, unknown>)) if (typeof v === "string") out[k] = v;
    return out;
  }

  get retryAfter(): number | null {
    const d = this.details as { retryAfter?: number } | undefined;
    return typeof d?.retryAfter === "number" ? d.retryAfter : null;
  }
}

export type Query = Record<string, string | number | boolean | null | undefined>;

/** Build `/api/v1/<path>/?query` with the trailing slash the app's `trailingSlash: true` expects. */
export function apiUrl(path: string, query?: Query): string {
  const clean = path.replace(/^\/+/, "").replace(/\/+$/, "");
  const base = clean.startsWith("api/") ? `/${clean}/` : `/api/v1/${clean}/`;
  const qs = new URLSearchParams();
  if (query) for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  const s = qs.toString();
  return s ? `${base}?${s}` : base;
}

function goToLogin() {
  if (typeof window === "undefined") return;
  const here = window.location.pathname + window.location.search;
  if (window.location.pathname.startsWith("/admin/login")) return;
  // A full navigation on purpose: it drops all client state of the expired session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/admin/login/?next=${encodeURIComponent(here)}`);
}

type Envelope<T> = { data: T; meta?: PageMeta };

async function parse<T>(res: Response, opts: { redirectOn401: boolean }): Promise<Envelope<T>> {
  if (res.status === 204) return { data: undefined as T };
  let body: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  if (!res.ok) {
    const err = (body as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    if (res.status === 401 && opts.redirectOn401) goToLogin();
    const fallback =
      res.status === 404
        ? "Not found. This endpoint or record does not exist."
        : res.status >= 500
          ? "Something went wrong on the server."
          : `Request failed (${res.status}).`;
    throw new ApiError(res.status, err?.code ?? `http_${res.status}`, err?.message ?? fallback, err?.details);
  }
  if (body && typeof body === "object" && "data" in body) return body as Envelope<T>;
  return { data: body as T };
}

export type RequestOptions = { query?: Query; signal?: AbortSignal; redirectOn401?: boolean };

async function request<T>(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<Envelope<T>> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path, opts.query), {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: body !== undefined ? { "content-type": "application/json", accept: "application/json" } : { accept: "application/json" },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "network_error", "Network error. Check your connection and try again.");
  }
  return parse<T>(res, { redirectOn401: opts.redirectOn401 ?? true });
}

export const api = {
  get: async <T>(path: string, opts?: RequestOptions) => (await request<T>("GET", path, undefined, opts)).data,
  list: async <T>(path: string, opts?: RequestOptions) => {
    const r = await request<T[]>("GET", path, undefined, opts);
    return { data: r.data ?? [], meta: r.meta };
  },
  post: async <T>(path: string, body?: unknown, opts?: RequestOptions) => (await request<T>("POST", path, body ?? {}, opts)).data,
  patch: async <T>(path: string, body: unknown, opts?: RequestOptions) => (await request<T>("PATCH", path, body, opts)).data,
  put: async <T>(path: string, body: unknown, opts?: RequestOptions) => (await request<T>("PUT", path, body, opts)).data,
  del: async <T = void>(path: string, opts?: RequestOptions) => (await request<T>("DELETE", path, undefined, opts)).data,

  /** Multipart upload with progress (fetch has no upload progress, so this uses XHR). */
  upload<T>(path: string, form: FormData, onProgress?: (pct: number) => void, signal?: AbortSignal, method: "POST" | "PUT" = "POST"): Promise<T> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, apiUrl(path));
      xhr.withCredentials = true;
      xhr.setRequestHeader("accept", "application/json");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onerror = () => reject(new ApiError(0, "network_error", "Upload failed. Check your connection."));
      xhr.onabort = () => reject(new ApiError(0, "aborted", "Upload cancelled."));
      xhr.onload = async () => {
        const res = new Response(xhr.status === 204 ? null : xhr.responseText, { status: xhr.status });
        try {
          resolve((await parse<T>(res, { redirectOn401: true })).data);
        } catch (e) {
          reject(e);
        }
      };
      signal?.addEventListener("abort", () => xhr.abort());
      xhr.send(form);
    });
  },
};

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 429 && e.retryAfter) return `${e.message} Try again in ${Math.ceil(e.retryAfter / 60)} min.`;
    return e.message;
  }
  if (e instanceof Error) return e.message;
  return "Something went wrong.";
}

/** Public URL for a media asset. */
export function mediaUrl(m: { url?: string; versionedUrl?: string | null; storageKey: string }) {
  return m.versionedUrl ?? m.url ?? `/media/${m.storageKey}`;
}
