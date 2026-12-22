import {
  styleToCss,
  type Element,
  type Page,
  type Project,
} from "@spacecraft/studio-core";
import {
  animationsCss,
  elementAnimationClasses,
  hasScrollAnimation,
  SCROLL_ANIM_SCRIPT,
} from "./animations.js";
import { toEmbedUrl } from "./embeds.js";
import { getIcon } from "./icons.js";

const SYSTEM_FONTS = [
  "system-ui",
  "Georgia",
  "monospace",
  "serif",
  "sans-serif",
  "inherit",
];

/** Lien Google Fonts construit à partir des familles réellement utilisées. */
function googleFontsLink(project: Project): string {
  const families = new Set<string>();
  const add = (value?: string) => {
    const family = value?.trim();
    if (family && !SYSTEM_FONTS.includes(family)) families.add(family);
  };
  add(project.theme.fonts.display);
  add(project.theme.fonts.body);
  const walk = (element: Element) => {
    add(element.styles.base.fontFamily);
    add(element.styles.tablet?.fontFamily);
    add(element.styles.mobile?.fontFamily);
    for (const child of element.children ?? []) walk(child);
  };
  for (const page of project.pages) walk(page.root);
  if (!families.size) return "";
  const params = Array.from(families)
    .map(
      (family) =>
        `family=${encodeURIComponent(family).replace(/%20/g, "+")}:wght@300;400;500;600;700;800`,
    )
    .join("&");
  return `<link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?${params}&display=swap" rel="stylesheet" />`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function classOf(element: Element): string {
  return `el-${element.id.replace(/_/g, "-")}`;
}

function elementToHtml(element: Element): string {
  if (element.hidden?.desktop) return "";
  const classes = [classOf(element), ...elementAnimationClasses(element)];
  if (hasScrollAnimation(element)) classes.push("in-anim");
  const className = classes.join(" ");
  const children = (element.children ?? []).map(elementToHtml).join("\n");

  switch (element.type) {
    case "page":
      return children;
    case "section":
      return `<section class="${className}">\n${children}\n</section>`;
    case "container":
    case "card":
      return `<div class="${className}">\n${children}\n</div>`;
    case "nav": {
      const links = Array.isArray(element.props.links)
        ? (element.props.links as Record<string, unknown>[])
            .map((link) => ({
              label: String(link.label ?? ""),
              href: String(link.href ?? "#"),
            }))
            .filter((link) => link.label)
        : [
            {
              label: String(element.props.link1Label ?? ""),
              href: String(element.props.link1Href ?? "#"),
            },
            {
              label: String(element.props.link2Label ?? ""),
              href: String(element.props.link2Href ?? "#"),
            },
            {
              label: String(element.props.link3Label ?? ""),
              href: String(element.props.link3Href ?? "#"),
            },
          ].filter((link) => link.label);
      return `<header class="${className}">
  <span style="font-weight: 800">${escapeHtml(String(element.props.brand ?? "Brand"))}</span>
  <nav style="display: flex; gap: 18px; font-size: 14px">
    ${links
      .map(
        (link) =>
          `<a href="${escapeHtml(link.href)}" style="color: inherit; text-decoration: none">${escapeHtml(link.label)}</a>`,
      )
      .join("\n    ")}
  </nav>
</header>`;
    }
    case "footer":
      return `<footer class="${className}">
  <p style="margin: 0 0 6px">${escapeHtml(String(element.props.text ?? ""))}</p>
  <small style="opacity: 0.6">${escapeHtml(String(element.props.copyright ?? ""))}</small>
</footer>`;
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(element.props.level) || 2));
      return `<h${level} class="${className}">${escapeHtml(
        String(element.props.text ?? ""),
      )}</h${level}>`;
    }
    case "text":
      return `<p class="${className}">${escapeHtml(
        String(element.props.text ?? ""),
      )}</p>`;
    case "button":
      return `<a class="${className}" href="${escapeHtml(
        String(element.props.href ?? "#"),
      )}">${escapeHtml(String(element.props.label ?? "Button"))}</a>`;
    case "image": {
      const src = typeof element.props.src === "string" ? element.props.src : "";
      if (!src) return "";
      return `<img class="${className}" src="${escapeHtml(src)}" alt="${escapeHtml(
        String(element.props.alt ?? ""),
      )}" loading="lazy" />`;
    }
    case "html":
      // Bloc de code personnalisé : volontairement non échappé.
      return String(element.props.code ?? "");
    case "embed": {
      const src = toEmbedUrl(String(element.props.url ?? ""));
      if (!src) return "";
      return `<iframe class="${className}" src="${escapeHtml(src)}" title="${escapeHtml(
        String(element.props.title ?? "Embedded content"),
      )}" style="border: 0" loading="lazy" allowfullscreen></iframe>`;
    }
    case "icon": {
      const definition = getIcon(String(element.props.icon ?? "star"));
      return `<span class="${className}"><svg viewBox="0 0 24 24" width="100%" height="100%" fill="${definition.fill ? "currentColor" : "none"}" stroke="${definition.fill ? "none" : "currentColor"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${definition.path}" /></svg></span>`;
    }
    case "gallery": {
      const images = String(element.props.images ?? "")
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean);
      return `<div class="${className}">
${images
  .map(
    (src) =>
      `<img src="${escapeHtml(src)}" alt="" loading="lazy" style="width: 100%; height: 160px; object-fit: cover; border-radius: 10px" />`,
  )
  .join("\n")}
</div>`;
    }
    case "form": {
      const actionUrl = String(element.props.actionUrl ?? "").trim();
      const success = escapeHtml(
        String(element.props.successMessage ?? "Thanks! We'll get back to you soon."),
      );
      const onSubmit = actionUrl
        ? ""
        : ` onsubmit="event.preventDefault(); this.querySelector('.form-success').hidden = false;"`;
      return `<form class="${className}" action="${escapeHtml(actionUrl || "#")}" method="post"${onSubmit}>
  <input type="text" name="name" placeholder="${escapeHtml(String(element.props.namePlaceholder ?? "Your name"))}" required />
  <input type="email" name="email" placeholder="${escapeHtml(String(element.props.emailPlaceholder ?? "you@email.com"))}" required />
  <textarea name="message" rows="4" placeholder="${escapeHtml(String(element.props.messagePlaceholder ?? "Your message"))}"></textarea>
  <input type="text" name="_gotcha" style="display: none" tabindex="-1" autocomplete="off" />
  <button type="submit">${escapeHtml(String(element.props.buttonLabel ?? "Send"))}</button>
  <p class="form-success" hidden style="color: #0a7d43; font-weight: 600">${success}</p>
</form>`;
    }
    case "divider":
      return `<hr class="${className}" />`;
    case "spacer":
      return `<div class="${className}" aria-hidden="true"></div>`;
    default:
      return children;
  }
}

