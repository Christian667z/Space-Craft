import {
  createProject,
  type Element,
  type ElementType,
  type Project,
  type StyleProps,
} from "@spacecraft/studio-core";
import { createElementFromType } from "./registry.js";

export type StudioTemplate = {
  id: string;
  name: string;
  description: string;
  create: () => Project;
};

/** Raccourci : crée un élément du registry avec props/styles surchargés. */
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

function project(
  name: string,
  title: string,
  description: string,
  children: Element[],
): Project {
  const result = createProject(name);
  const page = result.pages[0];
  page.title = title;
  page.description = description;
  page.root.children = children;
  return result;
}

const buttonBase: StyleProps = {
  display: "inline-block",
  padding: "14px 28px",
  borderRadius: "999px",
  fontWeight: 700,
  textDecoration: "none",
};

function restaurantTemplate(): Project {
  return project(
    "Restaurant",
    "Chez Marie - Cuisine haïtienne",
    "Griot, poul ak nwa, soup joumou - la tradition haïtienne dans votre assiette.",
    [
      el("nav", {
        brand: "Chez Marie",
        link1Label: "Menu",
        link1Href: "#menu",
        link2Label: "Contact",
        link2Href: "#contact",
        link3Label: "",
      }),
      el(
        "section",
        {},
        {
          padding: "96px 24px",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "18px",
          backgroundColor: "#111114",
          color: "#FDFDFF",
        },
        [
          el(
            "heading",
            { text: "Chez Marie", level: "1" },
            {
              fontSize: "clamp(44px, 8vw, 84px)",
              fontWeight: 800,
              letterSpacing: "-0.04em",
              margin: "0",
              lineHeight: "1.02",
            },
          ),
          el(
            "text",
            { text: "Cuisine haïtienne authentique, préparée avec amour." },
            { fontSize: "18px", color: "#B9B9C3", margin: "0", maxWidth: "480px" },
          ),
          el(
            "button",
            { label: "Commander sur WhatsApp", href: "https://wa.me/50937000000" },
            { ...buttonBase, backgroundColor: "#C6FB00", color: "#111114" },
          ),
        ],
      ),
      el(
        "section",
        {},
        { padding: "80px 24px", backgroundColor: "#FDFDFF" },
        [
          el("container", {}, {}, [
            el(
              "heading",
              { text: "Notre menu", level: "2" },
              {
                fontSize: "clamp(30px, 5vw, 48px)",
                fontWeight: 800,
                letterSpacing: "-0.03em",
                margin: "0 0 28px",
              },
            ),
            el(
              "container",
              {},
              {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: "16px",
                padding: "0",
              },
              [
                el("card", {}, {}, [
                  el(
                    "heading",
                    { text: "Griot · 700 HTG", level: "3" },
                    { fontSize: "20px", margin: "0", fontWeight: 700 },
                  ),
                  el(
                    "text",
                    {
                      text: "Porc mariné et frit, pikliz, diri ak pwa.",
                    },
                    { fontSize: "15px", color: "#6B6B76", margin: "0" },
                  ),
                ]),
                el("card", {}, {}, [
                  el(
                    "heading",
                    { text: "Poul ak nwa · 800 HTG", level: "3" },
                    { fontSize: "20px", margin: "0", fontWeight: 700 },
                  ),
                  el(
                    "text",
                    { text: "Poulet mijoté à la noix de cajou, riz parfumé." },
                    { fontSize: "15px", color: "#6B6B76", margin: "0" },
                  ),
                ]),
                el("card", {}, {}, [
                  el(
                    "heading",
                    { text: "Soup joumou · 500 HTG", level: "3" },
                    { fontSize: "20px", margin: "0", fontWeight: 700 },
                  ),
                  el(
                    "text",
                    { text: "La soupe de giraumon traditionnelle du dimanche." },
                    { fontSize: "15px", color: "#6B6B76", margin: "0" },
                  ),
                ]),
              ],
            ),
          ]),
        ],
      ),
      el("footer", {
        text: "Chez Marie - Port-au-Prince",
        copyright: "© 2026 Chez Marie",
      }),
    ],
  );
}

