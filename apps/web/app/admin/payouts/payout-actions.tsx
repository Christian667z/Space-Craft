"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function PayoutActions({ payoutId }: { payoutId: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  const act = async (action: "paid" | "reject") => {
    if (busy) return;
    setBusy(true);
    try {
      await fetch(`/api/admin/payouts/${payoutId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dash-project-actions">
      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={busy}
        onClick={() => act("paid")}
      >
        Mark paid
      </button>
      <button
        type="button"
        className="dash-delete"
        disabled={busy}
        onClick={() => act("reject")}
      >
        Reject
      </button>
    </div>
  );
}
