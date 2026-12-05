# Pressiqa Admin Guide

The admin dashboard at **`/admin/`** is where the team edits the website, works leads and manages media. Everything you change is saved to the database and shows on the public site on the next page load. You do not need a rebuild or a developer.

## Signing in

1. Go to `https://<your-domain>/admin/`. Without a session you are sent to **Sign in**.
2. Enter your email and password. After 5 wrong attempts from the same place, sign-in pauses for about 15 minutes. After 10 failures the account is locked for 15 minutes. The message on screen tells you how long to wait.
3. **Forgot password?** Enter your email on `/admin/forgot-password/`. If the address belongs to an admin account, a reset link arrives by email. The page always says the same thing, so it never reveals which emails have accounts. The link opens `/admin/reset-password/`.
4. **Password rules:** at least 12 characters, mixing letters with numbers or symbols. A long passphrase is best.
5. **Sign out** is in the user menu (top right). Sessions also end after a period of inactivity, when your password changes, or when an administrator deactivates you.

The admin is never indexed by search engines (`noindex`) and its pages are never cached.

## Roles

| Role | Can do | Cannot do |
|---|---|---|
| **Administrator** | Everything, including users, roles and settings | — |
| **Content Manager** | Create, edit, publish, schedule and delete content. Manage navigation and media. Read, work and export leads. Read settings and the audit log | Manage users, change settings, delete leads |
| **Editor** | Write and edit drafts, upload media and edit alt text. New FAQs they add start hidden | Publish, schedule, archive or delete content, edit anything that is already live (published or scheduled pages, approved testimonials, visible FAQs), verify publications, approve testimonials, see leads |
| **Read-only** | Look at content, media and settings | Change anything or see leads |

The admin hides or disables anything your role cannot do. The server checks every request too, so hiding a button is never the only safeguard. If you open a page your role can't access, you land on the dashboard with a notice.

## The workspace

- **Sidebar:** Overview, Content (Pages, Services, Publications, Case Studies, Testimonials, Blog, FAQs), Leads, Media, Site (Navigation, Settings) and Admin (Users, Audit log). Collapse it with the button at the bottom; your choice is remembered. On phones it opens as a drawer from the menu button.
- **Top bar:** breadcrumb trail plus the user menu (Account, View website, Sign out).
- **Lists:** search (it waits until you stop typing), filters, sort by clicking a column header, and pagination. Row actions are **View on site** (published items only), **Edit** and **Delete**.
- **Editors:** **Save changes** stays disabled until something changes. "Unsaved changes" appears next to it while you have edits, and the browser warns you if you try to leave with unsaved edits. Validation problems are shown under each field.

## Dashboard

The dashboard shows:

- Lead counts (total and new), contact submissions, Get Featured applications and subscribers.
- Published articles, services and case studies, plus open drafts.
- A 30-day page-view chart and the most-viewed pages. These are first-party, cookie-less counts with no personal data.
- Recent leads (only if you can read leads), recently updated content and an activity timeline (only if you can read the audit log).

Quick actions start a new post, start a new case study or open new leads.

## Content: shared fields

Pages, services, publications, case studies and blog posts share these fields:

- **Title and slug:** the slug follows the title until you edit it yourself. Use lowercase letters, numbers and single hyphens. Changing the slug of a published item changes its public URL.
- **Hero:** eyebrow (short label above the headline), subtitle, hero image and hero stats. Use only figures you can verify.
- **Page sections:** the body of the page, rendered in order. Each section has:
  - a heading and intro paragraphs
  - items, each with a title, level, text paragraphs, image, link and stat
  - images, stats (value + label), an optional call-to-action button and a style class

  Add, remove, expand and reorder sections with the arrows. **Advanced: edit JSON** shows the raw JSON. It is applied only while it is valid, and errors are shown inline. Empty rows (blank stats, images or CTA) are dropped when you save.
- **Publishing:**
  - **Draft:** not public.
  - **Published:** live. A future publish date keeps it hidden until then.
  - **Scheduled:** goes live automatically at the publish date.
  - **Archived:** hidden but kept.

  Only Content Managers and Administrators can change status. Editors see the control disabled with an explanation, and their saves keep the item as it is.
