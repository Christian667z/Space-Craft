const BRAND_RED = "#F42902";

export function emailConfigured(): boolean {
  return Boolean(process.env.AUTH_RESEND_KEY);
}

async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<boolean> {
  const key = process.env.AUTH_RESEND_KEY;
  if (!key) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.AUTH_EMAIL_FROM ?? "Space Craft <auth@spacecraft.site>",
      to: [input.to],
      subject: input.subject,
      html: input.html,
      ...(input.text ? { text: input.text } : {}),
    }),
  });
  return response.ok;
}

/**
 * Email transactionnel générique (automations, applications).
 * Retourne false si Resend n'est pas configuré ou refuse l'envoi.
 */
export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<boolean> {
  return sendEmail(input);
}

function layout(title: string, body: string): string {
  return `<!doctype html>
<html>
  <body style="margin: 0; padding: 32px; background: #F4F4F7; font-family: Inter, Arial, sans-serif">
    <div style="max-width: 520px; margin: 0 auto; overflow: hidden; border: 1px solid #E5E5EA; border-radius: 16px; background: #FDFDFF">
      <div style="padding: 20px 28px; background: #111114">
        <span style="color: #FDFDFF; font-weight: 800; font-size: 18px">
          Space<span style="color: ${BRAND_RED}">Craft</span>
        </span>
      </div>
      <div style="padding: 28px">
        <h1 style="margin: 0 0 12px; font-size: 22px; color: #111114">${title}</h1>
        ${body}
      </div>
      <div style="padding: 16px 28px; border-top: 1px solid #E5E5EA; font-size: 12px; color: #6B6B76">
        Space Craft - craft your space, own your code.
      </div>
    </div>
  </body>
</html>`;
}

export async function sendResetEmail(
  to: string,
  resetUrl: string,
): Promise<boolean> {
  const html = layout(
    "Reset your password",
    `<p style="margin: 0 0 18px; color: #33333A; line-height: 1.6">
       Someone requested a password reset for your Space Craft account.
       This link is valid for one hour and can be used once.
     </p>
     <a href="${resetUrl}" style="display: inline-block; padding: 12px 22px; border-radius: 999px; background: ${BRAND_RED}; color: #FFFFFF; font-weight: 700; text-decoration: none">
       Choose a new password
     </a>
     <p style="margin: 18px 0 0; font-size: 13px; color: #6B6B76">
       If you did not request this, you can safely ignore this email.
     </p>`,
  );
  return sendEmail({ to, subject: "Reset your Space Craft password", html });
}

export async function sendVerificationEmail(
  to: string,
  verifyUrl: string,
): Promise<boolean> {
  const html = layout(
    "Confirm your email",
    `<p style="margin: 0 0 18px; color: #33333A; line-height: 1.6">
       Welcome to Space Craft! Confirm your email address to activate
       your account. This link is valid for 24 hours.
     </p>
     <a href="${verifyUrl}" style="display: inline-block; padding: 12px 22px; border-radius: 999px; background: ${BRAND_RED}; color: #FFFFFF; font-weight: 700; text-decoration: none">
       Confirm my email
     </a>`,
  );
  return sendEmail({ to, subject: "Confirm your Space Craft email", html });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Email d'authentification pour les applications créées avec Space Craft
 * (vérification d'adresse ou récupération de mot de passe).
 */
export async function sendAppAuthEmail(
  to: string,
  input: { appName: string; kind: "verify" | "reset"; url: string },
): Promise<boolean> {
  const app = escapeHtml(input.appName);
  const verify = input.kind === "verify";
  const title = verify ? "Confirm your email" : "Reset your password";
  const html = layout(
    title,
    `<p style="margin: 0 0 18px; color: #33333A; line-height: 1.6">
       ${
         verify
           ? `Welcome to ${app}! Confirm your email address to activate your account. This link is valid for 24 hours.`
           : `Someone requested a password reset for your ${app} account. This link is valid for one hour and can be used once.`
       }
     </p>
     <a href="${escapeHtml(input.url)}" style="display: inline-block; padding: 12px 22px; border-radius: 999px; background: ${BRAND_RED}; color: #FFFFFF; font-weight: 700; text-decoration: none">
       ${verify ? "Confirm my email" : "Choose a new password"}
     </a>
     <p style="margin: 18px 0 0; font-size: 13px; color: #6B6B76">
       If you did not request this, you can safely ignore this email.
     </p>`,
  );
  return sendEmail({ to, subject: `${title} - ${input.appName}`, html });
}
