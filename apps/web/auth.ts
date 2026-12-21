import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";

// Connexion de test locale : activée uniquement par variable d'environnement,
// jamais par défaut (à ne jamais définir en production).
const devEmailEnabled = process.env.AUTH_DEV_EMAIL === "1";

const providers = [
  // Google OAuth - activé seulement si les clés sont configurées.
  ...(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET
    ? [Google]
    : []),
  // Magic link par email via Resend - activé si la clé est configurée.
  ...(process.env.AUTH_RESEND_KEY
    ? [
        Resend({
          apiKey: process.env.AUTH_RESEND_KEY,
          from:
            process.env.AUTH_EMAIL_FROM ?? "Space Craft <auth@spacecraft.site>",
        }),
      ]
    : []),
  // Connexion de test locale, sans envoi d'email. Refusée en production.
  Credentials({
    id: "dev-email",
    name: "Dev email",
    credentials: {
      email: { label: "Email", type: "email" },
    },
    authorize(credentials) {
      if (!devEmailEnabled) return null;
      const email =
        typeof credentials?.email === "string" ? credentials.email.trim() : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
      return { id: email, email, name: email.split("@")[0] };
    },
  }),
];

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  pages: { signIn: "/signin" },
  session: { strategy: "jwt" },
  trustHost: true,
});
