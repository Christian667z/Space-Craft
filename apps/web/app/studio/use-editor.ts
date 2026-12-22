"use client";

import {
  createStarterProject,
  createElementFromType,
} from "@spacecraft/components";
import {
  createElement,
  createPage,
  duplicateElement,
  findElement,
  findParent,
  insertElement,
  mapElement,
  moveElementRelative,
  moveSibling,
  newId,
  redo as redoHistory,
  removeElement,
  replaceStyleValue,
  undo as undoHistory,
  type Animation,
  type ApiBinding,
  type Breakpoint,
  type Element,
  type ElementType,
  type FormBinding,
  type Page,
  type Project,
  type ProjectSettings,
  type StyleProps,
} from "@spacecraft/studio-core";

export type EditorState = {
  project: Project;
  activePageId: string;
  selectedId: string | null;
  hoveredId: string | null;
  breakpoint: Breakpoint;
  past: Project[];
  future: Project[];
  /** Modifications non sauvegardées dans le cloud. */
  dirty: boolean;
};

export type EditorAction =
  | { type: "select"; id: string | null }
  | { type: "hover"; id: string | null }
  | { type: "breakpoint"; breakpoint: Breakpoint }
  | { type: "add"; parentId: string; index: number; elementType: ElementType }
  | {
      type: "insertElement";
      parentId: string;
      index: number;
      element: Element;
    }
  | {
      type: "moveRelative";
      id: string;
      targetId: string;
      position: "before" | "after" | "inside";
    }
  | { type: "props"; id: string; patch: Record<string, unknown> }
  | { type: "style"; id: string; patch: StyleProps }
  | { type: "delete"; id: string }
  | { type: "duplicate"; id: string }
  | { type: "move"; id: string; direction: "up" | "down" }
  | {
      type: "page";
      patch: Partial<Pick<Page, "name" | "path" | "title" | "description">>;
    }
  | { type: "animationAdd"; id: string; animation: Omit<Animation, "id"> }
  | { type: "animationRemove"; id: string; animationId: string }
  | {
      type: "visibility";
      id: string;
      breakpoint: Breakpoint;
      hidden: boolean;
    }
  | { type: "pageSelect"; id: string }
  | { type: "pageAdd" }
  | { type: "pageDelete"; id: string }
  | {
      type: "asset";
      id: string;
      name: string;
      url: string;
      mimeType: string;
    }
  | { type: "resetStyles"; id: string }
  | { type: "settings"; patch: Partial<ProjectSettings> }
  | { type: "themeColor"; key: string; value: string }
  | { type: "themeFont"; key: string; value: string }
  | { type: "assetRename"; assetId: string; name: string }
  | { type: "assetDelete"; assetId: string }
  | { type: "rename"; id: string; name: string }
  | { type: "toggleLock"; id: string }
  | { type: "toggleHidden"; id: string; breakpoint: Breakpoint }
  | { type: "reveal"; pageId: string; elementId?: string }
  | { type: "wrap"; id: string }
  | { type: "binding"; id: string; binding: ApiBinding | undefined }
  | { type: "formBinding"; id: string; binding: FormBinding | undefined }
  | { type: "markSaved" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "load"; project: Project }
  | { type: "reset" };

export function createEditorState(project: Project): EditorState {
  return {
    project,
    activePageId: project.pages[0].id,
    selectedId: null,
    hoveredId: null,
    breakpoint: "desktop",
    past: [],
    future: [],
    dirty: false,
  };
}

export function createInitialState(): EditorState {
  return createEditorState(createStarterProject());
}

function activePage(state: EditorState): Page {
  return (
    state.project.pages.find((page) => page.id === state.activePageId) ??
    state.project.pages[0]
  );
}

function updatePage(
  project: Project,
  pageId: string,
  update: (page: Page) => Page,
): Project {
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    pages: project.pages.map((page) => (page.id === pageId ? update(page) : page)),
  };
}

function commit(
  state: EditorState,
  project: Project,
  selectedId: string | null = state.selectedId,
): EditorState {
  return {
    ...state,
    project,
    selectedId,
    past: [...state.past.slice(-49), state.project],
    future: [],
    dirty: true,
  };
}

function validateSelection(
  project: Project,
  pageId: string,
  selectedId: string | null,
): string | null {
  if (!selectedId) return null;
  const page = project.pages.find((candidate) => candidate.id === pageId);
  if (!page) return null;
  return findElement(page.root, selectedId) ? selectedId : null;
}

/** Où insérer un nouvel élément selon la sélection courante. */
export function findInsertTarget(
  root: Element,
  selectedId: string | null,
): { parentId: string; index: number } {
  if (!selectedId) return { parentId: root.id, index: root.children?.length ?? 0 };
  const selected = findElement(root, selectedId);
  if (!selected) return { parentId: root.id, index: root.children?.length ?? 0 };
  if (
    selected.type === "page" ||
    selected.type === "section" ||
    selected.type === "container"
  ) {
    return { parentId: selected.id, index: selected.children?.length ?? 0 };
  }
  const parent = findParent(root, selectedId);
  if (!parent?.children) return { parentId: root.id, index: root.children?.length ?? 0 };
  return {
    parentId: parent.id,
    index: parent.children.findIndex((child) => child.id === selectedId) + 1,
  };
}

