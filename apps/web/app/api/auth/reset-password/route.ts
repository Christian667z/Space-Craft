import { rateLimit } from "@/lib/rate-limit";
import { consumeResetToken } from "@/lib/users";

/** Réinitialisation du mot de passe via un jeton à usage unique (1 h). */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  if (!(await rateLimit(`reset:${ip}`, 10, 60 * 60 * 1000)).allowed) {
    return Response.json(
      { error: "Too many attempts. Try again later." },
      { status: 429 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    token?: string;
    password?: string;
  } | null;
  const token = body?.token ?? "";
  const password = body?.password ?? "";
  if (!token) {
    return Response.json({ error: "Missing token." }, { status: 400 });
  }
  if (password.length < 8) {
    return Response.json(
      { error: "Password must be at least 8 characters." },
      { status: 400 },
    );
  }
  const ok = await consumeResetToken(token, password);
  if (!ok) {
    return Response.json(
      { error: "This reset link is invalid or expired." },
      { status: 400 },
    );
  }
  return Response.json({ ok: true });
}
