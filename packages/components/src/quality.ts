import type { Element, Project } from "@spacecraft/studio-core";

export type QualityLevel = "error" | "warning" | "info";

export type QualityIssue = {
  id: string;
  level: QualityLevel;
  message: string;
  pageId: string;
  elementId?: string;
};

const MAX_TITLE = 60;
const MAX_DESCRIPTION = 160;

/**
 * Vérification qualité avant publication : SEO, images, liens, titres,
 * structure et formulaires. Retourne une liste d'issues triées par gravité.
 */
export function checkProjectQuality(project: Project): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const push = (
    level: QualityLevel,
    message: string,
    pageId: string,
    elementId?: string,
  ) => {
    issues.push({
      id: `q_${issues.length}_${Math.random().toString(36).slice(2, 7)}`,
      level,
      message,
      pageId,
      elementId,
    });
  };

  for (const page of project.pages) {
    const pageLabel = page.name || page.path;

    if (!page.title.trim()) {
      push("warning", `"${pageLabel}": missing SEO title`, page.id);
    } else if (page.title.length > MAX_TITLE) {
      push(
        "info",
        `"${pageLabel}": SEO title is ${page.title.length} chars (max ${MAX_TITLE})`,
        page.id,
      );
    }
    if (!page.description.trim()) {
      push("warning", `"${pageLabel}": missing SEO description`, page.id);
    } else if (page.description.length > MAX_DESCRIPTION) {
      push(
        "info",
        `"${pageLabel}": SEO description is ${page.description.length} chars (max ${MAX_DESCRIPTION})`,
        page.id,
      );
    }

    let h1Count = 0;
    let headingCount = 0;

    const walk = (element: Element): void => {
      switch (element.type) {
        case "heading": {
          headingCount++;
          const level = Math.min(3, Math.max(1, Number(element.props.level) || 2));
          const text = String(element.props.text ?? "").trim();
          if (!text) {
            push("error", "Empty heading", page.id, element.id);
          }
          if (level === 1) h1Count++;
          break;
        }
        case "image": {
          const src = String(element.props.src ?? "").trim();
          const alt = String(element.props.alt ?? "").trim();
          if (!src) push("warning", "Image without a source", page.id, element.id);
          else if (!alt)
            push(
              "warning",
              "Image without alt text (accessibility & SEO)",
              page.id,
              element.id,
            );
          break;
        }
        case "button": {
          if (!String(element.props.label ?? "").trim()) {
            push("error", "Button without a label", page.id, element.id);
          }
          const href = String(element.props.href ?? "").trim();
          if (!href || href === "#") {
            push("warning", "Button with an empty link", page.id, element.id);
          }
          break;
        }
        case "nav": {
          const links = Array.isArray(element.props.links)
            ? (element.props.links as Record<string, unknown>[])
            : [];
          if (!links.length && !element.props.link1Label) {
            push("warning", "Navigation without links", page.id, element.id);
          }
          for (const link of links) {
            if (!String(link.label ?? "").trim()) {
              push("warning", "Navigation link without a label", page.id, element.id);
            }
          }
          break;
        }
        case "form":
          if (!String(element.props.actionUrl ?? "").trim()) {
            push(
              "warning",
              "Form without an action URL - submissions have nowhere to go",
              page.id,
              element.id,
            );
          }
          break;
        case "section":
        case "container":
        case "card":
          if (!element.children?.length) {
            push("info", `Empty ${element.type}`, page.id, element.id);
          }
          break;
        default:
          break;
      }
      for (const child of element.children ?? []) walk(child);
    };

    walk(page.root);

    if (headingCount > 0 && h1Count === 0) {
      push("info", `"${pageLabel}": no H1 heading on this page`, page.id);
    } else if (h1Count > 1) {
      push("warning", `"${pageLabel}": ${h1Count} H1 headings (use one)`, page.id);
    }
  }

  const order: Record<QualityLevel, number> = { error: 0, warning: 1, info: 2 };
  return issues.sort((a, b) => order[a.level] - order[b.level]);
}
