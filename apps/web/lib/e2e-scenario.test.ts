import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Scénario complet isolé : base dédiée + clé de chiffrement de test.
process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-e2e-")),
  "test.db",
);
process.env.AUTH_SECRET = "test-secret-for-vitest";

const { upsertProject } = await import("./projects");
const { createRecord, createTable } = await import("./studio-database");
const { createRoute, executeRoute } = await import("./studio-backend");
const { createAppRole, createAppUser, appLogin, resolveAppSession } =
  await import("./studio-auth");
const { createMiddleware, applyMiddleware } = await import("./studio-middleware");
const { buildDocs } = await import("./studio-docs");
const { saveEnvVar } = await import("./env-vars");
const { createFunction, executeFunction } = await import("./studio-functions");
const { checkBindings, createElement, createProject } = await import(
  "@spacecraft/studio-core"
);
const { exportSite } = await import("@spacecraft/components");

describe("E2E scenario: project → database → backend → design → form", () => {
  it("runs the full product flow", async () => {
    const owner = "e2e@test.dev";
    const projectId = "prj_e2e";

    // 1. Projet partagé par tous les studios (même identifiant).
    const design = createProject("Boutique");
    design.id = projectId;
    await upsertProject(owner, {
      id: projectId,
      name: "Boutique",
      document: design,
    });

    // 2. Database Studio : table typée + données.
    const table = await createTable(owner, projectId, {
      name: "Products",
      columns: [
        { key: "name", label: "Name", type: "text", required: true },
        { key: "email", label: "Email", type: "text" },
        { key: "message", label: "Message", type: "text" },
        { key: "price", label: "Price", type: "number" },
        { key: "status", label: "Status", type: "text", default: "draft" },
        { key: "image", label: "Image", type: "text" },
      ],
    });
    await createRecord(owner, projectId, table.id, {
      name: "Griot",
      price: 700,
      status: "published",
      image: "https://example.com/griot.jpg",
    });

    // 3. Backend Studio : routes CRUD réelles.
    await createRoute(owner, projectId, {
      method: "GET",
      path: "/products",
      tableId: table.id,
      operation: "list",
    });
    await createRoute(owner, projectId, {
      method: "POST",
      path: "/products",
      tableId: table.id,
      operation: "create",
    });

    const list = await executeRoute(
      projectId,
      "GET",
      "/products",
      new URLSearchParams(),
      null,
      {},
    );
    expect(list.status).toBe(200);
    expect((list.body as { total: number }).total).toBe(1);

    const created = await executeRoute(
      projectId,
      "POST",
      "/products",
      new URLSearchParams(),
      { data: { name: "Poul", price: 800 } },
      {},
    );
    expect(created.status).toBe(201);
    const record = (
      created.body as { data: { id: string; data: Record<string, unknown> } }
    ).data;
    expect(record.data.status).toBe("draft"); // valeur par défaut appliquée

    const invalid = await executeRoute(
      projectId,
      "POST",
      "/products",
      new URLSearchParams(),
      { data: { price: 1 } },
      {},
    );
    expect(invalid.status).toBe(400);

    // 4. Authentication Builder : rôle, identité, session, route protégée.
    const role = await createAppRole(owner, projectId, "client");
    await createAppUser(owner, projectId, {
      email: "Client@Test.dev",
      password: "password123",
      roleIds: [role.id],
    });
    await createRoute(owner, projectId, {
      method: "GET",
      path: "/products/:id",
      tableId: table.id,
      operation: "get",
      access: "authenticated",
      requiredRole: "client",
    });

    const login = await appLogin(projectId, {
      email: "client@test.dev",
      password: "password123",
    });
    expect(login.status).toBe(200);
    const identity = await resolveAppSession(
      projectId,
      (login.body as { token: string }).token,
    );
    expect(identity?.roles).toEqual(["client"]);

    const denied = await executeRoute(
      projectId,
      "GET",
      `/products/${record.id}`,
      new URLSearchParams(),
      null,
      {},
    );
    expect(denied.status).toBe(401);
    const allowed = await executeRoute(
      projectId,
      "GET",
      `/products/${record.id}`,
      new URLSearchParams(),
      null,
      { identity: null, appIdentity: identity },
    );
    expect(allowed.status).toBe(200);

    // 5. Middleware appliqué au runtime.
    await createMiddleware(owner, projectId, {
      name: "App header",
      type: "header",
      config: { name: "X-App", value: "SpaceCraft" },
    });
    const middleware = await applyMiddleware(projectId, {
      method: "GET",
      ip: "1.2.3.4",
      hasIdentity: true,
    });
    expect(middleware.headers["X-App"]).toBe("SpaceCraft");
    expect(middleware.blocked).toBeUndefined();

    // 6. Variables d'environnement chiffrées + fonction sandbox.
    await saveEnvVar(owner, projectId, {
      key: "SHOP_NAME",
      value: "Space Shop",
      environment: "development",
    });
    await createFunction(owner, projectId, {
      name: "Shop",
      method: "GET",
      path: "/shop",
      code: `return { status: 200, body: { shop: input.env.SHOP_NAME } };`,
    });
    const fn = await executeFunction(projectId, "GET", "/shop", {
      query: {},
      body: null,
      user: null,
    });
    expect(fn?.ok).toBe(true);
    expect((fn?.body as { shop: string }).shop).toBe("Space Shop");

    // 7. Design Studio : binding API + binding formulaire sur les vraies routes.
    const pageRoot = design.pages[0].root;
    const section = createElement("section");
    const heading = createElement("heading");
    heading.bindings = {
      api: {
        routePath: "/products",
        fieldMap: { text: "name" },
        conditionField: "status",
        conditionEquals: "published",
      },
    };
    const form = createElement("form");
    form.bindings = {
      form: {
        routePath: "/products",
        fieldMap: { name: "name", email: "email", message: "message" },
      },
    };
    section.children = [heading, form];
    pageRoot.children = [section];

    // Synchronisation des dépendances : tout correspond au schéma réel.
    expect(
      checkBindings(
        design,
        [{ path: "/products", tableId: table.id }],
        [{ id: table.id, columns: table.columns }],
      ),
    ).toEqual([]);

    // 8. Export : le site généré contient les bindings et le runtime.
    const files = exportSite(design);
    expect(files["index.html"]).toContain("data-sc-api=");
    expect(files["index.html"]).toContain("data-sc-form=");
    const runtime = files["assets/js/main.js"];
    expect(runtime).toContain("/api/app/prj_e2e");
    expect(runtime).toContain("bindForms");
    expect(runtime).toContain("data-sc-state");

    // 9. Documentation générée à partir de l'état réel du projet.
    const docs = await buildDocs(owner, projectId);
    expect(
      docs.endpoints.some(
        (endpoint) => endpoint.path === "/products" && endpoint.method === "GET",
      ),
    ).toBe(true);
    expect(docs.endpoints.some((endpoint) => endpoint.path === "/auth/login")).toBe(
      true,
    );
    expect(docs.roles).toContain("client");
  });
});
