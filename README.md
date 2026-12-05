# Pressiqa Admin

The CMS admin panel for Pressiqa, one of three apps (see `SPLIT_CONTRACT.md` in the split workspace):

| App | Repo | Local port |
|---|---|---|
| Backend (API, DB, media, cron) | `pressiqa-backend` | 4000 |
| Public website | `pressiqa` | 3200 |
| **Admin (this app)** | `pressiqa-admin` | **3300** |

## What this app owns

- `src/app/admin/**`: every admin page (login, forgot/reset password, dashboard, content, page builder, media, leads, forms, appearance, Theme Studio, users, roles, settings, audit...).
- `src/components/admin/**`: the admin UI.
- `src/auth/guard.ts`: the server-side page guard (see below).

It has **no database access and no backend secrets**. It does not need `DATABASE_URL`.

### Shared files (keep in sync by hand)

These are copied unchanged from the backend, under the same paths, and are used only for types and constants:

- `src/server/permissions.ts`
- `src/server/modules/appearance/schema.ts`, `src/server/modules/page-builder/schema.ts`, `src/server/modules/theme/schema.ts`
- their imports `src/server/modules/common/validators.ts` and `src/server/sanitize.ts`

`src/components/admin/types.ts` carries local copies of the `ContentItem`, `ContentSection` and `StatValue` JSON types from the backend's `src/db/schema.ts`. When any of these change in `pressiqa-backend`, copy them here.

## How it talks to the backend

- `next.config.ts` rewrites `/api/v1/:path*` and `/media/:path*` to `BACKEND_URL`. The browser only ever calls the admin origin, so the session cookie the backend sets (no `Domain` attribute, `SameSite=Lax`, `Secure` in production) is stored as a first-party cookie on the admin domain. Login, logout, forgot and reset password all go through these rewrites.
- Server components call `requirePageUser(...permissions)` from `@/auth/guard`. It calls `GET ${BACKEND_URL}/api/v1/auth/me/` with the incoming `cookie` header (`cache: "no-store"`):
  - 401 (or no cookie): redirect to `/admin/login/`;
  - signed in but missing a permission: redirect to `/admin/?denied=1` (the dashboard shows the "no access" notice);
  - any other backend failure throws, so the admin error page is shown instead of signing the user out.
- `/` redirects to `/admin/`.

## Links to the public website

"View website", "View on site", the copy-URL button in the media library, the page builder / appearance live preview, Theme Studio and "Exit preview" all point at `SITE_URL` (`src/components/admin/site-url.ts`). Draft preview: the admin `POST`s to `/api/v1/admin/preview/` (rewritten to the backend), which returns a signed preview URL on the website; a site-relative answer is resolved against `SITE_URL`. Theme Studio sends unsaved tokens to the preview iframe with `postMessage` targeted at the website's origin only.

The CSP allows the website origin in `frame-src` and Vercel Blob (`https://*.public.blob.vercel-storage.com`) in `img-src`/`media-src`.

The website must, for previews to work inside the admin: allow the admin origin in its `frame-ancestors` (and not send `X-Frame-Options: SAMEORIGIN` on preview pages), and accept the Theme Studio `postMessage` from `ADMIN_URL`.

## Environment variables

| Var | Example | Meaning |
|---|---|---|
| `BACKEND_URL` | `http://localhost:4000` | Backend origin for rewrites and the server-side auth check |
| `SITE_URL` | `http://localhost:3200` | Public website origin. Inlined into the browser bundle as `NEXT_PUBLIC_SITE_URL` at build time |
| `ADMIN_URL` | `http://localhost:3300` | This app's origin (metadata base) |

See `.env.example`. Never commit `.env*` files.

## Local development

```bash
npm install
cp .env.example .env.local   # then adjust if needed
npm run dev                  # http://localhost:3300/admin/
```

Run the backend (`pressiqa-backend`, port 4000) and, for previews, the website (`pressiqa`, port 3200) too. The backend's `ALLOWED_ORIGINS` must include `http://localhost:3300`.

Checks:

```bash
npx tsc --noEmit -p .
npx eslint .
npm test          # vitest: tests/auth-guard.test.ts
npm run build
```

## Vercel

- Framework preset: Next.js. Root directory: the repo root. Build command `next build`, output default.
- Environment variables (Production and Preview): `BACKEND_URL` (e.g. `https://pressiqa-backend.vercel.app`), `SITE_URL` (the website's production origin), `ADMIN_URL` (this project's domain). `SITE_URL` is baked into the client bundle, so redeploy after changing it.
- Add this project's domain to the backend's `ALLOWED_ORIGINS` and `ADMIN_URL`, and to the website's `frame-ancestors`.
- No database, Blob token, cron or secrets are needed in this project.
