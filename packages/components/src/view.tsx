import { memo } from "react";
import type {
  CSSProperties,
  DragEvent,
  KeyboardEvent,
  MouseEvent,
  ReactElement,
} from "react";
import {
  isContainer,
  resolveStyles,
  type Breakpoint,
  type Element,
  type ElementType,
} from "@spacecraft/studio-core";
import { elementAnimationClasses, hasScrollAnimation } from "./animations.js";
import { toEmbedUrl } from "./embeds.js";
import { getIcon } from "./icons.js";

/** MIME utilisé pour le drag & drop depuis la palette. */
export const DND_MIME = "application/x-spacecraft-component";
/** MIME utilisé pour déplacer un élément existant dans le canvas. */
export const DND_ELEMENT_MIME = "application/x-spacecraft-element";

export type DropPosition = "before" | "after" | "inside";

export type CanvasElementProps = {
  element: Element;
  breakpoint: Breakpoint;
  selectedId: string | null;
  hoveredId: string | null;
  dragOverId?: string | null;
  dropTarget?: { id: string; position: DropPosition } | null;
  /** Mode aperçu : animations actives, aucune surcouche d'édition. */
  preview?: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onDragOver?: (id: string | null) => void;
  onDropTarget?: (target: { id: string; position: DropPosition } | null) => void;
  onDropComponent?: (targetId: string, type: ElementType) => void;
  onMoveElement?: (
    sourceId: string,
    targetId: string,
    position: DropPosition,
  ) => void;
  onResize?: (id: string, patch: { width?: string; height?: string }) => void;
  onContextMenu?: (id: string, x: number, y: number) => void;
  /** Hérité : un ancêtre est verrouillé (sous-arbre non interactif). */
  ancestorLocked?: boolean;
};

/**
 * Les polices Google sont chargées par next/font sous des variables CSS
 * (le nom littéral "Space Grotesk" n'existe pas dans le navigateur).
 */
const FONT_VARIABLES: Record<string, string> = {
  "Space Grotesk": "var(--font-space-grotesk)",
  Inter: "var(--font-inter)",
  "JetBrains Mono": "var(--font-jetbrains-mono)",
};

export function mapFontFamily(family: string): string {
  return FONT_VARIABLES[family] ?? family;
}

const inputStyle: CSSProperties = {
  padding: "10px 12px",
  borderRadius: "8px",
  border: "1px solid rgba(17, 17, 20, 0.15)",
  fontFamily: "inherit",
  fontSize: "14px",
  background: "#fff",
};

/** Liens de navigation : nouvelle liste dynamique, avec compatibilité ancien format. */
export function navLinks(element: Element): { label: string; href: string }[] {
  if (Array.isArray(element.props.links)) {
    return (element.props.links as Record<string, unknown>[])
      .map((link) => ({
        label: String(link.label ?? ""),
        href: String(link.href ?? "#"),
      }))
      .filter((link) => link.label);
  }
  return [
    {
      label: String(element.props.link1Label ?? ""),
      href: String(element.props.link1Href ?? "#"),
    },
    {
      label: String(element.props.link2Label ?? ""),
      href: String(element.props.link2Href ?? "#"),
    },
    {
      label: String(element.props.link3Label ?? ""),
      href: String(element.props.link3Href ?? "#"),
    },
  ].filter((link) => link.label);
}

function dropPosition(
  event: DragEvent<HTMLElement>,
  container: boolean,
): DropPosition {
  const rect = event.currentTarget.getBoundingClientRect();
  if (rect.height === 0) return container ? "inside" : "after";
  const ratio = (event.clientY - rect.top) / rect.height;
  if (container && ratio > 0.25 && ratio < 0.75) return "inside";
  return ratio < 0.5 ? "before" : "after";
}

