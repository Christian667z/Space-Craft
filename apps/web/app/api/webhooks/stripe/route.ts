import {
  cancelSubscriptionByProviderRef,
  completeTransaction,
  extendSubscriptionByProviderRef,
} from "@/lib/billing";
import { verifyStripeSignature } from "@/lib/stripe";

type StripeEvent = {
  type?: string;
  data?: {
    object?: {
      id?: string;
      subscription?: string;
      metadata?: Record<string, string>;
    };
  };
};

/**
 * Webhook Stripe :
 * - checkout.session.completed : active l'abonnement
 * - invoice.paid              : renouvelle la période
 * - customer.subscription.deleted : résilie
 */
export async function POST(request: Request) {
  const payload = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!verifyStripeSignature(payload, signature)) {
    return new Response("Invalid signature", { status: 400 });
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return new Response("Invalid payload", { status: 400 });
  }

  const object = event.data?.object;

  if (event.type === "checkout.session.completed") {
    const transactionId = object?.metadata?.transactionId;
    const owner = object?.metadata?.owner;
    if (transactionId && owner) {
      await completeTransaction(
        owner,
        transactionId,
        object?.subscription ?? object?.id,
      );
    }
  } else if (event.type === "invoice.paid") {
    if (object?.subscription) {
      await extendSubscriptionByProviderRef(object.subscription);
    }
  } else if (event.type === "customer.subscription.deleted") {
    if (object?.id) {
      await cancelSubscriptionByProviderRef(object.id);
    }
  }

  return Response.json({ received: true });
}
