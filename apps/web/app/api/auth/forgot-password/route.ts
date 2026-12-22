import { sendResetEmail } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { createResetToken, getUser } from "@/lib/users";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Demande de réinitialisation. La réponse est identique que le compte existe
 * ou non (pas d'énumération d'emails). Le jeton est stocké haché et envoyé par
 * email (Resend) ; il n'est jamais affiché en production.
 */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  if (!(await rateLimit(`forgot:${ip}`, 5, 60 * 60 * 1000)).allowed) {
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

  const user = await getUser(email);
  let resetPath: string | undefined;
  let emailSent = false;

  if (user?.passwordHash) {
    const token = await createResetToken(email);
    const origin = process.env.AUTH_URL ?? new URL(request.url).origin;
    resetPath = `/reset-password?token=${token}`;
    emailSent = await sendResetEmail(email, `${origin}${resetPath}`);
  }

  return Response.json({
    ok: true,
    emailSent,
    // Lien renvoyé à l'écran uniquement en dev, quand aucun email n'est parti.
    resetPath:
      !emailSent && process.env.AUTH_DEV_EMAIL === "1" ? resetPath : undefined,
  });
}
