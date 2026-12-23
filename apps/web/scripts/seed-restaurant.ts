import { getDb } from "../lib/db";
import { publishDeployment } from "../lib/deployments";
import { getProject, upsertProject } from "../lib/projects";
import { renderProjectPreview } from "../lib/preview";
import { createAppRole, listAppRoles } from "../lib/studio-auth";
import { createWorkflow, listWorkflows, updateWorkflow } from "../lib/studio-automation";
import {
  createElement,
  createPage,
  projectSchema,
  type Page,
  type Project,
} from "@spacecraft/studio-core";
import {
  createRoute,
  listRoutes,
  type BackendAccess,
  type BackendMethod,
  type BackendOperation,
} from "../lib/studio-backend";
import {
  createRecord,
  createTable,
  listRecords,
  listTables,
  type StudioTable,
  type TableColumn,
} from "../lib/studio-database";

/**
 * Construit une petite application de restaurant réelle dans un projet :
 * schéma (categories, products, customers, orders, order_items), données de
 * démonstration, relations et endpoints CRUD.
 *
 * Idempotent : ne recrée jamais ce qui existe déjà.
 *
 * Usage :
 *   pnpm --filter @spacecraft/web exec tsx scripts/seed-restaurant.ts
 *   ... --project="Restaurant (copy)" | --project=prj_...
 */

function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

/** Page /menu : la carte des produits, répétée depuis l'API /products. */
function buildMenuPage(): Page {
  const page = createPage("Menu", "/menu");
  page.title = "Notre menu - Restaurant";
  page.description = "Plats et boissons, servis par les données du Database Studio";

  const heading = createElement("heading", {
    props: { text: "Notre menu", level: 1 },
    styles: { base: { fontSize: "44px", textAlign: "center" } },
  });
  const intro = createElement("text", {
    props: {
      text: "Les plats disponibles aujourd'hui. Les cartes sont générées depuis la table products.",
    },
    styles: {
      base: { color: "#6B6B76", textAlign: "center", maxWidth: "560px" },
    },
  });

  const name = createElement("heading", {
    props: { text: "Nom du plat", level: 3 },
    styles: { base: { fontSize: "20px", margin: "0" } },
  });
  name.bindings = {
    api: { routePath: "/products", fieldMap: { text: "data.name" } },
  };
  const description = createElement("text", {
    props: { text: "Description du plat" },
    styles: { base: { color: "#6B6B76", fontSize: "14px", margin: "0" } },
  });
  description.bindings = {
    api: { routePath: "/products", fieldMap: { text: "data.description" } },
  };
  const price = createElement("text", {
    props: { text: "$0" },
    styles: { base: { color: "#F42902", fontWeight: "700", margin: "0" } },
  });
  price.bindings = {
    api: { routePath: "/products", fieldMap: { text: "data.price" } },
  };

  const card = createElement("card", {
    children: [name, description, price],
    styles: {
      base: {
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        padding: "18px",
        borderRadius: "12px",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: "#E5E5EA",
        backgroundColor: "#FFFFFF",
      },
    },
  });

  const list = createElement("container", {
    children: [card],
    styles: {
      base: {
        display: "grid",
        gap: "14px",
        width: "100%",
        maxWidth: "760px",
        gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
      },
    },
  });
  // Répète la première carte pour chaque produit de la base.
  list.bindings = {
    api: { routePath: "/products", fieldMap: {}, repeat: true },
  };

  const section = createElement("section", {
    children: [heading, intro, list],
    styles: {
      base: {
        padding: "64px 24px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "18px",
      },
    },
  });
  page.root.children = [section];
  return page;
}

