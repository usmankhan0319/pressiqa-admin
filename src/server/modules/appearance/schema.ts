/** Header, footer and animation settings (versioned together as the `site_chrome` revision entity). */
import { z } from "zod";
import { optText, optUrl, text, url } from "../common/validators";

const int = (min: number, max: number) => z.number().int().min(min, `At least ${min}.`).max(max, `At most ${max}.`);

export const animationSchema = z.strictObject({
  enabled: z.boolean(),
  durationScale: z.number().min(0.5).max(2),
  easing: z.enum(["quint", "cubic", "linear", "spring-soft"]),
  entrance: z.enum(["fade-up", "fade", "scale", "blur", "none"]),
  hover: z.enum(["lift", "glow", "underline", "none"]),
  scrollReveal: z.boolean(),
  pageTransitions: z.boolean(),
  parallax: z.boolean(),
  heroReveal: z.boolean(),
  counters: z.boolean(),
  marquee: z.boolean(),
  disableOnMobile: z.strictObject({ parallax: z.boolean(), scrollReveal: z.boolean(), counters: z.boolean() }),
});

export const headerSchema = z.strictObject({
  logoUrl: optUrl.transform((v) => v ?? null),
  logoAlt: text(120),
  logoWidth: int(40, 400),
  logoHeight: int(16, 200),
  showWordmark: z.boolean(),
  background: z.enum(["transparent", "solid", "blur"]),
  height: int(56, 96),
  sticky: z.enum(["always", "on-scroll-up", "never"]),
  ctaLabel: text(40),
  ctaHref: url,
  showCta: z.boolean(),
  mobileMenu: z.enum(["fullscreen", "drawer"]),
});

export const footerSchema = z.strictObject({
  logoUrl: optUrl.transform((v) => v ?? null),
  description: optText(1000).transform((v) => v ?? null),
  columns: int(2, 5),
  show: z.strictObject({
    newsletter: z.boolean(),
    offices: z.boolean(),
    contacts: z.boolean(),
    social: z.boolean(),
    legal: z.boolean(),
    wordmark: z.boolean(),
  }),
  background: z.enum(["night", "surface", "ivory"]),
  copyright: optText(200).transform((v) => v ?? null),
  legalLinks: z.array(z.strictObject({ label: text(60), href: url })).max(10),
});

export type AnimationSettings = z.infer<typeof animationSchema>;
export type HeaderSettings = z.infer<typeof headerSchema>;
export type FooterSettings = z.infer<typeof footerSchema>;

export const DEFAULT_ANIMATION: AnimationSettings = {
  enabled: true,
  durationScale: 1,
  easing: "quint",
  entrance: "fade-up",
  hover: "lift",
  scrollReveal: true,
  pageTransitions: false,
  parallax: true,
  heroReveal: true,
  counters: true,
  marquee: true,
  disableOnMobile: { parallax: true, scrollReveal: false, counters: false },
};

export const DEFAULT_HEADER: HeaderSettings = {
  logoUrl: null,
  logoAlt: "Shehriqa",
  logoWidth: 132,
  logoHeight: 32,
  showWordmark: true,
  background: "blur",
  height: 72,
  sticky: "always",
  ctaLabel: "Get Featured",
  ctaHref: "/get-featured/",
  showCta: true,
  mobileMenu: "fullscreen",
};

export const DEFAULT_FOOTER: FooterSettings = {
  logoUrl: null,
  description: null,
  columns: 4,
  show: { newsletter: true, offices: true, contacts: true, social: true, legal: true, wordmark: false },
  background: "night",
  copyright: null,
  legalLinks: [],
};

export const APPEARANCE_SECTIONS = { header: headerSchema, footer: footerSchema, animation: animationSchema } as const;
export type AppearanceSection = keyof typeof APPEARANCE_SECTIONS;
/** website_settings keys holding the live values. */
export const APPEARANCE_SETTING_KEYS: Record<AppearanceSection, string> = { header: "site_header", footer: "site_footer", animation: "animation" };

/** Revision snapshot for entityType "site_chrome" (navigation is recorded for history only, never applied). */
export const siteChromeSnapshotSchema = z.strictObject({
  header: headerSchema,
  footer: footerSchema,
  animation: animationSchema,
  navigation: z.array(z.record(z.string(), z.unknown())).max(2000).optional(),
});
export type SiteChromeSnapshot = z.infer<typeof siteChromeSnapshotSchema>;

export const putAppearanceSchema = z.strictObject({ value: z.unknown(), note: optText(500) });
