/**
 * Role-based access control. Permissions are defined in code and synced to the database by
 * `scripts/sync-roles.mts` (run by `npm run db:seed`, `scripts/seed-cms.mts` and `npm run admin:create`).
 *
 * Two layers:
 *  - Granular `module.action` permissions (GRANULAR_PERMISSIONS). These are what the role matrix in
 *    /admin/roles edits and what new CMS endpoints check.
 *  - Legacy coarse keys (`content.read`, `leads.write`, …) still checked by the original modules. They are
 *    never edited directly: `withLegacy()` derives them from the granular grants whenever a role is
 *    saved, so old and new checks always agree.
 */

/* ───────────────────────── granular catalog ───────────────────────── */

export const CONTENT_MODULES = ["pages", "services", "publications", "case_studies", "testimonials", "blog", "faqs", "forms"] as const;
export const CONTENT_ACTIONS = ["view", "create", "edit", "publish", "delete"] as const;

type ModuleDef = { label: string; actions: readonly string[] };

export const PERMISSION_MODULES = {
  dashboard: { label: "Dashboard", actions: ["view"] },
  pages: { label: "Pages & page builder", actions: CONTENT_ACTIONS },
  services: { label: "Services", actions: CONTENT_ACTIONS },
  publications: { label: "Publications", actions: CONTENT_ACTIONS },
  case_studies: { label: "Case studies", actions: CONTENT_ACTIONS },
  testimonials: { label: "Testimonials", actions: CONTENT_ACTIONS },
  blog: { label: "Blog", actions: CONTENT_ACTIONS },
  faqs: { label: "FAQs", actions: CONTENT_ACTIONS },
  forms: { label: "Form builder", actions: CONTENT_ACTIONS },
  media: { label: "Media library", actions: ["view", "create", "edit", "delete"] },
  navigation: { label: "Navigation", actions: ["view", "manage"] },
  theme: { label: "Theme, animation, header & footer", actions: ["view", "manage"] },
  settings: { label: "Settings & configuration", actions: ["view", "manage"] },
  leads: { label: "Leads & CRM", actions: ["view", "edit", "assign", "export", "delete"] },
  users: { label: "Users", actions: ["manage"] },
  roles: { label: "Roles & permissions", actions: ["view", "manage"] },
  audit: { label: "Audit log", actions: ["view"] },
} as const satisfies Record<string, ModuleDef>;

export type PermissionModule = keyof typeof PERMISSION_MODULES;
type ActionsOf<M extends PermissionModule> = (typeof PERMISSION_MODULES)[M]["actions"][number];
export type GranularPermission = { [M in PermissionModule]: `${M}.${ActionsOf<M>}` }[PermissionModule];

const ACTION_TEXT: Record<string, string> = {
  view: "View",
  create: "Create",
  edit: "Edit and save drafts of",
  publish: "Publish, schedule and unpublish",
  delete: "Delete",
  manage: "Manage",
  assign: "Assign",
  export: "Export",
};

export const GRANULAR_PERMISSIONS = Object.fromEntries(
  Object.entries(PERMISSION_MODULES).flatMap(([m, def]) =>
    def.actions.map((a) => [`${m}.${a}`, `${ACTION_TEXT[a] ?? a} ${def.label.toLowerCase()}`]),
  ),
) as Record<GranularPermission, string>;

export const ALL_GRANULAR = Object.keys(GRANULAR_PERMISSIONS) as GranularPermission[];

/* ───────────────────────── legacy coarse keys ───────────────────────── */

export const LEGACY_PERMISSIONS = {
  "content.read": "Read all CMS content, including drafts (derived)",
  "content.write": "Create and edit CMS content (derived)",
  "content.publish": "Publish, unpublish and schedule content (derived)",
  "content.delete": "Delete CMS content (derived)",
  "leads.read": "See leads (derived)",
  "leads.write": "Change lead status, assign leads and add notes (derived)",
  "leads.delete": "Delete leads (derived)",
  "media.read": "Browse the media library (derived)",
  "media.write": "Upload media and edit alt text (derived)",
  "navigation.write": "Edit header and footer navigation (derived)",
  "settings.read": "Read website settings (derived)",
  "settings.write": "Change website settings (derived)",
  "audit.read": "Read the audit log (derived)",
} as const;
export type LegacyPermission = keyof typeof LEGACY_PERMISSIONS;

/** Every key stored in the permissions table. `dashboard.view`, `users.manage`, `leads.export`, `media.delete` are shared. */
export const PERMISSIONS: Record<string, string> = { ...LEGACY_PERMISSIONS, ...GRANULAR_PERMISSIONS };

export type Permission = GranularPermission | LegacyPermission;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

const contentAny = (actions: string[]) => CONTENT_MODULES.flatMap((m) => actions.map((a) => `${m}.${a}`));

