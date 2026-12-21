"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Provider = "stripe" | "moncash" | "natcash" | "simulation";

type Providers = {
  stripe: boolean;
  moncash: boolean;
  natcash: boolean;
  simulation: boolean;
};

const PROVIDER_LABELS: Record<Provider, string> = {
  stripe: "Card (Stripe)",
  moncash: "MonCash",
  natcash: "NatCash",
  simulation: "Simulation (dev)",
};

export default function CheckoutActions({
  planId,
  price,
  providers,
}: {
  planId: string;
  price: number;
  providers: Providers;
}) {
  const available = (Object.keys(providers) as Provider[]).filter(
    (key) => providers[key],
  );
  const [provider, setProvider] = useState<Provider>(
    available[0] ?? "simulation",
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [simulationTx, setSimulationTx] = useState<string | null>(null);
  const router = useRouter();

  const start = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId, provider }),
      });
      const data = (await response.json()) as {
        kind?: string;
        url?: string;
        transactionId?: string;
        message?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.message ?? data.error ?? "Checkout failed");
      }
      if (data.kind === "redirect" && data.url) {
        window.location.href = data.url;
        return;
      }
      if (data.kind === "simulation" && data.transactionId) {
        setSimulationTx(data.transactionId);
        setMessage("Simulation ready: complete the payment below.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Checkout failed");
    } finally {
      setBusy(false);
    }
  };

  const simulate = async () => {
    if (!simulationTx || busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/billing/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transactionId: simulationTx }),
      });
      if (!response.ok) throw new Error("Simulation failed");
      router.push("/billing");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Simulation failed");
      setBusy(false);
    }
  };

  return (
    <div className="checkout-actions">
      <fieldset className="checkout-providers">
        <legend>Payment method</legend>
        {available.map((option) => (
          <label
            key={option}
            className={`checkout-provider${provider === option ? " checkout-provider-active" : ""}`}
          >
            <input
              type="radio"
              name="provider"
              checked={provider === option}
              onChange={() => setProvider(option)}
            />
            {PROVIDER_LABELS[option]}
          </label>
        ))}
        {!available.length && (
          <p className="auth-note">
            No payment provider configured yet. Set Stripe, MonCash or NatCash
            credentials in the environment.
          </p>
        )}
      </fieldset>

      <button
        type="button"
        className="btn btn-primary btn-block"
        onClick={start}
        disabled={busy || !available.length}
      >
        {busy ? "Please wait…" : `Pay $${price} / month`}
      </button>

      {simulationTx && (
        <button
          type="button"
          className="btn btn-accent btn-block"
          onClick={simulate}
          disabled={busy}
        >
          Simulate payment success
        </button>
      )}

      {message && <p className="auth-note">{message}</p>}
    </div>
  );
}
