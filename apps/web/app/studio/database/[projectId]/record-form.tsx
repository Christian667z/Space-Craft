"use client";

import { useEffect, useState } from "react";
import type { StudioRecord, StudioTable } from "@/lib/studio-database";

type Props = {
  table: StudioTable;
  projectId: string;
  /** Renseigné = édition d'un enregistrement existant. */
  record?: StudioRecord;
  onClose: () => void;
  onSubmit: (data: Record<string, unknown>) => Promise<void>;
};

/** Formulaire d'ajout/édition d'enregistrement, généré depuis le schéma. */
export default function RecordForm({
  table,
  projectId,
  record,
  onClose,
  onSubmit,
}: Props) {
  const [values, setValues] = useState<Record<string, string | boolean>>(() => {
    const initial: Record<string, string | boolean> = {};
    if (record) {
      for (const column of table.columns) {
        const value = record.data[column.key];
        if (value === undefined || value === null) continue;
        initial[column.key] =
          typeof value === "boolean"
            ? value
            : typeof value === "object"
              ? JSON.stringify(value)
              : String(value);
      }
    }
    return initial;
  });
  const [referenceOptions, setReferenceOptions] = useState<
    Record<string, { id: string; label: string }[]>
  >({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Charge les options des colonnes de type reference.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      for (const column of table.columns) {
        if (column.type !== "reference" || !column.reference) continue;
        try {
          const response = await fetch(
            `/api/studio/database/${projectId}/tables/${column.reference.tableId}/records?limit=100`,
          );
          if (!response.ok) continue;
          const data = (await response.json()) as {
            records: { id: string; data: Record<string, unknown> }[];
          };
          if (cancelled) return;
          const targetColumn = column.reference.column || "id";
          setReferenceOptions((current) => ({
            ...current,
            [column.key]: data.records
              .map((record) => {
                const value =
                  targetColumn === "id"
                    ? record.id
                    : record.data[targetColumn];
                if (value === undefined || value === null || value === "") {
                  return null;
                }
                const display =
                  targetColumn === "id"
                    ? Object.values(record.data).find(
                        (item) => typeof item === "string" && item,
                      )
                    : record.data[targetColumn];
                return {
                  id: String(value),
                  label: String(display ?? value),
                };
              })
              .filter(
                (option): option is { id: string; label: string } =>
                  option !== null,
              ),
          }));
        } catch {
          // option indisponible
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [table, projectId]);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const data: Record<string, unknown> = {};
      for (const column of table.columns) {
        const value = values[column.key];
        if (value === undefined || value === "") continue;
        data[column.key] = value;
      }
      await onSubmit(data);
      onClose();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Could not save",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="db-form-panel">
      <div className="db-form-head">
        <strong>
          {record ? "Edit record" : "New record"} in {table.name}
        </strong>
        <button type="button" className="db-icon-btn" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="db-form-grid">
        {table.columns.map((column) => (
          <label className="db-field" key={column.key}>
            <span>
              {column.label}
              {column.required ? " *" : ""}
            </span>
            {column.type === "boolean" ? (
              <input
                type="checkbox"
                checked={Boolean(values[column.key])}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [column.key]: event.target.checked,
                  }))
                }
              />
            ) : column.type === "json" ? (
              <textarea
                rows={2}
                className="db-input"
                placeholder="{ ... }"
                value={String(values[column.key] ?? "")}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [column.key]: event.target.value,
                  }))
                }
              />
            ) : column.type === "reference" ? (
              <select
                className="db-input"
                value={String(values[column.key] ?? "")}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [column.key]: event.target.value,
                  }))
                }
              >
                <option value="">-</option>
                {(referenceOptions[column.key] ?? []).map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="db-input"
                type={
                  column.type === "number"
                    ? "number"
                    : column.type === "date"
                      ? "date"
                      : "text"
                }
                placeholder={column.default ?? ""}
                value={String(values[column.key] ?? "")}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [column.key]: event.target.value,
                  }))
                }
              />
            )}
          </label>
        ))}
      </div>
      {error && <p className="db-error">{error}</p>}
      <div className="db-form-actions">
        <button type="button" className="db-btn" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button
          type="button"
          className="db-btn db-btn-primary"
          onClick={submit}
          disabled={busy}
        >
          {busy ? "Saving…" : record ? "Update record" : "Save record"}
        </button>
      </div>
    </div>
  );
}
