import type { Element, ElementType, StyleProps } from "@spacecraft/studio-core";
import { createElementFromType } from "./registry.js";

export type SectionPreset = {
  id: string;
  name: string;
  category:
    | "hero"
    | "about"
    | "services"
    | "pricing"
    | "faq"
    | "testimonials"
    | "contact"
    | "cta";
  glyph: string;
  description: string;
  create: () => Element;
};

function el(
  type: ElementType,
  props: Record<string, unknown> = {},
  styles: StyleProps = {},
  children?: Element[],
): Element {
  const element = createElementFromType(type);
  element.props = { ...element.props, ...props };
  element.styles.base = { ...element.styles.base, ...styles };
  if (children) element.children = children;
  return element;
}

const buttonStyle: StyleProps = {
  display: "inline-block",
  backgroundColor: "#F42902",
  color: "#FFFFFF",
  padding: "14px 28px",
  borderRadius: "999px",
  fontWeight: 700,
  textDecoration: "none",
};

const containerGrid: StyleProps = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
  gap: "16px",
  padding: "0",
};

function heroCentered(): Element {
  return el(
    "section",
    {},
    {
      padding: "104px 24px",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      textAlign: "center",
      gap: "18px",
      backgroundColor: "#FDFDFF",
    },
    [
      el(
        "text",
        { text: "WELCOME TO OUR STUDIO" },
        {
          fontFamily: "monospace",
          fontSize: "12px",
          letterSpacing: "0.18em",
          color: "#F42902",
          fontWeight: 700,
          margin: "0",
        },
      ),
      el(
        "heading",
        { text: "Build something people remember.", level: "1" },
        {
          fontSize: "clamp(40px, 7vw, 72px)",
          fontWeight: 800,
          letterSpacing: "-0.04em",
          lineHeight: "1.02",
          margin: "0",
          maxWidth: "760px",
        },
      ),
      el(
        "text",
        {
          text: "A short paragraph that explains what you do and why it matters.",
        },
        {
          fontSize: "18px",
          color: "#6B6B76",
          margin: "0",
          maxWidth: "520px",
        },
      ),
      el("button", { label: "Get started" }, buttonStyle),
    ],
  );
}

function heroSplit(): Element {
  return el(
    "section",
    {},
    { padding: "88px 24px", backgroundColor: "#FDFDFF" },
    [
      el(
        "container",
        {},
        {
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: "48px",
          alignItems: "center",
        },
        [
          el(
            "container",
            {},
            {
              display: "flex",
              flexDirection: "column",
              gap: "18px",
              padding: "0",
            },
            [
              el(
                "heading",
                { text: "Design faster. Ship further.", level: "1" },
                {
                  fontSize: "clamp(36px, 5vw, 56px)",
                  fontWeight: 800,
                  letterSpacing: "-0.03em",
                  lineHeight: "1.05",
                  margin: "0",
                },
              ),
              el(
                "text",
                {
                  text: "Tell visitors what you do in one clear sentence, then give them a reason to click.",
                },
                { fontSize: "17px", color: "#6B6B76", margin: "0" },
              ),
              el("button", { label: "Learn more" }, buttonStyle),
            ],
          ),
          el(
            "image",
            { src: "", alt: "Hero visual" },
            {
              width: "100%",
              borderRadius: "16px",
              objectFit: "cover",
            },
          ),
        ],
      ),
    ],
  );
}

function about(): Element {
  return el(
    "section",
    {},
    { padding: "88px 24px", backgroundColor: "#F4F4F7" },
    [
      el(
        "container",
        {},
        {
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: "40px",
          alignItems: "center",
        },
        [
          el(
            "image",
            { src: "", alt: "About us" },
            { width: "100%", borderRadius: "16px", objectFit: "cover" },
          ),
          el(
            "container",
            {},
            { display: "flex", flexDirection: "column", gap: "14px", padding: "0" },
            [
              el(
                "heading",
                { text: "About us", level: "2" },
                {
                  fontSize: "clamp(28px, 4vw, 40px)",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  margin: "0",
                },
              ),
              el(
                "text",
                {
                  text: "Explain who you are, what you believe and why people should trust you.",
                },
                { fontSize: "16px", lineHeight: "1.7", color: "#33333A", margin: "0" },
              ),
              el(
                "text",
                {
                  text: "A second short paragraph works well: your story, your team or your mission.",
                },
                { fontSize: "16px", lineHeight: "1.7", color: "#6B6B76", margin: "0" },
              ),
              el("button", { label: "Meet the team" }, { ...buttonStyle, backgroundColor: "#111114" }),
            ],
          ),
        ],
      ),
    ],
  );
}

