import { cp, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";

type Context = { params: Promise<{ slug: string }> };

const SLUG_PATTERN = /^[a-z0-9-]+$/;
const VERSION_PATTERN = /^[0-9A-Za-z._-]+$/;

async function ownsSlug(owner: string, slug: string): Promise<boolean> {
  const db = await getDb();
  const row = await db.get(
    "SELECT slug FROM published_sites WHERE slug = ? AND owner = ?",
    [slug, owner],
  );
  return Boolean(row);
}

function siteDirectory(slug: string): string {
  return path.join(process.cwd(), "data", "published", slug);
}

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { slug } = await context.params;
  if (!SLUG_PATTERN.test(slug) || !(await ownsSlug(owner, slug))) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const versions = (
    await readdir(path.join(siteDirectory(slug), "versions")).catch(
      () => [] as string[],
    )
  )
    .sort()
    .reverse();
  return Response.json({ versions });
}

export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { slug } = await context.params;
  if (!SLUG_PATTERN.test(slug) || !(await ownsSlug(owner, slug))) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const body = (await request.json().catch(() => null)) as {
    action?: string;
    version?: string;
  } | null;
  if (body?.action !== "rollback" || !body.version) {
    return Response.json({ error: "Invalid payload" }, { status: 400 });
  }
  if (!VERSION_PATTERN.test(body.version)) {
    return Response.json({ error: "Invalid version" }, { status: 400 });
  }

  const directory = siteDirectory(slug);
  const versionDirectory = path.join(directory, "versions", body.version);
  let entries: string[];
  try {
    entries = await readdir(versionDirectory);
  } catch {
    return Response.json({ error: "Version not found" }, { status: 404 });
  }

  const current = (await readdir(directory)).filter(
    (entry) => entry !== "versions",
  );
  for (const entry of current) {
    await rm(path.join(directory, entry), { recursive: true, force: true });
  }
  for (const entry of entries) {
    await cp(
      path.join(versionDirectory, entry),
      path.join(directory, entry),
      { recursive: true },
    );
  }
  return Response.json({ ok: true, version: body.version });
}

export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { slug } = await context.params;
  if (!SLUG_PATTERN.test(slug) || !(await ownsSlug(owner, slug))) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  await rm(siteDirectory(slug), { recursive: true, force: true });
  const db = await getDb();
  await db.run("DELETE FROM published_sites WHERE slug = ? AND owner = ?", [
    slug,
    owner,
  ]);
  return Response.json({ ok: true });
}
