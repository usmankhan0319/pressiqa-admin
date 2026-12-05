/**
 * Editing metadata for the 15 page-builder block types. The server schema
 * (src/server/modules/page-builder/schema.ts) is the validator; this file only describes how to edit each prop.
 * Labels, descriptions and default props come from the catalog endpoint (GET admin/page-builder/blocks).
 */
import type { Block, BlockStyle, BlockType } from "./cms-types";

export type EntityKind = "services" | "caseStudies" | "testimonials" | "publications" | "faqs" | "blogPosts";

export type FieldDef =
  | { kind: "text"; key: string; label: string; required?: boolean; max?: number; hint?: string }
  | { kind: "textarea"; key: string; label: string; required?: boolean; max?: number; hint?: string }
  | { kind: "strings"; key: string; label: string; addLabel?: string; hint?: string; rows?: number }
  | { kind: "cta"; key: string; label: string }
  | { kind: "image"; key: string; label: string }
  | { kind: "select"; key: string; label: string; options: { value: string; label: string }[]; numeric?: boolean; when?: (p: Record<string, unknown>) => boolean }
  | { kind: "number"; key: string; label: string; min: number; max: number }
  | { kind: "entities"; key: string; label: string; entity: EntityKind; max: number; literal?: { value: string; label: string }; when?: (p: Record<string, unknown>) => boolean }
  | { kind: "items"; key: string; label: string; fields: ItemField[]; min?: number; max: number; addLabel: string; when?: (p: Record<string, unknown>) => boolean }
  | { kind: "category"; key: string; label: string; when?: (p: Record<string, unknown>) => boolean }
  | { kind: "form"; key: string; label: string }
  | { kind: "html"; key: string; label: string };

export type ItemField = { key: string; label: string; kind: "text" | "textarea" | "url" | "image"; required?: boolean };

const opts = (...v: [string, string][]) => v.map(([value, label]) => ({ value, label }));

export const BLOCK_FIELDS: Record<BlockType, FieldDef[]> = {
  hero: [
    { kind: "text", key: "eyebrow", label: "Eyebrow", max: 120 },
    { kind: "textarea", key: "heading", label: "Heading", required: true, max: 300 },
    { kind: "strings", key: "accentWords", label: "Accent words", addLabel: "Add word", hint: "Words in the heading that get the accent style.", rows: 1 },
    { kind: "textarea", key: "text", label: "Text", max: 1000 },
    { kind: "cta", key: "primaryCta", label: "Primary button" },
    { kind: "cta", key: "secondaryCta", label: "Secondary button" },
    { kind: "select", key: "visual", label: "Visual", options: opts(["none", "None"], ["image", "Image"], ["case-cards", "Case study cards"]) },
    { kind: "image", key: "image", label: "Image" },
    { kind: "entities", key: "caseStudyIds", label: "Case study cards", entity: "caseStudies", max: 6, when: (p) => p.visual === "case-cards" },
  ],
  textImage: [
    { kind: "text", key: "eyebrow", label: "Eyebrow", max: 120 },
    { kind: "textarea", key: "heading", label: "Heading", required: true, max: 300 },
    { kind: "strings", key: "paragraphs", label: "Paragraphs" },
    { kind: "image", key: "image", label: "Image" },
    { kind: "select", key: "imageSide", label: "Image side", options: opts(["right", "Right"], ["left", "Left"]) },
    { kind: "cta", key: "cta", label: "Button" },
  ],
  gallery: [
    {
      kind: "items",
      key: "images",
      label: "Images",
      min: 1,
      max: 24,
      addLabel: "Add image",
      fields: [
        { key: "src", label: "Image", kind: "image", required: true },
        { key: "alt", label: "Alt text", kind: "text" },
        { key: "caption", label: "Caption", kind: "text" },
      ],
    },
    { kind: "select", key: "columns", label: "Columns", numeric: true, options: opts(["2", "2"], ["3", "3"], ["4", "4"]) },
  ],
  servicesGrid: [
    { kind: "text", key: "heading", label: "Heading", max: 300 },
    { kind: "textarea", key: "intro", label: "Intro", max: 1000 },
    { kind: "entities", key: "serviceIds", label: "Services", entity: "services", max: 50, literal: { value: "all", label: "All published services" } },
    { kind: "select", key: "layout", label: "Layout", options: opts(["list", "List"], ["grid", "Grid"]) },
  ],
  testimonials: [
    { kind: "text", key: "heading", label: "Heading", max: 300 },
    { kind: "select", key: "mode", label: "Show", options: opts(["both", "Videos and quotes"], ["videos", "Videos only"], ["quotes", "Quotes only"]) },
    { kind: "entities", key: "testimonialIds", label: "Testimonials", entity: "testimonials", max: 50, literal: { value: "auto", label: "Automatic (approved, in display order)" } },
    { kind: "number", key: "limit", label: "Maximum shown", min: 1, max: 24 },
  ],
  publications: [
    { kind: "text", key: "heading", label: "Heading", max: 300 },
    { kind: "text", key: "caption", label: "Caption", max: 300 },
    { kind: "select", key: "source", label: "Source", options: opts(["showcase", "Verified showcase"], ["selected", "Selected publications"]) },
    { kind: "entities", key: "publicationIds", label: "Publications", entity: "publications", max: 100, when: (p) => p.source === "selected" },
    { kind: "select", key: "layout", label: "Layout", options: opts(["marquee", "Marquee"], ["grid", "Grid"]) },
  ],
  stats: [
    { kind: "text", key: "heading", label: "Heading", max: 300 },
    { kind: "select", key: "source", label: "Source", options: opts(["settings", "Site stats (Settings)"], ["custom", "Custom values"]) },
    {
      kind: "items",
      key: "items",
      label: "Stats",
      max: 12,
      addLabel: "Add stat",
      when: (p) => p.source === "custom",
      fields: [
        { key: "value", label: "Value", kind: "text", required: true },
        { key: "label", label: "Label", kind: "text", required: true },
      ],
    },
  ],
  caseStudies: [
    { kind: "text", key: "heading", label: "Heading", max: 300 },
    { kind: "textarea", key: "intro", label: "Intro", max: 1000 },
    { kind: "entities", key: "caseStudyIds", label: "Case studies", entity: "caseStudies", max: 50, literal: { value: "featured", label: "Featured case studies" } },
    { kind: "select", key: "layout", label: "Layout", options: opts(["editorial", "Editorial"], ["grid", "Grid"]) },
    { kind: "number", key: "limit", label: "Maximum shown", min: 1, max: 24 },
  ],
  faq: [
    { kind: "text", key: "heading", label: "Heading", max: 300 },
    { kind: "select", key: "source", label: "Questions", options: opts(["page", "This page's FAQs"], ["global", "Global FAQs"], ["selected", "Selected FAQs"]) },
    { kind: "entities", key: "faqIds", label: "FAQs", entity: "faqs", max: 100, when: (p) => p.source === "selected" },
  ],
  timeline: [
    { kind: "text", key: "heading", label: "Heading", max: 300 },
    {
      kind: "items",
      key: "steps",
      label: "Steps",
      min: 1,
      max: 12,
      addLabel: "Add step",
      fields: [
        { key: "title", label: "Title", kind: "text", required: true },
        { key: "text", label: "Text", kind: "textarea" },
      ],
    },
  ],
  cta: [
    { kind: "textarea", key: "heading", label: "Heading", required: true, max: 300 },
    { kind: "textarea", key: "text", label: "Text", max: 1000 },
    { kind: "cta", key: "primaryCta", label: "Primary button" },
    { kind: "cta", key: "secondaryCta", label: "Secondary button" },
  ],
  blogShowcase: [
    { kind: "text", key: "heading", label: "Heading", max: 300 },
    { kind: "select", key: "source", label: "Posts", options: opts(["latest", "Latest posts"], ["category", "From a category"], ["selected", "Selected posts"]) },
    { kind: "category", key: "categoryId", label: "Category", when: (p) => p.source === "category" },
    { kind: "entities", key: "postIds", label: "Posts", entity: "blogPosts", max: 24, when: (p) => p.source === "selected" },
    { kind: "number", key: "limit", label: "Maximum shown", min: 1, max: 12 },
  ],
  contactForm: [
    { kind: "text", key: "heading", label: "Heading", max: 300 },
    { kind: "textarea", key: "text", label: "Text", max: 1000 },
    { kind: "form", key: "formId", label: "Form" },
  ],
  logoShowcase: [
    { kind: "text", key: "heading", label: "Heading", max: 300 },
    {
      kind: "items",
      key: "logos",
      label: "Logos",
      min: 1,
      max: 40,
      addLabel: "Add logo",
      fields: [
        { key: "src", label: "Logo", kind: "image", required: true },
        { key: "alt", label: "Alt text", kind: "text" },
        { key: "href", label: "Link", kind: "url" },
      ],
    },
  ],
  richText: [{ kind: "html", key: "html", label: "Content" }],
};

