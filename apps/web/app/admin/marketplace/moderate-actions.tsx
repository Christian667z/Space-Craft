"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ModerateActions({ templateId }: { templateId: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const router = useRouter();

  const moderate = async (action: "approve" | "reject") => {
    if (busy) return;
    setBusy(true);
    try {
      await fetch(`/api/admin/templates/${templateId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "reject" && note.trim() ? { note: note.trim() } : {}),
        }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="moderate-actions">
      <input
        className="moderate-note"
        placeholder="Reason for rejection (optional)"
        value={note}
        maxLength={300}
        onChange={(event) => setNote(event.target.value)}
      />
      <div className="dash-project-actions">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => moderate("approve")}
          disabled={busy}
        >
          Approve
        </button>
        <button
          type="button"
          className="dash-delete"
          onClick={() => moderate("reject")}
          disabled={busy}
        >
          Reject
        </button>
      </div>
    </div>
  );
}
