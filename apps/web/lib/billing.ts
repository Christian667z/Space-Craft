import { isAdmin } from "./admin";
import { getDb } from "./db";
import { createMonCashPayment, moncashConfigured } from "./moncash";
import { createNatCashPayment } from "./natcash";
import { getPlan, type PlanId } from "./plans";
import { createStripeCheckout, stripeConfigured } from "./stripe";

export type PaymentProvider = "stripe" | "moncash" | "natcash" | "simulation";

export class PaymentError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "PaymentError";
  }
}

export type Subscription = {
  id: string;
  owner: string;
  planId: string;
  status: "active" | "canceled" | "pending";
  provider: string;
  providerRef?: string;
  currentPeriodEnd?: string;
  createdAt: string;
  updatedAt: string;
};

export type BillingTransaction = {
  id: string;
  owner: string;
  planId: string;
  amount: number;
  currency: string;
  provider: string;
  status: "pending" | "completed" | "failed";
  providerRef?: string;
  createdAt: string;
};

export type CheckoutResult =
  | { kind: "redirect"; url: string }
  | { kind: "simulation"; transactionId: string };

type SubscriptionRow = {
  id: string;
  owner: string;
  plan_id: string;
  status: Subscription["status"];
  provider: string;
  provider_ref: string | null;
  current_period_end: string | null;
  created_at: string;
  updated_at: string;
};

type TransactionRow = {
  id: string;
  owner: string;
  plan_id: string;
  amount: number;
  currency: string;
  provider: string;
  status: BillingTransaction["status"];
  provider_ref: string | null;
  created_at: string;
};

