/**
 * Admin-side types for the advanced CMS (CMS_API_CONTRACT.md v1).
 * They mirror the JSON the backend returns. Where the backend's zod schemas exist they are the source of truth;
 * these shapes follow the contract field-for-field so the two can be swapped without UI changes.
 */
import type { AnimationSettings, FooterSettings, HeaderSettings } from "@/server/modules/appearance/schema";
import type { BlockType } from "@/server/modules/page-builder/schema";
import type { ThemeTokens } from "@/server/modules/theme/schema";
import type { ISODate, LeadStatus } from "./types";

/* ── revisions ───────────────────────────── */

export type EntityType = "page" | "service" | "publication" | "case_study" | "blog_post" | "theme" | "site_chrome" | "form";
export type RevisionState = "draft" | "scheduled" | "published" | "superseded";

export type Revision<D = Record<string, unknown>> = {
  id: string;
  entityType: EntityType;
  entityId: string;
  version: number;
  state: RevisionState;
  data?: D;
  note: string | null;
  scheduledFor: ISODate | null;
  createdBy: string | null;
  updatedBy?: string | null;
  publishedBy: string | null;
  publishedAt: ISODate | null;
  createdAt: ISODate;
  updatedAt?: ISODate;
  author?: { id: string; name: string } | null;
};

export type RevisionCompare = { a: Revision; b: Revision; changes: Record<string, { from: unknown; to: unknown }> };
export type DraftState<D = Record<string, unknown>> = { draft: Revision<D> | null; live: D };

/** Permission module that guards each versioned entity type. */
export const ENTITY_MODULE: Record<EntityType, string> = {
  page: "pages",
  service: "services",
  publication: "publications",
  case_study: "case_studies",
  blog_post: "blog",
  form: "forms",
  theme: "theme",
  site_chrome: "theme",
};

/* ── page builder ───────────────────────────── */

export type SafeUrl = string;
export type Cta = { label: string; href: SafeUrl } | null;
export type Img = { src: SafeUrl; alt: string } | null;

export type BlockStyle = {
  background: "none" | "surface" | "raised" | "ivory" | "accent-glow" | "image";
  backgroundImage?: SafeUrl | null;
  paddingTop: "none" | "sm" | "md" | "lg" | "xl";
  paddingBottom: "none" | "sm" | "md" | "lg" | "xl";
  width: "narrow" | "default" | "wide" | "full";
  align: "left" | "center";
  layout?: string;
  anchor?: string | null;
};

export type { AnimationSettings, BlockType, FooterSettings, HeaderSettings, ThemeTokens };

/** Props are validated by the server per type; the admin edits them generically through BLOCK_FIELDS. */
export type BlockProps = Record<string, unknown>;

export type Block = {
  id: string;
  type: BlockType;
  enabled: boolean;
  name?: string | null;
  style: BlockStyle;
  props: BlockProps;
};

export type BlockCatalogEntry = { type: BlockType; label: string; description: string; defaultBlock: Block };

export type BuilderPayload = {
  page: { id: string; title: string; path: string; slug: string; status: string; kind: string; publishedAt: ISODate | null; updatedAt: ISODate };
  liveBlocks: Block[];
  draft: Revision<{ blocks?: Block[] } & Record<string, unknown>> | null;
  previewUrl: string | null;
};

/* ── theme ───────────────────────────── */

export const FONT_OPTIONS = ["Instrument Serif", "Playfair Display", "Fraunces", "Inter", "Manrope", "DM Sans"] as const;
export type Font = (typeof FONT_OPTIONS)[number];

export const COLOR_KEYS = [
  "background",
  "background2",
  "surface",
  "raised",
  "text",
  "text2",
  "muted",
  "accent",
  "accent2",
  "highlight",
  "highlight2",
  "border",
  "borderStrong",
  "buttonBg",
  "buttonText",
  "buttonHoverBg",
  "ivory",
  "ink",
] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

export type ThemePreset = { id: string; name: string; mode: "dark" | "light"; tokens: ThemeTokens; isActive: boolean; isSystem: boolean; createdAt: ISODate; updatedAt: ISODate };