function showcaseTemplate(): Project {
  return project(
    "Agency showcase",
    "North Studio - Design agency",
    "Strategy, identity and websites for ambitious companies.",
    [
      el("nav", {
        brand: "North Studio",
        link1Label: "Work",
        link1Href: "#work",
        link2Label: "Services",
        link2Href: "#services",
        link3Label: "Contact",
        link3Href: "#contact",
      }),
      el(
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
            { text: "DESIGN AGENCY" },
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
            { text: "We build brands that move.", level: "1" },
            {
              fontSize: "clamp(40px, 7vw, 76px)",
              fontWeight: 800,
              letterSpacing: "-0.04em",
              lineHeight: "1.02",
              margin: "0",
              maxWidth: "820px",
            },
          ),
          el(
            "text",
            { text: "Strategy, identity and websites for ambitious companies." },
            { fontSize: "18px", color: "#6B6B76", margin: "0", maxWidth: "520px" },
          ),
          el(
            "button",
            { label: "See our work", href: "#work" },
            { ...buttonBase, backgroundColor: "#111114", color: "#FFFFFF" },
          ),
        ],
      ),
      el(
        "section",
        {},
        { padding: "80px 24px", backgroundColor: "#F4F4F7" },
        [
          el("container", {}, {}, [
            el(
              "heading",
              { text: "Services", level: "2" },
              {
                fontSize: "clamp(28px, 5vw, 44px)",
                fontWeight: 800,
                letterSpacing: "-0.02em",
                margin: "0 0 28px",
              },
            ),
            el(
              "container",
              {},
              {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "16px",
                padding: "0",
              },
              [
                el("card", {}, {}, [
                  el(
                    "heading",
                    { text: "Branding", level: "3" },
                    { fontSize: "20px", margin: "0", fontWeight: 700 },
                  ),
                  el(
                    "text",
                    { text: "Logos, guidelines and visual identities." },
                    { fontSize: "15px", color: "#6B6B76", margin: "0" },
                  ),
                ]),
                el("card", {}, {}, [
                  el(
                    "heading",
                    { text: "Web design", level: "3" },
                    { fontSize: "20px", margin: "0", fontWeight: 700 },
                  ),
                  el(
                    "text",
                    { text: "Websites that are fast, clear and memorable." },
                    { fontSize: "15px", color: "#6B6B76", margin: "0" },
                  ),
                ]),
                el("card", {}, {}, [
                  el(
                    "heading",
                    { text: "Development", level: "3" },
                    { fontSize: "20px", margin: "0", fontWeight: 700 },
                  ),
                  el(
                    "text",
                    { text: "Static sites, web apps and integrations." },
                    { fontSize: "15px", color: "#6B6B76", margin: "0" },
                  ),
                ]),
              ],
            ),
          ]),
        ],
      ),
      el("footer", {
        text: "North Studio - Design & code",
        copyright: "© 2026 North Studio",
      }),
    ],
  );
}

function portfolioTemplate(): Project {
  return project(
    "Portfolio",
    "Space - Web developer",
    "I build fast, clean web experiences with HTML, CSS, JS and React.",
    [
      el("nav", {
        brand: "Space",
        link1Label: "Projects",
        link1Href: "#projects",
        link2Label: "About",
        link2Href: "#about",
        link3Label: "Contact",
        link3Href: "#contact",
      }),
      el(
        "section",
        {},
        {
          padding: "96px 24px",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: "18px",
          backgroundColor: "#FDFDFF",
        },
        [
          el(
            "heading",
            { text: "Space - Web developer", level: "1" },
            {
              fontSize: "clamp(38px, 7vw, 72px)",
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
              text: "I build fast, clean web experiences with HTML, CSS, JS and React.",
            },
            { fontSize: "18px", color: "#6B6B76", margin: "0", maxWidth: "520px" },
          ),
          el(
            "button",
            { label: "Hire me", href: "#contact" },
            { ...buttonBase, backgroundColor: "#F42902", color: "#FFFFFF" },
          ),
        ],
      ),
      el(
        "section",
        {},
        { padding: "72px 24px", backgroundColor: "#F4F4F7" },
        [
          el("container", {}, {}, [
            el(
              "heading",
              { text: "Projects", level: "2" },
              {
                fontSize: "clamp(28px, 5vw, 44px)",
                fontWeight: 800,
                margin: "0 0 28px",
              },
            ),
            el("gallery", { images: "" }),
            el(
              "container",
              {},
              {
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: "16px",
                padding: "0",
              },
              [
                el("card", {}, {}, [
                  el(
                    "heading",
                    { text: "Space Craft Studio", level: "3" },
                    { fontSize: "20px", margin: "0", fontWeight: 700 },
                  ),
                  el(
                    "text",
                    { text: "Visual website builder with JSON documents." },
                    { fontSize: "15px", color: "#6B6B76", margin: "0" },
                  ),
                ]),
                el("card", {}, {}, [
                  el(
                    "heading",
                    { text: "Griot App", level: "3" },
                    { fontSize: "20px", margin: "0", fontWeight: 700 },
                  ),
                  el(
                    "text",
                    { text: "Mobile ordering for local restaurants." },
                    { fontSize: "15px", color: "#6B6B76", margin: "0" },
                  ),
                ]),
              ],
            ),
          ]),
        ],
      ),
      el("footer", {
        text: "Let's build something together",
        copyright: "© 2026 Space",
      }),
    ],
  );
}

export const studioTemplates: StudioTemplate[] = [
  {
    id: "showcase",
    name: "Agency showcase",
    description: "Hero, services en cartes, footer - pour une agence ou un studio.",
    create: showcaseTemplate,
  },
  {
    id: "restaurant",
    name: "Restaurant",
    description: "Menu en cartes, réservation WhatsApp, ambiance chaleureuse.",
    create: restaurantTemplate,
  },
  {
    id: "portfolio",
    name: "Portfolio",
    description: "Présentation personnelle, projets, galerie et contact.",
    create: portfolioTemplate,
  },
];

export function createTemplateProject(id: string): Project | undefined {
  const template = studioTemplates.find((candidate) => candidate.id === id);
  return template?.create();
}