export function editorReducer(
  state: EditorState,
  action: EditorAction,
): EditorState {
  switch (action.type) {
    case "select":
      return { ...state, selectedId: action.id };

    case "hover":
      return state.hoveredId === action.id ? state : { ...state, hoveredId: action.id };

    case "breakpoint":
      return { ...state, breakpoint: action.breakpoint };

    case "undo": {
      const result = undoHistory(
        { past: state.past, future: state.future },
        state.project,
      );
      if (!result) return state;
      return {
        ...state,
        project: result.project,
        past: result.history.past,
        future: result.history.future,
        selectedId: validateSelection(
          result.project,
          state.activePageId,
          state.selectedId,
        ),
      };
    }

    case "redo": {
      const result = redoHistory(
        { past: state.past, future: state.future },
        state.project,
      );
      if (!result) return state;
      return {
        ...state,
        project: result.project,
        past: result.history.past,
        future: result.history.future,
        selectedId: validateSelection(
          result.project,
          state.activePageId,
          state.selectedId,
        ),
      };
    }

    case "add": {
      const page = activePage(state);
      const element = createElementFromType(action.elementType);
      const root = insertElement(page.root, action.parentId, action.index, element);
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
        element.id,
      );
    }

    case "insertElement": {
      const page = activePage(state);
      const root = insertElement(
        page.root,
        action.parentId,
        action.index,
        action.element,
      );
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
        action.element.id,
      );
    }

    case "moveRelative": {
      const page = activePage(state);
      const root = moveElementRelative(
        page.root,
        action.id,
        action.targetId,
        action.position,
      );
      if (root === page.root) return state;
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
        action.id,
      );
    }

    case "props": {
      const page = activePage(state);
      const root = mapElement(page.root, action.id, (element) => ({
        ...element,
        props: { ...element.props, ...action.patch },
      }));
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "style": {
      const page = activePage(state);
      const key = state.breakpoint === "desktop" ? "base" : state.breakpoint;
      const root = mapElement(page.root, action.id, (element) => {
        const current =
          key === "base" ? element.styles.base : (element.styles[key] ?? {});
        const next: Record<string, unknown> = { ...current, ...action.patch };
        for (const [styleKey, value] of Object.entries(next)) {
          if (value === undefined || value === null || value === "") {
            delete next[styleKey];
          }
        }
        return { ...element, styles: { ...element.styles, [key]: next as StyleProps } };
      });
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "delete": {
      const page = activePage(state);
      if (action.id === page.root.id) return state;
      const root = removeElement(page.root, action.id);
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
        null,
      );
    }

    case "duplicate": {
      const page = activePage(state);
      const { root, newElementId } = duplicateElement(page.root, action.id);
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
        newElementId,
      );
    }

    case "move": {
      const page = activePage(state);
      const root = moveSibling(page.root, action.id, action.direction);
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "page":
      return commit(
        state,
        updatePage(state.project, state.activePageId, (page) => ({
          ...page,
          ...action.patch,
        })),
      );

    case "animationAdd": {
      const page = activePage(state);
      const root = mapElement(page.root, action.id, (element) => ({
        ...element,
        animations: [
          ...(element.animations ?? []),
          { ...action.animation, id: newId("an") },
        ],
      }));
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "animationRemove": {
      const page = activePage(state);
      const root = mapElement(page.root, action.id, (element) => ({
        ...element,
        animations: (element.animations ?? []).filter(
          (animation) => animation.id !== action.animationId,
        ),
      }));
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "visibility": {
      const page = activePage(state);
      const root = mapElement(page.root, action.id, (element) => {
        const hidden = { ...(element.hidden ?? {}) };
        if (action.hidden) hidden[action.breakpoint] = true;
        else delete hidden[action.breakpoint];
        return {
          ...element,
          hidden: Object.keys(hidden).length ? hidden : undefined,
        };
      });
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "pageSelect":
      return { ...state, activePageId: action.id, selectedId: null, hoveredId: null };

    case "pageAdd": {
      const number = state.project.pages.length + 1;
      const page = createPage(`Page ${number}`, `/page-${number}`);
      const project = {
        ...state.project,
        updatedAt: new Date().toISOString(),
        pages: [...state.project.pages, page],
      };
      return { ...commit(state, project, null), activePageId: page.id };
    }

    case "pageDelete": {
      if (state.project.pages.length <= 1) return state;
      const pages = state.project.pages.filter((page) => page.id !== action.id);
      const project = {
        ...state.project,
        updatedAt: new Date().toISOString(),
        pages,
      };
      return {
        ...commit(state, project, null),
        activePageId:
          state.activePageId === action.id ? pages[0].id : state.activePageId,
      };
    }

    case "asset": {
      const page = activePage(state);
      const asset = {
        id: newId("as"),
        name: action.name,
        url: action.url,
        mimeType: action.mimeType,
      };
      const root = mapElement(page.root, action.id, (element) => ({
        ...element,
        props: { ...element.props, src: action.url },
      }));
      const project = {
        ...state.project,
        assets: [...state.project.assets, asset],
      };
      return commit(
        state,
        updatePage(project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "resetStyles": {
      const page = activePage(state);
      const root = mapElement(page.root, action.id, (element) => ({
        ...element,
        styles: { base: {} },
      }));
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "settings":
      return commit(state, {
        ...state.project,
        updatedAt: new Date().toISOString(),
        settings: { ...state.project.settings, ...action.patch },
      });

    case "themeColor": {
      const previous = state.project.theme.colors[action.key];
      const project = {
        ...state.project,
        updatedAt: new Date().toISOString(),
        theme: {
          ...state.project.theme,
          colors: {
            ...state.project.theme.colors,
            [action.key]: action.value,
          },
        },
        pages: state.project.pages.map((page) => ({
          ...page,
          root: previous
            ? replaceStyleValue(page.root, previous, action.value)
            : page.root,
        })),
      };
      return commit(state, project);
    }

    case "themeFont": {
      const previous = state.project.theme.fonts[action.key];
      const project = {
        ...state.project,
        updatedAt: new Date().toISOString(),
        theme: {
          ...state.project.theme,
          fonts: { ...state.project.theme.fonts, [action.key]: action.value },
        },
        pages: state.project.pages.map((page) => ({
          ...page,
          root: previous
            ? replaceStyleValue(page.root, previous, action.value)
            : page.root,
        })),
      };
      return commit(state, project);
    }

    case "assetRename":
      return commit(state, {
        ...state.project,
        updatedAt: new Date().toISOString(),
        assets: state.project.assets.map((asset) =>
          asset.id === action.assetId ? { ...asset, name: action.name } : asset,
        ),
      });

    case "assetDelete":
      return commit(state, {
        ...state.project,
        updatedAt: new Date().toISOString(),
        assets: state.project.assets.filter(
          (asset) => asset.id !== action.assetId,
        ),
      });

    case "rename": {
      const page = activePage(state);
      const root = mapElement(page.root, action.id, (element) => ({
        ...element,
        name: action.name || undefined,
      }));
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "toggleLock": {
      const page = activePage(state);
      const root = mapElement(page.root, action.id, (element) => ({
        ...element,
        locked: !element.locked,
      }));
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "toggleHidden": {
      const page = activePage(state);
      const root = mapElement(page.root, action.id, (element) => {
        const hidden = { ...(element.hidden ?? {}) };
        if (hidden[action.breakpoint]) delete hidden[action.breakpoint];
        else hidden[action.breakpoint] = true;
        return {
          ...element,
          hidden: Object.keys(hidden).length ? hidden : undefined,
        };
      });
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "wrap": {
      const page = activePage(state);
      const element = findElement(page.root, action.id);
      const parent = findParent(page.root, action.id);
      if (!element || !parent?.children) return state;
      const index = parent.children.findIndex(
        (child) => child.id === action.id,
      );
      const wrapper = createElement("container", { children: [element] });
      wrapper.styles.base = {
        display: "block",
        padding: "16px",
        borderWidth: "1px",
        borderStyle: "dashed",
        borderColor: "rgba(244, 41, 2, 0.4)",
      };
      const without = removeElement(page.root, action.id);
      const root = insertElement(without, parent.id, index, wrapper);
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
        wrapper.id,
      );
    }

    case "binding": {
      const page = activePage(state);
      const root = mapElement(page.root, action.id, (element) => {
        if (!action.binding) {
          const { bindings: _bindings, ...rest } = element;
          return rest;
        }
        return {
          ...element,
          bindings: { ...(element.bindings ?? {}), api: action.binding },
        };
      });
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "formBinding": {
      const page = activePage(state);
      const root = mapElement(page.root, action.id, (element) => {
        if (!action.binding) {
          const { form: _form, ...restBindings } = element.bindings ?? {};
          if (!restBindings.api) {
            const { bindings: _bindings, ...rest } = element;
            return rest;
          }
          return { ...element, bindings: restBindings };
        }
        return {
          ...element,
          bindings: { ...(element.bindings ?? {}), form: action.binding },
        };
      });
      return commit(
        state,
        updatePage(state.project, page.id, (current) => ({ ...current, root })),
      );
    }

    case "reveal":
      return {
        ...state,
        activePageId: action.pageId,
        selectedId: action.elementId ?? null,
        hoveredId: null,
      };

    case "markSaved":
      return { ...state, dirty: false };

    case "load":
      return createEditorState(action.project);

    case "reset":
      return createInitialState();

    default:
      return state;
  }
}
