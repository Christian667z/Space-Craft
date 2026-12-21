import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import Handlebars from "handlebars";
import { zipSync, type Zippable } from "fflate";
import {
  manifestSchema,
  normalizeConfig,
  projectConfigSchema,
  type Locale,
  type Manifest,
  type NormalizedConfig,
} from "@spacecraft/shared";
import { renderLicense, renderReadme } from "./docs.js";

Handlebars.registerHelper("eq", (a: unknown, b: unknown) => a === b);
Handlebars.registerHelper("year", () => new Date().getFullYear());
Handlebars.registerHelper("digits", (value: unknown) =>
  String(value ?? "").replace(/\D/g, ""),
);

const ALLOWED_IMAGE_EXT = [".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif"];

export type GenerateOptions = {
  /** Dossier du template (contient manifest.json et src/). */
  templateDir: string;
  /** Chemin du fichier de config JSON. */
  configPath: string;
  /** Dossier de sortie. */
  outDir: string;
  /** Générer le ZIP (défaut true). */
  zip?: boolean;
  /** Valeurs qui écrasent la config (CLI). */
  overrides?: {
    license?: "personal" | "commercial";
    buyer?: string;
    language?: Locale;
  };
};

export type GenerateResult = {
  outputDir: string;
  zipPath?: string;
  siteName: string;
  orderId: string;
  license: "personal" | "commercial";
  files: string[];
};

async function readJson(file: string): Promise<unknown> {
  let raw: string;
  try {
    raw = await readFile(file, "utf8");
  } catch {
    throw new Error(`File not found: ${file}`);
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`Invalid JSON in ${file}`);
  }
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "site";
}

async function copyDir(from: string, to: string): Promise<void> {
  let entries;
  try {
    entries = await readdir(from, { withFileTypes: true });
  } catch {
    return; // pas d'assets : ce n'est pas une erreur
  }
  await mkdir(to, { recursive: true });
  for (const entry of entries) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) await copyDir(src, dest);
    else await copyFile(src, dest);
  }
}

async function listFiles(dir: string, base = ""): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...(await listFiles(path.join(dir, entry.name), rel)));
    } else {
      files.push(rel);
    }
  }
  return files.sort();
}

async function toZippable(dir: string, base = ""): Promise<Zippable> {
  const entries: Zippable = {};
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      Object.assign(entries, await toZippable(abs, rel));
    } else {
      entries[rel] = new Uint8Array(await readFile(abs));
    }
  }
  return entries;
}

async function loadTranslations(
  localesDir: string,
  language: Locale,
  fallback: Locale,
): Promise<Record<string, string>> {
  const read = async (locale: Locale): Promise<Record<string, string>> => {
    try {
      const raw = await readFile(
        path.join(localesDir, `${locale}.json`),
        "utf8",
      );
      return JSON.parse(raw) as Record<string, string>;
    } catch {
      return {};
    }
  };
  const base = await read(fallback);
  if (language === fallback) return base;
  return { ...base, ...(await read(language)) };
}

/**
 * Génère un site statique à partir d'un template Space Craft et d'une config,
 * écrit le dossier final et (optionnellement) le ZIP.
 */
export async function generateSite(
  options: GenerateOptions,
): Promise<GenerateResult> {
  const manifest: Manifest = manifestSchema.parse(
    await readJson(path.join(options.templateDir, "manifest.json")),
  );

  const rawConfig = projectConfigSchema.parse(
    await readJson(options.configPath),
  );
  const merged = {
    ...rawConfig,
    ...(options.overrides?.license ? { license: options.overrides.license } : {}),
    ...(options.overrides?.buyer ? { buyer: options.overrides.buyer } : {}),
    ...(options.overrides?.language
      ? { language: options.overrides.language }
      : {}),
  };
  const config: NormalizedConfig = normalizeConfig(manifest, merged);

  // Résolution des images : copier dans assets/images et remplacer par le chemin relatif.
  const srcDir = path.join(options.templateDir, "src");
  const values: Record<string, unknown> = { ...config.values };
  const imageCopies: Array<{ from: string; toRel: string }> = [];
  for (const variable of manifest.variables) {
    if (variable.type !== "image") continue;
    const value = values[variable.key];
    if (typeof value !== "string" || value.trim() === "") continue;
    if (/^https?:\/\//i.test(value)) continue; // URL distante : gardée telle quelle
    const absolute = path.resolve(path.dirname(options.configPath), value);
    const ext = path.extname(absolute).toLowerCase();
    if (!ALLOWED_IMAGE_EXT.includes(ext)) {
      throw new Error(
        `Image "${variable.key}": unsupported extension "${ext}" (${ALLOWED_IMAGE_EXT.join(", ")})`,
      );
    }
    const toRel = `assets/images/${variable.key}${ext}`;
    imageCopies.push({ from: absolute, toRel });
    values[variable.key] = toRel;
  }

  const translations = await loadTranslations(
    path.join(srcDir, "locales"),
    config.language,
    manifest.defaultLanguage,
  );

  const siteName = String(values.siteName ?? manifest.name);
  const slug = slugify(siteName);
  const outputDir = path.join(options.outDir, slug);
  await rm(outputDir, { recursive: true, force: true });
  await mkdir(outputDir, { recursive: true });

  // Compilation Handlebars
  const templateSource = await readFile(path.join(srcDir, "index.html"), "utf8");
  if (templateSource.includes("{{{")) {
    throw new Error(
      "Template error: triple-stache {{{ }}} is forbidden (unescaped HTML).",
    );
  }
  const compiled = Handlebars.compile(templateSource, { noEscape: false });
  const context = {
    ...values,
    sections: config.sections,
    t: translations,
    lang: config.language,
  };
  const html = compiled(context);
  await writeFile(path.join(outputDir, "index.html"), html, "utf8");

  // Assets (CSS, JS, images par défaut) puis images de la config
  await copyDir(path.join(srcDir, "assets"), path.join(outputDir, "assets"));
  for (const image of imageCopies) {
    const target = path.join(outputDir, image.toRel);
    await mkdir(path.dirname(target), { recursive: true });
    try {
      await copyFile(image.from, target);
    } catch {
      throw new Error(`Image not found: ${image.from}`);
    }
  }

  // README + licence
  const files = await listFiles(outputDir);
  await writeFile(
    path.join(outputDir, "README.md"),
    renderReadme({
      siteName,
      slug,
      language: config.language,
      files,
    }),
    "utf8",
  );
  await writeFile(
    path.join(outputDir, "LICENSE.txt"),
    renderLicense({
      license: config.license,
      siteName,
      buyer: config.buyer,
      orderId: config.orderId,
      date: new Date().toISOString().slice(0, 10),
    }),
    "utf8",
  );

  // ZIP
  let zipPath: string | undefined;
  if (options.zip !== false) {
    const zipped = zipSync(await toZippable(outputDir), { level: 6 });
    zipPath = path.join(options.outDir, `${slug}.zip`);
    await writeFile(zipPath, zipped);
  }

  return {
    outputDir,
    zipPath,
    siteName,
    orderId: config.orderId,
    license: config.license,
    files: [...files, "README.md", "LICENSE.txt"].sort(),
  };
}
