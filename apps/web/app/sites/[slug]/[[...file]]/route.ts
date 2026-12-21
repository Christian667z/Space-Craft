import { readFile } from "node:fs/promises";
import path from "node:path";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

type Context = { params: Promise<{ slug: string; file?: string[] }> };

/** Sert les sites publiés depuis data/published/<slug>/. */
export async function GET(_request: Request, context: Context) {
  const { slug, file } = await context.params;
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return new Response("Not found", { status: 404 });
  }
  const relative = file?.length ? file.join("/") : "index.html";
  const root = path.join(process.cwd(), "data", "published", slug);
  const target = path.resolve(root, relative);
  if (target !== root && !target.startsWith(root + path.sep)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const content = await readFile(target);
    const extension = path.extname(target).toLowerCase();
    return new Response(new Uint8Array(content), {
      headers: {
        "content-type": MIME[extension] ?? "application/octet-stream",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
