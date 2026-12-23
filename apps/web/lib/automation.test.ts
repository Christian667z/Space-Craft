import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-automation-")),
  "test.db",
);
process.env.AUTH_SECRET = "test-secret-for-vitest";
process.env.AUTOMATION_RETRY_DELAY_MS = "5";

const { upsertProject } = await import("./projects");
const { createTable, listRecords } = await import("./studio-database");
const { createRoute, executeRoute } = await import("./studio-backend");
const {
  assertSafeHttpUrl,
  createWorkflow,
  deleteWorkflow,
  evaluateConditions,
  executeWorkflow,
  interpolate,
  listRuns,
  listWorkflows,
  runDueSchedules,
  runWorkflowManually,
  updateWorkflow,
  workflowContext,
} = await import("./studio-automation");

const owner = "automation@test.dev";

async function setupProject(id: string): Promise<void> {
  await upsertProject(owner, { id, name: `Project ${id}`, document: {} });
}

describe("Automation Studio", () => {
  it("interpolates templates and evaluates conditions", () => {
    const payload = {
      record: { id: "rec_1", data: { status: "paid", total: 120 } },
      recordId: "rec_1",
      event: "updated",
    };
    expect(
      interpolate("Order {{recordId}} is {{record.status}}", workflowContext(payload)),
    ).toBe("Order rec_1 is paid");
    // Un placeholder seul conserve le type brut.
    expect(interpolate("{{record.total}}", workflowContext(payload))).toBe(120);
    expect(
      evaluateConditions(
        [
          { field: "record.status", operator: "equals", value: "paid" },
          { field: "record.total", operator: "gt", value: "100" },
        ],
        payload,
      ).passed,
    ).toBe(true);
    const failed = evaluateConditions(
      [{ field: "record.status", operator: "equals", value: "draft" }],
      payload,
    );
    expect(failed.passed).toBe(false);
    expect(failed.failed?.field).toBe("record.status");
  });

  it("runs a manual workflow, records logs and applies conditions", async () => {
    await setupProject("prj_auto_1");
    const workflow = await createWorkflow(owner, "prj_auto_1", {
      name: "Welcome",
      trigger: { type: "manual" },
      conditions: [{ field: "record.status", operator: "equals", value: "paid" }],
      actions: [
        {
          id: "a1",
          type: "log",
          config: { message: "Paid order {{recordId}}" },
        },
      ],
    });

    const success = await runWorkflowManually(owner, "prj_auto_1", workflow.id, {
      record: { id: "rec_9", data: { status: "paid" } },
    });
    expect(success.status).toBe("success");
    expect(success.logs[0]).toMatchObject({
      action: "log",
      status: "success",
      attempt: 1,
    });
    expect(success.logs[0].message).toContain("Paid order rec_9");

    // Condition non remplie : run « skipped » journalisé.
    const skipped = await runWorkflowManually(owner, "prj_auto_1", workflow.id, {
      record: { id: "rec_9", data: { status: "draft" } },
    });
    expect(skipped.status).toBe("skipped");
    expect(skipped.logs[0].message).toContain("Condition not met");

    // Les runs sont persistés et listés.
    const runs = await listRuns(owner, "prj_auto_1", workflow.id);
    expect(runs).toHaveLength(2);
    expect(runs.map((run) => run.status).sort()).toEqual(["skipped", "success"]);
  });

  it("executes record actions and retries failing actions", async () => {
    await setupProject("prj_auto_2");
    const customers = await createTable(owner, "prj_auto_2", {
      name: "customers",
      columns: [
        { key: "name", label: "Name", type: "text", required: true },
        { key: "tier", label: "Tier", type: "text" },
      ],
    });
    const workflow = await createWorkflow(owner, "prj_auto_2", {
      name: "Create customer",
      trigger: { type: "manual" },
      actions: [
        {
          id: "a1",
          type: "create_record",
          config: {
            tableId: customers.id,
            data: { name: "{{record.name}}", tier: "gold" },
          },
        },
      ],
    });
    const run = await runWorkflowManually(owner, "prj_auto_2", workflow.id, {
      record: { id: "rec_x", data: { name: "Marie" } },
    });
    expect(run.status).toBe("success");
    const created = await listRecords(owner, "prj_auto_2", customers.id, {
      limit: 10,
    });
    expect(created.total).toBe(1);
    expect(created.records[0].data).toMatchObject({ name: "Marie", tier: "gold" });

    // Échec : 1 tentative + 2 retries, puis les actions suivantes sont ignorées.
    const failing = await createWorkflow(owner, "prj_auto_2", {
      name: "Fail with retries",
      trigger: { type: "manual" },
      actions: [
        {
          id: "a1",
          type: "update_record",
          retries: 2,
          config: {
            tableId: customers.id,
            recordId: "rec_missing",
            data: { tier: "silver" },
          },
        },
        { id: "a2", type: "log", config: { message: "never" } },
      ],
    });
    const failed = await runWorkflowManually(owner, "prj_auto_2", failing.id, {});
    expect(failed.status).toBe("failed");
    expect(failed.error).toContain("update_record");
    expect(failed.attempts).toBe(3);
    expect(failed.logs.filter((log) => log.status === "failed")).toHaveLength(3);
    expect(failed.logs[3]).toMatchObject({ status: "skipped", action: "log" });
  });

  it("fires event-triggered workflows from the backend runtime", async () => {
    await setupProject("prj_auto_3");
    const items = await createTable(owner, "prj_auto_3", {
      name: "items",
      columns: [{ key: "name", label: "Name", type: "text", required: true }],
    });
    const audit = await createTable(owner, "prj_auto_3", {
      name: "audit",
      columns: [{ key: "message", label: "Message", type: "text" }],
    });
    await createRoute(owner, "prj_auto_3", {
      method: "POST",
      path: "/items",
      tableId: items.id,
      operation: "create",
    });
    await createWorkflow(owner, "prj_auto_3", {
      name: "Audit item creation",
      trigger: { type: "event", tableId: items.id, event: "created" },
      actions: [
        {
          id: "a1",
          type: "create_record",
          config: {
            tableId: audit.id,
            data: { message: "Item {{record.name}} created" },
          },
        },
      ],
    });

    const response = await executeRoute(
      "prj_auto_3",
      "POST",
      "/items",
      new URLSearchParams(),
      { data: { name: "Griot" } },
      {},
    );
    expect(response.status).toBe(201);
    const auditRows = await listRecords(owner, "prj_auto_3", audit.id, {
      limit: 10,
    });
    expect(auditRows.total).toBe(1);
    expect(auditRows.records[0].data.message).toBe("Item Griot created");
    const runs = await listRuns(owner, "prj_auto_3");
    expect(runs[0].status).toBe("success");
  });

  it("skips disabled workflows and guards against concurrent runs", async () => {
    await setupProject("prj_auto_4");
    const workflow = await createWorkflow(owner, "prj_auto_4", {
      name: "Disabled",
      actions: [{ id: "a1", type: "log", config: { message: "hi" } }],
    });
    await updateWorkflow(owner, "prj_auto_4", workflow.id, { enabled: false });
    const skipped = await runWorkflowManually(owner, "prj_auto_4", workflow.id);
    expect(skipped.status).toBe("skipped");

    // Garde anti-boucle : deux exécutions simultanées du même workflow.
    await updateWorkflow(owner, "prj_auto_4", workflow.id, { enabled: true });
    const target = (await listWorkflows(owner, "prj_auto_4"))[0];
    const [first, second] = await Promise.all([
      executeWorkflow("prj_auto_4", target, {}),
      executeWorkflow("prj_auto_4", target, {}),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual(["skipped", "success"]);
  });

  it("runs due schedules only once per interval", async () => {
    await setupProject("prj_auto_5");
    await createWorkflow(owner, "prj_auto_5", {
      name: "Hourly",
      trigger: { type: "schedule", everyMinutes: 60 },
      actions: [{ id: "a1", type: "log", config: { message: "tick" } }],
    });
    const now = Date.now();
    const first = await runDueSchedules(now);
    expect(first.ran).toBeGreaterThanOrEqual(1);
    const second = await runDueSchedules(now + 1000);
    expect(second.ran).toBe(0);
    expect(second.skipped).toBeGreaterThanOrEqual(1);
  });

  it("blocks SSRF targets but allows public http(s) URLs", () => {
    expect(assertSafeHttpUrl("https://api.example.com/hook").hostname).toBe(
      "api.example.com",
    );
    for (const blocked of [
      "http://localhost:3000/api",
      "http://127.0.0.1/",
      "http://10.0.0.5/",
      "http://192.168.1.10/",
      "http://169.254.169.254/latest/meta-data",
      "http://172.20.0.1/",
      "http://metadata.google.internal/",
      "file:///etc/passwd",
      "ftp://example.com/",
    ]) {
      expect(() => assertSafeHttpUrl(blocked)).toThrow();
    }
  });

  it("performs HTTP actions with a stubbed fetch", async () => {
    await setupProject("prj_auto_6");
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const workflow = await createWorkflow(owner, "prj_auto_6", {
        name: "Webhook",
        actions: [
          {
            id: "a1",
            type: "send_http",
            config: {
              url: "https://api.example.com/hook",
              method: "POST",
              body: '{"event": "{{trigger.type}}"}',
            },
          },
        ],
      });
      const run = await runWorkflowManually(owner, "prj_auto_6", workflow.id);
      expect(run.status).toBe("success");
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as unknown as [
        URL,
        RequestInit,
      ];
      expect(String(url)).toBe("https://api.example.com/hook");
      expect(init.method).toBe("POST");
      expect(init.body).toBe('{"event": "manual"}');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("sends a native email action with variables and handles failures", async () => {
    await setupProject("prj_auto_7_email");
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(JSON.stringify({ id: "email_1" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    process.env.AUTH_RESEND_KEY = "re_test_key";
    try {
      const workflow = await createWorkflow(owner, "prj_auto_7_email", {
        name: "Email confirmation",
        actions: [
          {
            id: "a1",
            type: "send_email",
            config: {
              to: "{{record.email}}",
              subject: "Merci {{record.name}}",
              html: "<h1>Réservation confirmée</h1>",
              text: "Réservation confirmée",
            },
          },
        ],
      });
      const run = await runWorkflowManually(owner, "prj_auto_7_email", workflow.id, {
        record: {
          id: "rec_1",
          data: { email: "client@example.com", name: "Marie" },
        },
      });
      expect(run.status).toBe("success");
      expect(run.logs[0].message).toContain("client@example.com");
      const [url, init] = fetchMock.mock.calls[0] as unknown as [
        string,
        RequestInit,
      ];
      expect(String(url)).toContain("api.resend.com");
      const sent = JSON.parse(String(init.body)) as {
        to: string[];
        subject: string;
        html: string;
        text: string;
      };
      expect(sent.to).toEqual(["client@example.com"]);
      expect(sent.subject).toBe("Merci Marie");
      expect(sent.html).toContain("Réservation confirmée");
      expect(sent.text).toBe("Réservation confirmée");
    } finally {
      vi.unstubAllGlobals();
      delete process.env.AUTH_RESEND_KEY;
    }

    // Sans fournisseur configuré : échec explicite (et retries respectés).
    const failing = await createWorkflow(owner, "prj_auto_7_email", {
      name: "Email without provider",
      actions: [
        {
          id: "a1",
          type: "send_email",
          retries: 1,
          config: { to: "client@example.com", subject: "Hi", text: "Hello" },
        },
      ],
    });
    const failed = await runWorkflowManually(owner, "prj_auto_7_email", failing.id);
    expect(failed.status).toBe("failed");
    expect(failed.attempts).toBe(2);
    expect(failed.error).toContain("Email was not sent");
  });

  it("enforces project permissions and CRUD lifecycle", async () => {
    await setupProject("prj_auto_7");
    const workflow = await createWorkflow(owner, "prj_auto_7", {
      name: "Lifecycle",
      actions: [{ id: "a1", type: "log", config: { message: "x" } }],
    });
    const updated = await updateWorkflow(owner, "prj_auto_7", workflow.id, {
      name: "Renamed",
    });
    expect(updated.name).toBe("Renamed");
    expect((await listWorkflows(owner, "prj_auto_7"))[0].name).toBe("Renamed");

    // Un étranger ne peut ni modifier ni exécuter.
    await expect(
      updateWorkflow("stranger@test.dev", "prj_auto_7", workflow.id, {
        name: "Hacked",
      }),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      runWorkflowManually("stranger@test.dev", "prj_auto_7", workflow.id),
    ).rejects.toMatchObject({ code: "not_found" });

    expect(await deleteWorkflow(owner, "prj_auto_7", workflow.id)).toBe(true);
    expect(await listWorkflows(owner, "prj_auto_7")).toHaveLength(0);
  });
});
