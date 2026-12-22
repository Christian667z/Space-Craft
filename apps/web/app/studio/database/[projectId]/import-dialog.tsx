"use client";

import { useState } from "react";
import type { ImportPreview, StudioTable } from "@/lib/studio-database";

/**
 * Import CSV/JSON en deux temps : aperçu + mapping des colonnes,
 * puis import réel. Rien n'est écrit avant confirmation.
 */
export default function ImportDialog({
  projectId,
  table,
  onClose,
  onImported,
}: {
  projectId: string;
  table: StudioTable;
  onClose: () => void;
  onImported: (result: { imported: number; errors: string[] }) => void;
}) {
  const [content, setContent] = useState("");
  const [fileName, setFileName] = useState("");
  const [format, setFormat] = useState<"csv" | "json">("csv");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [atomic, setAtomic] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    imported: number;
    errors: string[];
    aborted?: boolean;
  } | null>(null);

  const loadPreview = async (text: string, kind: "csv" | "json") => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/studio/database/${projectId}/tables/${table.id}/records/import/preview`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ format: kind, content: text }),
        },
      );
      const data = (await response.json().catch(() => null)) as
        | (ImportPreview & { message?: string })
        | null;
      if (!response.ok || !data) {
        throw new Error(data?.message ?? "Could not preview this file");
      }
      if (data.errors.length) {
        throw new Error(data.errors[0]);
      }
      setPreview(data);
      setMapping(data.mapping);
    } catch (previewError) {
      setPreview(null);
      setError(
        previewError instanceof Error ? previewError.message : "Preview failed",
      );
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    const text = await file.text();
    const kind = file.name.toLowerCase().endsWith(".json") ? "json" : "csv";
    setFileName(file.name);
    setContent(text);
    setFormat(kind);
    setResult(null);
    await loadPreview(text, kind);
  };

  const runImport = async () => {
    if (!preview || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/studio/database/${projectId}/tables/${table.id}/records/import`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            format,
            content,
            mapping,
            mode: atomic ? "atomic" : "partial",
          }),
        },
      );
      const data = (await response.json().catch(() => null)) as
        | { imported: number; errors: string[]; aborted?: boolean; message?: string }
        | null;
      if (!response.ok || !data) {
        throw new Error(data?.message ?? "Import failed");
      }
      setResult(data);
      onImported(data);
    } catch (importError) {
      setError(
        importError instanceof Error ? importError.message : "Import failed",
      );
    } finally {
      setBusy(false);
    }
  };

  const usedTargets = new Set(
    Object.values(mapping).filter((value): value is string => Boolean(value)),
  );

  return (
    <div className="db-dialog-backdrop" onClick={onClose}>
      <div
        className="db-dialog db-import-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Import records"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="db-form-head">
          <strong>Import into {table.name}</strong>
          <button type="button" className="db-icon-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <label className="db-field">
          <span>CSV or JSON file</span>
          <input
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={(event) => void onFile(event.target.files?.[0])}
          />
        </label>
        {fileName && (
          <p className="db-count">
            {fileName} · {preview ? preview.totalRows : 0} row(s)
          </p>
        )}

        {preview && (
          <>
            <p className="db-section-label">Column mapping</p>
            <ul className="db-import-mapping">
              {preview.headers.map((header) => (
                <li key={header}>
                  <code>{header}</code>
                  <span className="db-import-sample">
                    {String(preview.sample[0]?.[header] ?? "")}
                  </span>
                  <select
                    className="db-input"
                    value={mapping[header] ?? ""}
                    onChange={(event) =>
                      setMapping((current) => ({
                        ...current,
                        [header]: event.target.value || null,
                      }))
                    }
                  >
                    <option value="">Ignore</option>
                    {table.columns.map((column) => (
                      <option
                        key={column.key}
                        value={column.key}
                        disabled={
                          usedTargets.has(column.key) &&
                          mapping[header] !== column.key
                        }
                      >
                        {column.label} ({column.key})
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>

            {preview.unknownHeaders.length > 0 && (
              <p className="db-erd-hint">
                Unmatched columns: {preview.unknownHeaders.join(", ")} - map
                them manually or ignore them.
              </p>
            )}
            {preview.missingRequired.length > 0 && (
              <p className="db-error">
                Required columns without a source:{" "}
                {preview.missingRequired.join(", ")}
              </p>
            )}

            <label className="db-check">
              <input
                type="checkbox"
                checked={atomic}
                onChange={(event) => setAtomic(event.target.checked)}
              />
              All or nothing (rollback everything on the first invalid row)
            </label>

            <p className="db-section-label">Preview</p>
            <div className="db-table-wrap db-import-preview">
              <table className="db-table">
                <thead>
                  <tr>
                    {preview.headers.map((header) => (
                      <th key={header}>
                        {header}
                        {mapping[header] ? ` → ${mapping[header]}` : ""}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.sample.slice(0, 5).map((row, index) => (
                    <tr key={index}>
                      {preview.headers.map((header) => (
                        <td key={header}>{String(row[header] ?? "")}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {error && <p className="db-error">{error}</p>}

        {result && (
          <div className="db-import-result">
            <p>
              {result.aborted ? (
                <>
                  Import <strong>aborted</strong> - nothing was written
                  (all-or-nothing).
                </>
              ) : (
                <>
                  Imported <strong>{result.imported}</strong> record(s).
                </>
              )}
              {result.errors.length > 0
                ? ` ${result.errors.length} error(s):`
                : ""}
            </p>
            {result.errors.length > 0 && (
              <ul className="db-preview-list db-preview-errors">
                {result.errors.map((message, index) => (
                  <li key={index}>{message}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="db-form-actions">
          <button type="button" className="db-btn" onClick={onClose}>
            {result ? "Done" : "Cancel"}
          </button>
          <button
            type="button"
            className="db-btn db-btn-primary"
            onClick={() => void runImport()}
            disabled={busy || !preview}
          >
            {busy ? "Working…" : "Import records"}
          </button>
        </div>
      </div>
    </div>
  );
}
