"use client";

import { useState } from "react";
import {
  componentList,
  DND_MIME,
  registry,
  studioTemplates,
} from "@spacecraft/components";
import type { Element, ElementType } from "@spacecraft/studio-core";

export type CloudProject = {
  id: string;
  name: string;
  updatedAt: string;
};

type Props = {
  root: Element;
  selectedId: string | null;
  user: string | null;
  cloudProjects: CloudProject[];
  cloudBusy: boolean;
  onAdd: (type: ElementType) => void;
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

function LayerItem(props: {
  element: Element;
  depth: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { element, depth, selectedId } = props;
  const definition = registry[element.type];
  const label =
    definition?.name ?? (element.type === "page" ? "Page" : element.type);
  return (
    <>
      <button
        type="button"
        className={`layer-item${selectedId === element.id ? " layer-item-active" : ""}`}
        style={{ paddingLeft: 12 + depth * 14 }}
        onClick={() => props.onSelect(element.id)}
      >
        <span className="layer-glyph">{definition?.glyph ?? "▤"}</span>
        {label}
      </button>
      {element.children?.map((child) => (
        <LayerItem
          key={child.id}
          element={child}
          depth={depth + 1}
          selectedId={selectedId}
          onSelect={props.onSelect}
        />
      ))}
    </>
  );
}

export function StudioLeftPanel(props: Props) {
  const [tab, setTab] = useState<Tab>("add");
  const components = componentList();
  const categories = ["structure", "text", "media", "component", "shape"] as const;

  const tabs: { value: Tab; label: string }[] = [
    { value: "add", label: "Add" },
    { value: "layers", label: "Layers" },
    { value: "starters", label: "Starters" },
    { value: "cloud", label: "Cloud" },
  ];

  return (
    <aside className={`studio-panel studio-panel-left${props.open ? " studio-panel-open" : ""}`}>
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
          {categories.map((category) => {
            const items = components.filter((c) => c.category === category);
            if (!items.length) return null;
            return (
              <div className="palette-group" key={category}>
                <p className="palette-title">{CATEGORY_LABELS[category]}</p>
                <div className="palette-grid">
                  {items.map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      className="palette-item"
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData(DND_MIME, item.type);
                        event.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => props.onAdd(item.type)}
                      title={`Add ${item.name} (drag it to the canvas)`}
                    >
                      <span className="palette-glyph">{item.glyph}</span>
                      <span className="palette-label">{item.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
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
              onSelect={props.onSelect}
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
