"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type {
  IntegrityIssue,
  SqlResult,
  StudioMigration,
  StudioRecord,
  StudioTable,
  TableColumn,
} from "@/lib/studio-database";
import CreateTableDialog from "./create-table-dialog";
import ErdView from "./erd-view";
import ImportDialog from "./import-dialog";
import RecordForm from "./record-form";
import SchemaEditor from "./schema-editor";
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
  const [tab, setTab] = useState<
    "data" | "schema" | "relations" | "sql" | "history"
  >("data");
  const [records, setRecords] = useState<StudioRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<StudioRecord | null>(null);
  const [sqlText, setSqlText] = useState('SELECT * FROM "Products" LIMIT 20;');
  const [sqlResult, setSqlResult] = useState<SqlResult | null>(null);
  const [sqlError, setSqlError] = useState<string | null>(null);
  const [sqlBusy, setSqlBusy] = useState(false);
  const [sqlHistory, setSqlHistory] = useState<
    Array<{ sql: string; rowCount: number; durationMs: number }>
  >([]);
  const [migrations, setMigrations] = useState<StudioMigration[]>([]);
  const [showImport, setShowImport] = useState(false);
  const [integrity, setIntegrity] = useState<{
    issues: IntegrityIssue[];
    tables: number;
    records: number;
  } | null>(null);
  const [integrityBusy, setIntegrityBusy] = useState(false);
  const [sort, setSort] = useState<{ key: string; direction: "asc" | "desc" } | null>(
    null,
  );
  const [selectedRecords, setSelectedRecords] = useState<string[]>([]);
  const [inline, setInline] = useState<{
    recordId: string;
    key: string;
    value: string;
  } | null>(null);
  const [inlineBusy, setInlineBusy] = useState(false);

  const selected = tables.find((table) => table.id === selectedId) ?? null;

  const api = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      let response: Response;
      try {
        response = await fetch(`/api/studio/database/${projectId}${path}`, {
          headers: { "content-type": "application/json" },
          ...init,
        });
      } catch {
        throw new Error(
          "Could not reach the server. Check your connection and try again.",
        );
      }
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          (data as { message?: string } | null)?.message ??
            `Request failed (HTTP ${response.status})`,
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
    async (
      tableId: string,
      targetPage: number,
      query: string,
      sortState: { key: string; direction: "asc" | "desc" } | null,
    ) => {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: String(LIMIT),
      });
      if (query.trim()) params.set("search", query.trim());
      if (sortState) {
        params.set("sort", sortState.key);
        params.set("direction", sortState.direction);
      }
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
    if (tab !== "history") return;
    let cancelled = false;
    api<{ migrations: StudioMigration[] }>("/migrations")
      .then((data) => {
        if (!cancelled) setMigrations(data.migrations);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load migrations");
      });
    return () => {
      cancelled = true;
    };
  }, [tab, api]);

  useEffect(() => {
    if (!selectedId) {
      setRecords([]);
      setTotal(0);
      return;
    }
    let cancelled = false;
    setSelectedRecords([]);
    loadRecords(selectedId, page, search, sort).catch((loadError: unknown) => {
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
  }, [selectedId, page, search, sort, loadRecords]);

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

  const saveRecord = async (data: Record<string, unknown>) => {
    if (!selected) return;
    if (editingRecord) {
      await api(`/tables/${selected.id}/records/${editingRecord.id}`, {
        method: "PATCH",
        body: JSON.stringify({ data }),
      });
    } else {
      await api(`/tables/${selected.id}/records`, {
        method: "POST",
        body: JSON.stringify({ data }),
      });
    }
    await refreshTables();
    await loadRecords(selected.id, 1, search, sort);
    setPage(1);
  };

  const runQuery = async () => {
    if (sqlBusy || !sqlText.trim()) return;
    setSqlBusy(true);
    setSqlError(null);
    try {
      const result = await api<SqlResult>("/sql", {
        method: "POST",
        body: JSON.stringify({ sql: sqlText }),
      });
      setSqlResult(result);
      setSqlHistory((history) =>
        [
          {
            sql: sqlText,
            rowCount: result.rowCount,
            durationMs: result.durationMs,
          },
          ...history,
        ].slice(0, 5),
      );
    } catch (queryError) {
      setSqlError(
        queryError instanceof Error ? queryError.message : "Query failed",
      );
      setSqlResult(null);
    } finally {
      setSqlBusy(false);
    }
  };

  const rollback = async (migrationId: string) => {
    if (!window.confirm("Rollback this migration?")) return;
    try {
      await api(`/migrations/${migrationId}/rollback`, { method: "POST" });
      await refreshTables();
      const data = await api<{ migrations: StudioMigration[] }>("/migrations");
      setMigrations(data.migrations);
    } catch (rollbackError) {
      setError(
        rollbackError instanceof Error ? rollbackError.message : "Rollback failed",
      );
    }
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

  const exportData = async (format: "csv" | "json") => {
    if (!selected) return;
    try {
      const response = await fetch(
        `/api/studio/database/${projectId}/tables/${selected.id}/records/export?format=${format}`,
      );
      if (!response.ok) throw new Error("Export failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${selected.name.replace(/\s+/g, "-").toLowerCase()}.${format}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Export failed");
    }
  };

  const importFinished = async () => {
    if (!selected) return;
    await refreshTables();
    await loadRecords(selected.id, 1, search, sort);
    setPage(1);
  };

  const toggleSort = (key: string) => {
    setPage(1);
    setSort((current) =>
      current?.key !== key
        ? { key, direction: "asc" }
        : current.direction === "asc"
          ? { key, direction: "desc" }
          : null,
    );
  };

  const deleteSelected = async () => {
    if (!selected || !selectedRecords.length) return;
    if (!window.confirm(`Delete ${selectedRecords.length} record(s)?`)) return;
    try {
      const result = await api<{ deleted: number; errors: string[] }>(
        `/tables/${selected.id}/records`,
        { method: "DELETE", body: JSON.stringify({ ids: selectedRecords }) },
      );
      if (result.errors.length) {
        setError(
          `${result.deleted} deleted · ${result.errors.length} error(s): ${result.errors[0]}`,
        );
      }
      setSelectedRecords([]);
      await refreshTables();
      await loadRecords(selected.id, page, search, sort);
    } catch (bulkError) {
      setError(bulkError instanceof Error ? bulkError.message : "Delete failed");
    }
  };

  const allSelected =
    records.length > 0 &&
    records.every((record) => selectedRecords.includes(record.id));

  /** Enregistre une seule cellule éditée en ligne (PATCH existant). */
  const saveInline = async () => {
    if (!selected || !inline || inlineBusy) return;
    const record = records.find((item) => item.id === inline.recordId);
    if (!record) return;
    const column = selected.columns.find((item) => item.key === inline.key);
    const previous = record.data[inline.key];
    const nextValue =
      column?.type === "boolean"
        ? inline.value === "true"
        : column?.type === "number" && inline.value !== ""
          ? Number(inline.value)
          : inline.value;
    if (String(previous ?? "") === String(nextValue)) {
      setInline(null);
      return;
    }
    setInlineBusy(true);
    try {
      const data = await api<{ record: StudioRecord }>(
        `/tables/${selected.id}/records/${inline.recordId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ data: { [inline.key]: nextValue } }),
        },
      );
      setRecords((list) =>
        list.map((item) => (item.id === data.record.id ? data.record : item)),
      );
      setInline(null);
      setError(null);
    } catch (inlineError) {
      setError(
        inlineError instanceof Error ? inlineError.message : "Could not save",
      );
    } finally {
      setInlineBusy(false);
    }
  };

  /** Applique un nouveau schéma depuis l'ERD (relation créée/modifiée/supprimée). */
  const saveColumnsFromErd = async (
    tableId: string,
    columns: TableColumn[],
  ) => {
    const data = await api<{ table: StudioTable }>(`/tables/${tableId}`, {
      method: "PATCH",
      body: JSON.stringify({ columns }),
    });
    setTables((list) =>
      list.map((table) => (table.id === tableId ? data.table : table)),
    );
    if (selectedId === tableId) setSelectedId(tableId);
  };

  const duplicateCurrent = async () => {
    if (!selected) return;
    try {
      const data = await api<{ table: StudioTable }>(
        `/tables/${selected.id}/duplicate`,
        { method: "POST", body: JSON.stringify({ includeRecords: false }) },
      );
      setTables((list) => [...list, data.table]);
      setSelectedId(data.table.id);
    } catch (duplicateError) {
      setError(
        duplicateError instanceof Error
          ? duplicateError.message
          : "Could not duplicate",
      );
    }
  };

  const runIntegrityCheck = async () => {
    if (integrityBusy) return;
    setIntegrityBusy(true);
    setError(null);
    try {
      const data = await api<{
        issues: IntegrityIssue[];
        tables: number;
        records: number;
      }>("/integrity");
      setIntegrity(data);
    } catch (integrityError) {
      setError(
        integrityError instanceof Error ? integrityError.message : "Check failed",
      );
    } finally {
      setIntegrityBusy(false);
    }
  };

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
          <Link href={`/studio/design?project=${projectId}`}>← Design Studio</Link>
          <Link href={`/studio/backend/${projectId}`}>Backend Studio</Link>
          <Link href={`/studio/automation/${projectId}`}>Automation Studio</Link>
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
                  <button
                    type="button"
                    className={tab === "relations" ? "db-tab db-tab-active" : "db-tab"}
                    onClick={() => setTab("relations")}
                  >
                    Relations
                  </button>
                  <button
                    type="button"
                    className={tab === "sql" ? "db-tab db-tab-active" : "db-tab"}
                    onClick={() => setTab("sql")}
                  >
                    SQL
                  </button>
                  <button
                    type="button"
                    className={tab === "history" ? "db-tab db-tab-active" : "db-tab"}
                    onClick={() => setTab("history")}
                  >
                    History
                  </button>
                </div>
                <button type="button" className="db-btn" onClick={duplicateCurrent}>
                  Duplicate
                </button>
                <button type="button" className="db-btn db-btn-danger" onClick={deleteTable}>
                  Delete table
                </button>
              </div>

              {error && (
                <p className="db-error" role="alert">
                  {error}
                  <button
                    type="button"
                    className="db-icon-btn"
                    title="Dismiss"
                    onClick={() => setError(null)}
                  >
                    ✕
                  </button>
                </p>
              )}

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
                      onClick={() => {
                        if (!showRecordForm) setEditingRecord(null);
                        setShowRecordForm((value) => !value);
                      }}
                    >
                      {showRecordForm ? "Close form" : "+ Add record"}
                    </button>
                    <button type="button" className="db-btn" onClick={() => exportData("csv")}>
                      Export CSV
                    </button>
                    <button type="button" className="db-btn" onClick={() => exportData("json")}>
                      Export JSON
                    </button>
                    <button
                      type="button"
                      className="db-btn"
                      onClick={() => setShowImport(true)}
                    >
                      Import
                    </button>
                    <button
                      type="button"
                      className="db-btn db-btn-danger"
                      disabled={!selectedRecords.length}
                      onClick={() => void deleteSelected()}
                    >
                      Delete selected
                      {selectedRecords.length ? ` (${selectedRecords.length})` : ""}
                    </button>
                    <span className="db-count">{total} record(s)</span>
                  </div>

                  {showRecordForm && (
                    <RecordForm
                      key={editingRecord?.id ?? "new"}
                      table={selected}
                      projectId={projectId}
                      record={editingRecord ?? undefined}
                      onClose={() => {
                        setShowRecordForm(false);
                        setEditingRecord(null);
                      }}
                      onSubmit={saveRecord}
                    />
                  )}

                  <div className="db-table-wrap">
                    <table className="db-table">
                      <thead>
                        <tr>
                          <th className="db-checkbox-cell">
                            <input
                              type="checkbox"
                              aria-label="Select all records on this page"
                              checked={allSelected}
                              onChange={(event) =>
                                setSelectedRecords(
                                  event.target.checked
                                    ? records.map((record) => record.id)
                                    : [],
                                )
                              }
                            />
                          </th>
                          {selected.columns.map((column) => (
                            <th
                              key={column.key}
                              title={`${column.type}${column.required ? " · required" : ""}${column.primaryKey ? " · primary key" : ""}`}
                            >
                              <button
                                type="button"
                                className="db-sort-btn"
                                onClick={() => toggleSort(column.key)}
                              >
                                {column.label}
                                {sort?.key === column.key
                                  ? sort.direction === "asc"
                                    ? " ↑"
                                    : " ↓"
                                  : ""}
                                <span className="db-type-badge">{column.type}</span>
                              </button>
                            </th>
                          ))}
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {records.map((record) => (
                          <tr key={record.id}>
                            <td className="db-checkbox-cell">
                              <input
                                type="checkbox"
                                aria-label={`Select ${record.id}`}
                                checked={selectedRecords.includes(record.id)}
                                onChange={(event) =>
                                  setSelectedRecords((current) =>
                                    event.target.checked
                                      ? [...current, record.id]
                                      : current.filter((id) => id !== record.id),
                                  )
                                }
                              />
                            </td>
                            {selected.columns.map((column) => {
                              const editing =
                                inline?.recordId === record.id &&
                                inline.key === column.key;
                              return (
                                <td
                                  key={column.key}
                                  title={formatValue(record.data[column.key])}
                                  className={editing ? "db-cell-editing" : undefined}
                                  onDoubleClick={() => {
                                    if (inlineBusy) return;
                                    const value = record.data[column.key];
                                    setInline({
                                      recordId: record.id,
                                      key: column.key,
                                      value:
                                        value === undefined || value === null
                                          ? ""
                                          : typeof value === "boolean"
                                            ? String(value)
                                            : typeof value === "object"
                                              ? JSON.stringify(value)
                                              : String(value),
                                    });
                                  }}
                                >
                                  {editing ? (
                                    column.type === "boolean" ? (
                                      <select
                                        className="db-input db-inline-input"
                                        autoFocus
                                        value={inline.value}
                                        onChange={(event) =>
                                          setInline((current) =>
                                            current
                                              ? { ...current, value: event.target.value }
                                              : current,
                                          )
                                        }
                                        onBlur={() => void saveInline()}
                                      >
                                        <option value="true">true</option>
                                        <option value="false">false</option>
                                      </select>
                                    ) : (
                                      <input
                                        className="db-input db-inline-input"
                                        autoFocus
                                        value={inline.value}
                                        disabled={inlineBusy}
                                        onChange={(event) =>
                                          setInline((current) =>
                                            current
                                              ? { ...current, value: event.target.value }
                                              : current,
                                          )
                                        }
                                        onBlur={() => void saveInline()}
                                        onKeyDown={(event) => {
                                          if (event.key === "Enter") {
                                            event.preventDefault();
                                            void saveInline();
                                          } else if (event.key === "Escape") {
                                            setInline(null);
                                          }
                                        }}
                                      />
                                    )
                                  ) : (
                                    formatValue(record.data[column.key])
                                  )}
                                </td>
                              );
                            })}
                            <td className="db-cell-actions">
                              <button
                                type="button"
                                className="db-icon-btn"
                                title="Edit record"
                                onClick={() => {
                                  setEditingRecord(record);
                                  setShowRecordForm(true);
                                }}
                              >
                                ✎
                              </button>
                              <button
                                type="button"
                                className="db-icon-btn db-icon-danger"
                                title="Delete record"
                                onClick={() => void deleteRecord(record.id)}
                              >
                                ✕
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!records.length && (
                      <p className="db-empty">
                        No records yet. Use « + Add record » or « Import » to add
                        your first one - double-click a cell to edit it inline.
                      </p>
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
              ) : tab === "schema" ? (
                <SchemaEditor
                  key={`${selected.id}-${selected.updatedAt}`}
                  projectId={projectId}
                  table={selected}
                  tables={tables}
                  onUpdated={(updated) => {
                    setTables((list) =>
                      list.map((table) =>
                        table.id === updated.id ? updated : table,
                      ),
                    );
                  }}
                />
              ) : tab === "relations" ? (
                tables.length > 0 ? (
                  <>
                    <div className="db-integrity-bar">
                      <button
                        type="button"
                        className="db-btn"
                        onClick={() => void runIntegrityCheck()}
                        disabled={integrityBusy}
                      >
                        {integrityBusy ? "Checking…" : "Check integrity"}
                      </button>
                      {integrity && (
                        <span className="db-count">
                          {integrity.tables} table(s) · {integrity.records}{" "}
                          record(s) ·{" "}
                          {integrity.issues.length === 0
                            ? "no issue"
                            : `${integrity.issues.length} issue(s)`}
                        </span>
                      )}
                    </div>
                    {integrity && integrity.issues.length > 0 && (
                      <ul className="db-integrity-list">
                        {integrity.issues.slice(0, 50).map((issue, index) => (
                          <li key={index}>
                            <span className="db-flag">{issue.kind}</span>
                            {issue.message}
                          </li>
                        ))}
                        {integrity.issues.length > 50 && (
                          <li>+{integrity.issues.length - 50} more…</li>
                        )}
                      </ul>
                    )}
                    <ErdView
                      projectId={projectId}
                      tables={tables}
                      onSaveColumns={saveColumnsFromErd}
                      onOpenTable={(tableId) => {
                        setSelectedId(tableId);
                        setPage(1);
                        setSearch("");
                        setTab("data");
                      }}
                    />
                  </>
                ) : (
                  <p className="db-empty">No table to display yet.</p>
                )
              ) : tab === "sql" ? (
                <div className="db-sql">
                  <textarea
                    className="db-input db-sql-input"
                    rows={6}
                    spellCheck={false}
                    value={sqlText}
                    onChange={(event) => setSqlText(event.target.value)}
                  />
                  <div className="db-sql-actions">
                    <button
                      type="button"
                      className="db-btn db-btn-primary"
                      onClick={runQuery}
                      disabled={sqlBusy}
                    >
                      {sqlBusy ? "Running…" : "Run query"}
                    </button>
                    {sqlResult && (
                      <span className="db-count">
                        {sqlResult.rowCount} row(s) · {sqlResult.durationMs} ms
                      </span>
                    )}
                  </div>
                  <p className="db-erd-hint">
                    Read-only SELECT, executed on an isolated copy of this
                    project&apos;s data.
                  </p>
                  {sqlError && <p className="db-error">{sqlError}</p>}
                  {sqlResult && sqlResult.rows.length > 0 && (
                    <div className="db-table-wrap">
                      <table className="db-table">
                        <thead>
                          <tr>
                            {sqlResult.columns.map((column) => (
                              <th key={column}>{column}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sqlResult.rows.map((row, index) => (
                            <tr key={index}>
                              {sqlResult.columns.map((column) => (
                                <td key={column}>{formatValue(row[column])}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {sqlHistory.length > 0 && (
                    <div className="db-sql-history">
                      <p className="db-section-label">History</p>
                      <ul>
                        {sqlHistory.map((entry, index) => (
                          <li key={index}>
                            <button
                              type="button"
                              onClick={() => setSqlText(entry.sql)}
                            >
                              <code>{entry.sql.slice(0, 80)}</code>
                              <span>
                                {entry.rowCount} rows · {entry.durationMs} ms
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="db-history">
                  <p className="db-section-label">Schema migrations</p>
                  {migrations.length ? (
                    <ul className="db-migrations">
                      {migrations.map((migration) => (
                        <li key={migration.id}>
                          <span className="db-type">{migration.action}</span>
                          <span>
                            {migration.tableName ?? migration.tableId ?? "-"}
                          </span>
                          <em>{new Date(migration.createdAt).toLocaleString()}</em>
                          {migration.rolledBackAt ? (
                            <span className="db-flag">rolled back</span>
                          ) : (
                            <button
                              type="button"
                              className="db-btn"
                              onClick={() => rollback(migration.id)}
                            >
                              Rollback
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="db-empty">No migration recorded yet.</p>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="db-blank">
              <p>No table selected.</p>
              <p className="db-erd-hint">
                A table stores your app data (products, orders, customers…) with
                typed columns and relations. Create one to get started.
              </p>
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

      {showImport && selected && (
        <ImportDialog
          projectId={projectId}
          table={selected}
          onClose={() => setShowImport(false)}
          onImported={() => void importFinished()}
        />
      )}
    </div>
  );
}