/** Page /reserver : formulaire lié à la route POST /reservations. */
function buildReservationPage(): Page {
  const page = createPage("Réserver", "/reserver");
  page.title = "Réserver une table";
  page.description = "Réservation en ligne";

  const heading = createElement("heading", {
    props: { text: "Réserver une table", level: 1 },
    styles: { base: { fontSize: "40px", textAlign: "center" } },
  });
  const intro = createElement("text", {
    props: {
      text: "Remplissez le formulaire : la réservation part directement dans le Database Studio.",
    },
    styles: { base: { color: "#6B6B76", textAlign: "center" } },
  });
  const form = createElement("form", {
    props: {
      buttonLabel: "Envoyer la réservation",
      namePlaceholder: "Votre nom",
      emailPlaceholder: "vous@email.com",
      messagePlaceholder: "Date, heure, nombre de personnes…",
    },
    styles: {
      base: {
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        maxWidth: "480px",
        padding: "24px",
        borderRadius: "14px",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: "#E5E5EA",
        backgroundColor: "#FFFFFF",
      },
    },
  });
  form.bindings = {
    form: {
      routePath: "/reservations",
      fieldMap: { name: "name", email: "email", message: "message" },
      successMessage: "Réservation envoyée - merci !",
      errorMessage: "Impossible d'envoyer la réservation.",
    },
  };

  const section = createElement("section", {
    children: [heading, intro, form],
    styles: {
      base: {
        padding: "64px 24px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "18px",
      },
    },
  });
  page.root.children = [section];
  return page;
}

