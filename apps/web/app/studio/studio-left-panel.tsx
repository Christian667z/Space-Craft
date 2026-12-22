"use client";

import { useEffect, useMemo, useState } from "react";
import {
  componentList,
  DND_MIME,
  registry,
  sectionPresets,
  studioTemplates,
} from "@spacecraft/components";
import type { Breakpoint, Element, ElementType } from "@spacecraft/studio-core";

export type CloudProject = {
  id: string;
  name: string;
  updatedAt: string;
};

type Props = {
  root: Element;
  selectedId: string | null;
  breakpoint: Breakpoint;
  onRename: (id: string, name: string) => void;
  onToggleLock: (id: string) => void;
  onToggleHidden: (id: string, breakpoint: Breakpoint) => void;
  user: string | null;
  cloudProjects: CloudProject[];
  cloudBusy: boolean;
  onAdd: (type: ElementType) => void;
  onAddPreset: (presetId: string) => void;
  onSelect: (id: string) => void;
  onLoadTemplate: (templateId: string) => void;
  open?: boolean;
  onSaveCloud: () => void;
  onOpenCloud: (id: string) => void;
  onDeleteCloud: (id: string) => void;
  onReset: () => void;
};

type Tab = "add" | "layers" | "starters" | "cloud";

const CATEGORY_LABELS: Record<string, string> = {
  structure: "Structure",
  text: "Text",
  media: "Media",
  component: "Components",
  shape: "Shape",
};

const FAVORITES_KEY = "spacecraft:studio:favorites";
const RECENTS_KEY = "spacecraft:studio:recents";

function LayerItem(props: {
  element: Element;
  depth: number;
  selectedId: string | null;
  breakpoint: Breakpoint;
  onSelect: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onToggleLock: (id: string) => void;
  onToggleHidden: (id: string, breakpoint: Breakpoint) => void;
}) {
  const { element, depth, selectedId, breakpoint } = props;
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(element.name ?? "");
  const definition = registry[element.type];
  const label =
    element.name ||
    definition?.name ||
    (element.type === "page" ? "Page" : element.type);
  const hidden = Boolean(element.hidden?.[breakpoint]);

  const commitRename = () => {
    props.onRename(element.id, draft.trim());
    setRenaming(false);
  };

  return (
    <>
      <div
        className={`layer-row${selectedId === element.id ? " layer-row-active" : ""}`}
        style={{ paddingLeft: depth * 14 }}
      >
        {renaming ? (
          <input
            className="layer-rename"
            value={draft}
            autoFocus
            maxLength={40}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitRename}
            onKeyDown={(event) => {
              if (event.key === "Enter") commitRename();
              if (event.key === "Escape") setRenaming(false);
            }}
          />
        ) : (
          <button
            type="button"
            className="layer-item"
            onClick={() => props.onSelect(element.id)}
            onDoubleClick={() => {
              setDraft(element.name ?? "");
              setRenaming(true);
            }}
            title="Double-click to rename"
          >
            <span className="layer-glyph">{definition?.glyph ?? "▤"}</span>
            <span className={`layer-label${hidden ? " layer-label-hidden" : ""}`}>
              {label}
            </span>
          </button>
        )}
        {!renaming && (
          <span className="layer-controls">
            <button
              type="button"
              className={`layer-ctrl${hidden ? " layer-ctrl-active" : ""}`}
              title={
                hidden ? "Show on this breakpoint" : "Hide on this breakpoint"
              }
              onClick={() => props.onToggleHidden(element.id, breakpoint)}
            >
              {hidden ? "◌" : "◉"}
            </button>
            <button
              type="button"
              className={`layer-ctrl${element.locked ? " layer-ctrl-active" : ""}`}
              title={element.locked ? "Unlock" : "Lock"}
              onClick={() => props.onToggleLock(element.id)}
            >
              {element.locked ? "▣" : "▢"}
            </button>
            <button
              type="button"
              className="layer-ctrl"
              title="Rename"
              onClick={() => {
                setDraft(element.name ?? "");
                setRenaming(true);
              }}
            >
              ✎
            </button>
          </span>
        )}
      </div>
      {element.children?.map((child) => (
        <LayerItem
          key={child.id}
          element={child}
          depth={depth + 1}
          selectedId={selectedId}
          breakpoint={breakpoint}
          onSelect={props.onSelect}
          onRename={props.onRename}
          onToggleLock={props.onToggleLock}
          onToggleHidden={props.onToggleHidden}
        />
      ))}
    </>
  );
}

