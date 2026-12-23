"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  animationsCss,
  checkProjectQuality,
  createPreset,
  createStarterProject,
  exportSite,
  studioTemplates,
} from "@spacecraft/components";
import {
  cloneElementWithNewIds,
  findElement,
  projectSchema,
  slugify,
  type Element,
  type ElementType,
  type Project,
} from "@spacecraft/studio-core";
import { limitsFor } from "@/lib/plans";
import { strToU8, zipSync } from "fflate";
import { StudioCanvas } from "./studio-canvas";
import { StudioLeftPanel, type CloudProject } from "./studio-left-panel";
import { StudioRightPanel } from "./studio-right-panel";
import { StudioTopbar } from "./studio-topbar";
import {
  createEditorState,
  editorReducer,
  findInsertTarget,
} from "./use-editor";
import "./studio.css";

const STORAGE_KEY = "spacecraft:studio:project:v1";

export default function StudioApp({
  user,
  initialProject,
  planId,
  projectId,
}: {
  user: string | null;
  initialProject: Project | null;
  planId: string;
  projectId: string | null;
}) {
  const [state, dispatch] = useReducer(editorReducer, undefined, () =>
    createEditorState(initialProject ?? createStarterProject()),
  );
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    position: "before" | "after" | "inside";
  } | null>(null);
  const [preview, setPreview] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [mobilePanel, setMobilePanel] = useState<"left" | "right" | null>(null);
  const clipboard = useRef<Element | null>(null);
  const canExport = limitsFor(planId).exportCode;
  const [cloudProjects, setCloudProjects] = useState<CloudProject[]>([]);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [toast, setToast] = useState<{ message: string; url?: string } | null>(
    null,
  );
  const [backendRoutes, setBackendRoutes] = useState<
    { id: string; method: string; path: string; tableId?: string; tableName?: string }[]
  >([]);
  const [backendTables, setBackendTables] = useState<
    { id: string; name: string; columns: { key: string; label: string }[] }[]
  >([]);
  const loaded = useRef(false);

  // Routes du Backend Studio disponibles pour les liaisons de données (Phase E).
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    fetch(`/api/studio/backend/${projectId}/routes`)
      .then((response) => (response.ok ? response.json() : null))
      .then(
        (
          data: {
            routes?: {
              id: string;
              method: string;
              path: string;
              tableId?: string;
              tableName?: string;
            }[];
          } | null,
        ) => {
          if (!cancelled && data?.routes) setBackendRoutes(data.routes);
        },
      )
      .catch(() => {
        // pas de routes disponibles : le binding reste optionnel
      });
    fetch(`/api/studio/database/${projectId}/tables`)
      .then((response) => (response.ok ? response.json() : null))
      .then(
        (
          data: {
            tables?: {
              id: string;
              name: string;
              columns: { key: string; label: string }[];
            }[];
          } | null,
        ) => {
          if (!cancelled && data?.tables) {
            setBackendTables(
              data.tables.map((table) => ({
                id: table.id,
                name: table.name,
                columns: table.columns.map((column) => ({
                  key: column.key,
                  label: column.label,
                })),
              })),
            );
          }
        },
      )
      .catch(() => {
        // tables indisponibles : les champs se saisissent à la main
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const page =
    state.project.pages.find(
      (candidate) => candidate.id === state.activePageId,
    ) ?? state.project.pages[0];

  // Charge le projet sauvegardé localement (sauf si un projet cloud est ouvert)
  useEffect(() => {
    if (initialProject) {
      loaded.current = true;
      return;
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = projectSchema.safeParse(JSON.parse(raw));
        if (parsed.success) {
          dispatch({ type: "load", project: parsed.data as never });
        }
      }
    } catch {
      // stockage corrompu : on repart du starter
    }
    loaded.current = true;
    // Chargé une seule fois au montage : initialProject est volontairement ignoré.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autosave (debounce)
  useEffect(() => {
    if (!loaded.current) return;
    const timer = window.setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.project));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [state.project]);

  // Garde-fou : avertir si des changements ne sont pas sauvegardés.
  useEffect(() => {
    if (!state.dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [state.dirty]);

  // Raccourcis clavier
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=true]")) {
        return;
      }
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        dispatch({ type: event.shiftKey ? "redo" : "undo" });
      } else if (mod && event.key.toLowerCase() === "y") {
        event.preventDefault();
        dispatch({ type: "redo" });
      } else if (mod && event.key.toLowerCase() === "d") {
        if (state.selectedId) {
          event.preventDefault();
          dispatch({ type: "duplicate", id: state.selectedId });
        }
      } else if (mod && event.key.toLowerCase() === "c") {
        if (state.selectedId) {
          const element = findElement(page.root, state.selectedId);
          if (element) clipboard.current = element;
        }
      } else if (mod && event.key.toLowerCase() === "v") {
        if (clipboard.current) {
          event.preventDefault();
          const target = findInsertTarget(page.root, state.selectedId);
          dispatch({
            type: "insertElement",
            ...target,
            element: cloneElementWithNewIds(clipboard.current),
          });
        }
      } else if (
        (event.key === "Delete" || event.key === "Backspace") &&
        state.selectedId
      ) {
        event.preventDefault();
        dispatch({ type: "delete", id: state.selectedId });
      } else if (event.key === "Escape") {
        dispatch({ type: "select", id: null });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.selectedId, page]);

  const animationCss = useMemo(
    () => (preview ? animationsCss(state.project) : ""),
    [preview, state.project],
  );

  const qualityIssues = useMemo(
    () => (qualityOpen ? checkProjectQuality(state.project) : []),
    [qualityOpen, state.project],
  );

  const handleDropComponent = useCallback(
    (targetId: string, type: ElementType) => {
      const target = findInsertTarget(page.root, targetId);
      dispatch({ type: "add", ...target, elementType: type });
    },
    [page.root],
  );

  // Callbacks stables : le canvas mémoïsé ne re-rend que ce qui change.
  const handleSelect = useCallback(
    (id: string | null) => dispatch({ type: "select", id }),
    [],
  );
  const handleHover = useCallback(
    (id: string | null) => dispatch({ type: "hover", id }),
    [],
  );
  const handleMoveElement = useCallback(
    (sourceId: string, targetId: string, position: "before" | "after" | "inside") =>
      dispatch({ type: "moveRelative", id: sourceId, targetId, position }),
    [],
  );
  const handleResize = useCallback(
    (id: string, patch: { width?: string; height?: string }) =>
      dispatch({ type: "style", id, patch }),
    [],
  );

  const handleLoadTemplate = useCallback((templateId: string) => {
    const template = studioTemplates.find(
      (candidate) => candidate.id === templateId,
    );
    if (!template) return;
    const confirmed = window.confirm(
      `Load "${template.name}"? This replaces your current project.`,
    );
    if (!confirmed) return;
    dispatch({ type: "load", project: template.create() });
  }, []);

  const handleExport = useCallback(() => {
    if (!canExport) return;
    const files: Record<string, Uint8Array> = {};
    // Export pro : pages HTML + styles.css + main.js + sitemap + robots + favicon.
    for (const [fileName, content] of Object.entries(exportSite(state.project))) {
      files[fileName] = strToU8(content);
    }
    const zipped = zipSync(files, { level: 6 });
    const blob = new Blob([zipped as BlobPart], { type: "application/zip" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slugify(state.project.name)}.zip`;
    link.click();
    URL.revokeObjectURL(url);
  }, [state.project, canExport]);

  const handleReset = useCallback(() => {
    if (window.confirm("Reset the project? All local changes will be lost.")) {
      localStorage.removeItem(STORAGE_KEY);
      dispatch({ type: "reset" });
    }
  }, []);

  // ---------- Cloud ----------
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshCloud = useCallback(async () => {
    if (!user) return;
    try {
      const response = await fetch("/api/projects");
      if (!response.ok) return;
      const data = (await response.json()) as { projects: CloudProject[] };
      setCloudProjects(data.projects);
    } catch {
      // réseau indisponible
    }
  }, [user]);

  useEffect(() => {
    void refreshCloud();
  }, [refreshCloud]);

  const saveToCloud = useCallback(async (): Promise<boolean> => {
    const response = await fetch("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: state.project.id,
        name: state.project.name,
        document: state.project,
      }),
    });
    return response.ok;
  }, [state.project]);

  const handleSaveCloud = useCallback(async () => {
    if (!user || cloudBusy) return;
    setCloudBusy(true);
    try {
      const ok = await saveToCloud();
      setToast({
        message: ok ? "Project saved to the cloud." : "Could not save the project.",
      });
      if (ok) {
        dispatch({ type: "markSaved" });
        await refreshCloud();
      }
    } finally {
      setCloudBusy(false);
    }
  }, [user, cloudBusy, saveToCloud, refreshCloud]);

  const handlePublish = useCallback(async () => {
    if (!user || cloudBusy) return;
    setCloudBusy(true);
    try {
      if (!(await saveToCloud())) throw new Error("save failed");
      const response = await fetch(
        `/api/projects/${state.project.id}/publish`,
        { method: "POST" },
      );
      if (!response.ok) throw new Error("publish failed");
      const data = (await response.json()) as { url: string };
      setToast({ message: "Your site is live!", url: data.url });
      dispatch({ type: "markSaved" });
      await refreshCloud();
    } catch {
      setToast({ message: "Could not publish the site." });
    } finally {
      setCloudBusy(false);
    }
  }, [user, cloudBusy, saveToCloud, state.project.id, refreshCloud]);

  const handleOpenCloud = useCallback(async (id: string) => {
    if (!window.confirm("Open this project? Your current project will be replaced.")) {
      return;
    }
    try {
      const response = await fetch(`/api/projects/${id}`);
      if (!response.ok) throw new Error("not found");
      const data = (await response.json()) as {
        project: { name: string; document: unknown };
      };
      const parsed = projectSchema.safeParse(data.project.document);
      if (!parsed.success) throw new Error("invalid document");
      dispatch({ type: "load", project: parsed.data as never });
      setToast({ message: `Opened "${data.project.name}".` });
    } catch {
      setToast({ message: "Could not open the project." });
    }
  }, []);

  const handleDeleteCloud = useCallback(
    async (id: string) => {
      if (!window.confirm("Delete this cloud project?")) return;
      try {
        await fetch(`/api/projects/${id}`, { method: "DELETE" });
        await refreshCloud();
        setToast({ message: "Project deleted." });
      } catch {
        setToast({ message: "Could not delete the project." });
      }
    },
    [refreshCloud],
  );

  return (
    <div className="studio">
      <StudioTopbar
        projectName={state.project.name}
        breakpoint={state.breakpoint}
        canUndo={state.past.length > 0}
        canRedo={state.future.length > 0}
        onBreakpoint={(breakpoint) =>
          dispatch({ type: "breakpoint", breakpoint })
        }
        onUndo={() => dispatch({ type: "undo" })}
        onRedo={() => dispatch({ type: "redo" })}
        onExport={handleExport}
        canExport={canExport}
        preview={preview}
        onPreview={() => setPreview((value) => !value)}
        onCheck={() => setQualityOpen(true)}
        user={user}
        busy={cloudBusy}
        onSave={handleSaveCloud}
        onPublish={handlePublish}
        dirty={state.dirty}
        onToggleLeft={() =>
          setMobilePanel((value) => (value === "left" ? null : "left"))
        }
        onToggleRight={() =>
          setMobilePanel((value) => (value === "right" ? null : "right"))
        }
      />
      {!user && (
        <div className="studio-guest-banner">
          Guest mode - your work is saved in this browser only.{" "}
          <a href="/signin">Sign in</a> to save it to the cloud and export the
          code.
        </div>
      )}
      <div className="studio-body">
        <StudioLeftPanel
          root={page.root}
          selectedId={state.selectedId}
          breakpoint={state.breakpoint}
          onRename={(id, name) => dispatch({ type: "rename", id, name })}
          onToggleLock={(id) => dispatch({ type: "toggleLock", id })}
          onToggleHidden={(id, breakpoint) =>
            dispatch({ type: "toggleHidden", id, breakpoint })
          }
          onAdd={(elementType) => {
            const target = findInsertTarget(page.root, state.selectedId);
            dispatch({ type: "add", ...target, elementType });
          }}
          onSelect={(id) => dispatch({ type: "select", id })}
          onAddPreset={(presetId) => {
            const element = createPreset(presetId);
            if (!element) return;
            const target = findInsertTarget(page.root, state.selectedId);
            dispatch({ type: "insertElement", ...target, element });
          }}
          onLoadTemplate={handleLoadTemplate}
          open={mobilePanel === "left"}
          user={user}
          cloudProjects={cloudProjects}
          cloudBusy={cloudBusy}
          onSaveCloud={handleSaveCloud}
          onOpenCloud={handleOpenCloud}
          onDeleteCloud={handleDeleteCloud}
          onReset={handleReset}
        />
        <StudioCanvas
          page={page}
          pages={state.project.pages}
          breakpoint={state.breakpoint}
          selectedId={state.selectedId}
          hoveredId={state.hoveredId}
          dragOverId={dragOverId}
          dropTarget={dropTarget}
          selectedElement={
            state.selectedId
              ? findElement(page.root, state.selectedId)
              : undefined
          }
          preview={preview}
          animationCss={animationCss}
          onSelect={handleSelect}
          onHover={handleHover}
          onDragOver={setDragOverId}
          onDropTarget={setDropTarget}
          onDropComponent={handleDropComponent}
          onMoveElement={handleMoveElement}
          onResize={handleResize}
          onContextMenu={(id, x, y) => setContextMenu({ id, x, y })}
          onMove={(id, direction) => dispatch({ type: "move", id, direction })}
          onDuplicate={(id) => dispatch({ type: "duplicate", id })}
          onDelete={(id) => dispatch({ type: "delete", id })}
          onPageSelect={(id) => dispatch({ type: "pageSelect", id })}
          onPageAdd={() => dispatch({ type: "pageAdd" })}
          onPageDelete={(id) => dispatch({ type: "pageDelete", id })}
          onBreakpoint={(breakpoint) =>
            dispatch({ type: "breakpoint", breakpoint })
          }
        />
        <StudioRightPanel
          project={state.project}
          page={page}
          selectedId={state.selectedId}
          breakpoint={state.breakpoint}
          onProps={(id, patch) => dispatch({ type: "props", id, patch })}
          onStyle={(id, patch) => dispatch({ type: "style", id, patch })}
          onDelete={(id) => dispatch({ type: "delete", id })}
          onDuplicate={(id) => dispatch({ type: "duplicate", id })}
          onMove={(id, direction) => dispatch({ type: "move", id, direction })}
          onPage={(patch) => dispatch({ type: "page", patch })}
          onAsset={(id, asset) =>
            dispatch({ type: "asset", id, ...asset })
          }
          open={mobilePanel === "right"}
          onResetStyles={(id) => dispatch({ type: "resetStyles", id })}
          onWrap={(id) => dispatch({ type: "wrap", id })}
          onSettings={(patch) => dispatch({ type: "settings", patch })}
          onThemeColor={(key, value) =>
            dispatch({ type: "themeColor", key, value })
          }
          onThemeFont={(key, value) => dispatch({ type: "themeFont", key, value })}
          onAssetRename={(assetId, name) =>
            dispatch({ type: "assetRename", assetId, name })
          }
          onAssetDelete={(assetId) =>
            dispatch({ type: "assetDelete", assetId })
          }
          onAnimationAdd={(id, animation) =>
            dispatch({ type: "animationAdd", id, animation })
          }
          onAnimationRemove={(id, animationId) =>
            dispatch({ type: "animationRemove", id, animationId })
          }
          onVisibility={(id, breakpoint, hidden) =>
            dispatch({ type: "visibility", id, breakpoint, hidden })
          }
          backendRoutes={backendRoutes}
          backendTables={backendTables}
          apiBase={projectId ? `/api/app/${projectId}` : undefined}
          onBinding={(id, binding) =>
            dispatch({ type: "binding", id, binding })
          }
          onFormBinding={(id, binding) =>
            dispatch({ type: "formBinding", id, binding })
          }
        />
      </div>
      {qualityOpen && (
        <div
          className="quality-backdrop"
          onClick={() => setQualityOpen(false)}
        >
          <div
            className="quality-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Quality check"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="quality-head">
              <h3>Quality check</h3>
              <button
                type="button"
                className="studio-clear"
                onClick={() => setQualityOpen(false)}
              >
                ×
              </button>
            </div>
            <p className="quality-summary">
              {qualityIssues.length === 0
                ? "No issues found - ready to publish!"
                : `${qualityIssues.filter((issue) => issue.level === "error").length} errors · ${qualityIssues.filter((issue) => issue.level === "warning").length} warnings · ${qualityIssues.filter((issue) => issue.level === "info").length} infos`}
            </p>
            <ul className="quality-list">
              {qualityIssues.map((issue) => {
                const issuePage = state.project.pages.find(
                  (candidate) => candidate.id === issue.pageId,
                );
                return (
                  <li key={issue.id}>
                    <button
                      type="button"
                      className={`quality-item quality-${issue.level}`}
                      onClick={() => {
                        dispatch({
                          type: "reveal",
                          pageId: issue.pageId,
                          elementId: issue.elementId,
                        });
                        setQualityOpen(false);
                      }}
                    >
                      <span className="quality-level">
                        {issue.level === "error"
                          ? "!"
                          : issue.level === "warning"
                            ? "▲"
                            : "ⓘ"}
                      </span>
                      <span className="quality-message">{issue.message}</span>
                      {issuePage && <em>{issuePage.name}</em>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {contextMenu && (
        <>
          <div
            className="context-backdrop"
            onClick={() => setContextMenu(null)}
            onContextMenu={(event) => {
              event.preventDefault();
              setContextMenu(null);
            }}
          />
          <div
            className="context-menu"
            role="menu"
            style={{ top: contextMenu.y, left: contextMenu.x }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                dispatch({ type: "duplicate", id: contextMenu.id });
                setContextMenu(null);
              }}
            >
              Duplicate
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const element = findElement(page.root, contextMenu.id);
                if (element) clipboard.current = element;
                setContextMenu(null);
              }}
            >
              Copy
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!clipboard.current}
              onClick={() => {
                if (!clipboard.current) return;
                const target = findInsertTarget(page.root, contextMenu.id);
                dispatch({
                  type: "insertElement",
                  ...target,
                  element: cloneElementWithNewIds(clipboard.current),
                });
                setContextMenu(null);
              }}
            >
              Paste
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                dispatch({ type: "toggleLock", id: contextMenu.id });
                setContextMenu(null);
              }}
            >
              Lock / Unlock
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                dispatch({
                  type: "toggleHidden",
                  id: contextMenu.id,
                  breakpoint: state.breakpoint,
                });
                setContextMenu(null);
              }}
            >
              Hide / Show on {state.breakpoint}
            </button>
            <button
              type="button"
              role="menuitem"
              className="context-danger"
              onClick={() => {
                dispatch({ type: "delete", id: contextMenu.id });
                setContextMenu(null);
              }}
            >
              Delete
            </button>
          </div>
        </>
      )}

      {toast && (
        <div className="studio-toast" role="status">
          <span>{toast.message}</span>
          {toast.url && (
            <a href={toast.url} target="_blank" rel="noopener">
              {toast.url}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
