import { sendVerificationEmail } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";
import { createVerificationToken, getUser, setUserPassword } from "@/lib/users";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Création de compte email + mot de passe (hash bcrypt, jamais en clair). */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  if (!(await rateLimit(`register:${ip}`, 5, 60 * 60 * 1000)).allowed) {
    return Response.json(
      { error: "Too many attempts. Try again later." },
      { status: 429 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    email?: string;
    password?: string;
  } | null;
  const email = (body?.email ?? "").trim().toLowerCase();
  const password = body?.password ?? "";

  if (!EMAIL_PATTERN.test(email)) {
    return Response.json({ error: "Invalid email address." }, { status: 400 });
  }
  if (password.length < 8) {
    return Response.json(
      { error: "Password must be at least 8 characters." },
      { status: 400 },
    );
  }
  if (await getUser(email)) {
    return Response.json(
      { error: "An account already exists for this email. Sign in instead." },
      { status: 409 },
    );
  }

  await setUserPassword(email, password);

  // Vérification de l'adresse email (lien à usage unique, 24 h).
  const token = await createVerificationToken(email);
  const origin = process.env.AUTH_URL ?? new URL(request.url).origin;
  const verifyPath = `/verify-email?token=${token}`;
  const sent = await sendVerificationEmail(email, `${origin}${verifyPath}`);

  return Response.json(
    {
      ok: true,
      emailSent: sent,
      // Jamais affiché en production : seulement en dev sans service d'email.
      verifyPath:
        !sent && process.env.AUTH_DEV_EMAIL === "1" ? verifyPath : undefined,
    },
    { status: 201 },
  );
}
