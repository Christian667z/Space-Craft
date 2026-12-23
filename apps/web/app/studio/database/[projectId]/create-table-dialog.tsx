"use client";

import { useState } from "react";
import type { StudioTable, TableColumn } from "@/lib/studio-database";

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

const TYPES: TableColumn["type"][] = [
  "text",
  "number",
  "boolean",
  "date",
  "json",
  "reference",
];

const TYPE_LABELS: Record<TableColumn["type"], string> = {
  text: "text - short or long text",
  number: "number - integer or decimal",
  boolean: "boolean - true / false",
  date: "date - ISO date or date-time",
  json: "json - structured object",
  reference: "reference - link to another table",
};

export default function CreateTableDialog({
  tables,
  onClose,
  onCreate,
}: {
  tables: StudioTable[];
  onClose: () => void;
  onCreate: (name: string, columns: TableColumn[]) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [columns, setColumns] = useState<ColumnDraft[]>([
    {
      ...EMPTY,
      key: "id",
      label: "ID",
      type: "text",
      required: true,
      unique: true,
      primaryKey: true,
    },
    { ...EMPTY, key: "title", label: "Title" },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (index: number, patch: Partial<ColumnDraft>) => {
    setColumns((list) =>
      list.map((column, position) =>
        position === index ? { ...column, ...patch } : column,
      ),
    );
  };

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const mapped: TableColumn[] = columns.map((column) => ({
        key: column.key.trim(),
        label: column.label.trim() || column.key.trim(),
        type: column.type,
        required: column.required,
        unique: column.unique,
        primaryKey: column.primaryKey,
        index: column.index,
        default: column.default || undefined,
        reference:
          column.type === "reference"
            ? {
                tableId: column.referenceTableId,
                column: column.referenceColumn || "id",
              }
            : undefined,
      }));
      await onCreate(name, mapped);
      onClose();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Could not create",
      );
      setBusy(false);
    }
  };

  return (
    <div className="db-dialog-backdrop" onClick={onClose}>
      <div
        className="db-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Create table"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="db-form-head">
          <strong>New table</strong>
          <button type="button" className="db-icon-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <label className="db-field">
          <span>Table name</span>
          <input
            className="db-input"
            value={name}
            maxLength={50}
            placeholder="Products"
            onChange={(event) => setName(event.target.value)}
          />
        </label>

        <p className="db-section-label">Columns</p>
        <div className="db-columns-editor">
          {columns.map((column, index) => (
            <div className="db-column-row" key={index}>
              <input
                className="db-input"
                placeholder="key (snake_case)"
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
                    {TYPE_LABELS[type]}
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
                    {tables.map((table) => (
                      <option key={table.id} value={table.id}>
                        {table.name}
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
                      tables.find(
                        (table) => table.id === column.referenceTableId,
                      )?.columns ?? []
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
                onChange={(event) => update(index, { default: event.target.value })}
              />
              <label className="db-check">
                <input
                  type="checkbox"
                  checked={column.required}
                  onChange={(event) =>
                    update(index, { required: event.target.checked })
                  }
                />
                req.
              </label>
              <label className="db-check">
                <input
                  type="checkbox"
                  checked={column.primaryKey}
                  onChange={(event) =>
                    setColumns((list) =>
                      list.map((item, position) => ({
                        ...item,
                        primaryKey:
                          position === index
                            ? event.target.checked
                            : event.target.checked
                              ? false
                              : item.primaryKey,
                      })),
                    )
                  }
                />
                PK
              </label>
              <label className="db-check">
                <input
                  type="checkbox"
                  checked={column.unique}
                  onChange={(event) =>
                    update(index, { unique: event.target.checked })
                  }
                />
                uniq.
              </label>
              <label className="db-check">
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
                onClick={() =>
                  setColumns((list) =>
                    list.filter((_, position) => position !== index),
                  )
                }
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="db-btn"
          onClick={() => setColumns((list) => [...list, { ...EMPTY }])}
        >
          + Add column
        </button>

        {columns.some((column) => column.type === "reference") && (
          <p className="db-erd-hint">
            Relation example: a products table with a <code>category</code>{" "}
            reference column pointing to <code>categories.id</code>.
          </p>
        )}

        <div className="db-schema-preview">
          <p className="db-section-label">Schema preview</p>
          <table className="db-table">
            <thead>
              <tr>
                <th>Column</th>
                <th>Type</th>
                <th>Flags</th>
              </tr>
            </thead>
            <tbody>
              {columns
                .filter((column) => column.key.trim())
                .map((column, index) => {
                  const flags = [
                    column.primaryKey ? "PK" : "",
                    column.required ? "required" : "",
                    column.unique ? "unique" : "",
                    column.index ? "indexed" : "",
                    column.default ? `default ${column.default}` : "",
                    column.type === "reference"
                      ? `→ ${tables.find((table) => table.id === column.referenceTableId)?.name ?? "?"}.${column.referenceColumn || "id"}`
                      : "",
                  ].filter(Boolean);
                  return (
                    <tr key={index}>
                      <td>
                        <code>{column.key}</code>
                      </td>
                      <td>{column.type}</td>
                      <td>{flags.length ? flags.join(" · ") : "—"}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          {!columns.some((column) => column.key.trim()) && (
            <p className="db-empty">Add at least one column to see the preview.</p>
          )}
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
            {busy ? "Creating…" : "Create table"}
          </button>
        </div>
      </div>
    </div>
  );
}
