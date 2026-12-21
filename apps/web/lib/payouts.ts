import { getDatabase } from "./db";

export const MIN_PAYOUT_USD = 50;

export type CreatorBalance = {
  totalEarned: number;
  available: number;
  requested: number;
  paidOut: number;
};

export type Payout = {
  id: string;
  creator: string;
  amount: number;
  status: "requested" | "paid" | "rejected";
  createdAt: string;
  updatedAt: string;
};

type PayoutRow = {
  id: string;
  creator: string;
  amount: number;
  status: Payout["status"];
  created_at: string;
  updated_at: string;
};

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function rowToPayout(row: PayoutRow): Payout {
  return {
    id: row.id,
    creator: row.creator,
    amount: row.amount,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function sumEarnings(creator: string, status: string): number {
  const row = getDatabase()
    .prepare(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM creator_earnings WHERE creator = ? AND status = ?",
    )
    .get(creator, status) as { total: number };
  return Number(row.total);
}

export function getCreatorBalance(creator: string): CreatorBalance {
  const available = sumEarnings(creator, "available");
  const requested = sumEarnings(creator, "requested");
  const paid = sumEarnings(creator, "paid");
  return {
    totalEarned: Math.round((available + requested + paid) * 100) / 100,
    available: Math.round(available * 100) / 100,
    requested: Math.round(requested * 100) / 100,
    paidOut: Math.round(paid * 100) / 100,
  };
}

export function listCreatorPayouts(creator: string): Payout[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM payouts WHERE creator = ? ORDER BY created_at DESC")
    .all(creator) as PayoutRow[];
  return rows.map(rowToPayout);
}

export function listAllPayouts(): Payout[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM payouts ORDER BY created_at DESC")
    .all() as PayoutRow[];
  return rows.map(rowToPayout);
}

/** Le créateur demande le versement de son solde disponible. */
export function requestPayout(creator: string): Payout {
  const database = getDatabase();
  const available = sumEarnings(creator, "available");
  if (available < MIN_PAYOUT_USD) {
    throw new Error(
      `Minimum payout is $${MIN_PAYOUT_USD}. Available balance: $${available.toFixed(2)}.`,
    );
  }
  const now = new Date().toISOString();
  const payout: PayoutRow = {
    id: newId("po"),
    creator,
    amount: Math.round(available * 100) / 100,
    status: "requested",
    created_at: now,
    updated_at: now,
  };
  database
    .prepare(
      "INSERT INTO payouts (id, creator, amount, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(
      payout.id,
      payout.creator,
      payout.amount,
      payout.status,
      payout.created_at,
      payout.updated_at,
    );
  database
    .prepare(
      "UPDATE creator_earnings SET status = 'requested', payout_id = ? WHERE creator = ? AND status = 'available'",
    )
    .run(payout.id, creator);
  return rowToPayout(payout);
}

/** Admin : marque un payout comme payé ou le rejette (les gains redeviennent disponibles). */
export function setPayoutStatus(
  payoutId: string,
  status: "paid" | "rejected",
  providerRef?: string,
): boolean {
  const database = getDatabase();
  const now = new Date().toISOString();
  const result = database
    .prepare(
      "UPDATE payouts SET status = ?, provider_ref = COALESCE(?, provider_ref), updated_at = ? WHERE id = ? AND status = 'requested'",
    )
    .run(status, providerRef ?? null, now, payoutId);
  if (Number(result.changes) === 0) return false;
  if (status === "paid") {
    database
      .prepare(
        "UPDATE creator_earnings SET status = 'paid' WHERE payout_id = ?",
      )
      .run(payoutId);
  } else {
    database
      .prepare(
        "UPDATE creator_earnings SET status = 'available', payout_id = NULL WHERE payout_id = ?",
      )
      .run(payoutId);
  }
  return true;
}
