"use client";

import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  DND_ELEMENT_MIME,
  DND_MIME,
  ElementView,
  registry,
  type DropPosition,
} from "@spacecraft/components";
import type {
  Breakpoint,
  Element,
  ElementType,
  Page,
} from "@spacecraft/studio-core";

type Props = {
  page: Page;
  pages: Page[];
  breakpoint: Breakpoint;
  selectedId: string | null;
  selectedElement?: Element;
  hoveredId: string | null;
  dragOverId: string | null;
  dropTarget: { id: string; position: DropPosition } | null;
  preview: boolean;
  animationCss: string;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onDragOver: (id: string | null) => void;
  onDropTarget: (target: { id: string; position: DropPosition } | null) => void;
  onDropComponent: (targetId: string, type: ElementType) => void;
  onMoveElement: (
    sourceId: string,
    targetId: string,
    position: DropPosition,
  ) => void;
  onResize: (id: string, patch: { width?: string; height?: string }) => void;
  onContextMenu: (id: string, x: number, y: number) => void;
  onMove: (id: string, direction: "up" | "down") => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onPageSelect: (id: string) => void;
  onPageAdd: () => void;
  onPageDelete: (id: string) => void;
  onBreakpoint: (breakpoint: Breakpoint) => void;
};

type Box = { top: number; left: number; width: number; height: number };