function collectCss(
  element: Element,
  rules: string[],
  tablet: string[],
  mobile: string[],
): void {
  const className = `.${classOf(element)}`;
  const base = styleToCss(element.styles.base);
  if (base) rules.push(`${className} {\n${base}\n}`);
  const tabletCss = styleToCss(element.styles.tablet ?? {});
  if (tabletCss) tablet.push(`${className} {\n${tabletCss}\n}`);
  const mobileCss = styleToCss(element.styles.mobile ?? {});
  if (mobileCss) mobile.push(`${className} {\n${mobileCss}\n}`);
  if (element.hidden?.tablet) tablet.push(`${className} { display: none; }`);
  if (element.hidden?.mobile) mobile.push(`${className} { display: none; }`);
  for (const child of element.children ?? []) {
    collectCss(child, rules, tablet, mobile);
  }
}

/** Exporte une page en fichier HTML autonome (CSS embarqué). */
export function exportPageToHtml(project: Project, pageId: string): string {
  const page: Page =
    project.pages.find((candidate) => candidate.id === pageId) ??
    project.pages[0];

  const rules: string[] = [];
  const tablet: string[] = [];
  const mobile: string[] = [];
  for (const child of page.root.children ?? []) {
    collectCss(child, rules, tablet, mobile);
  }
  const animations = animationsCss({ ...project, pages: [page] });

  const css = [
    "*, *::before, *::after { box-sizing: border-box; }",
    "body { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }",
    "img { max-width: 100%; height: auto; display: block; }",
    "a { color: inherit; }",
    "input, textarea, button { font: inherit; }",
    "form input, form textarea { padding: 10px 12px; border-radius: 8px; border: 1px solid rgba(17, 17, 20, 0.15); }",
    "form button { align-self: flex-start; padding: 10px 20px; border: 0; border-radius: 999px; background: #F42902; color: #fff; font-weight: 600; cursor: pointer; }",
    ...rules,
    animations,
    tablet.length
      ? `@media (max-width: 980px) {\n${tablet.join("\n")}\n}`
      : "",
    mobile.length
      ? `@media (max-width: 640px) {\n${mobile.join("\n")}\n}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const body = (page.root.children ?? []).map(elementToHtml).join("\n");
  const script = animations
    ? `<script>\n${SCROLL_ANIM_SCRIPT}\n</script>\n`
    : "";

  const favicon = project.settings.favicon?.trim();
  const socialImage = project.settings.socialImage?.trim();

  return `<!doctype html>
<html lang="${escapeHtml(project.settings.language)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}" />
  ${favicon ? `<link rel="icon" href="${escapeHtml(favicon)}" />` : ""}
  <meta property="og:title" content="${escapeHtml(page.title)}" />
  <meta property="og:description" content="${escapeHtml(page.description)}" />
  <meta property="og:type" content="website" />
  ${socialImage ? `<meta property="og:image" content="${escapeHtml(socialImage)}" />\n  <meta name="twitter:card" content="summary_large_image" />` : ""}
  ${googleFontsLink(project)}
  <style>
${css}
  </style>
</head>
<body>
${body}
${script}</body>
</html>
`;
}

// ============================================================
// Export professionnel : fichiers séparés + sitemap + robots + favicon
// ============================================================

export type SiteFiles = Record<string, string>;

function pageFileName(page: Page): string {
  return page.path === "/"
    ? "index.html"
    : `${page.path.replace(/^\//, "").replace(/\//g, "-")}.html`;
}

function faviconInfo(favicon?: string): { files: SiteFiles; href?: string } {
  if (!favicon) return { files: {} };
  const svgMatch = /^data:image\/svg\+xml;base64,(.*)$/i.exec(favicon);
  if (svgMatch) {
    try {
      return {
        files: { "assets/favicon.svg": atob(svgMatch[1]) },
        href: "assets/favicon.svg",
      };
    } catch {
      return { files: {}, href: favicon };
    }
  }
  return { files: {}, href: favicon };
}

function sitemap(project: Project): string {
  const entries = project.pages
    .map(
      (page) =>
        `  <url><loc>https://your-domain.com${page.path === "/" ? "/" : page.path}</loc></url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

function readme(project: Project): string {
  return `# ${project.name}

Generated with Space Craft.

## Files
${project.pages.map((page) => `- ${pageFileName(page)}`).join("\n")}
- assets/css/styles.css
- assets/js/main.js
- sitemap.xml
- robots.txt

## Hosting
- Netlify Drop: https://app.netlify.com/drop (drag this folder)
- Cloudflare Pages: https://pages.cloudflare.com
- GitHub Pages: push these files, then Settings -> Pages
- Any classic hosting: upload via FTP to public_html

## Before going live
- Replace https://your-domain.com in sitemap.xml and robots.txt with your real domain.
- Edit assets/css/styles.css for colors and fonts.
`;
}

/**
 * Exporte tout le site en fichiers séparés et éditables :
 * pages HTML, styles.css, main.js, sitemap, robots, favicon.
 */
export function exportSite(project: Project): SiteFiles {
  const files: SiteFiles = {};
  const rules: string[] = [];
  const tablet: string[] = [];
  const mobile: string[] = [];

  for (const page of project.pages) {
    for (const child of page.root.children ?? []) {
      collectCss(child, rules, tablet, mobile);
    }
  }

  const animations = animationsCss(project);
  files["assets/css/styles.css"] = [
    "*, *::before, *::after { box-sizing: border-box; }",
    "body { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }",
    "img { max-width: 100%; height: auto; display: block; }",
    "a { color: inherit; }",
    "input, textarea, button { font: inherit; }",
    "form input, form textarea { padding: 10px 12px; border-radius: 8px; border: 1px solid rgba(17, 17, 20, 0.15); }",
    "form button { align-self: flex-start; padding: 10px 20px; border: 0; border-radius: 999px; background: #F42902; color: #fff; font-weight: 600; cursor: pointer; }",
    ...rules,
    tablet.length ? `@media (max-width: 980px) {\n${tablet.join("\n")}\n}` : "",
    mobile.length ? `@media (max-width: 640px) {\n${mobile.join("\n")}\n}` : "",
    animations,
    project.settings.globalCss ?? "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const script = [
    animations ? SCROLL_ANIM_SCRIPT : "",
    project.settings.globalJs ?? "",
  ]
    .filter(Boolean)
    .join("\n\n");
  if (script) files["assets/js/main.js"] = script;

  const favicon = faviconInfo(project.settings.favicon);
  Object.assign(files, favicon.files);
  const fonts = googleFontsLink(project);
  const socialImage = project.settings.socialImage?.trim();

  for (const page of project.pages) {
    const body = (page.root.children ?? []).map(elementToHtml).join("\n");
    files[pageFileName(page)] = `<!doctype html>
<html lang="${escapeHtml(project.settings.language)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}" />
  ${favicon.href ? `<link rel="icon" href="${escapeHtml(favicon.href)}" />` : ""}
  <meta property="og:title" content="${escapeHtml(page.title)}" />
  <meta property="og:description" content="${escapeHtml(page.description)}" />
  <meta property="og:type" content="website" />
  ${socialImage ? `<meta property="og:image" content="${escapeHtml(socialImage)}" />` : ""}
  ${fonts}
  <link rel="stylesheet" href="assets/css/styles.css" />
  ${script ? `<script src="assets/js/main.js" defer></script>` : ""}
  ${project.settings.headCode ?? ""}
</head>
<body>
${body}
${project.settings.bodyCode ?? ""}
</body>
</html>
`;
  }

  files["sitemap.xml"] = sitemap(project);
  files["robots.txt"] =
    "User-agent: *\nAllow: /\nSitemap: https://your-domain.com/sitemap.xml\n";
  files["README.md"] = readme(project);
  return files;
}
