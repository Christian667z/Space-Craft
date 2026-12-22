import { listAppRoles } from "./studio-auth";
import { listRoutes, type BackendRoute } from "./studio-backend";
import { listTables, type StudioTable, type TableColumn } from "./studio-database";
import { listFunctions } from "./studio-functions";
import { listMiddleware, type BackendMiddleware } from "./studio-middleware";

/**
 * Documentation vivante des endpoints d'un projet, générée depuis le
 * Backend Studio : routes CRUD, fonctions, auth applicative, rôles et
 * middleware. Sert à l'UI Docs et à l'export OpenAPI 3.1.
 */

export type EndpointDoc = {
  method: string;
  path: string;
  kind: "crud" | "function" | "auth";
  summary: string;
  access: string;
  requiredRole?: string;
  table?: { name: string; columns: TableColumn[] };
  body?: Record<string, string>;
  curl: string;
};

export type ProjectDocs = {
  endpoints: EndpointDoc[];
  roles: string[];
  middleware: BackendMiddleware[];
  tables: Array<{ id: string; name: string; columns: TableColumn[] }>;
};

function columnType(column: TableColumn): string {
  switch (column.type) {
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    case "json":
      return "object";
    case "reference":
      return "string (record id)";
    default:
      return "string";
  }
}

function bodyFromColumns(table: StudioTable): Record<string, string> {
  const body: Record<string, string> = {};
  for (const column of table.columns) {
    body[column.key] = `${columnType(column)}${column.required ? " (required)" : ""}`;
  }
  return body;
}

function curlFor(
  projectId: string,
  method: string,
  path: string,
  access: string,
): string {
  const concrete = path.replace(/:\w+/g, "rec_123");
  const parts = [`curl -X ${method}`, `"http://localhost:3000/api/app/${projectId}${concrete}"`];
  if (access !== "public") parts.push('-H "Authorization: Bearer <token>"');
  if (method === "POST" || method === "PATCH") {
    parts.push('-H "content-type: application/json"');
    parts.push(`-d '{ "data": { } }'`);
  }
  return parts.join(" \\\n  ");
}

function routeDoc(projectId: string, route: BackendRoute, table?: StudioTable): EndpointDoc {
  const access =
    route.access === "public"
      ? "public"
      : route.access === "admin"
        ? "admin (project owner)"
        : "authenticated";
  const summaries: Record<string, string> = {
    list: `List ${table?.name ?? "records"} (pagination, search)`,
    get: `Get one ${table?.name ?? "record"} by id`,
    create: `Create a ${table?.name ?? "record"}`,
    update: `Update a ${table?.name ?? "record"}`,
    delete: `Delete a ${table?.name ?? "record"}`,
  };
  return {
    method: route.method,
    path: route.path,
    kind: "crud",
    summary: summaries[route.operation] ?? route.operation,
    access,
    requiredRole: route.requiredRole,
    table: table ? { name: table.name, columns: table.columns } : undefined,
    body:
      table && (route.operation === "create" || route.operation === "update")
        ? bodyFromColumns(table)
        : undefined,
    curl: curlFor(projectId, route.method, route.path, route.access),
  };
}

const AUTH_ENDPOINTS: Array<{
  method: string;
  path: string;
  summary: string;
  body?: Record<string, string>;
}> = [
  {
    method: "POST",
    path: "/auth/signup",
    summary: "Create an app user and return a session token (email unverified)",
    body: {
      email: "string (required)",
      password: "string, min 8 (required)",
      name: "string",
      website: "honeypot - must stay empty",
    },
  },
  {
    method: "POST",
    path: "/auth/login",
    summary: "Sign in an app user",
    body: { email: "string (required)", password: "string (required)" },
  },
  { method: "POST", path: "/auth/logout", summary: "Revoke the current session" },
  {
    method: "POST",
    path: "/auth/logout-all",
    summary: "Revoke every session of the current app user",
  },
  { method: "GET", path: "/auth/me", summary: "Current app user from the bearer token" },
  {
    method: "POST",
    path: "/auth/verify-email",
    summary: "Confirm an app user email with a single-use token",
    body: { token: "string (required)" },
  },
  {
    method: "POST",
    path: "/auth/resend-verification",
    summary: "Send a new verification email (generic response)",
    body: { email: "string (required)" },
  },
  {
    method: "POST",
    path: "/auth/forgot-password",
    summary: "Request a password reset (generic response)",
    body: { email: "string (required)" },
  },
  {
    method: "POST",
    path: "/auth/reset-password",
    summary: "Reset the password and revoke every session",
    body: { token: "string (required)", password: "string, 8-200 (required)" },
  },
];