export function StudioCanvas(props: Props) {
  const empty = !props.page.root.children?.length;
  const frameRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);

  // Position de l'overlay de redimensionnement sur l'élément sélectionné.
  // Recalculée au scroll, au resize et à chaque changement du document.
  useEffect(() => {
    if (props.preview || !props.selectedId) {
      setBox(null);
      return;
    }
    const measure = () => {
      const frame = frameRef.current;
      if (!frame) return;
      const target = frame.querySelector<HTMLElement>(
        `[data-el-id="${props.selectedId}"]`,
      );
      if (!target) {
        setBox(null);
        return;
      }
      const frameRect = frame.getBoundingClientRect();
      const rect = target.getBoundingClientRect();
      setBox({
        top: rect.top - frameRect.top,
        left: rect.left - frameRect.left,
        width: rect.width,
        height: rect.height,
      });
    };
    measure();
    const scroller = frameRef.current?.parentElement;
    const target = frameRef.current?.querySelector<HTMLElement>(
      `[data-el-id="${props.selectedId}"]`,
    );
    window.addEventListener("resize", measure);
    scroller?.addEventListener("scroll", measure, { passive: true });
    // Le moindre changement de dimension (image chargée, police, retour à la ligne…)
    // repositionne l'overlay.
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (observer && frameRef.current) {
      observer.observe(frameRef.current);
      // Tout changement de dimension n'importe où dans la page peut décaler
      // l'élément sélectionné : on observe chaque élément.
      frameRef.current
        .querySelectorAll<HTMLElement>("[data-el-id]")
        .forEach((element) => observer?.observe(element));
    }
    if (observer && target) observer.observe(target);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      scroller?.removeEventListener("scroll", measure);
    };
  }, [props.selectedId, props.preview, props.page, props.breakpoint]);

  const startResize = (
    event: ReactPointerEvent<HTMLSpanElement>,
    direction: "width" | "height" | "both",
  ) => {
    if (!props.selectedId || !frameRef.current) return;
    const target = frameRef.current.querySelector<HTMLElement>(
      `[data-el-id="${props.selectedId}"]`,
    );
    const overlay = overlayRef.current;
    if (!target || !overlay) return;
    event.preventDefault();
    event.stopPropagation();

    const rect = target.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const startWidth = rect.width;
    const startHeight = rect.height;
    const changes: { width?: string; height?: string } = {};
    const id = props.selectedId;
    const originalWidth = target.style.width;
    const originalHeight = target.style.height;

    // Contraintes min/max réellement calculées par le navigateur.
    const computed = window.getComputedStyle(target);
    const toPx = (value: string, fallback: number) => {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) && value.endsWith("px") ? parsed : fallback;
    };
    const minWidth = toPx(computed.minWidth, 40);
    const maxWidth = toPx(computed.maxWidth, Number.POSITIVE_INFINITY);
    const minHeight = toPx(computed.minHeight, 20);
    const maxHeight = toPx(computed.maxHeight, Number.POSITIVE_INFINITY);

    const clamp = (value: number, min: number, max: number) =>
      Math.round(Math.min(Math.max(value, min), max));

    const move = (moveEvent: PointerEvent) => {
      if (direction !== "height") {
        const width = clamp(
          startWidth + moveEvent.clientX - startX,
          minWidth,
          maxWidth,
        );
        changes.width = `${width}px`;
        target.style.width = changes.width;
        overlay.style.width = changes.width;
      }
      if (direction !== "width") {
        const height = clamp(
          startHeight + moveEvent.clientY - startY,
          minHeight,
          maxHeight,
        );
        changes.height = `${height}px`;
        target.style.height = changes.height;
        overlay.style.height = changes.height;
      }
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("lostpointercapture", cancel);
    };
    const end = () => {
      cleanup();
      if (changes.width || changes.height) props.onResize(id, changes);
    };
    const cancel = () => {
      cleanup();
      target.style.width = originalWidth;
      target.style.height = originalHeight;
      if (overlay) {
        overlay.style.width = `${rect.width}px`;
        overlay.style.height = `${rect.height}px`;
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("lostpointercapture", cancel);
  };

  // En aperçu : déclenche les animations "on scroll" dans le canvas.
  useEffect(() => {
    if (!props.preview) return;
    const frame = frameRef.current;
    if (!frame) return;
    const elements = frame.querySelectorAll(".in-anim");
    if (!("IntersectionObserver" in window)) {
      elements.forEach((element) => element.classList.add("in-view"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.15 },
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [props.preview, props.page, props.breakpoint, props.animationCss]);

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    const types = event.dataTransfer.types;
    if (!types.includes(DND_MIME) && !types.includes(DND_ELEMENT_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = types.includes(DND_ELEMENT_MIME)
      ? "move"
      : "copy";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    const elementId = event.dataTransfer.getData(DND_ELEMENT_MIME);
    if (elementId) {
      event.preventDefault();
      props.onDropTarget(null);
      props.onMoveElement(elementId, props.page.root.id, "inside");
      return;
    }
    const type = event.dataTransfer.getData(DND_MIME);
    if (!type) return;
    event.preventDefault();
    props.onDropComponent(props.page.root.id, type as ElementType);
  };

  const selected = props.selectedElement;
  const selectedName = selected
    ? (registry[selected.type]?.name ?? selected.type)
    : "";

  return (
    <div className="studio-canvas-column">
      <div className="pages-bar">
        {props.pages.map((page) => (
          <span className="page-chip-wrap" key={page.id}>
            <button
              type="button"
              className={`page-chip${page.id === props.page.id ? " page-chip-active" : ""}`}
              onClick={() => props.onPageSelect(page.id)}
            >
              {page.name}
            </button>
            {props.pages.length > 1 && (
              <button
                type="button"
                className="page-chip-delete"
                title="Delete page"
                onClick={() => props.onPageDelete(page.id)}
              >
                ×
              </button>
            )}
          </span>
        ))}
        <button
          type="button"
          className="page-chip page-chip-add"
          onClick={props.onPageAdd}
        >
          + Page
        </button>
        <span className="pages-breakpoints">
          {(["desktop", "tablet", "mobile"] as const).map((bp) => (
            <button
              key={bp}
              type="button"
              className={`page-chip${props.breakpoint === bp ? " page-chip-active" : ""}`}
              onClick={() => props.onBreakpoint(bp)}
              title={`${bp} view`}
            >
              {bp === "desktop" ? "D" : bp === "tablet" ? "T" : "M"}
            </button>
          ))}
        </span>
      </div>

      {selected && !props.preview && (
        <div className="canvas-toolbar">
          <span className="canvas-toolbar-name">{selectedName}</span>
          <button type="button" className="canvas-tool" title="Move up" onClick={() => props.onMove(selected.id, "up")}>↑</button>
          <button type="button" className="canvas-tool" title="Move down" onClick={() => props.onMove(selected.id, "down")}>↓</button>
          <button type="button" className="canvas-tool" title="Duplicate (Ctrl+D)" onClick={() => props.onDuplicate(selected.id)}>⧉</button>
          <button type="button" className="canvas-tool canvas-tool-danger" title="Delete (Suppr)" onClick={() => props.onDelete(selected.id)}>✕</button>
        </div>
      )}

      <div
        className="studio-canvas-wrap"
        onClick={() => {
          if (!props.preview) props.onSelect(null);
        }}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {props.preview && props.animationCss && (
          <style dangerouslySetInnerHTML={{ __html: props.animationCss }} />
        )}
        <div
          ref={frameRef}
          className={`page-frame page-frame-${props.breakpoint}`}
        >
          {box && !props.preview && (
            <div
              ref={overlayRef}
              className="resize-overlay"
              style={{
                top: box.top,
                left: box.left,
                width: box.width,
                height: box.height,
              }}
            >
              <span
                className="resize-handle resize-handle-right"
                onPointerDown={(event) => startResize(event, "width")}
              />
              <span
                className="resize-handle resize-handle-bottom"
                onPointerDown={(event) => startResize(event, "height")}
              />
              <span
                className="resize-handle resize-handle-corner"
                onPointerDown={(event) => startResize(event, "both")}
              />
            </div>
          )}
          {empty ? (
            <div className="canvas-blank">
              <p className="canvas-blank-title">This page is empty</p>
              <p className="canvas-blank-sub">
                Drag a component here or click one in the left panel.
              </p>
            </div>
          ) : (
            props.page.root.children?.map((child) => (
              <ElementView
                key={child.id}
                element={child}
                breakpoint={props.breakpoint}
                selectedId={props.selectedId}
                hoveredId={props.hoveredId}
                dragOverId={props.dragOverId}
                dropTarget={props.dropTarget}
                preview={props.preview}
                onSelect={props.onSelect}
                onHover={props.onHover}
                onDragOver={props.onDragOver}
                onDropTarget={props.onDropTarget}
                onDropComponent={props.onDropComponent}
                onMoveElement={props.onMoveElement}
                onContextMenu={props.onContextMenu}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
