# CMS platform API contract (backend → public site + admin UI)

Status: **contract v1, implemented**. Every endpoint below exists and has a test in `tests/cms-*.test.ts`.
Forms (§6) and CRM (§9) are implemented by the forms/CRM helper agent. If a name changes, this file
changes too. Source of truth for every type: the zod schemas in `src/server/modules/<module>/schema.ts`.
Import the types from there (`import type { Block } from "@/server/modules/page-builder/schema"`). Don't copy them.

Conventions are the same as phase 1 (see ARCHITECTURE.md). Success is `{ data }` or `{ data, meta }`. Errors are
`{ error: { code, message, details? } }`, where `details` is `{ "field.path": "message" }` on a 422. Admin
mutations need a same-origin request (Origin header), a session cookie and the permission listed.

---

## 1. Permissions (RBAC)

`src/server/permissions.ts` exports:
- `PERMISSION_MODULES`: `{ [module]: { label, actions[] } }`. Use it to build the role matrix.
- `GranularPermission`: `"pages.view" | "pages.edit" | …`. `Permission` adds the legacy keys.
- `ROLES`: the system roles and their default grants.

Modules and actions:

| module | actions |
|---|---|
| dashboard | view |
| pages, services, publications, case_studies, testimonials, blog, faqs, forms | view, create, edit, publish, delete |
| media | view, create, edit, delete |
| navigation, theme, settings | view, manage |
| leads | view, edit, assign, export, delete |
| users | manage |
| roles | view, manage |
| audit | view |

System roles: `super_admin` (everything, locked), `admin`, `content_manager`, `editor`, `marketing_manager`,
`support_agent`, `read_only`. `viewer` is a deprecated alias of `read_only`, and the migration moves its users to
`read_only`. Legacy coarse keys (`content.read`, `content.write`, `leads.read`, …) are still in `session.permissions`
because the backend derives them from the granular grants. **New UI code should check granular keys.**
`GET /api/v1/auth/me` returns both kinds.

Theme, animation, header/footer: `theme.view` / `theme.manage`. Config: `settings.view` / `settings.manage`.

| Method | Path | Permission | Body / notes |
|---|---|---|---|
| GET | `/api/v1/admin/rbac/permissions` | roles.view | `{ modules: [{key,label,actions:[{key,permission,description}]}] }` |
| GET | `/api/v1/admin/rbac/roles` | roles.view | `[{id,key,name,description,isSystem,isLocked,customized,deprecatedFor,permissions: GranularPermission[],userCount}]` |
| POST | `/api/v1/admin/rbac/roles` | roles.manage | `{key (snake_case), name, description?, permissions[]}` creates a custom role |
| GET | `/api/v1/admin/rbac/roles/:key` | roles.view | one role |
| PATCH | `/api/v1/admin/rbac/roles/:key` | roles.manage | `{name?, description?, permissions?}`. 403 for super_admin. 403 if you grant a permission you don't hold. |
| DELETE | `/api/v1/admin/rbac/roles/:key` | roles.manage | custom roles only, and only with no users (409) |
| POST | `/api/v1/admin/rbac/roles/:key/reset` | roles.manage | system role goes back to its default grants |

Role changes take effect on the next request, because sessions read permissions from the DB on every call.
Editing a role sets `customized`. `sync-roles` then keeps that role's edited grants. The database (a trigger on `users`) blocks
demoting, deactivating or deleting the last active super_admin. Such an update fails with SQLSTATE P0001.

---

## 2. Revisions, drafts, preview, publish, schedule

Entity types (`entityType`): `page`, `service`, `publication`, `case_study`, `blog_post`, `theme`,
`site_chrome` (entityId is always `"main"`), `form`. Permission module per type: page→pages,
service→services, publication→publications, case_study→case_studies, blog_post→blog, form→forms,
theme→theme, site_chrome→theme. For theme and site_chrome, edit and publish both need `theme.manage`.

`Revision = { id, entityType, entityId, version, state: "draft"|"scheduled"|"published"|"superseded", data, note,
scheduledFor, createdBy, updatedBy, publishedBy, publishedAt, createdAt, updatedAt, author?: {id,name} }`.
The list endpoint leaves out `data`.

