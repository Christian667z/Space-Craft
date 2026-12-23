"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StudioTable, TableColumn } from "@/lib/studio-database";

/**
 * ERD interactif : déplacer les tables, zoomer, créer/modifier/supprimer
 * une relation directement depuis le diagramme.
 */

const CARD_W = 240;
const HEADER_H = 42;
const ROW_H = 24;
const PADDING = 12;
const GAP_X = 80;
const GAP_Y = 60;
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 1.6;

type Position = { x: number; y: number };

function cardHeight(table: StudioTable): number {
  return HEADER_H + table.columns.length * ROW_H + PADDING;
}

function autoLayout(tables: StudioTable[]): Record<string, Position> {
  const positions: Record<string, Position> = {};
  const columns = 2;
  tables.forEach((table, index) => {
    positions[table.id] = {
      x: (index % columns) * (CARD_W + GAP_X) + 40,
      y: Math.floor(index / columns) * (260 + GAP_Y) + 40,
    };
  });
  return positions;
}

export default function ErdView({
  projectId,
  tables,
  onSaveColumns,
  onOpenTable,
}: {
  projectId: string;
  tables: StudioTable[];
  onSaveColumns: (
    tableId: string,
    columns: TableColumn[],
  ) => Promise<void>;
  onOpenTable: (tableId: string) => void;
}) {
  const storageKey = `spacecraft:erd:${projectId}`;
  const [positions, setPositions] = useState<Record<string, Position>>(() =>
    autoLayout(tables),
  );
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<{
    tableId: string;
    columnKey: string;
  } | null>(null);
  const [linkFrom, setLinkFrom] = useState<{
    tableId: string;
    columnKey: string;
  } | null>(null);
  const [newRelation, setNewRelation] = useState<{
    sourceId: string;
    targetId: string;
    columnKey: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const drag = useRef<{
    tableId: string;
    startX: number;
    startY: number;
    origin: Position;
  } | null>(null);

  // Charge les positions sauvegardées, complète avec l'auto-layout.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const saved = raw ? (JSON.parse(raw) as Record<string, Position>) : {};
      setPositions({ ...autoLayout(tables), ...saved });
    } catch {
      setPositions(autoLayout(tables));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const persist = useCallback(
    (next: Record<string, Position>) => {
      setPositions(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // stockage indisponible : positions en mémoire seulement
      }
    },
    [storageKey],
  );

  // Une table créée après le chargement reçoit une position libre.
  useEffect(() => {
    setPositions((current) => {
      const missing = tables.filter((table) => !current[table.id]);
      if (!missing.length) return current;
      const maxY = Object.values(current).reduce(
        (max, position) => Math.max(max, position.y),
        0,
      );
      const next = { ...current };
      missing.forEach((table, index) => {
        next[table.id] = { x: 40 + index * (CARD_W + GAP_X), y: maxY + 260 };
      });
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // stockage indisponible
      }
      return next;
    });
  }, [tables, storageKey]);

  const saveColumns = async (tableId: string, columns: TableColumn[]) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSaveColumns(tableId, columns);
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Could not save",
      );
    } finally {
      setBusy(false);
    }
  };

  const canvas = useMemo(() => {
    let width = 600;
    let height = 400;
    for (const table of tables) {
      const position = positions[table.id] ?? { x: 0, y: 0 };
      width = Math.max(width, position.x + CARD_W + 80);
      height = Math.max(height, position.y + cardHeight(table) + 80);
    }
    return { width, height };
  }, [tables, positions]);

  const links = useMemo(() => {
    const result: {
      id: string;
      d: string;
      tableId: string;
      columnKey: string;
      label: string;
    }[] = [];
    for (const table of tables) {
      const from = positions[table.id];
      if (!from) continue;
      table.columns.forEach((column, index) => {
        if (!column.reference) return;
        const to = positions[column.reference.tableId];
        if (!to) return;
        const startX = from.x + CARD_W;
        const startY = from.y + HEADER_H + index * ROW_H + ROW_H / 2;
        const endX = to.x;
        const endY = to.y + HEADER_H / 2;
        const midX = (startX + endX) / 2;
        result.push({
          id: `${table.id}:${column.key}`,
          d: `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`,
          tableId: table.id,
          columnKey: column.key,
          label: `${table.name}.${column.key}`,
        });
      });
    }
    return result;
  }, [tables, positions]);

  const selectedRelation = selected
    ? (() => {
        const table = tables.find((item) => item.id === selected.tableId);
        const column = table?.columns.find(
          (item) => item.key === selected.columnKey,
        );
        return table && column?.reference ? { table, column } : null;
      })()
    : null;

  const startDrag = (
    event: React.PointerEvent<HTMLDivElement>,
    tableId: string,
  ) => {
    if ((event.target as HTMLElement).closest("button")) return;
    const origin = positions[tableId] ?? { x: 0, y: 0 };
    drag.current = {
      tableId,
      startX: event.clientX,
      startY: event.clientY,
      origin,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current) return;
    const dx = (event.clientX - current.startX) / zoom;
    const dy = (event.clientY - current.startY) / zoom;
    persist({
      ...positions,
      [current.tableId]: {
        x: Math.max(0, current.origin.x + dx),
        y: Math.max(0, current.origin.y + dy),
      },
    });
  };

  const endDrag = () => {
    drag.current = null;
  };

  const handleColumnClick = (table: StudioTable, column: TableColumn) => {
    if (column.reference) {
      setSelected({ tableId: table.id, columnKey: column.key });
      setLinkFrom(null);
      return;
    }
    // Premier clic : source de la liaison. Second clic sur une autre table : cible.
    if (linkFrom && linkFrom.tableId !== table.id) {
      const source = tables.find((item) => item.id === linkFrom.tableId);
      const sourceColumn = source?.columns.find(
        (item) => item.key === linkFrom.columnKey,
      );
      if (source && sourceColumn) {
        const columns = source.columns.map((item) =>
          item.key === sourceColumn.key
            ? {
                ...item,
                type: "reference" as const,
                reference: { tableId: table.id, column: "id" },
              }
            : item,
        );
        setLinkFrom(null);
        void saveColumns(source.id, columns);
      }
      return;
    }
    setLinkFrom({ tableId: table.id, columnKey: column.key });
    setSelected(null);
  };

  const createRelation = async () => {
    if (!newRelation) return;
    const source = tables.find((table) => table.id === newRelation.sourceId);
    const target = tables.find((table) => table.id === newRelation.targetId);
    if (!source || !target) return;
    const base =
      newRelation.columnKey.trim() ||
      `${target.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_id`;
    let key = base
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/^_+|_+$/g, "") || "ref_id";
    if (!/^[a-z]/.test(key)) key = `ref_${key}`;
    let unique = key;
    let suffix = 2;
    while (source.columns.some((column) => column.key === unique)) {
      unique = `${key}_${suffix++}`;
    }
    await saveColumns(source.id, [
      ...source.columns,
      {
        key: unique,
        label: unique,
        type: "reference",
        reference: { tableId: target.id, column: "id" },
      },
    ]);
    setNewRelation(null);
  };

  const updateRelation = async (patch: { tableId?: string; column?: string }) => {
    if (!selectedRelation) return;
    const { table, column } = selectedRelation;
    const targetTableId = patch.tableId ?? column.reference?.tableId ?? "";
    const targetColumn = patch.column ?? column.reference?.column ?? "id";
    await saveColumns(
      table.id,
      table.columns.map((item) =>
        item.key === column.key
          ? {
              ...item,
              reference: { tableId: targetTableId, column: targetColumn },
            }
          : item,
      ),
    );
  };

  const deleteRelation = async () => {
    if (!selectedRelation) return;
    if (
      !window.confirm(
        `Remove relation "${selectedRelation.table.name}.${selectedRelation.column.key}"?`,
      )
    ) {
      return;
    }
    await saveColumns(
      selectedRelation.table.id,
      selectedRelation.table.columns.filter(
        (column) => column.key !== selectedRelation.column.key,
      ),
    );
    setSelected(null);
  };

  return (
    <div className="db-erd">
      <div className="db-erd-toolbar">
        <button
          type="button"
          className="db-btn"
          onClick={() => setZoom((value) => Math.max(MIN_ZOOM, value - 0.1))}
        >
          −
        </button>
        <span className="db-count">{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          className="db-btn"
          onClick={() => setZoom((value) => Math.min(MAX_ZOOM, value + 0.1))}
        >
          +
        </button>
        <button type="button" className="db-btn" onClick={() => setZoom(1)}>
          Reset zoom
        </button>
        <button
          type="button"
          className="db-btn"
          onClick={() => {
            const next = autoLayout(tables);
            persist(next);
          }}
        >
          Auto layout
        </button>
        <button
          type="button"
          className="db-btn db-btn-primary"
          disabled={tables.length < 2}
          onClick={() =>
            setNewRelation({
              sourceId: tables[0].id,
              targetId: tables[1].id,
              columnKey: "",
            })
          }
        >
          + New relation
        </button>
        {linkFrom && (
          <span className="db-erd-mode">
            Linking from{" "}
            <strong>
              {tables.find((table) => table.id === linkFrom.tableId)?.name}.
              {linkFrom.columnKey}
            </strong>{" "}
            - click a column in the target table
            <button
              type="button"
              className="db-icon-btn"
              onClick={() => setLinkFrom(null)}
            >
              ✕
            </button>
          </span>
        )}
      </div>

      {error && <p className="db-error">{error}</p>}

      <div className="db-erd-viewport">
        <div
          className="db-erd-canvas"
          style={{
            width: canvas.width,
            height: canvas.height,
            transform: `scale(${zoom})`,
          }}
        >
          <svg
            className="db-erd-svg"
            width={canvas.width}
            height={canvas.height}
            aria-hidden="true"
          >
            {links.map((link) => (
              <path
                key={link.id}
                d={link.d}
                className={
                  selected?.tableId === link.tableId &&
                  selected?.columnKey === link.columnKey
                    ? "db-erd-link-active"
                    : undefined
                }
                onClick={() => {
                  setSelected({
                    tableId: link.tableId,
                    columnKey: link.columnKey,
                  });
                  setLinkFrom(null);
                }}
              />
            ))}
          </svg>

          {tables.map((table) => {
            const position = positions[table.id] ?? { x: 0, y: 0 };
            const isLinkTarget = linkFrom && linkFrom.tableId !== table.id;
            return (
              <div
                key={table.id}
                className={`db-erd-card${isLinkTarget ? " db-erd-card-target" : ""}`}
                style={{
                  left: position.x,
                  top: position.y,
                  width: CARD_W,
                  height: cardHeight(table),
                }}
              >
                <div
                  className="db-erd-card-head"
                  onPointerDown={(event) => startDrag(event, table.id)}
                  onPointerMove={onDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                >
                  <button
                    type="button"
                    className="db-erd-card-title"
                    title="Open table"
                    onClick={() => onOpenTable(table.id)}
                  >
                    {table.name}
                  </button>
                  <span className="db-count">{table.recordCount}</span>
                </div>
                <ul>
                  {table.columns.map((column) => (
                    <li
                      key={column.key}
                      className={
                        selected?.tableId === table.id &&
                        selected?.columnKey === column.key
                          ? "db-erd-column-selected"
                          : linkFrom?.tableId === table.id &&
                              linkFrom?.columnKey === column.key
                            ? "db-erd-column-linking"
                            : undefined
                      }
                    >
                      <button
                        type="button"
                        className="db-erd-column"
                        onClick={() => handleColumnClick(table, column)}
                        title={
                          column.reference
                            ? "Edit relation"
                            : "Click, then click a target table to link"
                        }
                      >
                        <code>{column.key}</code>
                        <span className="db-type">{column.type}</span>
                        {column.reference && (
                          <em>
                            →{" "}
                            {tables.find(
                              (candidate) =>
                                candidate.id === column.reference?.tableId,
                            )?.name ?? "?"}
                            {column.reference.column &&
                            column.reference.column !== "id"
                              ? `.${column.reference.column}`
                              : ""}
                          </em>
                        )}
                        {column.primaryKey && <span className="db-flag">PK</span>}
                        {column.index && <span className="db-flag">idx</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      {selectedRelation && (
        <div className="db-erd-relation">
          <strong>
            {selectedRelation.table.name}.{selectedRelation.column.key}
          </strong>
          <label className="db-field">
            <span>Target table</span>
            <select
              className="db-input"
              value={selectedRelation.column.reference?.tableId ?? ""}
              onChange={(event) =>
                void updateRelation({ tableId: event.target.value, column: "id" })
              }
              disabled={busy}
            >
              {tables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name}
                </option>
              ))}
            </select>
          </label>
          <label className="db-field">
            <span>Target column</span>
            <select
              className="db-input"
              value={selectedRelation.column.reference?.column ?? "id"}
              onChange={(event) =>
                void updateRelation({ column: event.target.value })
              }
              disabled={busy}
            >
              <option value="id">id (record identifier)</option>
              {(
                tables.find(
                  (table) =>
                    table.id === selectedRelation.column.reference?.tableId,
                )?.columns ?? []
              ).map((target) => (
                <option key={target.key} value={target.key}>
                  {target.key}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="db-btn db-btn-danger"
            onClick={() => void deleteRelation()}
            disabled={busy}
          >
            Delete relation
          </button>
          <button
            type="button"
            className="db-btn"
            onClick={() => setSelected(null)}
          >
            Close
          </button>
        </div>
      )}

      {newRelation && (
        <div className="db-erd-relation">
          <strong>New relation</strong>
          <label className="db-field">
            <span>From</span>
            <select
              className="db-input"
              value={newRelation.sourceId}
              onChange={(event) =>
                setNewRelation((current) =>
                  current ? { ...current, sourceId: event.target.value } : current,
                )
              }
            >
              {tables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name}
                </option>
              ))}
            </select>
          </label>
          <label className="db-field">
            <span>To</span>
            <select
              className="db-input"
              value={newRelation.targetId}
              onChange={(event) =>
                setNewRelation((current) =>
                  current ? { ...current, targetId: event.target.value } : current,
                )
              }
            >
              {tables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.name}
                </option>
              ))}
            </select>
          </label>
          <label className="db-field">
            <span>Column name (optional)</span>
            <input
              className="db-input"
              placeholder="user_id"
              value={newRelation.columnKey}
              onChange={(event) =>
                setNewRelation((current) =>
                  current ? { ...current, columnKey: event.target.value } : current,
                )
              }
            />
          </label>
          <button
            type="button"
            className="db-btn db-btn-primary"
            onClick={() => void createRelation()}
            disabled={busy || newRelation.sourceId === newRelation.targetId}
          >
            Create
          </button>
          <button type="button" className="db-btn" onClick={() => setNewRelation(null)}>
            Cancel
          </button>
        </div>
      )}

      <p className="db-erd-hint">
        Drag a table by its header · click a column then a column in another
        table to link them · click a relation to edit its target or delete it ·
        positions are saved locally.
      </p>
    </div>
  );
}
