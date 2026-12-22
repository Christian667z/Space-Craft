import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import { ensureUser, markEmailVerified, verifyPassword } from "@/lib/users";
import { rateLimit, resetRateLimit } from "@/lib/rate-limit";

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
  // Connexion email + mot de passe (hash bcrypt en base).
  Credentials({
    id: "password",
    name: "Email and password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      const email =
        typeof credentials?.email === "string"
          ? credentials.email.trim().toLowerCase()
          : "";
      const password =
        typeof credentials?.password === "string" ? credentials.password : "";
      if (!email || !password) return null;

      // Anti-bruteforce : 10 tentatives par email et par 10 minutes.
      const attemptKey = `login:${email}`;
      if (!(await rateLimit(attemptKey, 10, 10 * 60 * 1000)).allowed) return null;

      const valid = await verifyPassword(email, password);
      if (!valid) return null;

      await resetRateLimit(attemptKey);
      return { id: email, email };
    },
  }),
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
  events: {
    // La vraie date de création du compte est enregistrée à la première connexion.
    async signIn({ user, account }) {
      if (!user.email) return;
      await ensureUser(user.email);
      // Google / magic link / dev prouvent déjà l'email ; le mot de passe non.
      if (account?.provider !== "password") {
        await markEmailVerified(user.email);
      }
    },
  },
});
