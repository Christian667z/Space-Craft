import { isAdmin } from "./admin";
import { getDatabase } from "./db";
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

export function getActiveSubscription(owner: string): Subscription | undefined {
  const row = getDatabase()
    .prepare(
      "SELECT * FROM subscriptions WHERE owner = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1",
    )
    .get(owner) as SubscriptionRow | undefined;
  return row ? rowToSubscription(row) : undefined;
}

/** Plan effectif : abonnement actif, sinon free. Les admins ont tout. */
export function getEffectivePlanId(owner: string | null | undefined): PlanId {
  if (!owner) return "free";
  if (isAdmin(owner)) return "agency";
  const subscription = getActiveSubscription(owner);
  return (subscription?.planId as PlanId | undefined) ?? "free";
}

export function listTransactions(owner: string): BillingTransaction[] {
  const rows = getDatabase()
    .prepare(
      "SELECT * FROM transactions WHERE owner = ? ORDER BY created_at DESC",
    )
    .all(owner) as TransactionRow[];
  return rows.map(rowToTransaction);
}

/** Admin : toutes les transactions de la plateforme. */
export function listAllTransactions(limit = 100): BillingTransaction[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM transactions ORDER BY created_at DESC LIMIT ?")
    .all(limit) as TransactionRow[];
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

  const database = getDatabase();
  const now = new Date().toISOString();
  const transactionId = newId("tx");
  database
    .prepare(
      "INSERT INTO transactions (id, owner, plan_id, amount, currency, provider, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'USD', ?, 'pending', ?, ?)",
    )
    .run(transactionId, owner, plan.id, plan.price, provider, now, now);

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
      database
        .prepare("UPDATE transactions SET provider_ref = ?, updated_at = ? WHERE id = ?")
        .run(sessionId, new Date().toISOString(), transactionId);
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
    database
      .prepare("UPDATE transactions SET status = 'failed', updated_at = ? WHERE id = ?")
      .run(new Date().toISOString(), transactionId);
    throw error;
  }
}

/**
 * Marque une transaction comme payée et active l'abonnement.
 * Idempotent : peut être appelé par le webhook Stripe, la confirmation MonCash
 * ou la simulation locale.
 */
export function completeTransaction(
  owner: string,
  transactionId: string,
  providerRef?: string,
): boolean {
  const database = getDatabase();
  const transaction = database
    .prepare("SELECT * FROM transactions WHERE id = ? AND owner = ?")
    .get(transactionId, owner) as TransactionRow | undefined;
  if (!transaction) return false;
  if (transaction.status === "completed") return true;

  const now = new Date().toISOString();
  database
    .prepare(
      "UPDATE transactions SET status = 'completed', provider_ref = COALESCE(?, provider_ref), updated_at = ? WHERE id = ?",
    )
    .run(providerRef ?? null, now, transactionId);

  database
    .prepare(
      "UPDATE subscriptions SET status = 'canceled', updated_at = ? WHERE owner = ? AND status = 'active'",
    )
    .run(now, owner);

  const periodEnd = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000,
  ).toISOString();
  database
    .prepare(
      "INSERT INTO subscriptions (id, owner, plan_id, status, provider, provider_ref, current_period_end, created_at, updated_at) VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?)",
    )
    .run(
      newId("sub"),
      owner,
      transaction.plan_id,
      transaction.provider,
      providerRef ?? transaction.provider_ref ?? null,
      periodEnd,
      now,
      now,
    );
  return true;
}

export function cancelSubscription(owner: string): boolean {
  const result = getDatabase()
    .prepare(
      "UPDATE subscriptions SET status = 'canceled', updated_at = ? WHERE owner = ? AND status = 'active'",
    )
    .run(new Date().toISOString(), owner);
  return Number(result.changes) > 0;
}

/** Renouvellement (webhook `invoice.paid`) : identifié par la référence prestataire. */
export function extendSubscriptionByProviderRef(providerRef: string): boolean {
  const periodEnd = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000,
  ).toISOString();
  const result = getDatabase()
    .prepare(
      "UPDATE subscriptions SET current_period_end = ?, updated_at = ? WHERE provider_ref = ? AND status = 'active'",
    )
    .run(periodEnd, new Date().toISOString(), providerRef);
  return Number(result.changes) > 0;
}

/** Résiliation (webhook `customer.subscription.deleted`). */
export function cancelSubscriptionByProviderRef(providerRef: string): boolean {
  const result = getDatabase()
    .prepare(
      "UPDATE subscriptions SET status = 'canceled', updated_at = ? WHERE provider_ref = ? AND status = 'active'",
    )
    .run(new Date().toISOString(), providerRef);
  return Number(result.changes) > 0;
}
