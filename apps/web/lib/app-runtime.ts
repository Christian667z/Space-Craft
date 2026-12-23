import type { Project } from "@spacecraft/studio-core";

/**
 * Runtime applicatif : résolution des fichiers générés par `exportSite`
 * pour servir une application à /app/<projectId>/<...path>.
 */

export type AppFile = { content: string; mimeType: string };

const MIME_TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  json: "application/json; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  ico: "image/x-icon",
  woff: "font/woff",
  woff2: "font/woff2",
};

export function mimeTypeOf(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return MIME_TYPES[extension] ?? "application/octet-stream";
}

/**
 * Trouve le fichier correspondant au chemin demandé :
 * - `/` → index.html
 * - `/menu` → menu.html (puis menu/index.html)
 * - `/assets/css/styles.css` → le fichier exact
 */
export function resolveAppFile(
  files: Record<string, string>,
  segments: string[],
): AppFile | undefined {
  const clean = segments.filter(Boolean);
  const joined = clean.join("/");
  const candidates = joined
    ? [joined, `${joined}.html`, `${joined}/index.html`]
    : ["index.html"];
  for (const candidate of candidates) {
    if (files[candidate] !== undefined) {
      return { content: files[candidate], mimeType: mimeTypeOf(candidate) };
    }
  }
  return undefined;
}

/** Page du design correspondant à un chemin (pour les métadonnées / 404). */
export function findPageByPath(
  project: Project,
  segments: string[],
): Project["pages"][number] | undefined {
  const requested = `/${segments.filter(Boolean).join("/")}`.replace(/\/$/, "") || "/";
  return project.pages.find(
    (page) => (page.path.replace(/\/$/, "") || "/") === requested,
  );
}

/**
 * Adapte le HTML exporté pour être servi sous un préfixe (/app/<id> ou /p/<slug>) :
 * - `<base href="...">` pour que les assets relatifs (assets/css…) se résolvent ;
 * - réécriture des liens absolus internes (href/src/action="/…") sous le préfixe,
 *   sans toucher aux URLs externes, aux protocoles relatifs (//) ni à /api/.
 */
export function adaptHtmlForBase(html: string, base: string): string {
  const normalized = base.endsWith("/") ? base : `${base}/`;
  // La balise <base> existante ne doit pas être réécrite comme un lien.
  const bases: string[] = [];
  let output = html.replace(/<base\s[^>]*>/gi, (match) => {
    bases.push(match);
    return `\u0000BASE${bases.length - 1}\u0000`;
  });
  output = output.replace(
    /\b(href|src|action)="\/(?!\/|api\/)/g,
    (_match, attribute: string) => `${attribute}="${normalized}`,
  );
  output = output.replace(
    /\u0000BASE(\d+)\u0000/g,
    (_match, index: string) => bases[Number(index)],
  );
  if (!/<base\s/i.test(output)) {
    output = output.replace(
      /<head([^>]*)>/i,
      `<head$1>\n  <base href="${normalized}" />`,
    );
  }
  return output;
}