`data` is the full editable snapshot. It uses the same field names as the entity's admin PATCH body, plus `blocks` for
pages. It never contains `status`/`publishedAt`, because the workflow controls those. Snapshot shapes:
- page/service/publication/case_study/blog_post: the module's update schema keys. Pages add `blocks: Block[]`.
- theme: `{ name, mode, tokens: ThemeTokens }`
- site_chrome: `{ header: HeaderSettings, footer: FooterSettings, animation: AnimationSettings }`. The
  published revision also records `navigation` (read-only history; publishing never rewrites the navigation).
- form: `{ name, fields: FormField[], settings: FormSettings }`

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/admin/revisions?entityType=&entityId=` | `<m>.view` | history, newest first |
| GET | `/api/v1/admin/revisions/:id` | `<m>.view` | with `data` |
| GET | `/api/v1/admin/revisions/compare?a=<id>&b=<id>` | `<m>.view` | `{a, b, changes: {path: {from,to}}}` (top-level keys, deep-equal) |
| GET | `/api/v1/admin/revisions/draft?entityType=&entityId=` | `<m>.view` | `{ draft: Revision \| null, live: data }` |
| PUT | `/api/v1/admin/revisions/draft` | `<m>.edit` | `{entityType, entityId, data (partial, merged onto the open draft or live), note?}` → open draft |
| DELETE | `/api/v1/admin/revisions/draft?entityType=&entityId=` | `<m>.edit` | discard the open draft |
| POST | `/api/v1/admin/revisions/publish` | `<m>.publish` | `{entityType, entityId}` applies the open draft live, `status=published` |
| POST | `/api/v1/admin/revisions/schedule` | `<m>.publish` | `{entityType, entityId, scheduledFor (ISO, future)}` |
| POST | `/api/v1/admin/revisions/unschedule` | `<m>.publish` | scheduled → draft |
| POST | `/api/v1/admin/revisions/unpublish` | `<m>.publish` | `{entityType, entityId, status: "draft"\|"archived"}` (documents + forms) |
| POST | `/api/v1/admin/revisions/:id/restore` | `<m>.edit` | copies that snapshot into the open draft |
| POST | `/api/v1/admin/preview` | `<m>.view` | `{entityType, entityId}` enables Draft Mode. Returns 303 to the public URL, or `{data:{url}}` when `Accept: application/json` |
| GET/POST | `/api/v1/admin/preview/exit?redirect=/path/` | session | disables Draft Mode, then 303 |
| POST | `/api/v1/cron/publish` | `Authorization: Bearer $CRON_SECRET` | publishes due schedules and runs pending lead notifications. Returns `{published, notifications}` |

The legacy `PATCH /api/v1/admin/<resource>/:id` on a published row records a `published` revision automatically.

**Public-site preview helpers** (`src/server/modules/revisions/preview.ts`, server-only):
- `getPreviewContext(): Promise<{ enabled: boolean; user: SessionUser | null }>`. Enabled only when
  `draftMode().isEnabled` and a valid admin session exist.
- `getPreviewData(entityType, entityId): Promise<Record<string, unknown> | null>` returns the open draft's
  snapshot if the previewer has `<m>.view`, otherwise null. Merge it over the live row (or render it directly).
- `getPreviewPageByPath(path)` returns `{ page, draft } | null` for pages (the live row by path, even when it's
  unpublished, plus the draft snapshot).
- `previewUrlFor(entityType, entityId)` returns the public path.
Draft Mode makes the request dynamic. Don't wrap preview reads in `unstable_cache`.

Scheduler: `src/instrumentation.ts` runs every 60 s in the Node runtime. Turn it off with `SCHEDULER_DISABLED=true`.

---

## 3. Page builder

Source: `src/server/modules/page-builder/schema.ts`. Exports `blockSchema`, `blocksSchema`, `Block`, `BlockType`,
`BLOCK_TYPES`, `BLOCK_CATALOG` (label, description, default props per type), `parseBlocksSafe(unknown): Block[]`
(drops invalid blocks, for rendering), and `blockStyleSchema`.

`pages.blocks` is a jsonb array. When it's empty, the page renders with the legacy `sections` renderer.

```ts
type Cta = { label: string; href: SafeUrl } | null;           // href: http(s) or "/path"
type Img = { src: SafeUrl; alt: string } | null;
type BlockStyle = {
  background: "none"|"surface"|"raised"|"ivory"|"accent-glow"|"image"; backgroundImage?: SafeUrl | null;
  paddingTop: "none"|"sm"|"md"|"lg"|"xl"; paddingBottom: same;
  width: "narrow"|"default"|"wide"|"full"; align: "left"|"center";
  layout?: string /* per-type enum, see below */; anchor?: slug | null;
};
type BlockBase<T, P> = { id: string /* 6–40 [A-Za-z0-9_-] */; type: T; enabled: boolean; name?: string|null; style: BlockStyle; props: P };
```
All text is plain text (HTML stripped). `richText.html` is the only HTML, and the backend sanitizes it with
the same allow-list as blog posts. Entity id lists are uuids. `"all"`/`"auto"`/`"featured"` are literal strings.

| type | props | style.layout |
|---|---|---|
| `hero` | `eyebrow?, heading, accentWords?: string[], text?, primaryCta: Cta, secondaryCta: Cta, visual: "case-cards"\|"image"\|"none", image: Img, caseStudyIds: uuid[] (≤6)` | `split`\|`stacked` |
| `textImage` | `eyebrow?, heading, paragraphs: string[], image: Img, imageSide: "left"\|"right", cta: Cta` | `split`\|`stacked` |
| `gallery` | `images: {src, alt, caption?}[] (1–24), columns: 2\|3\|4` | `grid`\|`masonry` |
| `servicesGrid` | `heading?, intro?, serviceIds: uuid[] \| "all", layout: "list"\|"grid"` | – |
| `testimonials` | `heading?, mode: "videos"\|"quotes"\|"both", testimonialIds: uuid[] \| "auto", limit: 1–24` | `carousel`\|`grid` |
| `publications` | `heading?, caption?, source: "showcase"\|"selected", publicationIds: uuid[], layout: "marquee"\|"grid"` | – |
| `stats` | `heading?, source: "settings"\|"custom", items: {value,label}[] (≤12)` | `row`\|`grid` |
| `caseStudies` | `heading?, intro?, caseStudyIds: uuid[] \| "featured", layout: "editorial"\|"grid", limit: 1–24` | – |
| `faq` | `heading?, source: "global"\|"page"\|"selected", faqIds: uuid[]` | `accordion`\|`two-column` |
| `timeline` | `heading?, steps: {title, text}[] (1–12)` | `vertical`\|`horizontal` |
| `cta` | `heading, text?, primaryCta: Cta, secondaryCta: Cta` | `band`\|`card` |
| `blogShowcase` | `heading?, source: "latest"\|"category"\|"selected", categoryId: int\|null, postIds: uuid[], limit: 1–12` | `grid`\|`list` |
| `contactForm` | `heading?, text?, formId: uuid \| null (null = the contact-purpose form)` | `split`\|`stacked` |
| `logoShowcase` | `heading?, logos: {src, alt, href?}[] (1–40)` | `marquee`\|`grid` |
| `richText` | `html: string (sanitized, ≤200k)` | `prose`\|`wide` |

A page can have at most 60 blocks, and block `id`s must be unique within the page.

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/admin/page-builder/blocks` | pages.view | `BLOCK_CATALOG` as JSON (type, label, description, defaultBlock) |
| POST | `/api/v1/admin/page-builder/validate` | pages.view | `{blocks}` → `{valid:true, blocks}` or 422 with `details["blocks.3.props.heading"]` |
| GET | `/api/v1/admin/pages/:id/builder` | pages.view | `{ page: {id,title,path,slug,status,kind,publishedAt,updatedAt}, liveBlocks, draft: Revision\|null, previewUrl }` |
| PUT | `/api/v1/admin/pages/:id/builder` | pages.edit | `{blocks, note?}` saves into the open draft (autosave). Publish with `/revisions/publish` (`entityType:"page"`) |
| POST | `/api/v1/admin/pages/:id/duplicate` | pages.create | `{path, title?}` → new draft page (409 if the path is taken) |

