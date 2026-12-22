"use client";

import { useState } from "react";
import { ElementView } from "@spacecraft/components";
import type { Project } from "@spacecraft/studio-core";
import "./tpl-preview.css";

/** Aperçu live multi-pages et multi-écrans d'un template. */
export default function TemplatePreview({ project }: { project: Project }) {
  const [activeId, setActiveId] = useState(project.pages[0].id);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [full, setFull] = useState(false);
  const page =
    project.pages.find((candidate) => candidate.id === activeId) ??
    project.pages[0];

  return (
    <div className={`tpl-preview${full ? " tpl-preview-full" : ""}`}>
      <div className="tpl-preview-bar">
        <i />
        <i />
        <i />
        <span className="tpl-preview-name">{project.name}</span>
        <button
          type="button"
          className="tpl-preview-expand"
          onClick={() => setFull((value) => !value)}
        >
          {full ? "Close ✕" : "Full screen ⤢"}
        </button>
        <div className="tpl-preview-pages" role="tablist" aria-label="Pages">
          {project.pages.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              role="tab"
              aria-selected={candidate.id === activeId}
              className={`tpl-page-tab${candidate.id === activeId ? " tpl-page-tab-active" : ""}`}
              onClick={() => setActiveId(candidate.id)}
            >
              {candidate.name}
            </button>
          ))}
        </div>
        <div className="tpl-preview-devices" role="group" aria-label="Device">
          <button
            type="button"
            className={`tpl-page-tab${device === "desktop" ? " tpl-page-tab-active" : ""}`}
            onClick={() => setDevice("desktop")}
          >
            Desktop
          </button>
          <button
            type="button"
            className={`tpl-page-tab${device === "mobile" ? " tpl-page-tab-active" : ""}`}
            onClick={() => setDevice("mobile")}
          >
            Mobile
          </button>
        </div>
      </div>
      <div
        className={`tpl-preview-inner${device === "mobile" ? " tpl-preview-inner-mobile" : ""}`}
        key={`${page.id}-${device}`}
      >
        {page.root.children?.map((child) => (
          <ElementView
            key={child.id}
            element={child}
            breakpoint={device === "mobile" ? "mobile" : "desktop"}
            selectedId={null}
            hoveredId={null}
            preview
            onSelect={() => {}}
            onHover={() => {}}
          />
        ))}
      </div>
    </div>
  );
}
