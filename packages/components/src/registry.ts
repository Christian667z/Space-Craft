import {
  createElement,
  type Element,
  type ElementType,
  type ResponsiveStyles,
} from "@spacecraft/studio-core";
import { ICONS } from "./icons.js";

export type PropField =
  | {
      key: string;
      label: string;
      kind: "text" | "textarea" | "url";
      placeholder?: string;
    }
  | {
      key: string;
      label: string;
      kind: "select";
      options: { value: string; label: string }[];
    }
  | {
      key: string;
      label: string;
      kind: "number";
      min?: number;
      max?: number;
    }
  | {
      key: string;
      label: string;
      kind: "list";
      itemFields: { key: string; label: string; kind: "text" | "url" }[];
    };

export type ComponentDefinition = {
  type: ElementType;
  name: string;
  category: "structure" | "text" | "media" | "component" | "shape";
  glyph: string;
  fields: PropField[];
  defaultProps: Record<string, unknown>;
  defaultStyles: ResponsiveStyles;
  container?: boolean;
};

export const registry: Partial<Record<ElementType, ComponentDefinition>> = {
  section: {
    type: "section",
    name: "Section",
    category: "structure",
    glyph: "▦",
    fields: [],
    container: true,
    defaultProps: {},
    defaultStyles: { base: { padding: "64px 24px", display: "block" } },
  },
  container: {
    type: "container",
    name: "Container",
    category: "structure",
    glyph: "▭",
    fields: [],
    container: true,
    defaultProps: {},
    defaultStyles: {
      base: {
        maxWidth: "1120px",
        margin: "0 auto",
        padding: "0 24px",
        display: "block",
      },
    },
  },
  heading: {
    type: "heading",
    name: "Heading",
    category: "text",
    glyph: "H",
    fields: [
      { key: "text", label: "Text", kind: "textarea" },
      {
        key: "level",
        label: "Level",
        kind: "select",
        options: [
          { value: "1", label: "H1" },
          { value: "2", label: "H2" },
          { value: "3", label: "H3" },
        ],
      },
    ],
    defaultProps: { text: "Your headline", level: "2" },
    defaultStyles: {
      base: { fontSize: "40px", fontWeight: 700, lineHeight: "1.1", margin: "0" },
    },
  },
  text: {
    type: "text",
    name: "Text",
    category: "text",
    glyph: "¶",
    fields: [{ key: "text", label: "Text", kind: "textarea" }],
    defaultProps: { text: "Write something amazing here." },
    defaultStyles: {
      base: {
        fontSize: "16px",
        lineHeight: "1.6",
        color: "#33333A",
        margin: "0",
      },
    },
  },
  button: {
    type: "button",
    name: "Button",
    category: "text",
    glyph: "⬭",
    fields: [
      { key: "label", label: "Label", kind: "text" },
      { key: "href", label: "Link", kind: "url", placeholder: "https://" },
    ],
    defaultProps: { label: "Click me", href: "#" },
    defaultStyles: {
      base: {
        display: "inline-block",
        backgroundColor: "#F42902",
        color: "#FFFFFF",
        padding: "12px 24px",
        borderRadius: "999px",
        fontWeight: 600,
        textDecoration: "none",
      },
    },
  },
  image: {
    type: "image",
    name: "Image",
    category: "media",
    glyph: "◉",
    fields: [
      { key: "src", label: "Image URL", kind: "url", placeholder: "https://…" },
      { key: "alt", label: "Alt text", kind: "text" },
    ],
    defaultProps: { src: "", alt: "" },
    defaultStyles: {
      base: { width: "100%", maxWidth: "640px", objectFit: "cover" },
    },
  },
  divider: {
    type: "divider",
    name: "Divider",
    category: "shape",
    glyph: "—",
    fields: [],
    defaultProps: {},
    defaultStyles: {
      base: {
        width: "100%",
        marginTop: "24px",
        marginBottom: "24px",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: "rgba(17, 17, 20, 0.15)",
      },
    },
  },
  spacer: {
    type: "spacer",
    name: "Spacer",
    category: "shape",
    glyph: "␣",
    fields: [],
    defaultProps: {},
    defaultStyles: { base: { height: "48px" } },
  },
  nav: {
    type: "nav",
    name: "Navbar",
    category: "structure",
    glyph: "☰",
    fields: [
      { key: "brand", label: "Brand", kind: "text" },
      {
        key: "links",
        label: "Links",
        kind: "list",
        itemFields: [
          { key: "label", label: "Label", kind: "text" },
          { key: "href", label: "URL", kind: "url" },
        ],
      },
    ],
    defaultProps: {
      brand: "Brand",
      links: [
        { label: "Home", href: "#" },
        { label: "About", href: "#" },
        { label: "Contact", href: "#" },
      ],
    },
    defaultStyles: {
      base: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "16px",
        padding: "18px 32px",
        backgroundColor: "#FDFDFF",
      },
    },
  },
  footer: {
    type: "footer",
    name: "Footer",
    category: "structure",
    glyph: "▁",
    fields: [
      { key: "text", label: "Text", kind: "text" },
      { key: "copyright", label: "Copyright", kind: "text" },
    ],
    defaultProps: {
      text: "Made with Space Craft",
      copyright: "© 2026 My company",
    },
    defaultStyles: {
      base: {
        padding: "32px 24px",
        textAlign: "center",
        backgroundColor: "#111114",
        color: "#FDFDFF",
        fontSize: "14px",
      },
    },
  },
  card: {
    type: "card",
    name: "Card",
    category: "structure",
    glyph: "▢",
    fields: [],
    container: true,
    defaultProps: {},
    defaultStyles: {
      base: {
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        padding: "24px",
        borderRadius: "14px",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: "rgba(17, 17, 20, 0.1)",
        backgroundColor: "#FFFFFF",
        boxShadow: "0 10px 30px rgba(17, 17, 20, 0.06)",
      },
    },
  },
  form: {
    type: "form",
    name: "Form",
    category: "component",
    glyph: "✉",
    fields: [
      { key: "actionUrl", label: "Action URL (form endpoint)", kind: "url" },
      { key: "successMessage", label: "Success message", kind: "text" },
      { key: "namePlaceholder", label: "Name placeholder", kind: "text" },
      { key: "emailPlaceholder", label: "Email placeholder", kind: "text" },
      { key: "messagePlaceholder", label: "Message placeholder", kind: "text" },
      { key: "buttonLabel", label: "Button label", kind: "text" },
    ],
    defaultProps: {
      actionUrl: "",
      successMessage: "Thanks! We'll get back to you soon.",
      namePlaceholder: "Your name",
      emailPlaceholder: "you@email.com",
      messagePlaceholder: "Your message",
      buttonLabel: "Send message",
    },
    defaultStyles: {
      base: {
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        maxWidth: "480px",
        padding: "24px",
        borderRadius: "14px",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: "rgba(17, 17, 20, 0.1)",
        backgroundColor: "#FFFFFF",
      },
    },
  },
  html: {
    type: "html",
    name: "Custom HTML",
    category: "component",
    glyph: "⌘",
    fields: [{ key: "code", label: "HTML code", kind: "textarea" }],
    defaultProps: {
      code: '<div style="padding: 24px; text-align: center;">Custom HTML block</div>',
    },
    defaultStyles: { base: {} },
  },
  embed: {
    type: "embed",
    name: "Embed",
    category: "media",
    glyph: "▶",
    fields: [
      {
        key: "url",
        label: "URL (YouTube, Vimeo, Google Maps…)",
        kind: "url",
        placeholder: "https://www.youtube.com/watch?v=…",
      },
      { key: "title", label: "Title (accessibility)", kind: "text" },
    ],
    defaultProps: { url: "", title: "Embedded content" },
    defaultStyles: {
      base: { width: "100%", height: "360px", borderRadius: "12px" },
    },
  },
  icon: {
    type: "icon",
    name: "Icon",
    category: "media",
    glyph: "✦",
    fields: [
      {
        key: "icon",
        label: "Icon",
        kind: "select",
        options: ICONS.map((icon) => ({ value: icon.id, label: icon.label })),
      },
    ],
    defaultProps: { icon: "star" },
    defaultStyles: {
      base: {
        display: "inline-block",
        width: "28px",
        height: "28px",
        color: "#111114",
      },
    },
  },
  gallery: {
    type: "gallery",
    name: "Gallery",
    category: "media",
    glyph: "▩",
    fields: [
      {
        key: "images",
        label: "Image URLs (one per line)",
        kind: "textarea",
      },
    ],
    defaultProps: { images: "" },
    defaultStyles: {
      base: {
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
        gap: "12px",
        padding: "8px 0",
      },
    },
  },
};

export function componentList(): ComponentDefinition[] {
  return Object.values(registry).filter(
    (definition): definition is ComponentDefinition => Boolean(definition),
  );
}

export function createElementFromType(type: ElementType): Element {
  const definition = registry[type];
  if (!definition) throw new Error(`Unknown component: ${type}`);
  return createElement(type, {
    props: structuredClone(definition.defaultProps),
    styles: structuredClone(definition.defaultStyles),
  });
}
