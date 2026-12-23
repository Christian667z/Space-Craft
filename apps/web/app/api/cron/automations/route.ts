import { runDueSchedules } from "@/lib/studio-automation";

/**
 * Planificateur des workflows d'automation.
 * À appeler par un cron externe (Vercel Cron, GitHub Actions, uptime robot…)
 * avec `Authorization: Bearer <CRON_SECRET>`.
 */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json(
      { error: "CRON_SECRET is not configured" },
      { status: 503 },
    );
  }
  const bearer = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  if (bearer !== secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await runDueSchedules();
    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error("[automation cron]", error);
    return Response.json({ error: "Internal error" }, { status: 500 });
  }
}