function services(): Element {
  return el(
    "section",
    {},
    { padding: "88px 24px", backgroundColor: "#FDFDFF" },
    [
      el("container", {}, {}, [
        el(
          "heading",
          { text: "What we do", level: "2" },
          {
            fontSize: "clamp(28px, 4vw, 44px)",
            fontWeight: 800,
            letterSpacing: "-0.02em",
            margin: "0 0 28px",
          },
        ),
        el("container", {}, containerGrid, [
          el("card", {}, {}, [
            el("heading", { text: "Strategy", level: "3" }, { fontSize: "20px", margin: "0", fontWeight: 700 }),
            el("text", { text: "Positioning, audience and roadmap for your product." }, { fontSize: "15px", color: "#6B6B76", margin: "0" }),
          ]),
          el("card", {}, {}, [
            el("heading", { text: "Design", level: "3" }, { fontSize: "20px", margin: "0", fontWeight: 700 }),
            el("text", { text: "Brand, interface and design systems that scale." }, { fontSize: "15px", color: "#6B6B76", margin: "0" }),
          ]),
          el("card", {}, {}, [
            el("heading", { text: "Development", level: "3" }, { fontSize: "20px", margin: "0", fontWeight: 700 }),
            el("text", { text: "Fast, accessible websites and web apps." }, { fontSize: "15px", color: "#6B6B76", margin: "0" }),
          ]),
        ]),
      ]),
    ],
  );
}

function pricing(): Element {
  const plan = (name: string, price: string, featured: boolean) =>
    el(
      "card",
      {},
      {
        gap: "12px",
        ...(featured
          ? {
              backgroundColor: "#111114",
              color: "#FDFDFF",
              borderColor: "#111114",
              boxShadow: "0 18px 44px rgba(17, 17, 20, 0.25)",
            }
          : {}),
      },
      [
        el("heading", { text: name, level: "3" }, { fontSize: "18px", margin: "0", fontWeight: 700 }),
        el("heading", { text: price, level: "2" }, { fontSize: "38px", margin: "0", fontWeight: 800, letterSpacing: "-0.03em" }),
        el("text", { text: "Everything you need to launch and grow." }, { fontSize: "14px", color: featured ? "#B9B9C3" : "#6B6B76", margin: "0" }),
        el("button", { label: "Choose plan" }, { ...buttonStyle, backgroundColor: featured ? "#C6FB00" : "#F42902", color: featured ? "#111114" : "#FFFFFF", padding: "12px 22px" }),
      ],
    );

  return el(
    "section",
    {},
    { padding: "88px 24px", backgroundColor: "#F4F4F7" },
    [
      el("container", {}, {}, [
        el(
          "heading",
          { text: "Simple pricing", level: "2" },
          { fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 800, letterSpacing: "-0.02em", margin: "0 0 28px" },
        ),
        el("container", {}, containerGrid, [
          plan("Starter", "$0", false),
          plan("Pro", "$19", true),
          plan("Agency", "$49", false),
        ]),
      ]),
    ],
  );
}

function faq(): Element {
  const item = (question: string, answer: string) =>
    el("container", {}, { padding: "18px 0", borderBottomWidth: "1px", borderBottomStyle: "solid", borderBottomColor: "rgba(17, 17, 20, 0.1)", display: "block" }, [
      el("heading", { text: question, level: "3" }, { fontSize: "18px", margin: "0 0 8px", fontWeight: 700 }),
      el("text", { text: answer }, { fontSize: "15px", lineHeight: "1.6", color: "#6B6B76", margin: "0" }),
    ]);

  return el("section", {}, { padding: "88px 24px", backgroundColor: "#FDFDFF" }, [
    el("container", {}, { maxWidth: "760px" }, [
      el(
        "heading",
        { text: "Frequently asked questions", level: "2" },
        { fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 800, letterSpacing: "-0.02em", margin: "0 0 18px" },
      ),
      item("What do I get when I buy?", "The full source code of the site, a README with hosting guides and your license file."),
      item("Can I use it for clients?", "Yes, with the commercial license: one generated site per client project."),
      item("Can I customize everything?", "Every element is editable in the studio: colors, text, layout, animations and responsive behavior."),
      item("Do I need to know how to code?", "No. But you get clean HTML, CSS and JS if you want to edit the code afterwards."),
    ]),
  ]);
}

