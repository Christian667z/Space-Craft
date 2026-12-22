"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RequestPayoutButton({
  disabled,
  minimum,
}: {
  disabled: boolean;
  minimum: number;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();

  const request = async () => {
    if (busy || disabled) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/payouts", { method: "POST" });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Payout failed");
      setMessage("Payout requested! Space Craft will process it.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Payout failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={request}
        disabled={disabled || busy}
        title={
          disabled
            ? `$${minimum.toFixed(2)} minimum to withdraw`
            : "Request a payout"
        }
      >
        {busy ? "Requesting…" : "Request payout"}
      </button>
      {disabled && (
        <p className="creator-payout-hint">
          ${minimum.toFixed(2)} minimum to withdraw
        </p>
      )}
      {message && <p className="auth-note">{message}</p>}
    </div>
  );
}