Slug/path changes go through the normal page PATCH, which already returns 409 for duplicates. A draft can also carry `path`.

Cache tags: blocks live on `pages`, so read with tag `pages`. New tags (`theme`, `forms`, `chrome`, `config`) are
exported as `CMS_TAGS` from `src/server/modules/cms/cache.ts`.

---

## 4. Theme

Source: `src/server/modules/theme/schema.ts`. Exports `themeTokensSchema`, `ThemeTokens`, `FONT_OPTIONS`,
`DEFAULT_DARK_TOKENS`, `DEFAULT_LIGHT_TOKENS`.

```ts
type Hex = `#rrggbb` | `#rrggbbaa`;
type ThemeTokens = {
  colors: { background, background2, surface, raised, text, text2, muted, accent, accent2, highlight, highlight2,
            border, borderStrong, buttonBg, buttonText, buttonHoverBg, ivory, ink: Hex };
  gradients: { heroGlow: { enabled: boolean; color: Hex; intensity: number /*0–1*/ } };
  typography: { headingFont: Font; bodyFont: Font; baseSize: 14–20 /*px*/; scale: 1.1–1.5; headingWeight: 300–700 (step 100);
                bodyWeight: 300–600 (step 100); lineHeight: 1.3–2; headingLetterSpacing: -0.05–0.05 /*em*/; bodyLetterSpacing: -0.05–0.05 };
  layout: { containerWidth: 1040–1600 /*px*/; sectionSpacing: 0.5–2; radius: 0–24 /*px*/; buttonShape: "square"|"rounded"|"pill";
            shadow: "none"|"soft"|"medium"; cardStyle: "bordered"|"filled"|"plain"; imageRatio: "4:3"|"16:10"|"1:1"|"3:4" };
};
type Font = "Instrument Serif" | "Playfair Display" | "Fraunces" | "Inter" | "Manrope" | "DM Sans";
type ThemePreset = { id, name, mode: "dark"|"light", tokens: ThemeTokens, isActive, isSystem, createdAt, updatedAt };
```

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/admin/themes` | theme.view | all presets |
| POST | `/api/v1/admin/themes` | theme.manage | `{name, mode, tokens?}` (tokens default to the mode's defaults) |
| GET/PATCH/DELETE | `/api/v1/admin/themes/:id` | theme.view / theme.manage | PATCH `{name?, mode?, tokens?}` (full tokens object). DELETE: not for system or active presets (409) |
| POST | `/api/v1/admin/themes/:id/activate` | theme.manage | exactly one active |
| POST | `/api/v1/admin/themes/:id/duplicate` | theme.manage | `{name?}` |
| GET | `/api/v1/public/theme` | none | `{ id, name, mode, tokens }` of the active preset (falls back to the default dark tokens) |

Draft/publish of a theme: use the revisions API with `entityType:"theme"`. Publishing a theme applies it **and activates it**.
Public service: `getActiveTheme()` in `src/server/modules/theme/service.ts`.

---

## 5. Appearance: animation, header, footer (`site_chrome`)

Source: `src/server/modules/appearance/schema.ts` (`animationSchema`, `headerSchema`, `footerSchema`, `DEFAULT_*`).

```ts
type AnimationSettings = { enabled: boolean; durationScale: 0.5–2; easing: "quint"|"cubic"|"linear"|"spring-soft";
  entrance: "fade-up"|"fade"|"scale"|"blur"|"none"; hover: "lift"|"glow"|"underline"|"none"; scrollReveal: boolean;
  pageTransitions: boolean; parallax: boolean; heroReveal: boolean; counters: boolean; marquee: boolean;
  disableOnMobile: { parallax: boolean; scrollReveal: boolean; counters: boolean } };
type HeaderSettings = { logoUrl: SafeUrl|null; logoAlt: string; logoWidth: 40–400; logoHeight: 16–200; showWordmark: boolean;
  background: "transparent"|"solid"|"blur"; height: 56–96; sticky: "always"|"on-scroll-up"|"never";
  ctaLabel: string; ctaHref: SafeUrl; showCta: boolean; mobileMenu: "fullscreen"|"drawer" };
type FooterSettings = { logoUrl: SafeUrl|null; description: string|null; columns: 2–5;
  show: { newsletter, offices, contacts, social, legal, wordmark: boolean }; background: "night"|"surface"|"ivory";
  copyright: string|null; legalLinks: {label, href: SafeUrl}[] (≤10) };
```

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/admin/appearance` | theme.view | `{ live: {header, footer, animation}, draft: Revision\|null }` |
| PUT | `/api/v1/admin/appearance/:section` | theme.manage | section = `header`\|`footer`\|`animation`, body `{value}` → saved into the site_chrome draft |
| GET | `/api/v1/public/appearance` | none | live `{header, footer, animation}` (defaults filled in) |

Publish with `POST /api/v1/admin/revisions/publish {entityType:"site_chrome", entityId:"main"}`. Live values are
stored in `website_settings` under the keys `site_header`, `site_footer`, `animation` (not the legacy `footer` key).
Public service: `getAppearance()` in `src/server/modules/appearance/service.ts`.

---

## 6. Form builder

Source: `src/server/modules/forms/schema.ts`. Exports `formFieldSchema`, `FormField`, `formSettingsSchema`,
`FormSettings`, `FIELD_TYPES`, `LOCKED_FIELDS`, and `buildSubmissionSchema(fields)`.

```ts
type FormField = { id: string; key: snake_case; type: "text"|"email"|"phone"|"textarea"|"number"|"select"|"radio"|"checkbox"|"date"|"file";
  label: string; placeholder?: string|null; help?: string|null; required: boolean; width: "full"|"half";
  options: {label, value}[];   // select/radio/checkbox (checkbox with no options = a single boolean)
  validation: { minLength?, maxLength?, min?, max?, pattern?: "url"|"phone"|"postal", accept?: "images"|"documents"|"pdf", maxSizeMb?: ≤10 } };
type FormSettings = { successTitle: string; successMessage: string; submitLabel: string; notifyEmails: email[];
  notifyWebhook: https URL | null; storeIn: "auto" };
type Form = { id, key, name, purpose: "contact"|"featured"|"custom", fields, settings, status, createdAt, updatedAt };
```
Locked core fields: contact needs `first_name` and `message` (required), plus `email` (always required). Featured needs
`full_name`, `story` and `email`. You can relabel and reorder them, but not remove them.
Contact/featured submissions go to `contact_submissions` / `featured_applications`, and extra fields go to `extra`.

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/admin/forms` | forms.view | list |
| POST | `/api/v1/admin/forms` | forms.create | `{key, name, purpose?, fields, settings}` (created as draft) |
| GET/PATCH/DELETE | `/api/v1/admin/forms/:id` | forms.view / forms.edit (+forms.publish for `status` or when live) / forms.delete | |
| GET | `/api/v1/admin/forms/:id/submissions` | leads.view | custom forms (`status`, `q`, `from`, `to`, `assignedTo` filters) |
| GET/PATCH/DELETE | `/api/v1/admin/forms/submissions/:id` | leads.view / leads.edit (`status`), leads.assign (`assignedTo`) / leads.delete | |
| GET | `/api/v1/admin/forms/submissions/:id/files/:fileId` | leads.view | attachment download (private storage) |
| GET | `/api/v1/forms/:key` | none | published definition `{key, name, purpose, fields, settings: {successTitle, successMessage, submitLabel}}` |
| POST | `/api/v1/forms/:key/submit` | none | JSON or multipart. Values keyed by `field.key`, plus honeypot `website_url` and optional `attribution` (see §9) → 201 `{received:true, successTitle, successMessage}` |

Rate limit: 5 submissions per IP per 10 minutes, shared with the legacy lead forms.

---

## 7. Media upgrades

New columns on media rows: `version`, `thumbnailKey`, `tags: string[]`, `usageCount`, `checksum`. Media JSON also gets
`thumbnailUrl` (`/api/v1/public/media/:id/thumbnail` or null) and `versionedUrl` (`/media/<key>?v=<version>`). Use
`versionedUrl` in new references.

| Method | Path | Permission | Notes |
|---|---|---|---|
| PUT | `/api/v1/admin/media/:id/file` | media.edit | multipart `file`. Same id and URL, new `version`, new thumbnail. It must be the same kind (image→image) |
| PUT | `/api/v1/admin/media/:id/tags` | media.edit | `{tags: string[]}` (lowercase, ≤20) |
| GET | `/api/v1/admin/media/:id/usage` | media.view | `{count, usages:[{entityType, entityId, label, status, field?}]}` (also refreshes `usageCount`) |
| POST | `/api/v1/admin/media/:id/thumbnail` | media.edit | (re)generate the thumbnail |
| GET | `/api/v1/admin/media/search?tag=&q=&type=&folder=` | media.view | like the legacy list, plus the `tag` filter and the new fields |
| GET | `/api/v1/public/media/:id/thumbnail` | none | 400px WebP |

| GET | `/api/v1/admin/media/:id/versions` | media.view | `{current, versions:[{version, action:"create"\|"replace", at, actor, mimeType, sizeBytes, current}]}`, newest first (metadata only) |

Delete protection: the legacy `DELETE /api/v1/admin/media/:id` returns **409** when live content (published
documents, approved testimonials, settings, the active theme, visible nav items, published forms, scheduled
revisions) references the file. `error.details.usages` holds the list. Drafts don't block deletion. Uploads get a
checksum and a thumbnail automatically.

---

## 8. Configuration

Source: `src/server/modules/config/schema.ts`.
```ts
type SiteConfig = { title: string; description: string|null; phone: string|null; address: string|null };
type FeatureToggles = { newsletter, getFeatured, blog, testimonials, caseStudies: boolean };
type MaintenanceConfig = { enabled: boolean; title: string; message: string; retryAfterMinutes: 1–1440 };
```
| Method | Path | Permission |
|---|---|---|
| GET | `/api/v1/admin/config` → `{site, features, maintenance, env: {SMTP_URL, MAIL_FROM, CRON_SECRET, IP_HASH_SALT, DATABASE_URL: boolean}}` | settings.view |
| PUT | `/api/v1/admin/config/:key` (`site`\|`features`\|`maintenance`) `{value}` | settings.manage |
| GET | `/api/v1/public/config` → `{site, features, maintenance}` | none |

Stored in `website_settings` as `config_site`, `config_features` and `config_maintenance`.
Public services (`src/server/modules/config/service.ts`): `getConfig()`, `getSiteConfig()`, `getFeatures()`, `getMaintenance()`, `isFeatureEnabled(key)`. Strict schemas
reject unknown keys, and values that look like secrets (URLs with credentials, `sk_…`/`-----BEGIN` keys) are refused.
Secrets stay in env vars.

---

## 9. CRM

`Attribution = { utm_source?, utm_medium?, utm_campaign?, utm_term?, utm_content?, referrer?, landingPage?, page? }`.
Each value is a string of at most 300 chars. It's stored in the `attribution` jsonb column on contact_submissions,
featured_applications, newsletter_subscribers and form_submissions. (The column is called `attribution` because
`newsletter_subscribers.source` already exists.) Exported as `attributionSchema` from `src/server/modules/crm/schema.ts`.

`LeadActivity = { id, leadType: "contact"|"featured"|"newsletter"|"form", leadId, actorId, actor?: {id,name},
kind: "created"|"status"|"assigned"|"note"|"email"|"export"|"notification", data, createdAt }`. Database triggers
write created/status/assigned/note rows for every code path.

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/api/v1/admin/crm/activities?leadType=&leadId=` | leads.view | timeline, newest first |
| POST | `/api/v1/admin/crm/activities` | leads.edit | `{leadType, leadId, kind: "note"\|"email", body}` |
| POST | `/api/v1/admin/crm/assign` | leads.assign | `{leadType, leadId, assignedTo: uuid\|null}` (the assignee needs `leads.edit`) |
| POST | `/api/v1/admin/crm/status` | leads.edit | `{leadType, leadId, status}` |
| GET | `/api/v1/admin/crm/assignees` | leads.view | active users who can be assigned |
| GET/POST | `/api/v1/admin/notification-rules` | settings.view / settings.manage | |
| GET/PATCH/DELETE | `/api/v1/admin/notification-rules/:id` | settings.view / settings.manage | |

`NotificationRule = { id, name, enabled, trigger: "lead.created"|"lead.status_changed", filter: { leadType?, formKey?, status? },
actions: ({type:"email", to: email[]} | {type:"webhook", url: https})[] }`. Webhooks must resolve to public IPs.
Rules run after the response (and within 60 s through the scheduler for legacy endpoints).
