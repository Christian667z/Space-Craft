"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { cloneProjectWithNewIds } from "@spacecraft/studio-core";

export default function PurchaseActions({
  templateId,
  price,
  initialPurchased,
  signedIn,
}: {
  templateId: string;
  price: number;
  initialPurchased: boolean;
  signedIn: boolean;
}) {
  const [purchased, setPurchased] = useState(initialPurchased);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();

  const claim = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/marketplace/templates/${templateId}/purchase`,
        { method: "POST" },
      );
      if (response.status === 402) {
        setMessage(
          "Paid checkout is coming soon. Free templates can be claimed now.",
        );
        return;
      }
      if (!response.ok) throw new Error("purchase failed");
      setPurchased(true);
      setMessage("Template added to your library.");
      router.refresh();
    } catch {
      setMessage("Could not complete. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const openInStudio = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/marketplace/templates/${templateId}`);
      if (!response.ok) throw new Error("fetch failed");
      const data = (await response.json()) as {
        template: { document: unknown };
      };
      const project = cloneProjectWithNewIds(data.template.document as never);
      const save = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: project.id,
          name: project.name,
          document: project,
        }),
      });
      if (!save.ok) throw new Error("save failed");
      router.push(`/studio?project=${project.id}`);
    } catch {
      setMessage("Could not open the template.");
      setBusy(false);
    }
  };

  if (!signedIn) {
    return (
      <a className="btn btn-primary btn-block" href="/signin">
        Sign in to get this template
      </a>
    );
  }

  return (
    <div className="tpl-actions">
      {!purchased && (
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={claim}
          disabled={busy}
        >
          {busy
            ? "Please wait…"
            : price === 0
              ? "Get for free"
              : `Buy $${price}`}
        </button>
      )}
      {purchased && (
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={openInStudio}
          disabled={busy}
        >
          {busy ? "Opening…" : "Open in studio"}
        </button>
      )}
      {message && <p className="auth-note">{message}</p>}
    </div>
  );
}
