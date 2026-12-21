import type { Element, ResponsiveStyles, StyleProps } from "./types.js";

/** Clone JSON profond. */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function newId(prefix = "el"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function walk(
  element: Element,
  visit: (el: Element, parent: Element | undefined) => void,
  parent?: Element,
): void {
  visit(element, parent);
  for (const child of element.children ?? []) walk(child, visit, element);
}

export function findElement(root: Element, id: string): Element | undefined {
  let found: Element | undefined;
  walk(root, (el) => {
    if (el.id === id) found = el;
  });
  return found;
}

export function findParent(root: Element, id: string): Element | undefined {
  let parent: Element | undefined;
  walk(root, (el, p) => {
    if (el.id === id) parent = p;
  });
  return parent;
}

export function collectElements(root: Element): Element[] {
  const list: Element[] = [];
  walk(root, (el) => list.push(el));
  return list;
}

export function mapElement(
  root: Element,
  id: string,
  fn: (element: Element) => Element,
): Element {
  if (root.id === id) return fn(root);
  if (!root.children) return root;
  return { ...root, children: root.children.map((child) => mapElement(child, id, fn)) };
}

export function insertElement(
  root: Element,
  parentId: string,
  index: number,
  element: Element,
): Element {
  const next = clone(root);
  const parent = findElement(next, parentId);
  if (!parent) throw new Error(`Parent not found: ${parentId}`);
  parent.children ??= [];
  const clamped = Math.max(0, Math.min(index, parent.children.length));
  parent.children.splice(clamped, 0, element);
  return next;
}

export function removeElement(root: Element, id: string): Element {
  const next = clone(root);
  const parent = findParent(next, id);
  if (!parent?.children) return next;
  parent.children = parent.children.filter((child) => child.id !== id);
  return next;
}

export function moveElement(
  root: Element,
  id: string,
  targetParentId: string,
  index: number,
): Element {
  const element = findElement(root, id);
  if (!element) throw new Error(`Element not found: ${id}`);
  const without = removeElement(root, id);
  return insertElement(without, targetParentId, index, element);
}

/**
 * Déplace un élément par rapport à un autre :
 * - "before" / "after" : même parent que la cible
 * - "inside" : en dernier enfant de la cible (si conteneur)
 */
export function moveElementRelative(
  root: Element,
  id: string,
  targetId: string,
  position: "before" | "after" | "inside",
): Element {
  if (id === targetId) return root;
  const source = findElement(root, id);
  if (!source) return root;

  let targetInSource = targetId === id;
  walk(source, (el) => {
    if (el.id === targetId) targetInSource = true;
  });
  if (targetInSource) return root;

  const without = removeElement(root, id);
  if (position === "inside") {
    const target = findElement(without, targetId);
    const index = target?.children?.length ?? 0;
    return insertElement(without, targetId, index, source);
  }
  const parent = findParent(without, targetId);
  if (!parent?.children) return root;
  const index = parent.children.findIndex((child) => child.id === targetId);
  return insertElement(
    without,
    parent.id,
    position === "before" ? index : index + 1,
    source,
  );
}

/** Clone un élément avec de nouveaux identifiants pour tous ses descendants. */
export function cloneElementWithNewIds(element: Element): Element {
  const copy = clone(element);
  const reassign = (el: Element): void => {
    el.id = newId(el.type === "page" ? "pg" : "el");
    for (const child of el.children ?? []) reassign(child);
  };
  reassign(copy);
  return copy;
}

export function moveSibling(
  root: Element,
  id: string,
  direction: "up" | "down",
): Element {
  const parent = findParent(root, id);
  if (!parent?.children) return root;
  const index = parent.children.findIndex((child) => child.id === id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= parent.children.length) return root;
  const next = clone(root);
  const nextParent = findParent(next, id);
  if (!nextParent?.children) return root;
  const [item] = nextParent.children.splice(index, 1);
  nextParent.children.splice(target, 0, item);
  return next;
}

function reassignIds(element: Element): void {
  element.id = newId(element.type === "page" ? "pg" : "el");
  for (const child of element.children ?? []) reassignIds(child);
}

export function duplicateElement(
  root: Element,
  id: string,
): { root: Element; newElementId: string } {
  const element = findElement(root, id);
  if (!element) throw new Error(`Element not found: ${id}`);
  const parent = findParent(root, id);
  const copy = clone(element);
  reassignIds(copy);
  const index = parent?.children
    ? parent.children.findIndex((child) => child.id === id) + 1
    : 0;
  return {
    root: insertElement(root, parent?.id ?? root.id, index, copy),
    newElementId: copy.id,
  };
}

function replaceInStyles(
  styles: StyleProps,
  from: string,
  to: string,
): StyleProps {
  const next: StyleProps = { ...styles };
  for (const [key, value] of Object.entries(next)) {
    if (value === from) {
      (next as Record<string, unknown>)[key] = to;
    }
  }
  return next;
}

/**
 * Remplace une valeur de style exacte dans tout un arbre (et sur les 3 breakpoints).
 * Utilisé par le thème global : changer --primary met à jour tous les éléments liés.
 */
export function replaceStyleValue(
  element: Element,
  from: string,
  to: string,
): Element {
  const styles: ResponsiveStyles = {
    base: replaceInStyles(element.styles.base, from, to),
    tablet: element.styles.tablet
      ? replaceInStyles(element.styles.tablet, from, to)
      : undefined,
    mobile: element.styles.mobile
      ? replaceInStyles(element.styles.mobile, from, to)
      : undefined,
  };
  return {
    ...element,
    styles,
    children: element.children?.map((child) =>
      replaceStyleValue(child, from, to),
    ),
  };
}

export function slugify(value: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "site"
  );
}
