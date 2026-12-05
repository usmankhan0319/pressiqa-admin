/**
 * Admin-side entity types. They mirror the JSON the REST API returns: Drizzle field names (camelCase),
 * timestamps serialized as ISO strings. The admin app has no database code: the three JSON shapes below
 * are copied from the backend's `src/db/schema.ts` (keep them in sync by hand).
 */
import type { Permission } from "@/server/permissions";

export type { Permission };

/** Structured content block (backend `src/db/schema.ts` ContentItem). */
export type ContentItem = {
  title: string;
  level: string;
  text: string[];
  image: string | null;
  href: string | null;
  stat: string | null;
};
/** Backend `src/db/schema.ts` ContentSection. */
export type ContentSection = {
  heading: string;
  intro: string[];
  items: ContentItem[];
  images: string[];
  cta: { label: string; href: string } | null;
  stats: { value: string; label: string }[];
  cls: string;
};
/** Backend `src/db/schema.ts` StatValue. */
export type StatValue = { value: string; label: string };

export type ISODate = string;
export type ContentStatus = "draft" | "scheduled" | "published" | "archived";
export type PageKind = "page" | "industry" | "location";
export type LeadStatus = "new" | "contacted" | "qualified" | "in_progress" | "converted" | "closed";
export type LeadType = "contact" | "featured" | "newsletter";
export type NavMenu = "header" | "footer";

export const CONTENT_STATUSES: ContentStatus[] = ["draft", "scheduled", "published", "archived"];
export const LEAD_STATUSES: LeadStatus[] = ["new", "contacted", "qualified", "in_progress", "converted", "closed"];
export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  in_progress: "In Progress",
  converted: "Converted",
  closed: "Closed",
};

export type PageMeta = { page: number; pageSize: number; total: number; totalPages: number };

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: { key: string; name: string };
  permissions: Permission[];
};

/** Columns shared by pages, services, publications, case studies and blog posts. */
export type DocumentBase = {
  id: string;
  slug: string;
  title: string;
  eyebrow: string | null;
  subtitle: string | null;
  heroImage: string | null;
  heroStats: StatValue[];
  sections: ContentSection[];
  seoTitle: string | null;
  seoDescription: string | null;
  ogImage: string | null;
  status: ContentStatus;
  publishedAt: ISODate | null;
  sortOrder: number;
  createdBy?: string | null;
  updatedBy?: string | null;
  createdAt: ISODate;
  updatedAt: ISODate;
  deletedAt?: ISODate | null;
};

export type Page = DocumentBase & { kind: PageKind; path: string; bodyHtml: string | null };

export type Service = DocumentBase & {
  name: string;
  summary: string | null;
  icon: string | null;
  cardImage: string | null;
  isFeatured: boolean;
};

export type Publication = DocumentBase & {
  name: string;
  description: string | null;
  logoUrl: string | null;
  websiteUrl: string | null;
  isVerified: boolean;
  showInShowcase: boolean;
};

export type CaseStudy = DocumentBase & {
  clientName: string;
  clientRole: string | null;
  category: string | null;
  industry: string | null;
  results: StatValue[];
  isFeatured: boolean;
  /** Linked publication ids. The API may return them as `publicationIds` or as `publications`. */
  publicationIds?: string[];
  publications?: ({ id: string; name?: string } | { publicationId: string; publication?: { id: string; name: string } })[];
};

export type BlogCategory = { id: number; name: string; slug: string; description: string | null; createdAt?: ISODate; updatedAt?: ISODate };
export type BlogTag = { id: number; name: string; slug: string; createdAt?: ISODate };

export type BlogPost = DocumentBase & {
  excerpt: string | null;
  contentHtml: string;
  categoryId: number | null;
  authorName: string | null;
  authorImage: string | null;
  readMinutes: number | null;
  category?: BlogCategory | null;
  /** Tag ids; the API may return `tagIds` or `tags` (objects or join rows). */
  tagIds?: number[];
  tags?: (BlogTag | { tagId: number; tag?: BlogTag })[];
};

export type Testimonial = {
  id: string;
  authorName: string;
  authorTitle: string | null;
  company: string | null;
  quote: string | null;
  videoUrl: string | null;
  posterUrl: string | null;
  logoUrl: string | null;
  avatarUrl: string | null;
  category: string | null;
  caseStudyId: string | null;
  isApproved: boolean;
  sortOrder: number;
  createdAt: ISODate;
  updatedAt: ISODate;
};

