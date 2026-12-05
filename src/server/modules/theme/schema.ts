/** Theme tokens: every value is a hex color, an allow-listed font, an enum or a bounded number. */
import { z } from "zod";
import { text } from "../common/validators";

export const HEX_RE = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const hex = z.string().trim().regex(HEX_RE, "Use a hex color like #1a1a1a or #1a1a1acc.").transform((v) => v.toLowerCase());

export const FONT_OPTIONS = ["Instrument Serif", "Playfair Display", "Fraunces", "Inter", "Manrope", "DM Sans"] as const;
export const COLOR_KEYS = [
  "background", "background2", "surface", "raised", "text", "text2", "muted", "accent", "accent2", "highlight", "highlight2",
  "border", "borderStrong", "buttonBg", "buttonText", "buttonHoverBg", "ivory", "ink",
] as const;

const font = z.enum(FONT_OPTIONS);
const num = (min: number, max: number, step?: number) => {
  let s = z.number().min(min, `At least ${min}.`).max(max, `At most ${max}.`);
  if (step) s = s.refine((v) => Math.abs(v / step - Math.round(v / step)) < 1e-9, `Use steps of ${step}.`) as unknown as typeof s;
  return s;
};

export const themeTokensSchema = z.strictObject({
  colors: z.strictObject(Object.fromEntries(COLOR_KEYS.map((k) => [k, hex])) as Record<(typeof COLOR_KEYS)[number], typeof hex>),
  gradients: z.strictObject({
    heroGlow: z.strictObject({ enabled: z.boolean(), color: hex, intensity: num(0, 1) }),
  }),
  typography: z.strictObject({
    headingFont: font,
    bodyFont: font,
    baseSize: num(14, 20),
    scale: num(1.1, 1.5),
    headingWeight: num(300, 700, 100),
    bodyWeight: num(300, 600, 100),
    lineHeight: num(1.3, 2),
    headingLetterSpacing: num(-0.05, 0.05),
    bodyLetterSpacing: num(-0.05, 0.05),
  }),
  layout: z.strictObject({
    containerWidth: num(1040, 1600),
    sectionSpacing: num(0.5, 2),
    radius: num(0, 24),
    buttonShape: z.enum(["square", "rounded", "pill"]),
    shadow: z.enum(["none", "soft", "medium"]),
    cardStyle: z.enum(["bordered", "filled", "plain"]),
    imageRatio: z.enum(["4:3", "16:10", "1:1", "3:4"]),
  }),
});
export type ThemeTokens = z.infer<typeof themeTokensSchema>;
export const themeMode = z.enum(["dark", "light"]);
export type ThemeMode = z.infer<typeof themeMode>;

const baseTypography: ThemeTokens["typography"] = {
  headingFont: "Playfair Display",
  bodyFont: "Inter",
  baseSize: 16,
  scale: 1.25,
  headingWeight: 400,
  bodyWeight: 400,
  lineHeight: 1.6,
  headingLetterSpacing: -0.02,
  bodyLetterSpacing: 0,
};
const baseLayout: ThemeTokens["layout"] = {
  containerWidth: 1280,
  sectionSpacing: 1,
  radius: 12,
  buttonShape: "pill",
  shadow: "soft",
  cardStyle: "bordered",
  imageRatio: "4:3",
};

/** "Midnight Editorial": the current site look. */
export const DEFAULT_DARK_TOKENS: ThemeTokens = {
  colors: {
    background: "#0b0b0f", background2: "#111118", surface: "#15151d", raised: "#1c1c26", text: "#f5f3ee", text2: "#d6d3cc",
    muted: "#8f8b85", accent: "#c8a96a", accent2: "#e2c891", highlight: "#7c6cff", highlight2: "#a99dff", border: "#ffffff1a",
    borderStrong: "#ffffff33", buttonBg: "#f5f3ee", buttonText: "#0b0b0f", buttonHoverBg: "#c8a96a", ivory: "#f5f1e8", ink: "#0b0b0f",
  },
  gradients: { heroGlow: { enabled: true, color: "#7c6cff", intensity: 0.35 } },
  typography: baseTypography,
  layout: baseLayout,
};

/** "Ivory Editorial": light variant. */
export const DEFAULT_LIGHT_TOKENS: ThemeTokens = {
  colors: {
    background: "#f7f4ee", background2: "#efeae0", surface: "#ffffff", raised: "#fbf9f5", text: "#14131a", text2: "#3a3842",
    muted: "#6f6b66", accent: "#9a7a3a", accent2: "#b8955a", highlight: "#5a4be0", highlight2: "#7c6cff", border: "#14131a1a",
    borderStrong: "#14131a33", buttonBg: "#14131a", buttonText: "#f7f4ee", buttonHoverBg: "#9a7a3a", ivory: "#f5f1e8", ink: "#0b0b0f",
  },
  gradients: { heroGlow: { enabled: false, color: "#c8a96a", intensity: 0.2 } },
  typography: baseTypography,
  layout: baseLayout,
};

export const defaultTokens = (mode: ThemeMode) => (mode === "light" ? DEFAULT_LIGHT_TOKENS : DEFAULT_DARK_TOKENS);

export const createThemeSchema = z.strictObject({ name: text(80), mode: themeMode.default("dark"), tokens: themeTokensSchema.optional() });
export const updateThemeSchema = z.strictObject({ name: text(80).optional(), mode: themeMode.optional(), tokens: themeTokensSchema.optional() });
export const duplicateThemeSchema = z.strictObject({ name: text(80).optional() });
/** Revision snapshot for entityType "theme". */
export const themeSnapshotSchema = z.strictObject({ name: text(80), mode: themeMode, tokens: themeTokensSchema });
