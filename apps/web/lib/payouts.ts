import { getDb } from "./db";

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

async function sumEarnings(creator: string, status: string): Promise<number> {
  const db = await getDb();
  const row = await db.get<{ total: number }>(
    "SELECT COALESCE(SUM(amount), 0) AS total FROM creator_earnings WHERE creator = ? AND status = ?",
    [creator, status],
  );
  return Number(row?.total ?? 0);
}

export async function getCreatorBalance(
  creator: string,
): Promise<CreatorBalance> {
  const available = await sumEarnings(creator, "available");
  const requested = await sumEarnings(creator, "requested");
  const paid = await sumEarnings(creator, "paid");
  return {
    totalEarned: Math.round((available + requested + paid) * 100) / 100,
    available: Math.round(available * 100) / 100,
    requested: Math.round(requested * 100) / 100,
    paidOut: Math.round(paid * 100) / 100,
  };
}

export async function listCreatorPayouts(creator: string): Promise<Payout[]> {
  const db = await getDb();
  const rows = await db.all<PayoutRow>(
    "SELECT * FROM payouts WHERE creator = ? ORDER BY created_at DESC",
    [creator],
  );
  return rows.map(rowToPayout);
}

export async function listAllPayouts(): Promise<Payout[]> {
  const db = await getDb();
  const rows = await db.all<PayoutRow>("SELECT * FROM payouts ORDER BY created_at DESC");
  return rows.map(rowToPayout);
}

/** Le créateur demande le versement de son solde disponible. */
export async function requestPayout(creator: string): Promise<Payout> {
  const db = await getDb();
  const available = await sumEarnings(creator, "available");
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
  await db.transaction(async (tx) => {
    await tx.run(
      "INSERT INTO payouts (id, creator, amount, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      [
        payout.id,
        payout.creator,
        payout.amount,
        payout.status,
        payout.created_at,
        payout.updated_at,
      ],
    );
    await tx.run(
      "UPDATE creator_earnings SET status = 'requested', payout_id = ? WHERE creator = ? AND status = 'available'",
      [payout.id, creator],
    );
  });
  return rowToPayout(payout);
}

/** Admin : marque un payout comme payé ou le rejette (les gains redeviennent disponibles). */
export async function setPayoutStatus(
  payoutId: string,
  status: "paid" | "rejected",
  providerRef?: string,
): Promise<boolean> {
  const db = await getDb();
  const now = new Date().toISOString();
  return db.transaction(async (tx) => {
    const result = await tx.run(
      "UPDATE payouts SET status = ?, provider_ref = COALESCE(?, provider_ref), updated_at = ? WHERE id = ? AND status = 'requested'",
      [status, providerRef ?? null, now, payoutId],
    );
    if (result.changes === 0) return false;
    if (status === "paid") {
      await tx.run(
        "UPDATE creator_earnings SET status = 'paid' WHERE payout_id = ?",
        [payoutId],
      );
    } else {
      await tx.run(
        "UPDATE creator_earnings SET status = 'available', payout_id = NULL WHERE payout_id = ?",
        [payoutId],
      );
    }
    return true;
  });
}
