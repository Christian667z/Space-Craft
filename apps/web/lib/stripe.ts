import { createHmac, timingSafeEqual } from "node:crypto";

export type StripeCheckoutInput = {
  transactionId: string;
  owner: string;
  planId: string;
  planName: string;
  amount: number; // USD
  successUrl: string;
  cancelUrl: string;
};

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

/** Crée une session Stripe Checkout (appel API direct, sans SDK). */
export async function createStripeCheckout(
  input: StripeCheckoutInput,
): Promise<{ url: string; sessionId: string }> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured (STRIPE_SECRET_KEY)");

  const body = new URLSearchParams();
  body.set("mode", "subscription");
  body.set("success_url", input.successUrl);
  body.set("cancel_url", input.cancelUrl);
  body.set("client_reference_id", input.transactionId);
  body.set("line_items[0][quantity]", "1");
  body.set("line_items[0][price_data][currency]", "usd");
  body.set(
    "line_items[0][price_data][unit_amount]",
    String(Math.round(input.amount * 100)),
  );
  body.set("line_items[0][price_data][recurring][interval]", "month");
  body.set(
    "line_items[0][price_data][product_data][name]",
    `Space Craft - ${input.planName}`,
  );
  body.set("metadata[transactionId]", input.transactionId);
  body.set("metadata[owner]", input.owner);
  body.set("metadata[planId]", input.planId);
  // Recopiés sur l'abonnement pour les webhooks de renouvellement/résiliation.
  body.set("subscription_data[metadata][transactionId]", input.transactionId);
  body.set("subscription_data[metadata][owner]", input.owner);
  body.set("subscription_data[metadata][planId]", input.planId);

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Stripe error: ${text.slice(0, 200)}`);
  }
  const data = (await response.json()) as { id: string; url: string };
  return { url: data.url, sessionId: data.id };
}

/** Vérifie la signature d'un webhook Stripe (header `stripe-signature`). */
export function verifyStripeSignature(
  payload: string,
  header: string | null,
): boolean {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts: Record<string, string> = {};
  for (const part of header.split(",")) {
    const [key, value] = part.split("=");
    if (key && value) parts[key] = value;
  }
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) return false;
  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");
  const expectedBuffer = Buffer.from(expected, "utf8");
  const signatureBuffer = Buffer.from(signature, "utf8");
  return (
    expectedBuffer.length === signatureBuffer.length &&
    timingSafeEqual(expectedBuffer, signatureBuffer)
  );
}
