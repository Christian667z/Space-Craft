import { rateLimit } from "@/lib/rate-limit";
import { createResetToken, getUser } from "@/lib/users";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Demande de réinitialisation. La réponse est identique que le compte existe
 * ou non (pas d'énumération d'emails). Le lien est envoyé par email quand un
 * service est configuré ; en dev il est renvoyé à l'écran.
 */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  if (!rateLimit(`forgot:${ip}`, 5, 60 * 60 * 1000).allowed) {
    return Response.json(
      { error: "Too many attempts. Try again later." },
      { status: 429 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    email?: string;
  } | null;
  const email = (body?.email ?? "").trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    return Response.json({ error: "Invalid email address." }, { status: 400 });
  }

  const user = getUser(email);
  let resetPath: string | undefined;
  if (user?.passwordHash) {
    const token = createResetToken(email);
    resetPath = `/reset-password?token=${token}`;
    // TODO: envoi par email dès qu'un service (Resend) est configuré.
  }

  return Response.json({
    ok: true,
    resetPath: process.env.AUTH_DEV_EMAIL === "1" ? resetPath : undefined,
  });
}