export async function buildDocs(
  owner: string,
  projectId: string,
): Promise<ProjectDocs> {
  const [routes, functions, tables, roles, middleware] = await Promise.all([
    listRoutes(owner, projectId),
    listFunctions(owner, projectId),
    listTables(owner, projectId),
    listAppRoles(owner, projectId),
    listMiddleware(owner, projectId),
  ]);
  const tableById = new Map(tables.map((table) => [table.id, table]));

  const endpoints: EndpointDoc[] = routes.map((route) =>
    routeDoc(projectId, route, route.tableId ? tableById.get(route.tableId) : undefined),
  );
  for (const fn of functions) {
    endpoints.push({
      method: fn.method,
      path: fn.path,
      kind: "function",
      summary: `Function: ${fn.name} (sandboxed JavaScript)`,
      access: "public (receives user when authenticated)",
      curl: curlFor(projectId, fn.method, fn.path, "public"),
    });
  }
  for (const endpoint of AUTH_ENDPOINTS) {
    endpoints.push({
      method: endpoint.method,
      path: endpoint.path,
      kind: "auth",
      summary: endpoint.summary,
      access:
        endpoint.path === "/auth/me" || endpoint.path === "/auth/logout"
          ? "bearer token"
          : "public",
      body: endpoint.body,
      curl: curlFor(projectId, endpoint.method, endpoint.path, "public"),
    });
  }

  return {
    endpoints,
    roles: roles.map((role) => role.name),
    middleware,
    tables: tables.map((table) => ({
      id: table.id,
      name: table.name,
      columns: table.columns,
    })),
  };
}

function jsonSchemaFromColumns(columns: TableColumn[]): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const column of columns) {
    const base: Record<string, unknown> = {
      description: column.label,
    };
    switch (column.type) {
      case "number":
        base.type = "number";
        break;
      case "boolean":
        base.type = "boolean";
        break;
      case "json":
        base.type = "object";
        break;
      case "date":
        base.type = "string";
        base.format = "date-time";
        break;
      default:
        base.type = "string";
    }
    if (column.unique) base.description = `${column.label} (unique)`;
    properties[column.key] = base;
    if (column.required) required.push(column.key);
  }
  return {
    type: "object",
    properties: { data: { type: "object", properties, required } },
  };
}

/** Export OpenAPI 3.1 des endpoints du projet. */
export async function buildOpenApi(
  owner: string,
  projectId: string,
): Promise<Record<string, unknown>> {
  const docs = await buildDocs(owner, projectId);
  const paths: Record<string, Record<string, unknown>> = {};

  for (const endpoint of docs.endpoints) {
    const entry = (paths[endpoint.path] ??= {});
    const operation: Record<string, unknown> = {
      summary: endpoint.summary,
      description: [
        `Access: ${endpoint.access}`,
        endpoint.requiredRole ? `Required role: ${endpoint.requiredRole}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      responses: {
        "200": { description: "Success" },
        "400": { description: "Validation error" },
        "401": { description: "Authentication required" },
        "403": { description: "Forbidden (role or project rights)" },
        "404": { description: "Not found" },
        "429": { description: "Rate limited" },
      },
      tags: [endpoint.kind],
    };
    if (endpoint.path.includes(":id")) {
      operation.parameters = [
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string" },
        },
      ];
    }
    if (endpoint.table && endpoint.method === "GET" && !endpoint.path.includes(":id")) {
      operation.parameters = [
        { name: "page", in: "query", schema: { type: "integer", minimum: 1 } },
        { name: "limit", in: "query", schema: { type: "integer", maximum: 100 } },
        { name: "search", in: "query", schema: { type: "string" } },
      ];
    }
    if (endpoint.table && (endpoint.method === "POST" || endpoint.method === "PATCH")) {
      operation.requestBody = {
        required: true,
        content: {
          "application/json": {
            schema: jsonSchemaFromColumns(endpoint.table.columns),
          },
        },
      };
    }
    entry[endpoint.method.toLowerCase()] = operation;
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Space Craft project API",
      version: "1.0.0",
      description:
        "Generated from the Backend Studio. Authenticate with `Authorization: Bearer <app session token>`.",
    },
    servers: [{ url: `/api/app/${projectId}` }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer" },
      },
    },
    paths,
  };
}