async function main(): Promise<void> {
  const db = await getDb();
  const target = arg("project") ?? "Restaurant (copy)";
  const project = await db.get<{ id: string; owner: string; name: string }>(
    `SELECT id, owner, name FROM projects
     WHERE id = ? OR name = ? COLLATE NOCASE
     ORDER BY updated_at DESC LIMIT 1`,
    [target, target],
  );
  if (!project) {
    throw new Error(`Project "${target}" not found`);
  }
  const { id: projectId, owner } = project;
  console.log(`Seeding restaurant app into "${project.name}" (${projectId})`);

  const existing = await listTables(owner, projectId);
  const byName = new Map(existing.map((table) => [table.name.toLowerCase(), table]));

  const ensureTable = async (
    name: string,
    columns: TableColumn[],
  ): Promise<{ table: StudioTable; created: boolean }> => {
    const found = byName.get(name.toLowerCase());
    if (found) {
      console.log(`  = table ${name}`);
      return { table: found, created: false };
    }
    const table = await createTable(owner, projectId, { name, columns });
    byName.set(name.toLowerCase(), table);
    console.log(`  + table ${name}`);
    return { table, created: true };
  };

  const seedRecords = async (
    table: StudioTable,
    created: boolean,
    rows: Array<Record<string, unknown>>,
  ): Promise<void> => {
    if (!created && table.recordCount > 0) return;
    for (const row of rows) {
      await createRecord(owner, projectId, table.id, row);
    }
    console.log(`    ${rows.length} record(s) in ${table.name}`);
  };

  const pk = (): TableColumn => ({
    key: "id",
    label: "ID",
    type: "text",
    required: true,
    unique: true,
    primaryKey: true,
  });

  // ---- 1. Catégories ----
  const categories = await ensureTable("categories", [
    pk(),
    { key: "name", label: "Name", type: "text", required: true, unique: true },
    { key: "description", label: "Description", type: "text" },
    { key: "position", label: "Position", type: "number", index: true },
  ]);
  await seedRecords(categories.table, categories.created, [
    { id: "cat-starters", name: "Entrées", description: "To start", position: 1 },
    { id: "cat-mains", name: "Plats", description: "Main dishes", position: 2 },
    { id: "cat-desserts", name: "Desserts", description: "Sweet endings", position: 3 },
    { id: "cat-drinks", name: "Boissons", description: "Drinks", position: 4 },
  ]);
  const categoryRecords = (
    await listRecords(owner, projectId, categories.table.id, { limit: 100 })
  ).records;
  const categoryId = (name: string): string =>
    categoryRecords.find((record) => record.data.name === name)?.id ?? "";

  // ---- 2. Produits ----
  const products = await ensureTable("products", [
    pk(),
    { key: "name", label: "Name", type: "text", required: true, index: true },
    { key: "description", label: "Description", type: "text" },
    { key: "price", label: "Price", type: "number", required: true },
    {
      key: "category",
      label: "Category",
      type: "reference",
      reference: { tableId: categories.table.id, column: "id" },
    },
    { key: "image", label: "Image", type: "text" },
    { key: "available", label: "Available", type: "boolean", default: "true" },
  ]);
  await seedRecords(products.table, products.created, [
    {
      id: "prod-griot",
      name: "Griot",
      description: "Fried pork, pikliz and fried plantains",
      price: 750,
      category: categoryId("Plats"),
      image: "https://images.unsplash.com/photo-1544025162-d76694265947?w=800",
      available: true,
    },
    {
      id: "prod-poul-nwa",
      name: "Poul ak nwa",
      description: "Chicken with cashew sauce",
      price: 850,
      category: categoryId("Plats"),
      image: "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=800",
      available: true,
    },
    {
      id: "prod-diri",
      name: "Diri kole ak pwa",
      description: "Rice and beans",
      price: 500,
      category: categoryId("Plats"),
      image: "",
      available: true,
    },
    {
      id: "prod-bannan",
      name: "Bannan peze",
      description: "Fried plantains",
      price: 300,
      category: categoryId("Entrées"),
      image: "",
      available: true,
    },
    {
      id: "prod-soup",
      name: "Soup joumou",
      description: "Pumpkin soup, Sunday special",
      price: 600,
      category: categoryId("Entrées"),
      image: "",
      available: false,
    },
    {
      id: "prod-pen",
      name: "Pen patat",
      description: "Sweet potato bread",
      price: 400,
      category: categoryId("Desserts"),
      image: "",
      available: true,
    },
    {
      id: "prod-jus",
      name: "Jus grenadya",
      description: "Fresh passion fruit juice",
      price: 250,
      category: categoryId("Boissons"),
      image: "",
      available: true,
    },
  ]);

  // ---- 3. Clients ----
  const customers = await ensureTable("customers", [
    pk(),
    { key: "full_name", label: "Full name", type: "text", required: true },
    { key: "email", label: "Email", type: "text", unique: true },
    { key: "phone", label: "Phone", type: "text" },
    { key: "address", label: "Address", type: "text" },
  ]);
  await seedRecords(customers.table, customers.created, [
    {
      id: "cust-marie",
      full_name: "Marie Joseph",
      email: "marie@example.com",
      phone: "+509 3700 1111",
      address: "Delmas 33, Port-au-Prince",
    },
    {
      id: "cust-jb",
      full_name: "Jean-Baptiste Pierre",
      email: "jb@example.com",
      phone: "+509 4400 2222",
      address: "Pétion-Ville",
    },
    {
      id: "cust-nadine",
      full_name: "Nadine Dorval",
      email: "nadine@example.com",
      phone: "+509 3600 3333",
      address: "Tabarre",
    },
  ]);
  const customerRecords = (
    await listRecords(owner, projectId, customers.table.id, { limit: 100 })
  ).records;
  const customerId = (email: string): string =>
    customerRecords.find((record) => record.data.email === email)?.id ?? "";

  // ---- 4. Commandes ----
  const orders = await ensureTable("orders", [
    pk(),
    {
      key: "customer",
      label: "Customer",
      type: "reference",
      required: true,
      reference: { tableId: customers.table.id, column: "id" },
    },
    {
      key: "status",
      label: "Status",
      type: "text",
      default: "pending",
      index: true,
    },
    { key: "total", label: "Total", type: "number" },
    { key: "created_at", label: "Created at", type: "date" },
    { key: "notes", label: "Notes", type: "text" },
  ]);
  await seedRecords(orders.table, orders.created, [
    {
      id: "order-1001",
      customer: customerId("marie@example.com"),
      status: "paid",
      total: 1600,
      created_at: "2026-12-20T12:30:00.000Z",
      notes: "Table 4",
    },
    {
      id: "order-1002",
      customer: customerId("jb@example.com"),
      status: "pending",
      total: 850,
      created_at: "2026-12-21T18:05:00.000Z",
      notes: "Takeaway",
    },
    {
      id: "order-1003",
      customer: customerId("nadine@example.com"),
      status: "completed",
      total: 700,
      created_at: "2026-12-22T09:12:00.000Z",
      notes: "",
    },
  ]);
  const orderRecords = (
    await listRecords(owner, projectId, orders.table.id, { limit: 100 })
  ).records;
  const orderId = (dataId: string): string =>
    orderRecords.find((record) => record.data.id === dataId)?.id ?? "";
  const productRecords = (
    await listRecords(owner, projectId, products.table.id, { limit: 100 })
  ).records;
  const productId = (dataId: string): string =>
    productRecords.find((record) => record.data.id === dataId)?.id ?? "";

  // ---- 5. Lignes de commande ----
  const orderItems = await ensureTable("order_items", [
    pk(),
    {
      key: "order",
      label: "Order",
      type: "reference",
      required: true,
      reference: { tableId: orders.table.id, column: "id" },
    },
    {
      key: "product",
      label: "Product",
      type: "reference",
      required: true,
      reference: { tableId: products.table.id, column: "id" },
    },
    { key: "quantity", label: "Quantity", type: "number", default: "1" },
    { key: "unit_price", label: "Unit price", type: "number" },
  ]);
  await seedRecords(orderItems.table, orderItems.created, [
    {
      id: "item-1",
      order: orderId("order-1001"),
      product: productId("prod-griot"),
      quantity: 2,
      unit_price: 750,
    },
    {
      id: "item-2",
      order: orderId("order-1001"),
      product: productId("prod-jus"),
      quantity: 1,
      unit_price: 250,
    },
    {
      id: "item-3",
      order: orderId("order-1002"),
      product: productId("prod-poul-nwa"),
      quantity: 1,
      unit_price: 850,
    },
    {
      id: "item-4",
      order: orderId("order-1003"),
      product: productId("prod-griot"),
      quantity: 1,
      unit_price: 750,
    },
  ]);

  // ---- 6. Rôle applicatif pour tester les permissions ----
  const roles = await listAppRoles(owner, projectId);
  if (!roles.some((role) => role.name === "staff")) {
    await createAppRole(owner, projectId, "staff");
    console.log("  + app role staff");
  }

  // ---- 7. Endpoints CRUD réels ----
  const routes = await listRoutes(owner, projectId);
  const ensureRoute = async (
    method: BackendMethod,
    path: string,
    tableId: string,
    operation: BackendOperation,
    access: BackendAccess = "public",
    requiredRole?: string,
  ): Promise<void> => {
    if (routes.some((route) => route.method === method && route.path === path)) {
      return;
    }
    await createRoute(owner, projectId, {
      method,
      path,
      tableId,
      operation,
      access,
      requiredRole,
    });
    console.log(`  + route ${method} ${path}`);
  };

  const productsId = products.table.id;
  await ensureRoute("GET", "/products", productsId, "list");
  await ensureRoute("GET", "/products/:id", productsId, "get");
  await ensureRoute("POST", "/products", productsId, "create");
  await ensureRoute("PUT", "/products/:id", productsId, "update");
  await ensureRoute("PATCH", "/products/:id", productsId, "update");
  await ensureRoute("DELETE", "/products/:id", productsId, "delete");
  await ensureRoute("GET", "/categories", categories.table.id, "list");
  await ensureRoute("POST", "/categories", categories.table.id, "create");
  await ensureRoute("GET", "/customers", customers.table.id, "list");
  await ensureRoute("POST", "/customers", customers.table.id, "create");
  await ensureRoute("GET", "/orders", orders.table.id, "list");
  await ensureRoute("GET", "/orders/:id", orders.table.id, "get");
  await ensureRoute("POST", "/orders", orders.table.id, "create");
  await ensureRoute("GET", "/order-items", orderItems.table.id, "list");
  await ensureRoute("POST", "/order-items", orderItems.table.id, "create");
  // Exemple de permission fine : la liste des clients exige le rôle staff.
  await ensureRoute(
    "GET",
    "/staff/customers",
    customers.table.id,
    "list",
    "authenticated",
    "staff",
  );

  // ---- 8. Réservations : table, endpoints, automatisation ----
  const reservations = await ensureTable("reservations", [
    { key: "name", label: "Name", type: "text", required: true },
    { key: "email", label: "Email", type: "text" },
    { key: "message", label: "Message", type: "text" },
    { key: "status", label: "Status", type: "text", default: "new", index: true },
    { key: "created_at", label: "Created at", type: "date" },
  ]);
  const reservationLog = await ensureTable("reservation_log", [
    { key: "message", label: "Message", type: "text", required: true },
  ]);
  await ensureRoute("POST", "/reservations", reservations.table.id, "create");
  await ensureRoute("GET", "/reservations", reservations.table.id, "list");
  await ensureRoute("GET", "/reservation-log", reservationLog.table.id, "list");

  const workflows = await listWorkflows(owner, projectId);
  const existingWorkflow = workflows.find(
    (workflow) => workflow.name === "Reservation follow-up",
  );
  if (!existingWorkflow) {
    await createWorkflow(owner, projectId, {
      name: "Reservation follow-up",
      trigger: {
        type: "event",
        tableId: reservations.table.id,
        event: "created",
      },
      conditions: [{ field: "record.email", operator: "exists" }],
      actions: [
        {
          id: "act_confirm",
          type: "update_record",
          config: {
            tableId: reservations.table.id,
            recordId: "{{recordId}}",
            data: { status: "confirmed" },
          },
        },
        {
          id: "act_log",
          type: "create_record",
          config: {
            tableId: reservationLog.table.id,
            data: {
              message:
                "Reservation confirmed for {{record.name}} ({{record.email}})",
            },
          },
        },
      ],
    });
    console.log("  + workflow Reservation follow-up");
  } else if (!existingWorkflow.actions.some((action) => action.type === "send_email")) {
    // L'action email n'est ajoutée que si un fournisseur est configuré :
    // sinon le run échouerait à cause de l'action (comportement voulu, mais
    // pas pour une démo sans clé Resend).
    if (process.env.AUTH_RESEND_KEY) {
      await updateWorkflow(owner, projectId, existingWorkflow.id, {
        actions: [
          ...existingWorkflow.actions,
          {
            id: "act_email",
            type: "send_email",
            retries: 1,
            config: {
              to: "{{record.email}}",
              subject: "Réservation confirmée - Chez Marie",
              html: "<h1>Merci {{record.name}}</h1><p>Votre réservation est confirmée.</p>",
              text: "Merci {{record.name}}, votre réservation est confirmée.",
            },
          },
        ],
      });
      console.log("  + email action on Reservation follow-up");
    } else {
      console.log(
        "  ! email action skipped (AUTH_RESEND_KEY not configured)",
      );
    }
  }

  // ---- 9. Pages du Design Studio liées aux données ----
  const stored = await getProject(owner, projectId);
  if (stored) {
    const parsed = projectSchema.safeParse(stored.document);
    if (!parsed.success) {
      console.warn("  ! design document invalid - pages skipped");
    } else {
      const design = parsed.data as unknown as Project;
      let changed = false;
      if (!design.pages.some((page) => page.path === "/menu")) {
        design.pages.push(buildMenuPage());
        changed = true;
      }
      if (!design.pages.some((page) => page.path === "/reserver")) {
        design.pages.push(buildReservationPage());
        changed = true;
      }
      if (design.settings.language === "en") {
        design.settings.language = "fr";
        changed = true;
      }
      if (changed) {
        await upsertProject(owner, {
          id: projectId,
          name: project.name,
          document: design,
          previewHtml: renderProjectPreview(design),
        });
        console.log("  + design pages /menu and /reserver");
      }
    }
  }

  console.log("\nDone. Open:");
  console.log(`  http://localhost:3000/studio/database/${projectId}`);
  console.log(`  http://localhost:3000/studio/backend/${projectId}`);
  console.log(`  http://localhost:3000/studio/automation/${projectId}`);
  console.log(`  http://localhost:3000/studio/design?project=${projectId}`);
  console.log(`  http://localhost:3000/app/${projectId}  (application complète)`);

  if (process.argv.includes("--publish")) {
    const deployment = await publishDeployment(owner, projectId);
    console.log(
      `  published v${deployment.version}: http://localhost:3000${deployment.url}`,
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