/** style.layout options per type (mirrors BLOCK_LAYOUTS in the server schema). Empty = no layout variants. */
export const BLOCK_LAYOUTS: Record<BlockType, string[]> = {
  hero: ["split", "stacked"],
  textImage: ["split", "stacked"],
  gallery: ["grid", "masonry"],
  servicesGrid: [],
  testimonials: ["carousel", "grid"],
  publications: [],
  stats: ["row", "grid"],
  caseStudies: [],
  faq: ["accordion", "two-column"],
  timeline: ["vertical", "horizontal"],
  cta: ["band", "card"],
  blogShowcase: ["grid", "list"],
  contactForm: ["split", "stacked"],
  logoShowcase: ["marquee", "grid"],
  richText: ["prose", "wide"],
};

export const BLOCK_ICON: Record<BlockType, string> = {
  hero: "H",
  textImage: "T",
  gallery: "G",
  servicesGrid: "S",
  testimonials: "“",
  publications: "P",
  stats: "#",
  caseStudies: "C",
  faq: "?",
  timeline: "→",
  cta: "!",
  blogShowcase: "B",
  contactForm: "F",
  logoShowcase: "L",
  richText: "¶",
};

export const defaultStyle = (type: BlockType): BlockStyle => ({
  background: "none",
  backgroundImage: null,
  paddingTop: "lg",
  paddingBottom: "lg",
  width: "default",
  align: "left",
  ...(BLOCK_LAYOUTS[type].length ? { layout: BLOCK_LAYOUTS[type][0] } : {}),
  anchor: null,
});

/** Random block id matching the server's /^[A-Za-z0-9_-]{6,40}$/. */
export function newBlockId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `b_${Array.from(bytes, (b) => (b % 36).toString(36)).join("")}`;
}

/** One-line summary for the block list. */
export function blockSummary(b: Block): string {
  const p = b.props as Record<string, unknown>;
  for (const k of ["heading", "caption"]) if (typeof p[k] === "string" && p[k]) return (p[k] as string).slice(0, 90);
  if (b.type === "richText" && typeof p.html === "string") return p.html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 90);
  if (Array.isArray(p.images)) return `${p.images.length} image(s)`;
  if (Array.isArray(p.logos)) return `${p.logos.length} logo(s)`;
  return "";
}
