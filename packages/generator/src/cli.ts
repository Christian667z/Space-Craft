#!/usr/bin/env node
import { existsSync } from "node:fs";
import path from "node:path";
import { generateSite } from "./generate.js";

type ParsedArgs = Record<string, string | boolean>;

function parseArgs(argv: string[]): { command?: string; args: ParsedArgs } {
  const [command, ...rest] = argv;
  const args: ParsedArgs = {};
  for (let i = 0; i < rest.length; i++) {
    const current = rest[i];
    if (!current.startsWith("--")) continue;
    const key = current.slice(2);
    const next = rest[i + 1];
    if (next === undefined || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      i++;
    }
  }
  return { command, args };
}

function findTemplatesDir(start: string): string | undefined {
  let dir = path.resolve(start);
  for (;;) {
    const candidate = path.join(dir, "packages", "templates");
    if (existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

function usage(): void {
  console.log(`Space Craft generator

Usage:
  spacecraft build --template <id|path> --config <file.json> --out <dir> [options]

Options:
  --templates <dir>        Templates directory (default: auto-detected)
  --no-zip                 Do not create the ZIP archive
  --license <type>         personal | commercial (overrides config)
  --buyer <name>           Buyer name (overrides config)
  --lang <locale>          fr | ht | en | es (overrides config)
`);
}

async function main(): Promise<void> {
  const { command, args } = parseArgs(process.argv.slice(2));
  if (command !== "build") {
    usage();
    process.exit(command ? 1 : 0);
  }

  const template = typeof args.template === "string" ? args.template : "";
  const config = typeof args.config === "string" ? args.config : "";
  const out = typeof args.out === "string" ? args.out : "dist";
  if (!template || !config) {
    usage();
    process.exit(1);
  }

  let templateDir: string;
  if (template.includes("/") || template.includes("\\")) {
    templateDir = path.resolve(template);
  } else {
    const templatesDir =
      typeof args.templates === "string"
        ? path.resolve(args.templates)
        : findTemplatesDir(process.cwd());
    if (!templatesDir) {
      throw new Error(
        "Templates directory not found. Run from the repo or use --templates <dir>.",
      );
    }
    templateDir = path.join(templatesDir, template);
  }

  const license =
    args.license === "personal" || args.license === "commercial"
      ? args.license
      : undefined;
  const language =
    args.lang === "fr" || args.lang === "ht" || args.lang === "en" || args.lang === "es"
      ? args.lang
      : undefined;

  const result = await generateSite({
    templateDir,
    configPath: path.resolve(config),
    outDir: path.resolve(out),
    zip: args["no-zip"] !== true,
    overrides: {
      license,
      language,
      buyer: typeof args.buyer === "string" ? args.buyer : undefined,
    },
  });

  console.log(`✓ Site generated: ${result.outputDir}`);
  if (result.zipPath) console.log(`✓ ZIP archive:  ${result.zipPath}`);
  console.log(`  Order: ${result.orderId} · License: ${result.license}`);
}

main().catch((error: unknown) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
