import {
  createPage,
  createProject,
  type Element,
  type ElementType,
  type Project,
  type StyleProps,
} from "@spacecraft/studio-core";
import { createPreset } from "./presets.js";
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

/** Page secondaire complète : nav + sections + footer. */
function subPage(
  brand: string,
  name: string,
  path: string,
  title: string,
  description: string,
  sections: Element[],
): ReturnType<typeof createPage> {
  const page = createPage(name, path);
  page.title = title;
  page.description = description;
  const nav = createElementFromType("nav");
  nav.props = {
    brand,
    links: [
      { label: "Home", href: "/" },
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
    ],
  };
  const footer = createElementFromType("footer");
  footer.props = {
    text: `${brand} - made with Space Craft`,
    copyright: `© 2026 ${brand}`,
  };
  page.root.children = [nav, ...sections, footer];
  return page;
}

/** Ajoute About et Contact pour transformer une page en vrai site. */
export function completeSite(result: Project, brand: string): Project {
  const about = createPreset("about");
  const cta = createPreset("cta");
  const faq = createPreset("faq");
  const contact = createPreset("contact");

  result.pages.push(
    subPage(
      brand,
      "About",
      "/about",
      `About - ${brand}`,
      `The story, values and team behind ${brand}.`,
      [about, cta].filter((element): element is Element => Boolean(element)),
    ),
  );
  result.pages.push(
    subPage(
      brand,
      "Contact",
      "/contact",
      `Contact - ${brand}`,
      `Get in touch with ${brand}: form, FAQ and contact details.`,
      [contact, faq].filter((element): element is Element => Boolean(element)),
    ),
  );
  return result;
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
  const nav = children.find((child) => child.type === "nav");
  const brand = nav ? String(nav.props.brand ?? name) : name;
  return completeSite(result, brand);
}

