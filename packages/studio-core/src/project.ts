import { clone, newId } from "./document.js";
import type {
  Element,
  ElementType,
  Page,
  Project,
  ResponsiveStyles,
} from "./types.js";

function reassignElementIds(element: Element): void {
  element.id = newId(element.type === "page" ? "pg" : "el");
  for (const child of element.children ?? []) reassignElementIds(child);
}

const CONTAINER_TYPES: ElementType[] = ["page", "section", "container", "card"];

export function isContainer(type: ElementType): boolean {
  return CONTAINER_TYPES.includes(type);
}

export function createElement(
  type: ElementType,
  options: {
    props?: Record<string, unknown>;
    styles?: ResponsiveStyles;
    children?: Element[];
  } = {},
): Element {
  const element: Element = {
    id: newId(type === "page" ? "pg" : "el"),
    type,
    props: options.props ?? {},
    styles: options.styles ?? { base: {} },
  };
  if (isContainer(type) || options.children) {
    element.children = options.children ?? [];
  }
  return element;
}

export function createPage(name: string, path = "/"): Page {
  return {
    id: newId("pg"),
    name,
    path,
    title: name,
    description: "",
    root: createElement("page"),
  };
}

/** Copie un projet avec de nouveaux identifiants (import d'un template). */
export function cloneProjectWithNewIds(project: Project): Project {
  const copy = clone(project);
  copy.id = newId("prj");
  copy.name = `${project.name} (copy)`;
  const now = new Date().toISOString();
  copy.createdAt = now;
  copy.updatedAt = now;
  for (const page of copy.pages) {
    page.id = newId("pg");
    reassignElementIds(page.root);
  }
  return copy;
}

export function createProject(name = "My first site"): Project {
  const now = new Date().toISOString();
  return {
    version: 1,
    id: newId("prj"),
    name,
    createdAt: now,
    updatedAt: now,
    pages: [createPage("Home", "/")],
    theme: {
      colors: {
        primary: "#F42902",
        accent: "#C6FB00",
        ink: "#111114",
        paper: "#FDFDFF",
        muted: "#6B6B76",
      },
      fonts: { display: "Space Grotesk", body: "Inter" },
      spacing: { sm: "8px", md: "16px", lg: "24px", xl: "48px" },
      radius: { sm: "6px", md: "12px", lg: "24px" },
    },
    assets: [],
    settings: { language: "en" },
  };
}
