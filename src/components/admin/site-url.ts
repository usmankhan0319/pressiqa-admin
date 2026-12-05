/**
 * The public website lives on its own origin (SITE_URL). next.config.ts exposes it to the browser as
 * NEXT_PUBLIC_SITE_URL (inlined at build time). Every "view on site", preview and theme-preview URL goes
 * through here so it opens the website rather than a path on the admin origin.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3200").replace(/\/+$/, "");

/** Origin of the website, used as the postMessage target for the theme preview iframe. */
export const SITE_ORIGIN = new URL(SITE_URL).origin;

/** Absolute URL on the website for a site path; absolute URLs pass through unchanged. */
export function siteHref(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${SITE_URL}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}
