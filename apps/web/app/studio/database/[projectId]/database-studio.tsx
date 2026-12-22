"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type {
  StudioRecord,
  StudioTable,
  TableColumn,
} from "@/lib/studio-database";
import CreateTableDialog from "./create-table-dialog";
import RecordForm from "./record-form";
import "./database-studio.css";

const LIMIT = 10;

function formatValue(value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default function DatabaseStudio({
  projectId,
  projectName,
  initialTables,
}: {
  projectId: string;
  projectName: string;
  initialTables: StudioTable[];
}) {
  const [tables, setTables] = useState<StudioTable[]>(initialTables);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialTables[0]?.id ?? null,
  );
  const [tab, setTab] = useState<"data" | "schema">("data");
  const [records, setRecords] = useState<StudioRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [newColumn, setNewColumn] = useState({
    key: "",
    label: "",
    type: "text" as TableColumn["type"],
    required: false,
    unique: false,
  });

  const selected = tables.find((table) => table.id === selectedId) ?? null;

  const api = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const response = await fetch(`/api/studio/database/${projectId}${path}`, {
        headers: { "content-type": "application/json" },
        ...init,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          (data as { message?: string } | null)?.message ?? "Request failed",
        );
      }
      return data as T;
    },
    [projectId],
  );

  const refreshTables = useCallback(async () => {
    const data = await api<{ tables: StudioTable[] }>("/tables");
    setTables(data.tables);
    return data.tables;
  }, [api]);

  const loadRecords = useCallback(
    async (tableId: string, targetPage: number, query: string) => {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: String(LIMIT),
      });
      if (query.trim()) params.set("search", query.trim());
      const data = await api<{ records: StudioRecord[]; total: number }>(
        `/tables/${tableId}/records?${params}`,
      );
      setRecords(data.records);
      setTotal(data.total);
      setError(null);
    },
    [api],
  );

  useEffect(() => {
    if (!selectedId) {
      setRecords([]);
      setTotal(0);
      return;
    }
    let cancelled = false;
    loadRecords(selectedId, page, search).catch((loadError: unknown) => {
      if (!cancelled) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load records",
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedId, page, search, loadRecords]);

  const createTable = async (name: string, columns: TableColumn[]) => {
    const data = await api<{ table: StudioTable }>("/tables", {
      method: "POST",
      body: JSON.stringify({ name, columns }),
    });
    setTables((list) => [...list, data.table]);
    setSelectedId(data.table.id);
    setPage(1);
    setSearch("");
    setTab("data");
  };

  const deleteTable = async () => {
    if (!selected) return;
    if (!window.confirm(`Delete table "${selected.name}" and all its records?`)) {
      return;
    }
    try {
      await api(`/tables/${selected.id}`, { method: "DELETE" });
      const remaining = tables.filter((table) => table.id !== selected.id);
      setTables(remaining);
      setSelectedId(remaining[0]?.id ?? null);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Could not delete",
      );
    }
  };

  const addColumn = async () => {
    if (!selected || !newColumn.key.trim()) return;
    try {
      const columns: TableColumn[] = [
        ...selected.columns,
        {
          ...newColumn,
          key: newColumn.key.trim(),
          label: newColumn.label.trim() || newColumn.key.trim(),
        },
      ];
      const data = await api<{ table: StudioTable }>(`/tables/${selected.id}`, {
        method: "PATCH",
        body: JSON.stringify({ columns }),
      });
      setTables((list) =>
        list.map((table) => (table.id === selected.id ? data.table : table)),
      );
      setNewColumn({ key: "", label: "", type: "text", required: false, unique: false });
    } catch (columnError) {
      setError(
        columnError instanceof Error
          ? columnError.message
          : "Could not add column",
      );
    }
  };

  const createRecord = async (data: Record<string, unknown>) => {
    if (!selected) return;
    await api(`/tables/${selected.id}/records`, {
      method: "POST",
      body: JSON.stringify({ data }),
    });
    await refreshTables();
    await loadRecords(selected.id, 1, search);
    setPage(1);
  };

  const deleteRecord = async (recordId: string) => {
    if (!selected) return;
    if (!window.confirm("Delete this record?")) return;
    try {
      await api(`/tables/${selected.id}/records/${recordId}`, {
        method: "DELETE",
      });
      setRecords((list) => list.filter((record) => record.id !== recordId));
      setTotal((value) => Math.max(0, value - 1));
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Could not delete",
      );
    }
  };

  const pageCount = Math.max(1, Math.ceil(total / LIMIT));

  return (
    <div className="db-studio">
      <header className="db-header">
        <Link className="db-logo" href="/">
          <img src="/logo-spacecraft.webp" alt="" width={26} height={26} />
          Space<span>Craft</span>
        </Link>
        <span className="db-crumb">
          Database Studio · {projectName}
        </span>
        <nav className="db-nav">
          <Link href={`/studio?project=${projectId}`}>← Design Studio</Link>
          <Link href={`/studio/backend/${projectId}`}>Backend Studio</Link>
          <Link href="/dashboard">Dashboard</Link>
        </nav>
      </header>

      <div className="db-body">
        <aside className="db-side">
          <div className="db-side-head">
            <span>Tables</span>
            <button
              type="button"
              className="db-icon-btn"
              title="New table"
              onClick={() => setShowCreate(true)}
            >
              +
            </button>
          </div>
          <ul className="db-table-list">
            {tables.map((table) => (
              <li key={table.id}>
                <button
                  type="button"
                  className={`db-table-item${table.id === selectedId ? " db-table-item-active" : ""}`}
                  onClick={() => {
                    setSelectedId(table.id);
                    setPage(1);
                    setSearch("");
                    setTab("data");
                  }}
                >
                  <span>{table.name}</span>
                  <em>{table.recordCount}</em>
                </button>
              </li>
            ))}
          </ul>
          {!tables.length && (
            <p className="db-empty">No table yet. Create your first one.</p>
          )}
        </aside>

        <section className="db-main">
          {selected ? (
            <>
              <div className="db-main-head">
                <h1>{selected.name}</h1>
                <div className="db-tabs">
                  <button
                    type="button"
                    className={tab === "data" ? "db-tab db-tab-active" : "db-tab"}
                    onClick={() => setTab("data")}
                  >
                    Data
                  </button>
                  <button
                    type="button"
                    className={tab === "schema" ? "db-tab db-tab-active" : "db-tab"}
                    onClick={() => setTab("schema")}
                  >
                    Schema
                  </button>
                </div>
                <button type="button" className="db-btn db-btn-danger" onClick={deleteTable}>
                  Delete table
                </button>
              </div>

              {error && <p className="db-error">{error}</p>}

              {tab === "data" ? (
                <>
                  <div className="db-toolbar">
                    <input
                      className="db-input db-search"
                      type="search"
                      placeholder="Search records…"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setPage(1);
                      }}
                    />
                    <button
                      type="button"
                      className="db-btn db-btn-primary"
                      onClick={() => setShowRecordForm((value) => !value)}
                    >
                      {showRecordForm ? "Close form" : "+ Add record"}
                    </button>
                    <span className="db-count">{total} record(s)</span>
                  </div>

                  {showRecordForm && (
                    <RecordForm
                      table={selected}
                      projectId={projectId}
                      onClose={() => setShowRecordForm(false)}
                      onSubmit={createRecord}
                    />
                  )}

                  <div className="db-table-wrap">
                    <table className="db-table">
                      <thead>
                        <tr>
                          {selected.columns.map((column) => (
                            <th key={column.key}>{column.label}</th>
                          ))}
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {records.map((record) => (
                          <tr key={record.id}>
                            {selected.columns.map((column) => (
                              <td key={column.key} title={formatValue(record.data[column.key])}>
                                {formatValue(record.data[column.key])}
                              </td>
                            ))}
                            <td className="db-cell-actions">
                              <button
                                type="button"
                                className="db-icon-btn db-icon-danger"
                                title="Delete record"
                                onClick={() => deleteRecord(record.id)}
                              >
                                ✕
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!records.length && (
                      <p className="db-empty">No records in this table.</p>
                    )}
                  </div>

                  <div className="db-pagination">
                    <button
                      type="button"
                      className="db-btn"
                      disabled={page <= 1}
                      onClick={() => setPage((value) => value - 1)}
                    >
                      ← Prev
                    </button>
                    <span>
                      Page {page} / {pageCount}
                    </span>
                    <button
                      type="button"
                      className="db-btn"
                      disabled={page >= pageCount}
                      onClick={() => setPage((value) => value + 1)}
                    >
                      Next →
                    </button>
                  </div>
                </>
              ) : (
                <div className="db-schema">
                  <ul className="db-columns">
                    {selected.columns.map((column) => (
                      <li key={column.key}>
                        <code>{column.key}</code>
                        <span className="db-type">{column.type}</span>
                        {column.required && <span className="db-flag">required</span>}
                        {column.unique && <span className="db-flag">unique</span>}
                        {column.reference && (
                          <span className="db-flag">
                            →{" "}
                            {tables.find(
                              (table) => table.id === column.reference?.tableId,
                            )?.name ?? "table"}
                          </span>
                        )}
                        {column.default !== undefined && (
                          <span className="db-flag">default: {column.default}</span>
                        )}
                      </li>
                    ))}
                  </ul>

                  <div className="db-add-column">
                    <p className="db-section-label">Add a column</p>
                    <div className="db-column-row">
                      <input
                        className="db-input"
                        placeholder="key (snake_case)"
                        value={newColumn.key}
                        onChange={(event) =>
                          setNewColumn((current) => ({
                            ...current,
                            key: event.target.value.toLowerCase(),
                          }))
                        }
                      />
                      <input
                        className="db-input"
                        placeholder="Label"
                        value={newColumn.label}
                        onChange={(event) =>
                          setNewColumn((current) => ({
                            ...current,
                            label: event.target.value,
                          }))
                        }
                      />
                      <select
                        className="db-input"
                        value={newColumn.type}
                        onChange={(event) =>
                          setNewColumn((current) => ({
                            ...current,
                            type: event.target.value as TableColumn["type"],
                          }))
                        }
                      >
                        {(["text", "number", "boolean", "date", "json"] as const).map(
                          (type) => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ),
                        )}
                      </select>
                      <label className="db-check">
                        <input
                          type="checkbox"
                          checked={newColumn.required}
                          onChange={(event) =>
                            setNewColumn((current) => ({
                              ...current,
                              required: event.target.checked,
                            }))
                          }
                        />
                        req.
                      </label>
                      <label className="db-check">
                        <input
                          type="checkbox"
                          checked={newColumn.unique}
                          onChange={(event) =>
                            setNewColumn((current) => ({
                              ...current,
                              unique: event.target.checked,
                            }))
                          }
                        />
                        uniq.
                      </label>
                      <button
                        type="button"
                        className="db-btn db-btn-primary"
                        onClick={addColumn}
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="db-blank">
              <p>No table selected.</p>
              <button
                type="button"
                className="db-btn db-btn-primary"
                onClick={() => setShowCreate(true)}
              >
                Create your first table
              </button>
            </div>
          )}
        </section>
      </div>

      {showCreate && (
        <CreateTableDialog
          tables={tables}
          onClose={() => setShowCreate(false)}
          onCreate={createTable}
        />
      )}
    </div>
  );
}
