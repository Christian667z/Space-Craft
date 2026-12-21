import { rateLimit } from "@/lib/rate-limit";
import { getUser, setUserPassword } from "@/lib/users";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Création de compte email + mot de passe (hash bcrypt, jamais en clair). */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  if (!rateLimit(`register:${ip}`, 5, 60 * 60 * 1000).allowed) {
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
  if (getUser(email)) {
    return Response.json(
      { error: "An account already exists for this email. Sign in instead." },
      { status: 409 },
    );
  }

  await setUserPassword(email, password);
  return Response.json({ ok: true }, { status: 201 });
}
