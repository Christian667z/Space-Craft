"use client";

import { useState } from "react";
import type {
  MigrationPreview,
  StudioTable,
  TableColumn,
} from "@/lib/studio-database";

type ColumnDraft = {
  key: string;
  label: string;
  type: TableColumn["type"];
  required: boolean;
  unique: boolean;
  primaryKey: boolean;
  index: boolean;
  default: string;
  referenceTableId: string;
  referenceColumn: string;
};

const TYPES: TableColumn["type"][] = [
  "text",
  "number",
  "boolean",
  "date",
  "json",
  "reference",
];

const EMPTY: ColumnDraft = {
  key: "",
  label: "",
  type: "text",
  required: false,
  unique: false,
  primaryKey: false,
  index: false,
  default: "",
  referenceTableId: "",
  referenceColumn: "id",
};

function toDraft(column: TableColumn): ColumnDraft {
  return {
    key: column.key,
    label: column.label,
    type: column.type,
    required: Boolean(column.required),
    unique: Boolean(column.unique),
    primaryKey: Boolean(column.primaryKey),
    index: Boolean(column.index),
    default: column.default ?? "",
    referenceTableId: column.reference?.tableId ?? "",
    referenceColumn: column.reference?.column ?? "id",
  };
}

function toColumn(draft: ColumnDraft): TableColumn {
  return {
    key: draft.key.trim(),
    label: draft.label.trim() || draft.key.trim(),
    type: draft.type,
    required: draft.required || undefined,
    unique: draft.unique || undefined,
    primaryKey: draft.primaryKey || undefined,
    index: draft.index || undefined,
    default: draft.default || undefined,
    reference:
      draft.type === "reference"
        ? {
            tableId: draft.referenceTableId,
            column: draft.referenceColumn || "id",
          }
        : undefined,
  };
}

/**
 * Éditeur de schéma : édition des colonnes, clé primaire, index, puis
 * prévisualisation de la migration avant application.
 */