/** Rendu React d'un élément dans le canvas de l'éditeur. */
function ElementViewInner(props: CanvasElementProps): ReactElement | null {
  const { element, breakpoint, selectedId, hoveredId, dragOverId } = props;
  if (element.hidden?.[breakpoint]) return null;

  const preview = props.preview ?? false;
  const locked = Boolean(props.ancestorLocked || element.locked);
  const interactive = !preview && !locked;
  const container = isContainer(element.type);
  const resolved = resolveStyles(element.styles, breakpoint);
  const style: CSSProperties = { ...(resolved as CSSProperties) };
  if (style.fontFamily) {
    style.fontFamily = mapFontFamily(String(style.fontFamily));
  }
  if (!preview && selectedId === element.id) {
    style.outline = "2px solid #F42902";
    style.outlineOffset = "2px";
  } else if (!preview && dragOverId === element.id) {
    style.outline = "2px solid #C6FB00";
    style.outlineOffset = "2px";
  } else if (!preview && hoveredId === element.id) {
    style.outline = "1px dashed rgba(244, 41, 2, 0.55)";
    style.outlineOffset = "2px";
  }
  if (!preview && props.dropTarget?.id === element.id) {
    if (props.dropTarget.position === "inside") {
      style.outline = "2px solid #C6FB00";
      style.outlineOffset = "2px";
    } else if (props.dropTarget.position === "before") {
      style.boxShadow = "inset 0 3px 0 0 #C6FB00";
    } else {
      style.boxShadow = "inset 0 -3px 0 0 #C6FB00";
    }
  }

  const animationClasses = preview ? elementAnimationClasses(element) : [];
  if (preview && hasScrollAnimation(element)) animationClasses.push("in-anim");

  const common = {
    className: animationClasses.length ? animationClasses.join(" ") : undefined,
    "data-el-id": element.id,
    tabIndex: interactive ? 0 : undefined,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (!interactive) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        props.onSelect(element.id);
      }
    },
    draggable: interactive,
    onDragStart: (event: DragEvent<HTMLElement>) => {
      if (!interactive) return;
      event.stopPropagation();
      event.dataTransfer.setData(DND_ELEMENT_MIME, element.id);
      event.dataTransfer.effectAllowed = "move";
    },
    onClick: (event: MouseEvent) => {
      if (!interactive) return;
      event.stopPropagation();
      props.onSelect(element.id);
    },
    onContextMenu: (event: MouseEvent) => {
      if (!interactive) return;
      event.preventDefault();
      event.stopPropagation();
      props.onSelect(element.id);
      props.onContextMenu?.(element.id, event.clientX, event.clientY);
    },
    onMouseEnter: (event: MouseEvent) => {
      if (!interactive) return;
      event.stopPropagation();
      props.onHover(element.id);
    },
    onMouseLeave: () => {
      if (interactive) props.onHover(null);
    },
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (preview) return;
      const types = event.dataTransfer.types;
      const isComponent = types.includes(DND_MIME);
      const isElement = types.includes(DND_ELEMENT_MIME);
      if (!isComponent && !isElement) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = isElement ? "move" : "copy";
      if (isElement) {
        props.onDropTarget?.({
          id: element.id,
          position: dropPosition(event, container),
        });
      } else {
        props.onDragOver?.(element.id);
      }
    },
    onDragLeave: () => {
      if (preview) return;
      props.onDragOver?.(null);
      props.onDropTarget?.(null);
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      if (preview) return;
      const elementId = event.dataTransfer.getData(DND_ELEMENT_MIME);
      if (elementId) {
        event.preventDefault();
        event.stopPropagation();
        const position = dropPosition(event, container);
        props.onDropTarget?.(null);
        props.onMoveElement?.(elementId, element.id, position);
        return;
      }
      const type = event.dataTransfer.getData(DND_MIME);
      if (!type) return;
      event.preventDefault();
      event.stopPropagation();
      props.onDragOver?.(null);
      props.onDropComponent?.(element.id, type as ElementType);
    },
  };

  const children = element.children?.map((child) => (
    <ElementView key={child.id} {...props} ancestorLocked={locked} element={child} />
  ));

  switch (element.type) {
    case "page":
      return <>{children}</>;

    case "section":
      return (
        <section {...common} style={style}>
          {children}
          {!preview && !element.children?.length && (
            <span className="canvas-empty">
              Empty section - add elements from the left panel
            </span>
          )}
        </section>
      );

    case "container":
    case "card":
      return (
        <div {...common} style={style}>
          {children}
          {!preview && !element.children?.length && (
            <span className="canvas-empty">Empty {element.type}</span>
          )}
        </div>
      );

    case "nav": {
      const links = navLinks(element);
      return (
        <header {...common} style={style}>
          <span style={{ fontWeight: 800 }}>
            {String(element.props.brand ?? "Brand")}
          </span>
          <nav style={{ display: "flex", gap: "18px", fontSize: "14px" }}>
            {links.map((link) => (
              <a
                key={link.label}
                style={{ color: "inherit", textDecoration: "none", cursor: "pointer" }}
              >
                {link.label}
              </a>
            ))}
          </nav>
        </header>
      );
    }

    case "footer":
      return (
        <footer {...common} style={style}>
          <p style={{ margin: "0 0 6px" }}>{String(element.props.text ?? "")}</p>
          <small style={{ opacity: 0.6 }}>
            {String(element.props.copyright ?? "")}
          </small>
        </footer>
      );

    case "heading": {
      const level = Math.min(3, Math.max(1, Number(element.props.level) || 2));
      const content = String(element.props.text ?? "");
      if (level === 1)
        return (
          <h1 {...common} style={style}>
            {content}
          </h1>
        );
      if (level === 3)
        return (
          <h3 {...common} style={style}>
            {content}
          </h3>
        );
      return (
        <h2 {...common} style={style}>
          {content}
        </h2>
      );
    }

    case "text":
      return (
        <p {...common} style={style}>
          {String(element.props.text ?? "")}
        </p>
      );

    case "button":
      return (
        <a {...common} style={{ ...style, cursor: "pointer" }} role="button">
          {String(element.props.label ?? "Button")}
        </a>
      );

    case "image": {
      const src = typeof element.props.src === "string" ? element.props.src : "";
      if (!src) {
        // En aperçu (marketplace, démo), un visuel neutre plutôt qu'un texte d'éditeur.
        if (preview) {
          return (
            <div
              {...common}
              aria-hidden="true"
              style={{
                ...style,
                minHeight: "160px",
                background: "linear-gradient(135deg, #F4F4F7 0%, #E3E3E8 100%)",
              }}
            />
          );
        }
        return (
          <div
            {...common}
            style={{
              ...style,
              minHeight: "160px",
              display: "grid",
              placeItems: "center",
              border: "2px dashed rgba(17, 17, 20, 0.2)",
              color: "#6B6B76",
              fontSize: "13px",
            }}
          >
            Image - add a URL or upload a file in the right panel
          </div>
        );
      }
      return (
        <img
          {...common}
          src={src}
          alt={String(element.props.alt ?? "")}
          style={style}
        />
      );
    }

    case "embed": {
      const src = toEmbedUrl(String(element.props.url ?? ""));
      if (!src) {
        return (
          <div
            {...common}
            style={{
              ...style,
              display: "grid",
              placeItems: "center",
              border: "2px dashed rgba(17, 17, 20, 0.2)",
              color: "#6B6B76",
              fontSize: "13px",
            }}
          >
            {preview
              ? ""
              : "Embed - add a YouTube, Vimeo or Maps URL in the right panel"}
          </div>
        );
      }
      return (
        <iframe
          {...common}
          src={src}
          title={String(element.props.title ?? "Embedded content")}
          style={{ ...style, border: 0, pointerEvents: preview ? "auto" : "none" }}
          loading="lazy"
          allowFullScreen
        />
      );
    }

    case "icon": {
      const definition = getIcon(String(element.props.icon ?? "star"));
      return (
        <span {...common} style={style}>
          <svg
            viewBox="0 0 24 24"
            width="100%"
            height="100%"
            fill={definition.fill ? "currentColor" : "none"}
            stroke={definition.fill ? "none" : "currentColor"}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={definition.path} />
          </svg>
        </span>
      );
    }

    case "gallery": {
      const images = String(element.props.images ?? "")
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean);
      return (
        <div {...common} style={style}>
          {images.length ? (
            images.map((src) => (
              <img
                key={src}
                src={src}
                alt=""
                style={{
                  width: "100%",
                  height: "160px",
                  objectFit: "cover",
                  borderRadius: "10px",
                }}
              />
            ))
          ) : (
            <span className="canvas-empty" style={{ gridColumn: "1 / -1" }}>
              Gallery - add one image URL per line in the right panel
            </span>
          )}
        </div>
      );
    }

    case "html":
      return (
        <div
          {...common}
          style={style}
          dangerouslySetInnerHTML={{ __html: String(element.props.code ?? "") }}
        />
      );

    case "form":
      return (
        <form {...common} style={style} onSubmit={(event) => event.preventDefault()}>
          <input
            readOnly
            style={inputStyle}
            placeholder={String(element.props.namePlaceholder ?? "Your name")}
          />
          <input
            readOnly
            style={inputStyle}
            placeholder={String(element.props.emailPlaceholder ?? "you@email.com")}
          />
          <textarea
            readOnly
            style={{ ...inputStyle, minHeight: "80px", resize: "vertical" }}
            placeholder={String(
              element.props.messagePlaceholder ?? "Your message",
            )}
          />
          <button
            type="button"
            style={{
              alignSelf: "flex-start",
              padding: "10px 20px",
              borderRadius: "999px",
              border: "none",
              background: "#F42902",
              color: "#fff",
              fontWeight: 600,
              fontSize: "14px",
              fontFamily: "inherit",
              cursor: "pointer",
            }}
          >
            {String(element.props.buttonLabel ?? "Send")}
          </button>
          <span style={{ fontSize: "12px", color: "#6B6B76" }}>
            {element.bindings?.form
              ? `Bound to POST ${element.bindings.form.routePath} (Backend Studio)`
              : String(element.props.actionUrl ?? "").trim()
                ? `Posts to ${String(element.props.actionUrl)}`
                : "No action URL - submissions have nowhere to go"}
          </span>
        </form>
      );

    case "divider": {
      const borderTop = `${String(resolved.borderWidth ?? "1px")} ${String(
        resolved.borderStyle ?? "solid",
      )} ${String(resolved.borderColor ?? "rgba(17, 17, 20, 0.15)")}`;
      return <hr {...common} style={{ ...style, border: "none", borderTop }} />;
    }

    case "spacer":
      return (
        <div
          {...common}
          style={{ ...style, minHeight: style.height ?? "32px" }}
        />
      );

    default:
      return null;
  }
}

/** Mémoïsé : le canvas ne re-rend que les éléments qui ont changé. */
export const ElementView = memo(ElementViewInner);