function rowToSubscription(row: SubscriptionRow): Subscription {
  return {
    id: row.id,
    owner: row.owner,
    planId: row.plan_id,
    status: row.status,
    provider: row.provider,
    providerRef: row.provider_ref ?? undefined,
    currentPeriodEnd: row.current_period_end ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToTransaction(row: TransactionRow): BillingTransaction {
  return {
    id: row.id,
    owner: row.owner,
    planId: row.plan_id,
    amount: row.amount,
    currency: row.currency,
    provider: row.provider,
    status: row.status,
    providerRef: row.provider_ref ?? undefined,
    createdAt: row.created_at,
  };
}

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function getActiveSubscription(
  owner: string,
): Promise<Subscription | undefined> {
  const db = await getDb();
  const row = await db.get<SubscriptionRow>(
    "SELECT * FROM subscriptions WHERE owner = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1",
    [owner],
  );
  return row ? rowToSubscription(row) : undefined;
}

/** Plan effectif : abonnement actif, sinon free. Les admins ont tout. */
export async function getEffectivePlanId(
  owner: string | null | undefined,
): Promise<PlanId> {
  if (!owner) return "free";
  if (await isAdmin(owner)) return "agency";
  const subscription = await getActiveSubscription(owner);
  return (subscription?.planId as PlanId | undefined) ?? "free";
}

export async function listTransactions(
  owner: string,
): Promise<BillingTransaction[]> {
  const db = await getDb();
  const rows = await db.all<TransactionRow>(
    "SELECT * FROM transactions WHERE owner = ? ORDER BY created_at DESC",
    [owner],
  );
  return rows.map(rowToTransaction);
}

/** Admin : toutes les transactions de la plateforme. */
export async function listAllTransactions(
  limit = 100,
): Promise<BillingTransaction[]> {
  const db = await getDb();
  const rows = await db.all<TransactionRow>(
    "SELECT * FROM transactions ORDER BY created_at DESC LIMIT ?",
    [limit],
  );
  return rows.map(rowToTransaction);
}

export function paymentProvidersAvailability(): {
  stripe: boolean;
  moncash: boolean;
  natcash: boolean;
  simulation: boolean;
} {
  return {
    stripe: stripeConfigured(),
    moncash: moncashConfigured(),
    natcash: Boolean(
      process.env.NATCASH_MERCHANT_ID && process.env.NATCASH_API_KEY,
    ),
    simulation: process.env.PAYMENT_SIMULATION === "1",
  };
}

/** Crée une transaction en attente puis lance le paiement du prestataire choisi. */
export async function startCheckout(
  owner: string,
  planId: string,
  provider: PaymentProvider,
): Promise<CheckoutResult> {
  const plan = getPlan(planId);
  if (!plan || plan.price <= 0) {
    throw new PaymentError("Invalid plan", "invalid_plan");
  }

  const database = await getDb();
  const now = new Date().toISOString();
  const transactionId = newId("tx");
  await database.run(
    "INSERT INTO transactions (id, owner, plan_id, amount, currency, provider, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'USD', ?, 'pending', ?, ?)",
    [transactionId, owner, plan.id, plan.price, provider, now, now],
  );

  try {
    if (provider === "simulation") {
      if (process.env.PAYMENT_SIMULATION !== "1") {
        throw new PaymentError("Payment simulation is disabled", "simulation_disabled");
      }
      return { kind: "simulation", transactionId };
    }

    if (provider === "stripe") {
      if (!stripeConfigured()) {
        throw new PaymentError(
          "Stripe is not configured (STRIPE_SECRET_KEY)",
          "provider_unconfigured",
        );
      }
      const appUrl = process.env.AUTH_URL ?? "http://localhost:3000";
      const { url, sessionId } = await createStripeCheckout({
        transactionId,
        owner,
        planId: plan.id,
        planName: plan.name,
        amount: plan.price,
        successUrl: `${appUrl}/billing?checkout=success`,
        cancelUrl: `${appUrl}/pricing`,
      });
      await database.run(
        "UPDATE transactions SET provider_ref = ?, updated_at = ? WHERE id = ?",
        [sessionId, new Date().toISOString(), transactionId],
      );
      return { kind: "redirect", url };
    }

    if (provider === "moncash") {
      if (!moncashConfigured()) {
        throw new PaymentError(
          "MonCash is not configured (MONCASH_CLIENT_ID / MONCASH_CLIENT_SECRET)",
          "provider_unconfigured",
        );
      }
      const { url } = await createMonCashPayment({
        transactionId,
        amountUsd: plan.price,
      });
      return { kind: "redirect", url };
    }

    if (provider === "natcash") {
      const { url } = await createNatCashPayment();
      return { kind: "redirect", url };
    }

    throw new PaymentError("Unknown provider", "invalid_provider");
  } catch (error) {
    await database.run(
      "UPDATE transactions SET status = 'failed', updated_at = ? WHERE id = ?",
      [new Date().toISOString(), transactionId],
    );
    throw error;
  }
}

/**
 * Marque une transaction comme payée et active l'abonnement.
 * Idempotent : peut être appelé par le webhook Stripe, la confirmation MonCash
 * ou la simulation locale.
 */
export async function completeTransaction(
  owner: string,
  transactionId: string,
  providerRef?: string,
): Promise<boolean> {
  const database = await getDb();
  const transaction = await database.get<TransactionRow>(
    "SELECT * FROM transactions WHERE id = ? AND owner = ?",
    [transactionId, owner],
  );
  if (!transaction) return false;
  if (transaction.status === "completed") return true;

  const now = new Date().toISOString();
  await database.run(
    "UPDATE transactions SET status = 'completed', provider_ref = COALESCE(?, provider_ref), updated_at = ? WHERE id = ?",
    [providerRef ?? null, now, transactionId],
  );

  await database.run(
    "UPDATE subscriptions SET status = 'canceled', updated_at = ? WHERE owner = ? AND status = 'active'",
    [now, owner],
  );

  const periodEnd = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000,
  ).toISOString();
  await database.run(
    "INSERT INTO subscriptions (id, owner, plan_id, status, provider, provider_ref, current_period_end, created_at, updated_at) VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?)",
    [
      newId("sub"),
      owner,
      transaction.plan_id,
      transaction.provider,
      providerRef ?? transaction.provider_ref ?? null,
      periodEnd,
      now,
      now,
    ],
  );
  return true;
}

export async function cancelSubscription(owner: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.run(
    "UPDATE subscriptions SET status = 'canceled', updated_at = ? WHERE owner = ? AND status = 'active'",
    [new Date().toISOString(), owner],
  );
  return result.changes > 0;
}

/** Renouvellement (webhook `invoice.paid`) : identifié par la référence prestataire. */
export async function extendSubscriptionByProviderRef(
  providerRef: string,
): Promise<boolean> {
  const periodEnd = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000,
  ).toISOString();
  const db = await getDb();
  const result = await db.run(
    "UPDATE subscriptions SET current_period_end = ?, updated_at = ? WHERE provider_ref = ? AND status = 'active'",
    [periodEnd, new Date().toISOString(), providerRef],
  );
  return result.changes > 0;
}

/** Résiliation (webhook `customer.subscription.deleted`). */
export async function cancelSubscriptionByProviderRef(
  providerRef: string,
): Promise<boolean> {
  const db = await getDb();
  const result = await db.run(
    "UPDATE subscriptions SET status = 'canceled', updated_at = ? WHERE provider_ref = ? AND status = 'active'",
    [new Date().toISOString(), providerRef],
  );
  return result.changes > 0;
}