export default function SchemaEditor({
  projectId,
  table,
  tables,
  onUpdated,
}: {
  projectId: string;
  table: StudioTable;
  tables: StudioTable[];
  onUpdated: (table: StudioTable) => void;
}) {
  const [name, setName] = useState(table.name);
  const [drafts, setDrafts] = useState<ColumnDraft[]>(() =>
    table.columns.map(toDraft),
  );
  const [preview, setPreview] = useState<MigrationPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const update = (index: number, patch: Partial<ColumnDraft>) => {
    setSaved(false);
    setDrafts((list) =>
      list.map((column, position) =>
        position === index ? { ...column, ...patch } : column,
      ),
    );
  };

  const setPrimary = (index: number, value: boolean) => {
    setSaved(false);
    setDrafts((list) =>
      list.map((column, position) => ({
        ...column,
        primaryKey: position === index ? value : value ? false : column.primaryKey,
      })),
    );
  };

  const requestPreview = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/studio/database/${projectId}/tables/${table.id}/migration-preview`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            columns: drafts.map(toColumn),
          }),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        preview?: MigrationPreview;
        message?: string;
      } | null;
      if (!response.ok || !data?.preview) {
        throw new Error(data?.message ?? "Could not preview changes");
      }
      setPreview(data.preview);
    } catch (previewError) {
      setError(
        previewError instanceof Error ? previewError.message : "Preview failed",
      );
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/studio/database/${projectId}/tables/${table.id}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            columns: drafts.map(toColumn),
          }),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        table?: StudioTable;
        message?: string;
      } | null;
      if (!response.ok || !data?.table) {
        throw new Error(data?.message ?? "Could not save schema");
      }
      setPreview(null);
      setSaved(true);
      onUpdated(data.table);
    } catch (applyError) {
      setError(
        applyError instanceof Error ? applyError.message : "Save failed",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="db-schema">
      <label className="db-field db-schema-name">
        <span>Table name</span>
        <input
          className="db-input"
          value={name}
          maxLength={50}
          onChange={(event) => {
            setName(event.target.value);
            setSaved(false);
          }}
        />
      </label>

      <div className="db-schema-head">
        <p className="db-section-label">Columns</p>
        {saved && <span className="db-flag">saved</span>}
      </div>

      <div className="db-columns-editor">
        {drafts.map((column, index) => (
          <div className="db-column-row" key={index}>
            <input
              className="db-input"
              placeholder="key"
              value={column.key}
              onChange={(event) =>
                update(index, { key: event.target.value.toLowerCase() })
              }
            />
            <input
              className="db-input"
              placeholder="Label"
              value={column.label}
              onChange={(event) => update(index, { label: event.target.value })}
            />
            <select
              className="db-input"
              value={column.type}
              onChange={(event) =>
                update(index, {
                  type: event.target.value as TableColumn["type"],
                })
              }
            >
              {TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            {column.type === "reference" && (
              <>
                <select
                  className="db-input"
                  value={column.referenceTableId}
                  onChange={(event) =>
                    update(index, {
                      referenceTableId: event.target.value,
                      referenceColumn: "id",
                    })
                  }
                >
                  <option value="">target table…</option>
                  {tables.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.name}
                    </option>
                  ))}
                </select>
                <select
                  className="db-input"
                  title="Target column"
                  value={column.referenceColumn}
                  onChange={(event) =>
                    update(index, { referenceColumn: event.target.value })
                  }
                >
                  <option value="id">id (record identifier)</option>
                  {(
                    tables.find((candidate) => candidate.id === column.referenceTableId)
                      ?.columns ?? []
                  ).map((target) => (
                    <option key={target.key} value={target.key}>
                      {target.key}
                      {target.unique || target.primaryKey ? "" : " (not unique)"}
                    </option>
                  ))}
                </select>
              </>
            )}
            <input
              className="db-input"
              placeholder="default"
              value={column.default}
              onChange={(event) =>
                update(index, { default: event.target.value })
              }
            />
            <label className="db-check" title="Primary key">
              <input
                type="checkbox"
                checked={column.primaryKey}
                onChange={(event) => setPrimary(index, event.target.checked)}
              />
              PK
            </label>
            <label className="db-check" title="Required">
              <input
                type="checkbox"
                checked={column.required}
                onChange={(event) =>
                  update(index, { required: event.target.checked })
                }
              />
              req.
            </label>
            <label className="db-check" title="Unique">
              <input
                type="checkbox"
                checked={column.unique}
                onChange={(event) =>
                  update(index, { unique: event.target.checked })
                }
              />
              uniq.
            </label>
            <label className="db-check" title="Indexed">
              <input
                type="checkbox"
                checked={column.index}
                onChange={(event) =>
                  update(index, { index: event.target.checked })
                }
              />
              idx
            </label>
            <button
              type="button"
              className="db-icon-btn"
              title="Remove column"
              onClick={() => {
                setSaved(false);
                setDrafts((list) =>
                  list.filter((_, position) => position !== index),
                );
              }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <div className="db-schema-actions">
        <button
          type="button"
          className="db-btn"
          onClick={() => {
            setSaved(false);
            setDrafts((list) => [...list, { ...EMPTY }]);
          }}
        >
          + Add column
        </button>
        <button
          type="button"
          className="db-btn db-btn-primary"
          onClick={() => void requestPreview()}
          disabled={busy || drafts.every((column) => !column.key.trim())}
        >
          {busy && !preview ? "Validating…" : "Preview & save"}
        </button>
        <button
          type="button"
          className="db-btn"
          onClick={() => {
            setName(table.name);
            setDrafts(table.columns.map(toDraft));
            setSaved(false);
          }}
        >
          Discard
        </button>
      </div>

      {error && <p className="db-error">{error}</p>}

      {preview && (
        <div className="db-dialog-backdrop" onClick={() => setPreview(null)}>
          <div
            className="db-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Migration preview"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="db-form-head">
              <strong>Migration preview · {preview.tableName}</strong>
              <button
                type="button"
                className="db-icon-btn"
                onClick={() => setPreview(null)}
              >
                ✕
              </button>
            </div>
            <p className="db-count">
              {preview.recordCount} record(s) in this table
            </p>
            {preview.added.length > 0 && (
              <p>
                <span className="db-flag db-flag-add">+ added</span>{" "}
                {preview.added.map((column) => column.key).join(", ")}
              </p>
            )}
            {preview.removed.length > 0 && (
              <p>
                <span className="db-flag db-flag-remove">− removed</span>{" "}
                {preview.removed.map((column) => column.key).join(", ")}
              </p>
            )}
            {preview.changed.length > 0 && (
              <p>
                <span className="db-flag">~ changed</span>{" "}
                {preview.changed.map((change) => change.key).join(", ")}
              </p>
            )}
            {preview.errors.length > 0 && (
              <ul className="db-preview-list db-preview-errors">
                {preview.errors.map((message, index) => (
                  <li key={index}>{message}</li>
                ))}
              </ul>
            )}
            {preview.warnings.length > 0 && (
              <ul className="db-preview-list db-preview-warnings">
                {preview.warnings.map((message, index) => (
                  <li key={index}>{message}</li>
                ))}
              </ul>
            )}
            {preview.errors.length === 0 &&
              preview.warnings.length === 0 &&
              preview.added.length === 0 &&
              preview.removed.length === 0 &&
              preview.changed.length === 0 && (
                <p className="db-empty">No changes detected.</p>
              )}
            <div className="db-form-actions">
              <button
                type="button"
                className="db-btn"
                onClick={() => setPreview(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="db-btn db-btn-primary"
                onClick={() => void apply()}
                disabled={busy || preview.errors.length > 0}
              >
                {busy ? "Applying…" : "Apply migration"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
