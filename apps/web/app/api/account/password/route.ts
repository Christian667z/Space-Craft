import { auth } from "@/auth";
import { rateLimit } from "@/lib/rate-limit";
import { hasPassword, setUserPassword, verifyPassword } from "@/lib/users";

/**
 * Définit / change le mot de passe du compte connecté.
 * Si un mot de passe existe déjà, l'actuel est exigé
 * (sauf récupération via le lien de réinitialisation).
 */
export async function POST(request: Request) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await rateLimit(`password:${owner}`, 5, 10 * 60 * 1000)).allowed) {
    return Response.json(
      { error: "Too many attempts. Try again later." },
      { status: 429 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    currentPassword?: string;
    password?: string;
  } | null;
  const password = body?.password ?? "";

  if (await hasPassword(owner)) {
    const current = body?.currentPassword ?? "";
    const valid = current ? await verifyPassword(owner, current) : false;
    if (!valid) {
      return Response.json(
        { error: "Current password is incorrect." },
        { status: 400 },
      );
    }
  }
  if (password.length < 8) {
    return Response.json(
      { error: "Password must be at least 8 characters." },
      { status: 400 },
    );
  }
  await setUserPassword(owner, password);
  return Response.json({ ok: true });
}