const buttonBase: StyleProps = {
  display: "inline-block",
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

function saasTemplate(): Project {
  const feature = (title: string, text: string) =>
    el("card", {}, {}, [
      el("heading", { text: title, level: "3" }, { fontSize: "20px", margin: "0", fontWeight: 700 }),
      el("text", { text }, { fontSize: "15px", color: "#6B6B76", margin: "0" }),
    ]);
  return project(
    "SaaS landing",
    "Orbit - Ship faster",
    "The all-in-one platform to launch, measure and grow your product.",
    [
      el("nav", {
        brand: "Orbit",
        links: [
          { label: "Features", href: "#features" },
          { label: "Pricing", href: "#pricing" },
          { label: "Contact", href: "#contact" },
        ],
      }),
      el("section", {}, { padding: "104px 24px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: "18px", backgroundColor: "#FDFDFF" }, [
        el("text", { text: "NEW · V2.0 IS LIVE" }, { fontFamily: "monospace", fontSize: "12px", letterSpacing: "0.18em", color: "#F42902", fontWeight: 700, margin: "0" }),
        el("heading", { text: "Ship faster with Orbit.", level: "1" }, { fontSize: "clamp(40px, 7vw, 76px)", fontWeight: 800, letterSpacing: "-0.04em", lineHeight: "1.02", margin: "0", maxWidth: "760px" }),
        el("text", { text: "The all-in-one platform to launch, measure and grow your product." }, { fontSize: "18px", color: "#6B6B76", margin: "0", maxWidth: "520px" }),
        el("button", { label: "Start free trial" }, buttonBase),
      ]),
      el("section", {}, { padding: "80px 24px", backgroundColor: "#F4F4F7" }, [
        el("container", {}, {}, [
          el("heading", { text: "Everything you need", level: "2" }, { fontSize: "clamp(28px, 5vw, 44px)", fontWeight: 800, margin: "0 0 28px", letterSpacing: "-0.02em" }),
          el("container", {}, containerGrid, [
            feature("Fast setup", "Launch your first project in minutes, not weeks."),
            feature("Real analytics", "Understand your users with clean, simple metrics."),
            feature("Scale with you", "From side project to production, same tool."),
          ]),
        ]),
      ]),
      el("footer", { text: "Orbit - Ship faster", copyright: "© 2026 Orbit" }),
    ],
  );
}

function blogTemplate(): Project {
  const article = (title: string, excerpt: string, tag: string) =>
    el("card", {}, { gap: "8px" }, [
      el("text", { text: tag.toUpperCase() }, { fontFamily: "monospace", fontSize: "11px", letterSpacing: "0.14em", color: "#F42902", fontWeight: 700, margin: "0" }),
      el("heading", { text: title, level: "3" }, { fontSize: "21px", margin: "0", fontWeight: 700, lineHeight: "1.25" }),
      el("text", { text: excerpt }, { fontSize: "14px", color: "#6B6B76", margin: "0", lineHeight: "1.6" }),
    ]);
  return project(
    "Blog",
    "The Signal - Notes on building",
    "Essays and notes about design, code and building products.",
    [
      el("nav", {
        brand: "The Signal",
        links: [
          { label: "Articles", href: "#articles" },
          { label: "About", href: "#about" },
          { label: "Contact", href: "#contact" },
        ],
      }),
      el("section", {}, { padding: "88px 24px 48px", backgroundColor: "#FDFDFF", textAlign: "left" }, [
        el("container", {}, {}, [
          el("heading", { text: "Notes on building things.", level: "1" }, { fontSize: "clamp(38px, 6vw, 64px)", fontWeight: 800, letterSpacing: "-0.04em", lineHeight: "1.03", margin: "0 0 12px" }),
          el("text", { text: "Essays about design, code and the craft of making products people love." }, { fontSize: "18px", color: "#6B6B76", margin: "0", maxWidth: "560px" }),
        ]),
      ]),
      el("section", {}, { padding: "32px 24px 88px", backgroundColor: "#FDFDFF" }, [
        el("container", {}, {}, [
          el("container", {}, containerGrid, [
            article("Why static sites win", "Speed, security and cost: three reasons the best sites on the web are just files.", "Engineering"),
            article("Designing for trust", "What makes an interface feel honest, and how to apply it in your product.", "Design"),
            article("Shipping small", "The case for tiny releases, every week, forever.", "Product"),
            article("Owning your work", "Your code, your files, your future - why lock-in is a hidden tax.", "Business"),
            article("A field guide to motion", "Animations that clarify, not decorate.", "Design"),
            article("Pricing without fear", "How to talk about money with your users.", "Business"),
          ]),
        ]),
      ]),
      el("footer", { text: "The Signal - written by Space", copyright: "© 2026 The Signal" }),
    ],
  );
}

function realEstateTemplate(): Project {
  const listing = (name: string, detail: string, price: string) =>
    el("card", {}, { gap: "8px" }, [
      el("image", { src: "", alt: name }, { width: "100%", borderRadius: "10px", height: "140px", objectFit: "cover", backgroundColor: "#F4F4F7" }),
      el("heading", { text: name, level: "3" }, { fontSize: "18px", margin: "0", fontWeight: 700 }),
      el("text", { text: detail }, { fontSize: "14px", color: "#6B6B76", margin: "0" }),
      el("text", { text: price }, { fontSize: "16px", fontWeight: 800, color: "#F42902", margin: "0" }),
    ]);
  return project(
    "Real estate",
    "Lakay Realty - Homes in Haiti",
    "Find your next home in Port-au-Prince, Petion-Ville and beyond.",
    [
      el("nav", {
        brand: "Lakay Realty",
        links: [
          { label: "Listings", href: "#listings" },
          { label: "About", href: "#about" },
          { label: "Contact", href: "#contact" },
        ],
      }),
      el("section", {}, { padding: "96px 24px", backgroundColor: "#111114", color: "#FDFDFF" }, [
        el("container", {}, { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "40px", alignItems: "center" }, [
          el("container", {}, { display: "flex", flexDirection: "column", gap: "16px", padding: "0" }, [
            el("heading", { text: "Find your next home.", level: "1" }, { fontSize: "clamp(36px, 6vw, 60px)", fontWeight: 800, letterSpacing: "-0.03em", lineHeight: "1.04", margin: "0" }),
            el("text", { text: "Verified listings, clear prices and local agents who answer." }, { fontSize: "17px", color: "#B9B9C3", margin: "0" }),
            el("button", { label: "Browse listings" }, { ...buttonBase, backgroundColor: "#C6FB00", color: "#111114" }),
          ]),
        ]),
      ]),
      el("section", {}, { padding: "80px 24px", backgroundColor: "#FDFDFF" }, [
        el("container", {}, {}, [
          el("heading", { text: "Featured listings", level: "2" }, { fontSize: "clamp(28px, 5vw, 44px)", fontWeight: 800, margin: "0 0 28px", letterSpacing: "-0.02em" }),
          el("container", {}, containerGrid, [
            listing("Villa in Petion-Ville", "4 bedrooms · 3 baths · pool", "$285,000"),
            listing("Apartment in Delmas", "2 bedrooms · 1 bath · furnished", "$950 / month"),
            listing("Commercial space", "120 m² · downtown", "$1,800 / month"),
          ]),
        ]),
      ]),
      el("footer", { text: "Lakay Realty - Port-au-Prince", copyright: "© 2026 Lakay Realty" }),
    ],
  );
}

function schoolTemplate(): Project {
  const course = (title: string, text: string) =>
    el("card", {}, { gap: "8px" }, [
      el("heading", { text: title, level: "3" }, { fontSize: "19px", margin: "0", fontWeight: 700 }),
      el("text", { text }, { fontSize: "14px", color: "#6B6B76", margin: "0", lineHeight: "1.6" }),
    ]);
  return project(
    "School",
    "Nouvelle Ecole - Learn, grow, lead",
    "A school for curious minds, from kindergarten to high school.",
    [
      el("nav", {
        brand: "Nouvelle Ecole",
        links: [
          { label: "Programs", href: "#programs" },
          { label: "Admissions", href: "#admissions" },
          { label: "Contact", href: "#contact" },
        ],
      }),
      el("section", {}, { padding: "96px 24px", backgroundColor: "#C6FB00", color: "#111114", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "18px" }, [
        el("heading", { text: "Learn, grow, lead.", level: "1" }, { fontSize: "clamp(40px, 7vw, 72px)", fontWeight: 800, letterSpacing: "-0.04em", lineHeight: "1.02", margin: "0", maxWidth: "720px" }),
        el("text", { text: "A warm, rigorous school for curious minds - kindergarten to high school." }, { fontSize: "18px", margin: "0", maxWidth: "520px" }),
        el("button", { label: "Apply now" }, { ...buttonBase, backgroundColor: "#111114", color: "#FDFDFF" }),
      ]),
      el("section", {}, { padding: "80px 24px", backgroundColor: "#FDFDFF" }, [
        el("container", {}, {}, [
          el("heading", { text: "Our programs", level: "2" }, { fontSize: "clamp(28px, 5vw, 44px)", fontWeight: 800, margin: "0 0 28px", letterSpacing: "-0.02em" }),
          el("container", {}, containerGrid, [
            course("Preschool (3-5)", "Play-based learning, language immersion and gentle routines."),
            course("Primary (6-11)", "Strong foundations in reading, math, science and Creole/French."),
            course("Secondary (12-18)", "Rigorous academics, arts and college preparation."),
          ]),
        ]),
      ]),
      el("footer", { text: "Nouvelle Ecole - Admissions open", copyright: "© 2026 Nouvelle Ecole" }),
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
  {
    id: "saas",
    name: "SaaS landing",
    description: "Hero produit, features en cartes, footer - pour un SaaS.",
    create: saasTemplate,
  },
  {
    id: "blog",
    name: "Blog",
    description: "Magazine d'articles en grille avec catégories.",
    create: blogTemplate,
  },
  {
    id: "realestate",
    name: "Real estate",
    description: "Hero sombre, annonces immobilières, prix.",
    create: realEstateTemplate,
  },
  {
    id: "school",
    name: "School",
    description: "Hero coloré, programmes scolaires, admissions.",
    create: schoolTemplate,
  },
];

export function createTemplateProject(id: string): Project | undefined {
  const template = studioTemplates.find((candidate) => candidate.id === id);
  return template?.create();
}
