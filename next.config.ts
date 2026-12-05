import type { NextConfig } from "next";

/**
 * Pressiqa admin (SPLIT_CONTRACT.md). No database here: the API and media are proxied to the backend
 * through rewrites, so the browser only ever talks to the admin origin and the session cookie the backend
 * sets (no Domain attribute) lands on the admin domain as a first-party cookie.
 */
const dev = process.env.NODE_ENV !== "production";

const trimSlash = (u: string) => u.replace(/\/+$/, "");
const BACKEND_URL = trimSlash(process.env.BACKEND_URL || "http://localhost:4000");
const SITE_URL = trimSlash(process.env.SITE_URL || "http://localhost:3200");
const SITE_ORIGIN = new URL(SITE_URL).origin;

// Media lives in Vercel Blob in production (backend /media/<key> 307-redirects there).
const blob = "https://*.public.blob.vercel-storage.com";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${blob} ${SITE_ORIGIN} https://pressiqa.com https://img.youtube.com`,
  `media-src 'self' ${blob} https://pressiqa.com`,
  "font-src 'self'",
  // The page builder live preview, the appearance preview and Theme Studio load the website in an iframe.
  `frame-src 'self' ${SITE_ORIGIN} https://www.youtube-nocookie.com`,
  `connect-src 'self'${dev ? " ws:" : ""}`,
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  trailingSlash: true,
  poweredByHeader: false,
  // Browser code builds "view on site" / preview / theme-preview URLs from this (inlined at build time).
  env: { NEXT_PUBLIC_SITE_URL: SITE_URL },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  images: {
    remotePatterns: [new URL("https://pressiqa.com/wp-content/**"), new URL(`${blob}/**`)],
    formats: ["image/avif", "image/webp"],
  },
  async redirects() {
    return [{ source: "/", destination: "/admin/", permanent: false }];
  },
  async rewrites() {
    // `:path*` drops the trailing slash, and the backend (trailingSlash: true) would answer a slash-less
    // API path with a relative 308 back to this origin. The slash-preserving rule therefore comes first.
    return [
      { source: "/api/v1/:path*/", destination: `${BACKEND_URL}/api/v1/:path*/` },
      { source: "/api/v1/:path*", destination: `${BACKEND_URL}/api/v1/:path*` },
      { source: "/media/:path*/", destination: `${BACKEND_URL}/media/:path*/` },
      { source: "/media/:path*", destination: `${BACKEND_URL}/media/:path*` },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