/** Legacy key → granular keys that imply it (any one is enough). */
const LEGACY_DERIVATION: Record<LegacyPermission, string[]> = {
  "content.read": contentAny(["view"]),
  "content.write": contentAny(["create", "edit"]),
  "content.publish": contentAny(["publish"]),
  "content.delete": contentAny(["delete"]),
  "leads.read": ["leads.view"],
  "leads.write": ["leads.edit", "leads.assign"],
  "leads.delete": ["leads.delete"],
  "media.read": ["media.view"],
  "media.write": ["media.create", "media.edit"],
  "navigation.write": ["navigation.manage"],
  "settings.read": ["settings.view", "settings.manage"],
  "settings.write": ["settings.manage"],
  "audit.read": ["audit.view"],
};

export const isGranular = (p: string): p is GranularPermission => p in GRANULAR_PERMISSIONS;

/** Granular grants plus the legacy keys they imply (what gets stored in role_permissions). */
export function withLegacy(granular: readonly string[]): Permission[] {
  const set = new Set(granular.filter(isGranular));
  // Implied reads: anything you can change you can also see.
  for (const p of [...set]) {
    const [m, a] = p.split(".");
    if (a !== "view" && `${m}.view` in GRANULAR_PERMISSIONS) set.add(`${m}.view` as GranularPermission);
  }
  const out = new Set<Permission>(set);
  for (const [legacy, from] of Object.entries(LEGACY_DERIVATION)) {
    if (from.some((g) => set.has(g as GranularPermission))) out.add(legacy as LegacyPermission);
  }
  return [...out].sort();
}

/* ───────────────────────── system roles ───────────────────────── */

const g = (...keys: GranularPermission[]) => keys;
const contentFull = (mods: readonly string[], actions: readonly string[] = CONTENT_ACTIONS) =>
  mods.flatMap((m) => actions.map((a) => `${m}.${a}` as GranularPermission));
const READ_CONTENT = contentFull(CONTENT_MODULES, ["view"]);

export type RoleDef = {
  name: string;
  description: string;
  /** Granular grants; legacy keys are derived with withLegacy(). */
  permissions: GranularPermission[];
  locked?: boolean;
  /** Kept only so existing accounts keep working; new users should get the replacement role. */
  deprecatedFor?: string;
};

export const ROLES: Record<string, RoleDef> = {
  super_admin: {
    name: "Super Admin",
    description: "Everything, always. Can't be edited; the last super admin can't be demoted.",
    permissions: ALL_GRANULAR,
    locked: true,
  },
  admin: {
    name: "Administrator",
    description: "Full access, including users, roles and settings.",
    permissions: ALL_GRANULAR,
  },
  content_manager: {
    name: "Content Manager",
    description: "Runs content, forms, navigation and media, and works leads. Cannot manage users, roles or settings.",
    permissions: [
      ...g("dashboard.view", "navigation.view", "navigation.manage", "theme.view", "settings.view", "audit.view", "roles.view"),
      ...contentFull(CONTENT_MODULES),
      ...g("media.view", "media.create", "media.edit", "media.delete"),
      ...g("leads.view", "leads.edit", "leads.assign", "leads.export"),
    ],
  },
  editor: {
    name: "Editor",
    description: "Writes and edits content as drafts and uploads media. Cannot publish, delete or see leads.",
    permissions: [...g("dashboard.view", "media.view", "media.create", "media.edit"), ...contentFull(CONTENT_MODULES, ["view", "create", "edit"])],
  },
  marketing_manager: {
    name: "Marketing Manager",
    description: "Theme, animation, header/footer, navigation and forms; sees and exports leads; reads settings.",
    permissions: [
      ...g("dashboard.view", "theme.view", "theme.manage", "navigation.view", "navigation.manage", "settings.view"),
      ...contentFull(["forms"]),
      ...g("leads.view", "leads.export", "media.view", "media.create", "media.edit"),
      // READ_CONTENT also has forms.view, already granted above; keep each permission once.
      ...READ_CONTENT.filter((p) => p !== "forms.view"),
    ],
  },
  support_agent: {
    name: "Support Agent",
    description: "Works leads (view, update, assign) and can read content.",
    permissions: [...g("dashboard.view", "leads.view", "leads.edit", "leads.assign", "media.view"), ...READ_CONTENT],
  },
  read_only: {
    name: "Read-only",
    description: "Can look at content and settings. No personal data, no changes.",
    permissions: [...g("dashboard.view", "media.view", "settings.view", "theme.view", "navigation.view"), ...READ_CONTENT],
  },
  /** Legacy key from phase 1. The CMS migration moves its users to read_only; kept so old references resolve. */
  viewer: {
    name: "Read-only (legacy)",
    description: "Deprecated alias of Read-only. Assign “read_only” instead.",
    permissions: [...g("dashboard.view", "media.view", "settings.view", "theme.view", "navigation.view"), ...READ_CONTENT],
    deprecatedFor: "read_only",
  },
};

export type RoleKey = keyof typeof ROLES;