export type FaqOwnerType = "global" | "page" | "service" | "publication" | "case_study" | "blog_post";
export type Faq = {
  id: string;
  question: string;
  answer: string;
  ownerType: FaqOwnerType;
  ownerId: string | null;
  sortOrder: number;
  isVisible: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
};

export type NavigationItem = {
  id: string;
  menu: NavMenu;
  label: string;
  href: string;
  description: string | null;
  parentId: string | null;
  groupLabel: string | null;
  sortOrder: number;
  isVisible: boolean;
  isCta: boolean;
  children?: NavigationItem[];
  createdAt?: ISODate;
  updatedAt?: ISODate;
};

export type WebsiteSetting = { key: string; value: unknown; isPublic: boolean; updatedBy?: string | null; updatedAt?: ISODate };

type LeadBase = {
  id: string;
  status: LeadStatus;
  assignedTo: string | null;
  sourcePage: string | null;
  userAgent: string | null;
  createdAt: ISODate;
  updatedAt: ISODate;
};

export type ContactLead = LeadBase & {
  firstName: string;
  lastName: string | null;
  email: string;
  phone: string | null;
  company: string | null;
  service: string | null;
  budget: string | null;
  message: string;
};

export type FeaturedLead = LeadBase & {
  fullName: string;
  email: string;
  phone: string | null;
  company: string | null;
  jobTitle: string | null;
  website: string | null;
  targetPublications: string[];
  story: string;
  budget: string | null;
  timeline: string | null;
};

export type NewsletterLead = {
  id: string;
  email: string;
  status: "subscribed" | "unsubscribed";
  leadStatus: LeadStatus;
  source: string | null;
  consentAt: ISODate;
  unsubscribedAt: ISODate | null;
  createdAt: ISODate;
  updatedAt: ISODate;
  assignedTo?: string | null;
};

export type AnyLead = ContactLead | FeaturedLead | NewsletterLead;

export type LeadNote = {
  id: string;
  leadType: LeadType;
  leadId: string;
  authorId: string | null;
  author?: { id: string; name: string } | null;
  authorName?: string | null;
  body: string;
  createdAt: ISODate;
};

export type MediaAsset = {
  id: string;
  storageKey: string;
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  altText: string | null;
  folder: string;
  uploadedBy: string | null;
  /** Public URL; falls back to /media/<storageKey> when the API omits it. */
  url?: string;
  /** Advanced CMS media fields (contract §7). Optional so older responses still type-check. */
  version?: number;
  thumbnailKey?: string | null;
  thumbnailUrl?: string | null;
  versionedUrl?: string | null;
  tags?: string[];
  usageCount?: number;
  checksum?: string | null;
  createdAt: ISODate;
  updatedAt: ISODate;
};

export type Role = { id: number; key: string; name: string; description: string | null; permissions?: string[] };

export type UserRow = {
  id: string;
  email: string;
  name: string;
  roleId: number;
  role?: { id?: number; key: string; name: string } | null;
  isActive: boolean;
  lastLoginAt: ISODate | null;
  lockedUntil?: ISODate | null;
  createdAt: ISODate;
  updatedAt?: ISODate;
};

export type AuditLog = {
  id: number;
  actorId: string | null;
  actor?: { id: string; name: string; email?: string } | null;
  actorName?: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string | null;
  changes: unknown;
  ip?: string | null;
  createdAt: ISODate;
};

/** GET /api/v1/admin/dashboard (see src/server/modules/dashboard/service.ts). Blocks the user may not see are null. */
export type DashboardData = {
  leads?: Partial<Record<LeadType, { total: number; new: number }>>;
  content?: Partial<{
    publishedPosts: number;
    publishedServices: number;
    publishedCaseStudies: number;
    publishedPublications: number;
    publishedPages: number;
    drafts: number;
  }>;
  subscribers?: number;
  recentLeads?: { id: string; type: LeadType; name: string | null; email: string | null; status: string; createdAt: ISODate }[] | null;
  recentContent?: { id: string; type: "page" | "service" | "publication" | "case_study" | "blog_post" | string; title: string; slug: string; status: string; updatedAt: ISODate }[] | null;
  recentActivity?: { id: number; action: string; entityType: string; entityId: string | null; summary: string | null; createdAt: ISODate; actorName: string | null }[] | null;
  pageViews?: { days: number; total: number; perDay: { date: string; views: number }[]; topPaths: { path: string; views: number }[] } | null;
};