/* ── appearance (site_chrome) ───────────────────────────── */

export type SiteChrome = { header: HeaderSettings; footer: FooterSettings; animation: AnimationSettings };
export type AppearancePayload = { live: SiteChrome; draft: Revision<Partial<SiteChrome>> | null };

/* ── forms ───────────────────────────── */

export const FIELD_TYPES = ["text", "email", "phone", "textarea", "number", "select", "radio", "checkbox", "date", "file"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export type FormField = {
  id: string;
  key: string;
  type: FieldType;
  label: string;
  placeholder?: string | null;
  help?: string | null;
  required: boolean;
  width: "full" | "half";
  options: { label: string; value: string }[];
  validation: {
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
    pattern?: "url" | "phone" | "postal";
    accept?: "images" | "documents" | "pdf";
    maxSizeMb?: number;
  };
};

export type FormSettings = { successTitle: string; successMessage: string; submitLabel: string; notifyEmails: string[]; notifyWebhook: string | null; storeIn: "auto" };
export type FormPurpose = "contact" | "featured" | "custom";
export type CmsForm = { id: string; key: string; name: string; purpose: FormPurpose; fields: FormField[]; settings: FormSettings; status: string; createdAt: ISODate; updatedAt: ISODate };

/** Locked core fields per purpose (contract §6). They can be relabelled and reordered but not removed; these stay required. */
export const LOCKED_FIELDS: Record<FormPurpose, string[]> = { contact: ["first_name", "message", "email"], featured: ["full_name", "story", "email"], custom: [] };

export type FormSubmission = {
  id: string;
  formId: string;
  data: Record<string, unknown>;
  files?: { id: string; name?: string; filename?: string; fieldKey?: string; key?: string; size?: number; sizeBytes?: number; mimeType?: string }[] | null;
  status: LeadStatus;
  assignedTo: string | null;
  assignee?: { id: string; name: string } | null;
  attribution?: Attribution | null;
  userAgent?: string | null;
  createdAt: ISODate;
  updatedAt: ISODate;
};

/* ── media ───────────────────────────── */

export type MediaUsage = { entityType: string; entityId: string; label: string; status: string | null; field?: string | null };
export type MediaUsageResult = { count: number; usages: MediaUsage[] };

/* ── config ───────────────────────────── */

export type SiteConfig = { title: string; description: string | null; phone: string | null; address: string | null };
export type FeatureToggles = { newsletter: boolean; getFeatured: boolean; blog: boolean; testimonials: boolean; caseStudies: boolean };
export type MaintenanceConfig = { enabled: boolean; title: string; message: string; retryAfterMinutes: number };
export type ConfigPayload = { site: SiteConfig; features: FeatureToggles; maintenance: MaintenanceConfig; env?: Record<string, boolean> };

/* ── rbac ───────────────────────────── */

export type RbacCatalog = { modules: { key: string; label: string; actions: { key: string; permission: string; description: string }[] }[] };
export type RbacRole = {
  id: number;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isLocked: boolean;
  customized: boolean;
  deprecatedFor: string | null;
  permissions: string[];
  userCount: number;
};

/* ── crm ───────────────────────────── */

export type Attribution = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  referrer?: string;
  landingPage?: string;
  page?: string;
};

export type CrmLeadType = "contact" | "featured" | "newsletter" | "form";
export type LeadActivity = {
  id: string | number;
  leadType: CrmLeadType;
  leadId: string;
  actorId: string | null;
  actor?: { id: string; name: string } | null;
  kind: "created" | "status" | "assigned" | "note" | "email" | "export" | "notification";
  data: Record<string, unknown> | null;
  createdAt: ISODate;
};

export type Assignee = { id: string; name: string; email?: string };

export type NotificationAction = { type: "email"; to: string[] } | { type: "webhook"; url: string };
export type NotificationRule = {
  id: string;
  name: string;
  enabled: boolean;
  trigger: "lead.created" | "lead.status_changed";
  filter: { leadType?: CrmLeadType; formKey?: string; status?: LeadStatus };
  actions: NotificationAction[];
  createdAt?: ISODate;
  updatedAt?: ISODate;
};
