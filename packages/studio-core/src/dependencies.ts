import type { Element, Project } from "./types.js";

/**
 * Synchronisation des dépendances Design ↔ Backend : une liaison API ou
 * formulaire qui pointe vers une route supprimée, ou un champ/colonne qui
 * n'existe plus, est signalée avant l'export.
 */

export type BackendRouteRef = { path: string; tableId?: string };
export type BackendTableRef = {
  id: string;
  columns: Array<{ key: string }>;
};

export type DependencyIssue = {
  pageId: string;
  elementId: string;
  elementName: string;
  kind: "missing-route" | "missing-field";
  message: string;
};

export function checkBindings(
  project: Project,
  routes: BackendRouteRef[],
  tables: BackendTableRef[],
): DependencyIssue[] {
  const tableById = new Map(tables.map((table) => [table.id, table]));
  const routeByPath = new Map(routes.map((route) => [route.path, route]));
  const issues: DependencyIssue[] = [];

  const checkFields = (
    pageId: string,
    element: Element,
    routePath: string,
    tableId: string | undefined,
    fields: string[],
  ) => {
    const table = tableId ? tableById.get(tableId) : undefined;
    if (!table) return;
    const known = new Set(table.columns.map((column) => column.key));
    for (const field of fields) {
      if (!field || known.has(field)) continue;
      issues.push({
        pageId,
        elementId: element.id,
        elementName: element.name ?? element.type,
        kind: "missing-field",
        message: `"${element.name ?? element.type}" uses field "${field}" from ${routePath}, but this column no longer exists in table "${table.id}".`,
      });
    }
  };

  for (const page of project.pages) {
    const walk = (element: Element) => {
      const api = element.bindings?.api;
      if (api) {
        const route = routeByPath.get(api.routePath);
        if (!route) {
          issues.push({
            pageId: page.id,
            elementId: element.id,
            elementName: element.name ?? element.type,
            kind: "missing-route",
            message: `"${element.name ?? element.type}" is bound to ${api.routePath}, which no longer exists in the Backend Studio.`,
          });
        } else {
          checkFields(
            page.id,
            element,
            api.routePath,
            route.tableId,
            [
              ...Object.values(api.fieldMap),
              ...(api.conditionField ? [api.conditionField] : []),
            ],
          );
        }
      }
      const form = element.bindings?.form;
      if (form) {
        const route = routeByPath.get(form.routePath);
        if (!route) {
          issues.push({
            pageId: page.id,
            elementId: element.id,
            elementName: element.name ?? element.type,
            kind: "missing-route",
            message: `"${element.name ?? element.type}" form submits to ${form.routePath}, which no longer exists in the Backend Studio.`,
          });
        } else {
          checkFields(
            page.id,
            element,
            form.routePath,
            route.tableId,
            Object.values(form.fieldMap),
          );
        }
      }
      for (const child of element.children ?? []) walk(child);
    };
    walk(page.root);
  }
  return issues;
}
