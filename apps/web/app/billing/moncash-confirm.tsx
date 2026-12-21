"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function MonCashConfirm({ transactionId }: { transactionId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();

  const check = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/billing/moncash/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transactionId }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        status?: string;
        message?: string;
        error?: string;
      };
      if (data.ok) {
        router.refresh();
        return;
      }
      setMessage(data.message ?? data.error ?? "Payment not confirmed.");
    } catch {
      setMessage("Could not check the payment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={check}
        disabled={busy}
      >
        {busy ? "Checking…" : "Check payment"}
      </button>
      {message && <span className="auth-note"> {message}</span>}
    </span>
  );
}
