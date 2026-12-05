/**
 * Admin-side auth for Server Components. The admin app has no database: it asks the backend who the
 * current user is (`GET ${BACKEND_URL}/api/v1/auth/me/`), forwarding the browser's cookie header.
 * See SPLIT_CONTRACT.md §4.
 */
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Permission } from "@/server/permissions";

/** Same shape the backend's `publicUser()` returns, and the shape admin pages already use. */
export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: { key: string; name: string };
  permissions: Permission[];
};

export const can = (user: SessionUser | null, p: Permission) => !!user && user.permissions.includes(p);

function backendUrl(): string {
  const url = process.env.BACKEND_URL;
  if (!url) throw new Error("BACKEND_URL is not set (e.g. http://localhost:4000).");
  return url.replace(/\/+$/, "");
}

/**
 * Resolve a cookie header to its user via the backend. 401 means "not signed in" and returns null.
 * Any other failure (backend down, 5xx, bad JSON) throws, so an outage shows the admin error page
 * instead of silently signing everyone out.
 */
export async function fetchSessionUser(cookie: string | null): Promise<SessionUser | null> {
  if (!cookie) return null;
  const res = await fetch(`${backendUrl()}/api/v1/auth/me/`, {
    headers: { cookie, accept: "application/json" },
    cache: "no-store",
    redirect: "manual",
  });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`Auth check failed: backend answered ${res.status}.`);
  const body = (await res.json()) as { data?: { user?: SessionUser } };
  const user = body?.data?.user;
  if (!user || typeof user.id !== "string" || !Array.isArray(user.permissions)) throw new Error("Auth check failed: unexpected response from the backend.");
  return user;
}

/** Current user for this request (deduplicated across layout + page within one render). */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  const h = await headers();
  return fetchSessionUser(h.get("cookie"));
});

/** Server-component guard for /admin pages: redirects to login, or to the dashboard if not allowed. */
export async function requirePageUser(...needed: Permission[]): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/admin/login/");
  for (const p of needed) if (!user.permissions.includes(p)) redirect("/admin/?denied=1");
  return user;
}
