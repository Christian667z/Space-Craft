"use client";

import { useState } from "react";

/** Handle public tronqué avec bouton Copy. */
export default function HandleChip({ handle }: { handle: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`@${handle}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      // presse-papiers indisponible
    }
  };

  return (
    <span className="workspace-handle-wrap">
      <span className="workspace-handle" title={`@${handle}`}>
        @{handle}
      </span>
      <button type="button" className="workspace-handle-copy" onClick={copy}>
        {copied ? "Copied ✓" : "Copy"}
      </button>
    </span>
  );
}