function PaletteEntry(props: {
  glyph: string;
  label: string;
  favorite: boolean;
  onAdd: () => void;
  onToggleFavorite: () => void;
  draggableType?: ElementType;
}) {
  return (
    <div className="palette-item-wrap">
      <button
        type="button"
        className="palette-item"
        draggable={Boolean(props.draggableType)}
        onDragStart={(event) => {
          if (!props.draggableType) return;
          event.dataTransfer.setData(DND_MIME, props.draggableType);
          event.dataTransfer.effectAllowed = "copy";
        }}
        onClick={props.onAdd}
        title={`Add ${props.label}`}
      >
        <span className="palette-glyph">{props.glyph}</span>
        <span className="palette-label">{props.label}</span>
      </button>
      <button
        type="button"
        className={`palette-fav${props.favorite ? " palette-fav-active" : ""}`}
        title={props.favorite ? "Remove from favorites" : "Add to favorites"}
        onClick={(event) => {
          event.stopPropagation();
          props.onToggleFavorite();
        }}
      >
        {props.favorite ? "★" : "☆"}
      </button>
    </div>
  );
}

export function StudioLeftPanel(props: Props) {
  const [tab, setTab] = useState<Tab>("add");
  const [search, setSearch] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recents, setRecents] = useState<string[]>([]);

  useEffect(() => {
    try {
      setFavorites(JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? "[]") as string[]);
      setRecents(JSON.parse(localStorage.getItem(RECENTS_KEY) ?? "[]") as string[]);
    } catch {
      // stockage invalide : on ignore
    }
  }, []);

  const persist = (key: string, value: string[]) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // stockage indisponible
    }
  };

  const toggleFavorite = (entryKey: string) => {
    setFavorites((current) => {
      const next = current.includes(entryKey)
        ? current.filter((item) => item !== entryKey)
        : [...current, entryKey];
      persist(FAVORITES_KEY, next);
      return next;
    });
  };

  const recordRecent = (entryKey: string) => {
    setRecents((current) => {
      const next = [entryKey, ...current.filter((item) => item !== entryKey)].slice(0, 5);
      persist(RECENTS_KEY, next);
      return next;
    });
  };

  const components = componentList();
  const categories = ["structure", "text", "media", "component", "shape"] as const;

  const entryLabel = useMemo(() => {
    const labels = new Map<string, string>();
    for (const component of components) labels.set(component.type, component.name);
    for (const preset of sectionPresets) labels.set(`preset:${preset.id}`, preset.name);
    return labels;
  }, [components]);

  const renderEntry = (entryKey: string) => {
    if (entryKey.startsWith("preset:")) {
      const preset = sectionPresets.find((item) => `preset:${item.id}` === entryKey);
      if (!preset) return null;
      return (
        <PaletteEntry
          key={entryKey}
          glyph={preset.glyph}
          label={preset.name}
          favorite={favorites.includes(entryKey)}
          onToggleFavorite={() => void toggleFavorite(entryKey)}
          onAdd={() => {
            props.onAddPreset(preset.id);
            recordRecent(entryKey);
          }}
        />
      );
    }
    const definition = registry[entryKey as ElementType];
    if (!definition) return null;
    return (
      <PaletteEntry
        key={entryKey}
        glyph={definition.glyph}
        label={definition.name}
        draggableType={definition.type}
        favorite={favorites.includes(entryKey)}
        onToggleFavorite={() => void toggleFavorite(entryKey)}
        onAdd={() => {
          props.onAdd(definition.type);
          recordRecent(entryKey);
        }}
      />
    );
  };

  const query = search.trim().toLowerCase();
  const allKeys = [
    ...components.map((component) => component.type),
    ...sectionPresets.map((preset) => `preset:${preset.id}`),
  ];
  const searchResults = query
    ? allKeys.filter((entryKey) =>
        (entryLabel.get(entryKey) ?? "").toLowerCase().includes(query),
      )
    : [];

  const tabs: { value: Tab; label: string }[] = [
    { value: "add", label: "Add" },
    { value: "layers", label: "Layers" },
    { value: "starters", label: "Starters" },
    { value: "cloud", label: "Cloud" },
  ];

  return (
    <aside
      className={`studio-panel studio-panel-left${props.open ? " studio-panel-open" : ""}`}
    >
      <div className="panel-tabs">
        {tabs.map((item) => (
          <button
            key={item.value}
            type="button"
            className={`panel-tab${tab === item.value ? " panel-tab-active" : ""}`}
            onClick={() => setTab(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "add" && (
        <div className="palette">
          <input
            className="studio-input"
            type="search"
            placeholder="Search: image, gallery, hero…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          {query ? (
            <div className="palette-group">
              <p className="palette-title">Results ({searchResults.length})</p>
              <div className="palette-grid">
                {searchResults.map((entryKey) => renderEntry(entryKey))}
              </div>
            </div>
          ) : (
            <>
              {recents.length > 0 && (
                <div className="palette-group">
                  <p className="palette-title">Recently used</p>
                  <div className="palette-grid">
                    {recents.map((entryKey) => renderEntry(entryKey))}
                  </div>
                </div>
              )}

              {favorites.length > 0 && (
                <div className="palette-group">
                  <p className="palette-title">Favorites</p>
                  <div className="palette-grid">
                    {favorites.map((entryKey) => renderEntry(entryKey))}
                  </div>
                </div>
              )}

              <div className="palette-group">
                <p className="palette-title">Sections</p>
                <div className="palette-grid">
                  {sectionPresets.map((preset) => renderEntry(`preset:${preset.id}`))}
                </div>
              </div>

              {categories.map((category) => {
                const items = components.filter((c) => c.category === category);
                if (!items.length) return null;
                return (
                  <div className="palette-group" key={category}>
                    <p className="palette-title">{CATEGORY_LABELS[category]}</p>
                    <div className="palette-grid">
                      {items.map((item) => renderEntry(item.type))}
                    </div>
                  </div>
                );
              })}
            </>
          )}

          <p className="panel-hint">
            Click to add, or drag an item into the canvas.
          </p>
          <p className="panel-hint">
            Shortcuts: Ctrl+Z undo · Ctrl+D duplicate · Ctrl+C/V copy · Del
            delete
          </p>
        </div>
      )}

      {tab === "layers" && (
        <div className="layers">
          {props.root.children?.map((child) => (
            <LayerItem
              key={child.id}
              element={child}
              depth={0}
              selectedId={props.selectedId}
              breakpoint={props.breakpoint}
              onSelect={props.onSelect}
              onRename={props.onRename}
              onToggleLock={props.onToggleLock}
              onToggleHidden={props.onToggleHidden}
            />
          ))}
          {!props.root.children?.length && (
            <p className="panel-hint">No elements yet.</p>
          )}
        </div>
      )}

      {tab === "starters" && (
        <div className="starters">
          {studioTemplates.map((template) => (
            <div className="starter" key={template.id}>
              <p className="starter-name">{template.name}</p>
              <p className="starter-desc">{template.description}</p>
              <button
                type="button"
                className="studio-btn studio-btn-ghost"
                onClick={() => props.onLoadTemplate(template.id)}
              >
                Load template
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "cloud" && (
        <div className="cloud">
          {!props.user ? (
            <div className="cloud-guest">
              <p className="panel-hint">
                Sign in to save your projects to the cloud and publish your
                site.
              </p>
              <a className="studio-btn studio-btn-ghost" href="/signin">
                Sign in
              </a>
            </div>
          ) : (
            <>
              <div className="cloud-actions">
                <button
                  type="button"
                  className="studio-btn studio-btn-primary"
                  disabled={props.cloudBusy}
                  onClick={props.onSaveCloud}
                >
                  Save current project
                </button>
                <button
                  type="button"
                  className="studio-btn studio-btn-danger"
                  onClick={props.onReset}
                >
                  Reset project
                </button>
              </div>
              <div className="cloud-list">
                {props.cloudProjects.map((project) => (
                  <div className="cloud-item" key={project.id}>
                    <p className="cloud-item-name">{project.name}</p>
                    <p className="cloud-item-date">
                      {new Date(project.updatedAt).toLocaleString()}
                    </p>
                    <div className="cloud-item-actions">
                      <button
                        type="button"
                        className="studio-btn studio-btn-ghost"
                        onClick={() => props.onOpenCloud(project.id)}
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        className="studio-btn studio-btn-danger"
                        onClick={() => props.onDeleteCloud(project.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
                {!props.cloudProjects.length && (
                  <p className="panel-hint">No saved projects yet.</p>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