function testimonials(): Element {
  const quote = (text: string, author: string) =>
    el("card", {}, {}, [
      el("text", { text: `“${text}”` }, { fontSize: "16px", lineHeight: "1.6", fontStyle: "italic", margin: "0" }),
      el("text", { text: author }, { fontSize: "13px", fontWeight: 700, color: "#F42902", margin: "0" }),
    ]);

  return el("section", {}, { padding: "88px 24px", backgroundColor: "#111114", color: "#FDFDFF" }, [
    el("container", {}, {}, [
      el(
        "heading",
        { text: "Loved by makers", level: "2" },
        { fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 800, letterSpacing: "-0.02em", margin: "0 0 28px" },
      ),
      el("container", {}, containerGrid, [
        quote("I shipped my portfolio in one afternoon. The code is clean and mine.", "Space, developer"),
        quote("My restaurant site went live without writing a single line of code.", "Marie, owner"),
      ]),
    ]),
  ]);
}

function contact(): Element {
  return el("section", {}, { padding: "88px 24px", backgroundColor: "#FDFDFF" }, [
    el("container", {}, { maxWidth: "640px" }, [
      el(
        "heading",
        { text: "Let's talk", level: "2" },
        { fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 800, letterSpacing: "-0.02em", margin: "0 0 8px" },
      ),
      el(
        "text",
        { text: "Tell us about your project and we will get back to you quickly." },
        { fontSize: "16px", color: "#6B6B76", margin: "0 0 18px" },
      ),
      el("form"),
    ]),
  ]);
}

function cta(): Element {
  return el("section", {}, { padding: "80px 24px", backgroundColor: "#F42902", color: "#FDFDFF", textAlign: "center" }, [
    el("container", {}, { display: "flex", flexDirection: "column", alignItems: "center", gap: "16px" }, [
      el(
        "heading",
        { text: "Ready to launch your space?", level: "2" },
        { fontSize: "clamp(30px, 5vw, 48px)", fontWeight: 800, letterSpacing: "-0.03em", margin: "0" },
      ),
      el("button", { label: "Start crafting" }, { ...buttonStyle, backgroundColor: "#111114", color: "#FDFDFF" }),
    ]),
  ]);
}

export const sectionPresets: SectionPreset[] = [
  { id: "hero-centered", name: "Hero centered", category: "hero", glyph: "◫", description: "Titre, texte et bouton centrés", create: heroCentered },
  { id: "hero-split", name: "Hero split", category: "hero", glyph: "◫", description: "Texte à gauche, image à droite", create: heroSplit },
  { id: "about", name: "About", category: "about", glyph: "▤", description: "Image + texte + bouton", create: about },
  { id: "services", name: "Services", category: "services", glyph: "▦", description: "3 cartes de services", create: services },
  { id: "pricing", name: "Pricing", category: "pricing", glyph: "＄", description: "3 plans avec une mise en avant", create: pricing },
  { id: "faq", name: "FAQ", category: "faq", glyph: "?", description: "Questions/réponses prêtes", create: faq },
  { id: "testimonials", name: "Testimonials", category: "testimonials", glyph: "❝", description: "2 citations sur fond sombre", create: testimonials },
  { id: "contact", name: "Contact", category: "contact", glyph: "✉", description: "Titre + formulaire", create: contact },
  { id: "cta", name: "CTA band", category: "cta", glyph: "➤", description: "Bandeau d'appel à l'action", create: cta },
];

export function createPreset(id: string): Element | undefined {
  return sectionPresets.find((preset) => preset.id === id)?.create();
}
