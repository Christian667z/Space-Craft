import { auth } from "@/auth";
import { renderProjectPreview } from "@/lib/preview";
import { getProject } from "@/lib/projects";
import {
  createTemplateSubmission,
  ensureMarketplaceSeeded,
  listTemplates,
  TEMPLATE_CATEGORIES,
} from "@/lib/marketplace";

function numberParam(url: URL, key: string): number | undefined {
  const raw = url.searchParams.get(key);
  if (raw === null || raw === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

export async function GET(request: Request) {
  await ensureMarketplaceSeeded();
  const url = new URL(request.url);
  const sortParam = url.searchParams.get("sort");
  const sort =
    sortParam === "price_asc" || sortParam === "price_desc" ? sortParam : "newest";
  const templates = await listTemplates({
    q: url.searchParams.get("q") ?? undefined,
    category: url.searchParams.get("category") ?? undefined,
    min: numberParam(url, "min"),
    max: numberParam(url, "max"),
    sort,
  });
  return Response.json({ templates });
}

export async function POST(request: Request) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    description?: string;
    category?: string;
    price?: number;
    projectId?: string;
    tags?: string[];
    license?: string;
    mode?: "draft" | "submit";
  } | null;

  const name = (body?.name ?? "").trim();
  const description = (body?.description ?? "").trim();
  const category = body?.category ?? "";
  const price = Number(body?.price ?? 0);
  const projectId = body?.projectId ?? "";

  if (name.length < 3 || name.length > 60) {
    return Response.json({ error: "Name must be 3-60 characters" }, { status: 400 });
  }
  if (description.length < 10 || description.length > 200) {
    return Response.json(
      { error: "Description must be 10-200 characters" },
      { status: 400 },
    );
  }
  if (!TEMPLATE_CATEGORIES.includes(category as never)) {
    return Response.json({ error: "Invalid category" }, { status: 400 });
  }
  if (!Number.isFinite(price) || price < 0 || price > 500) {
    return Response.json({ error: "Price must be between 0 and 500" }, { status: 400 });
  }
  if (!projectId) {
    return Response.json({ error: "A project is required" }, { status: 400 });
  }
  const project = await getProject(owner, projectId);
  if (!project) {
    return Response.json({ error: "Project not found" }, { status: 404 });
  }

  const tags = Array.isArray(body?.tags)
    ? body.tags
        .filter((tag): tag is string => typeof tag === "string")
        .map((tag) => tag.trim())
        .filter(Boolean)
        .slice(0, 8)
    : [];

  const template = await createTemplateSubmission({
    creator: owner,
    name,
    description,
    category,
    price,
    tags,
    license: body?.license === "personal" ? "personal" : "commercial",
    status: body?.mode === "draft" ? "draft" : "pending",
    previewHtml: renderProjectPreview(project.document),
    projectDocument: project.document,
  });
  return Response.json({ template }, { status: 201 });
}
