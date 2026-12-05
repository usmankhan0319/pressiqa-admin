import sanitizeHtml from "sanitize-html";

/**
 * Element ids are allowed on headings only (table-of-contents anchors), and always carry this prefix so
 * user content can't clobber ids the site or framework rely on (e.g. "__next", "main", "contact").
 */
export const USER_ID_PREFIX = "uc-";
const HEADING_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "Our Approach" / "our-approach" / "uc-our-approach" → "uc-our-approach"; anything else → dropped. */
export function headingId(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  let id = raw.trim().toLowerCase();
  if (id.startsWith(USER_ID_PREFIX)) id = id.slice(USER_ID_PREFIX.length);
  id = id.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
  return HEADING_ID_RE.test(id) ? `${USER_ID_PREFIX}${id}` : undefined;
}

const heading = (tagName: string) => (_tag: string, attribs: sanitizeHtml.Attributes) => {
  const { id, ...rest } = attribs;
  const safe = headingId(id);
  return { tagName, attribs: safe ? { ...rest, id: safe } : rest };
};

/** Allow-list for rich text written in the admin editor (blog posts, legal pages). */
export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "h2", "h3", "h4", "h5", "p", "br", "hr", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li",
      "blockquote", "code", "pre", "img", "figure", "figcaption", "table", "thead", "tbody", "tr", "th", "td", "span",
    ],
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "loading"],
      h2: ["id"],
      h3: ["id"],
      h4: ["id"],
      h5: ["id"],
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https"] },
    allowProtocolRelative: false,
    transformTags: {
      a: (tag, attribs) => {
        const external = /^https?:\/\//.test(attribs.href ?? "");
        return { tagName: "a", attribs: external ? { ...attribs, target: "_blank", rel: "noopener noreferrer" } : attribs };
      },
      h1: heading("h2"),
      h2: heading("h2"),
      h3: heading("h3"),
      h4: heading("h4"),
      h5: heading("h5"),
    },
  });
}

/**
 * Plain text fields: strip every tag. sanitize-html re-encodes `&`, `<` and `>` in the text it keeps,
 * which would store "Tom &amp; Jerry" and double-escape when React renders it, so those are decoded back.
 * The result is plain text and must be rendered escaped (as React does), never as HTML.
 */
export const plainText = (s: string) =>
  sanitizeHtml(s, { allowedTags: [], allowedAttributes: {} })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
