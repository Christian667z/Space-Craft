"use client";

import Link from "next/link";
import type { Breakpoint } from "@spacecraft/studio-core";

type Props = {
  projectName: string;
  breakpoint: Breakpoint;
  canUndo: boolean;
  canRedo: boolean;
  onBreakpoint: (breakpoint: Breakpoint) => void;
  onUndo: () => void;
  onRedo: () => void;
  onExport: () => void;
  canExport: boolean;
  preview: boolean;
  onPreview: () => void;
  onCheck: () => void;
  user: string | null;
  busy: boolean;
  onSave: () => void;
  onPublish: () => void;
  dirty: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
};

const BREAKPOINTS: { value: Breakpoint; label: string }[] = [
  { value: "desktop", label: "Desktop" },
  { value: "tablet", label: "Tablet" },
  { value: "mobile", label: "Mobile" },
];

export function StudioTopbar(props: Props) {
  return (
    <header className="studio-topbar">
      <div className="studio-topbar-left">
        <Link className="studio-logo" href="/" title="Back to Space Craft">
          <span className="studio-logo-mark">
            <img src="/logo-spacecraft.webp" alt="" />
          </span>
          <span className="studio-logo-name">
            Space Craft <em>Studio</em>
          </span>
        </Link>
        <span className="studio-project-name">{props.projectName}</span>
      </div>

      <div className="studio-topbar-center">
        <div className="segmented" role="group" aria-label="Breakpoint">
          {BREAKPOINTS.map((bp) => (
            <button
              key={bp.value}
              type="button"
              className={`segment${props.breakpoint === bp.value ? " segment-active" : ""}`}
              onClick={() => props.onBreakpoint(bp.value)}
            >
              {bp.label}
            </button>
          ))}
        </div>
      </div>

      <div className="studio-topbar-right">
        <div className="studio-mobile-controls">
          <button type="button" className="icon-btn" onClick={props.onToggleLeft} title="Elements">
            ☰
          </button>
          <button type="button" className="icon-btn" onClick={props.onToggleRight} title="Properties">
            ⚙
          </button>
        </div>
        <span className={`save-state${props.dirty ? " save-state-dirty" : ""}`}>
          {props.dirty ? "● Unsaved" : "Saved"}
        </span>
        <button
          type="button"
          className="icon-btn"
          disabled={!props.canUndo}
          onClick={props.onUndo}
          title="Undo (Ctrl+Z)"
        >
          ↶
        </button>
        <button
          type="button"
          className="icon-btn"
          disabled={!props.canRedo}
          onClick={props.onRedo}
          title="Redo (Ctrl+Y)"
        >
          ↷
        </button>
        <button
          type="button"
          className="studio-btn studio-btn-ghost"
          onClick={props.onCheck}
          title="Check quality before publishing"
        >
          Check
        </button>
        <button
          type="button"
          className={`studio-btn ${props.preview ? "studio-btn-preview-active" : "studio-btn-ghost"}`}
          onClick={props.onPreview}
        >
          {props.preview ? "Exit preview" : "Preview"}
        </button>
        {props.user ? (
          <>
            <button
              type="button"
              className="studio-btn studio-btn-ghost"
              disabled={props.busy}
              onClick={props.onSave}
            >
              Save
            </button>
            <button
              type="button"
              className="studio-btn studio-btn-primary"
              disabled={props.busy}
              onClick={props.onPublish}
            >
              Publish
            </button>
          </>
        ) : (
          <a className="studio-btn studio-btn-ghost" href="/signin">
            Sign in
          </a>
        )}
        {props.canExport ? (
          <button
            type="button"
            className="studio-btn studio-btn-ghost"
            onClick={props.onExport}
          >
            Export HTML
          </button>
        ) : (
          <a
            className="studio-btn studio-btn-ghost"
            href="/pricing"
            title="Upgrade your plan to export the code"
          >
            Upgrade to export
          </a>
        )}
      </div>
    </header>
  );
}