- **Search & social:** SEO title (aim for 30–60 characters) and meta description (aim for 120–160). Counters turn green in the ideal range. The share image (og:image) works best at 1200×630. A live Google-style preview shows how the result will look.
- **Images:** every image field has **Choose**, which opens the Media Picker. From there you can browse or search the library, upload, or paste a URL (https:// or a site path such as `/media/...`).

## Pages

Static pages (home, about, contact, legal) and the **industry** and **location** landing pages. Filter the list by kind.

- **Kind and public path:** for new pages the path follows the kind and slug: `/slug/`, `/industries/slug/` or `/locations/slug/`. Edit it to set a custom path. It must start and end with `/`. The home page is `/`.
- **Body:** a rich-text editor for long-form legal pages (privacy policy, terms). Leave it empty for section-based pages.

## Services

Each service has:

- A **name** (short, for cards and menus) and a **summary**.
- An optional icon key and a card image.
- A **Featured** toggle.

Use **Reorder** on the list to drag services, or move them with the arrows, then **Save order**. That order is used on the site. Public URL: `/services/<slug>/`.

## Publications

Media outlets have:

- A name, website, description and logo. Logos should be PNG or WebP on a dark background; SVG is not accepted.
- An optional "get featured in …" landing page at `/magazines/<slug>/`.

**The verified rule:** the public "featured in" strip shows only publications that are both **Verified** and **Show in showcase**. Mark an outlet verified only when client coverage has actually been published there. Only Content Managers and Administrators can change verification. A publication in the showcase but not verified is listed as "Hidden until verified". Reorder works like services.

## Case studies

Each case study has:

- Client name and role, category and industry.
- **Results**: value + label pairs, such as `12` / `Tier-1 features`.
- The **publications** the client was featured in, picked from your publications list.
- A **Featured** toggle.

Public URL: `/case-studies/<slug>/`.

**The factual-only rule:** enter only verified, factual outcomes the client has approved. That means real publications, real figures and real quotes. Never enter estimates, projections or invented results. The editor shows this reminder at the top.

## Testimonials

Each testimonial has:

- The author's name, title and company.
- A **quote** and/or **video URL**. At least one is required.
- A video poster, company logo and avatar.
- An optional linked case study.

**Approval:** new testimonials are hidden until approved. Content Managers and Administrators can approve or hide one from the list with the Approve/Hide button, or in the editor with the **Approved** toggle. Only approved testimonials appear on the site. Publish only testimonials the client agreed to share, in their own words. Reorder sets the display order.

## Blog

**Drafting:**

- Write in the rich-text editor. The toolbar has H2/H3, bold, italic, bulleted and numbered lists, quote, link, image (from the Media Picker), and undo/redo.
- Add an **excerpt**. It appears on cards and is the default meta description.
- Pick a **category**, add **tags**, set the author name and image, and the read time. The editor suggests a read time from the word count.
- **Tags:** type a tag and press Enter or comma. Existing tags are suggested; new ones are created when you save.

**Publishing and scheduling:**

- To publish now, set the status to Published.
- To schedule, set the status to **Scheduled** and pick a **Publish on** date and time (your local timezone). The post appears automatically when that time passes.
- An article needs body text before it can be published or scheduled.

The public URL is `/blog/<slug>/`.

**Categories & tags:** manage these at **Blog → Categories & tags** (`/admin/blog/taxonomy/`). You can add, rename and delete them inline.

## FAQs

Each FAQ has a question, an answer (plain text) and an **owner**:

- **Global:** shows on the home page.
- **A specific item:** a page, service, publication, case study or blog post. Pick which one.

Hidden FAQs stay in the admin but are not shown. To reorder a group, filter the list by owner type, then use **Reorder**.

## Leads

Only roles with lead access can see this section. Leads contain personal data, so handle them carefully.

- **Tabs:**
  - **Contact:** contact-form submissions.
  - **Get Featured:** applications.
  - **Newsletter:** subscribers. These also have a Subscribed/Unsubscribed filter.
- **Workflow:**
  - Status moves **New → Contacted → Qualified → In Progress → Converted** (or **Closed**).
  - Open a lead to see every field, change its status and assign it to a teammate. Assignment is available to those who manage users; others see the current assignee.
  - Add notes; the timeline records who wrote what and when.
- **Finding leads:** search, status filter, a date range (from/to), sortable columns and pagination.
- **Export:** **Export CSV** downloads the current tab with the filters you have applied. Only roles with export permission see this button. Exports are recorded in the audit log.
- **Deleting:** only roles with lead-delete permission can delete a lead, and you are asked to confirm first.

## Media

The media page is a grid with previews. You can:

- Search, and filter by folder and type (image/document).
- **Upload** by dragging files onto the drop zone or clicking browse. You can add several files at once and each shows progress. Choose a target folder first if you like.
- Click a file to open its details. There you can edit the **alt text** (describe the image for screen readers and SEO), file name and folder, **copy the URL**, or **delete** it (with confirmation).

**Upload rules:**

| Type | Formats | Max size |
|---|---|---|
| Images | JPG, PNG, WebP, AVIF, GIF | 10 MB |
| Documents | PDF, DOCX, XLSX, PPTX, TXT, CSV | 20 MB |

SVG is **not** allowed because it can carry scripts. Files are checked in the browser and again on the server, which also checks the file contents.

## Navigation

Header and footer menus are shown as trees.

- **Add, edit or add child:** set the label, link (href), description, group label (for grouping inside a dropdown), parent, **Visible** and **CTA** (styled as a button).
- **Reorder:** use the arrows within a level, then **Save order**.
- **Change parent:** edit the item and pick a new parent. Deleting an item also deletes its children, and you are warned first.

## Settings

Settings has one card per key:

| Card | Contains |
|---|---|
| Brand | Brand details |
| Contact | Including offices and the team list |
| Social links | |
| Stats | |
| CTA | Including the final call-to-action title and button |
| Footer | |
| SEO defaults | |
| Analytics | IDs |
| Lead notification emails | Always private |

- Each card saves on its own.
- **Public/private:** each card shows whether it is public (sent to the website) or private.
- **Permissions:** without settings-write permission the forms are read-only.

## Users

Only Administrators can open Users.

- **Add a user:** enter their name, email, **role** and an initial password that follows the password rules. Share the password securely and ask them to change it from **Account**.
- **Change role:** pick a new role inline; you are asked to confirm.
- **Deactivate:** this signs the user out everywhere and blocks sign-in. **Reactivate** restores access.
- **Locked accounts:** a locked account (too many failed sign-ins) can be unlocked.
- **Your own account:** you cannot change your own role or deactivate yourself.
- **Roles:** the Roles card lists what each role can do.

## Account

Your profile shows your name, email, role and permissions. To change your password:

1. Enter your current password.
2. Enter a new password (at least 12 characters, letters plus numbers or symbols).
3. Save.

Other sessions may be signed out. If yours ends, sign in again with the new password.

## Audit log

Roles with audit access can open the audit log. It records:

- Sign-ins and failed sign-ins.
- Every create, update, delete and publish.
- Role changes and exports.

You can filter by actor, entity type, action and date range. Expand a row to see exactly what changed (before → after).

## Advanced CMS

The advanced CMS adds visual page building, drafts with preview and scheduling, a theme studio, animation and header/footer controls, a form builder, richer media, configuration switches, a role matrix and CRM tools. Everything here is saved on the server and validated there; the admin only hides buttons your role can't use.

### Drafts, preview, publish and schedule

Pages, services, publications, case studies, blog posts, themes, forms and the site header/footer/animation ("site chrome") all use the same workflow. The action bar at the top of each of these screens shows where you stand: **Matches live**, **Unpublished draft**, **Scheduled …** or **Unsaved changes**.

- **Save draft** stores your changes in a single open draft. Visitors keep seeing the live version. Saving again updates the same draft.
- **Preview** opens the public page in a new tab showing the draft. Only signed-in admins with view rights can see it; a "Preview — not published" bar appears at the top with an **Exit** button. If you have unsaved edits, Preview saves the draft first.
- **Publish** (publishers only) makes the draft live straight away. You are asked to confirm.
- **Schedule** (publishers only) picks a future date and time (your local timezone). The draft goes live automatically within about a minute of that time. **Unschedule** turns it back into a normal draft.
- **Discard draft** throws away the unpublished changes; the live version is untouched.
- Editors without publish rights can save drafts and preview; a note under the bar tells them to ask a publisher.

**History** opens the version list: version number, state (Draft, Scheduled, Published, Superseded), author, date and note. Tick two versions to see a **diff summary** of which fields changed (old value → new value). **Restore** copies an old version into the draft. It never publishes by itself: review it, then publish.

### Page builder

Open a page and click **Open page builder** (or go to `/admin/pages/<id>/builder/`). The screen has three columns: the block list, the selected block's properties, and a live draft preview.

- **Add** opens the block picker with the 15 block types: Hero, Text + image, Gallery, Services, Testimonials, Publications, Stats, Case studies, FAQ, Timeline / process, Call to action, Blog posts, Form, Logos and Rich text. Each has a short description. The new block is inserted after the selected one. A page holds at most 60 blocks.
- **Reorder** by dragging a block by its grip handle. Keyboard: focus the grip, press **Space** to pick the block up, **↑/↓** to move it, **Space** again to drop (Esc cancels). **Alt+↑/↓** moves it directly. Screen readers announce each move.
- **Hide/Show** keeps a block in the page but stops it rendering. **Duplicate** copies it right below. **Remove** deletes it from the draft (restore from History if needed).
- **Content** tab: the block's fields. Image fields open the Media Picker. Lists (gallery images, stats, steps, logos) have add/remove/reorder controls. Services, case studies, testimonials, publications, FAQs and posts are picked from searchable lists; where offered you can instead choose "All", "Automatic" or "Featured".
- **Style** tab: background (none, surface, raised, ivory, accent glow or image), space above/below, width, alignment, a layout variant where the block has one, and an optional anchor for links such as `/page/#pricing`. These map to fixed site styles; no custom CSS is possible.
- **Block name** is only for you, to find blocks in the list.
- **Autosave draft** (on by default) saves the draft two seconds after you stop typing, and the preview reloads after each save. Turn it off to save manually with **Save draft**. If the server rejects a block, it is outlined in red with the problem listed above its fields; autosave pauses until you fix it.
- **Page settings**: change the public path (saved into the draft, so the URL changes when you publish; the server refuses a path already in use), **Duplicate as draft** to a new path, and **Unpublish** or **Archive** a live page.
- A page with no blocks still shows its older section layout on the site. Once blocks are published, the builder controls the page.

### Theme Studio

**Appearance → Theme Studio** (`/admin/theme/`). The left column lists presets with a colour swatch, light/dark icon and **Active**/**System** badges. With theme permission you can create a preset (from the default dark or light tokens), duplicate, rename, activate, and delete presets that are neither system nor active.

The editor edits the selected preset as a draft:

- **Mode**: dark or light base.
- **Colours**: 18 colour tokens plus the hero glow (on/off, colour, intensity). Values must be hex (`#rrggbb` or `#rrggbbaa`). Text/background pairs are checked against WCAG AA and low-contrast pairs get a warning under the field.
- **Typography**: heading and body fonts from the allowed list (Instrument Serif, Playfair Display, Fraunces, Inter, Manrope, DM Sans) with samples, base size, type scale, weights, line height and letter spacing.
- **Layout**: container width, section spacing, corner radius, button shape, shadows, card style and image ratio.

The preview on the right shows the public site in draft mode and receives your unsaved changes as you make them. **Publish & activate** makes the preset live and active for every visitor.

### Animation

**Appearance → Animation** (`/admin/appearance/animation/`): turn animations on or off, set the speed (0.5× to 2×) and easing, choose the entrance and hover effects, and switch individual effects (reveal on scroll, hero reveal, parallax, counting numbers, logo marquee, page transitions). **Turn off on phones** disables the heavier effects on small screens. Visitors who ask their device for reduced motion never get animations. Save a draft to see it in the preview, then publish.

### Header & footer

**Appearance → Header & Footer** (`/admin/appearance/header-footer/`):

- **Header**: logo (or text wordmark), alt text, logo size, header height, background (transparent, solid or frosted), sticky behaviour, mobile menu style and the call-to-action button (label, link, on/off).
- **Footer**: logo, description, number of link columns, background, which parts show (newsletter, offices, contacts, social, legal links, large wordmark), copyright line and up to 10 legal links.

Header, footer and animation are one draft ("site chrome"): publishing any of them publishes all three. The **Menus** editor below the form is the same as the Navigation screen; menu changes save immediately and are not part of the draft.

### Media library upgrades

- Cards show a thumbnail, the version (after a replacement) and how many places use the file. Filter by **tag** as well as search, folder and type.
- In the file details: **Upload new version** replaces the file while keeping its id and URL, so every page using it updates (an image must be replaced by an image, a document by a document). **Tags** can be added and removed. **Where it is used** lists every page, item, setting or theme that references the file, with links.
- **Delete** is blocked when published content still uses the file; replace it or remove those references first. The Media Picker now inserts the versioned URL, so browsers fetch the new file after a replacement.

### Forms, configuration, roles and CRM

These screens are listed in the sidebar for roles that can use them:

- **Forms** (Site → Forms): build forms from 10 field types with required flags, validation, success messages and notification e-mails/webhook, and review submissions. The Contact and Get Featured forms keep their core fields.
- **Configuration** (Site → Configuration): site details, feature switches (newsletter, Get Featured, blog, testimonials, case studies) and maintenance mode. Secrets such as SMTP or database passwords are never entered here; they live in the server environment.
- **Roles & Permissions** (Admin): the permission matrix of roles × module actions. Super Admin can't be edited, and nobody can grant a permission they don't have.
- **Leads** now show an activity timeline, assignment, the visitor's source (UTM, referrer, landing page), and **Notification Rules** (Leads → Notification Rules) send e-mails or webhooks when leads arrive or change status.

### Permissions in the advanced CMS

Each screen follows `module.action` permissions: for example `pages.edit` to save page drafts, `pages.publish` to publish or schedule them, `pages.create` to duplicate pages, `theme.view`/`theme.manage` for Theme Studio, Animation and Header & Footer, `media.edit` to replace files and edit tags, `media.delete` to delete. Controls you can't use are hidden or disabled, and the server checks every request regardless.
