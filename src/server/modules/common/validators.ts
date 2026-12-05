/**
 * Zod building blocks shared by every module. Plain-text fields are stripped of HTML on parse,
 * optional text fields turn "" into null (HTML forms send empty strings), URLs must be http(s) or
 * site-relative.
 */
import { z } from "zod";
import { plainText } from "@/server/sanitize";

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const slug = z.string().trim().min(1, "Required.").max(200).regex(SLUG_RE, "Use lowercase letters, numbers and single hyphens.");

/** Required plain text (tags stripped). */
export const text = (max: number, min = 1) =>
  z
    .string()
    .max(max * 2, `Use at most ${max} characters.`)
    .transform((v) => plainText(v))
    .pipe(z.string().min(min, min === 1 ? "Required." : `Use at least ${min} characters.`).max(max, `Use at most ${max} characters.`));

/** Optional plain text: undefined stays undefined (not touched), "" / null become null. */
export const optText = (max: number) =>
  z
    .string()
    .max(max * 2, `Use at most ${max} characters.`)
    .nullable()
    .optional()
    .transform((v) => (v == null ? v : plainText(v) || null))
    .pipe(z.string().max(max, `Use at most ${max} characters.`).nullable().optional());

/** True when the value is an absolute http(s) URL or a site-relative path ("/..."), never javascript: etc. */
export function isSafeUrl(v: string): boolean {
  if (/[\s\\]/.test(v) || /[\u0000-\u001f]/.test(v)) return false;
  if (v.startsWith("/")) return !v.startsWith("//");
  if (!/^https?:\/\//i.test(v)) return false;
  try {
    const u = new URL(v);
    return (u.protocol === "http:" || u.protocol === "https:") && !!u.hostname;
  } catch {
    return false;
  }
}

export const url = z.string().trim().min(1, "Required.").max(2000).refine(isSafeUrl, "Use an http(s) URL or a path starting with “/”.");
export const optUrl = z
  .string()
  .trim()
  .max(2000)
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v == null || isSafeUrl(v), "Use an http(s) URL or a path starting with “/”.");

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address."));

export const uuid = z.string().regex(UUID_RE, "Invalid id.");

/** ISO-8601 timestamp (with offset or Z) → Date; null clears. */
export const isoDate = z.iso.datetime({ offset: true, message: "Use an ISO-8601 date-time." }).transform((v) => new Date(v));
export const optIsoDate = isoDate.nullable().optional();

/** Query-string date: accepts YYYY-MM-DD or a full ISO date-time. */
export const queryDate = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v)), "Use YYYY-MM-DD or an ISO date-time.")
  .transform((v) => new Date(v));

export const sortOrder = z.number().int().min(0).max(1_000_000);

export const contentStatus = z.enum(["draft", "scheduled", "published", "archived"]);
export const leadStatus = z.enum(["new", "contacted", "qualified", "in_progress", "converted", "closed"]);

export const statValue = z.strictObject({ value: text(40), label: text(120) });

const contentItem = z.strictObject({
  title: z.string().max(600).default("").transform(plainText),
  level: z.string().max(10).regex(/^(h[2-6]|p|li|)$/, "Use h2–h6, p or li.").default(""),
  text: z.array(z.string().max(5000).transform(plainText)).max(200).default([]),
  image: optUrl.transform((v) => v ?? null),
  href: optUrl.transform((v) => v ?? null),
  stat: optText(60).transform((v) => v ?? null),
});

/** One structured block of a document body (same shape the public templates render). */
export const contentSection = z.strictObject({
  heading: z.string().max(600).default("").transform(plainText),
  intro: z.array(z.string().max(5000).transform(plainText)).max(50).default([]),
  items: z.array(contentItem).max(200).default([]),
  images: z.array(url).max(50).default([]),
  cta: z.strictObject({ label: text(120), href: url }).nullable().default(null),
  stats: z.array(statValue).max(20).default([]),
  cls: z.string().max(100).regex(/^[a-zA-Z0-9 _-]*$/, "Letters, numbers, spaces, - and _ only.").default(""),
});

/** Booleans in query strings: "1"/"true" and "0"/"false". */
export const queryBool = z.enum(["1", "0", "true", "false"]).transform((v) => v === "1" || v === "true");

/** Comma-free positive integer id from a query string or path. */
export const queryInt = z.string().regex(/^\d{1,9}$/, "Invalid number.").transform(Number);

/** "Crisis & PR News" → "crisis-and-pr-news" (used for tag slugs and safe file names). */
export const slugify = (s: string, max = 100) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");

/** Query-string end date: a bare YYYY-MM-DD means "through the end of that day" (exclusive next midnight UTC). */
export const queryDateEnd = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v)), "Use YYYY-MM-DD or an ISO date-time.")
  .transform((v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(Date.parse(v) + 86_400_000) : new Date(v)));
