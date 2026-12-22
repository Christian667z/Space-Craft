import type { Worker as WorkerType } from "node:worker_threads";

/**
 * Sandbox d'exécution des fonctions du Backend Studio.
 *
 * Isolation réelle :
 * - thread séparé (worker) avec limites mémoire (`resourceLimits`) ;
 * - contexte VM sans `require`, `process`, `fs`, `net` ni `fetch` ;
 * - `eval`/`Function` désactivés (`codeGeneration`) ;
 * - timeout strict (VM pour le code synchrone, terminaison du worker pour
 *   les boucles asynchrones).
 *
 * Limite connue (documentée) : `vm` n'est pas un bac à sable de sécurité
 * parfait au sens de Node.js - il protège des erreurs et du code maladroit,
 * pas d'un attaquant déterminé. Le worker + les limites mémoire réduisent
 * fortement l'impact.
 */

export type SandboxLog = { level: string; message: string };

export type SandboxResult = {
  ok: boolean;
  status: number;
  body: unknown;
  headers?: Record<string, string>;
  logs: SandboxLog[];
  durationMs: number;
  error?: string;
};

export type SandboxInput = Record<string, unknown>;

const WORKER_SOURCE = String.raw`
const { parentPort, workerData } = require("node:worker_threads");
const vm = require("node:vm");

const context = vm.createContext(
  {},
  { codeGeneration: { strings: false, wasm: false } },
);

const inputJson = JSON.stringify(workerData.input);
const bootstrap = new vm.Script(
  'globalThis.input = JSON.parse(' + JSON.stringify(inputJson) + ');' +
  'globalThis.__logs = [];' +
  'globalThis.console = {' +
  '  log: (...a) => __logs.push({ level: "log", message: a.map(String).join(" ") }),' +
  '  info: (...a) => __logs.push({ level: "info", message: a.map(String).join(" ") }),' +
  '  warn: (...a) => __logs.push({ level: "warn", message: a.map(String).join(" ") }),' +
  '  error: (...a) => __logs.push({ level: "error", message: a.map(String).join(" ") })' +
  '};',
);
bootstrap.runInContext(context);

const wrapper =
  '(async () => { "use strict";\n' +
  workerData.code +
  '\n})()';

(async () => {
  try {
    const script = new vm.Script(wrapper, { filename: "function.js" });
    const raw = await script.runInContext(context, { timeout: workerData.timeoutMs });
    let status = 200;
    let headers;
    let body = raw;
    if (raw && typeof raw === "object" && ("status" in raw || "body" in raw)) {
      status = Number(raw.status) || 200;
      headers = raw.headers;
      body = raw.body === undefined ? null : raw.body;
    }
    let safeBody = null;
    try { safeBody = JSON.parse(JSON.stringify(body === undefined ? null : body)); } catch { safeBody = String(body); }
    let safeHeaders;
    try { safeHeaders = headers ? JSON.parse(JSON.stringify(headers)) : undefined; } catch { safeHeaders = undefined; }
    const logs = JSON.parse(JSON.stringify(context.__logs || []));
    parentPort.postMessage({ ok: true, status, body: safeBody, headers: safeHeaders, logs });
  } catch (error) {
    let logs = [];
    try { logs = JSON.parse(JSON.stringify(context.__logs || [])); } catch {}
    parentPort.postMessage({
      ok: false,
      status: 500,
      body: null,
      logs,
      error: String(error && error.message ? error.message : error),
    });
  }
})();
`;

export async function runFunctionInSandbox(
  code: string,
  input: SandboxInput,
  options: { timeoutMs?: number } = {},
): Promise<SandboxResult> {
  const timeoutMs = Math.min(
    10_000,
    Math.max(100, Number(options.timeoutMs ?? 2000)),
  );
  const started = Date.now();
  const { Worker } = await import("node:worker_threads");

  return new Promise<SandboxResult>((resolve) => {
    let settled = false;
    const worker: WorkerType = new Worker(WORKER_SOURCE, {
      eval: true,
      workerData: { code, input, timeoutMs },
      resourceLimits: {
        maxOldGenerationSizeMb: 32,
        maxYoungGenerationSizeMb: 8,
        stackSizeMb: 4,
      },
    });

    const finish = (result: Omit<SandboxResult, "durationMs">) => {
      if (settled) return;
      settled = true;
      clearTimeout(startupTimer);
      clearTimeout(executionTimer);
      void worker.terminate().catch(() => undefined);
      resolve({ ...result, durationMs: Date.now() - started });
    };

    // Le délai d'exécution ne compte pas le démarrage du worker (sous charge,
    // il peut être lent) ; un plafond de démarrage évite un blocage infini.
    let executionTimer: ReturnType<typeof setTimeout> | undefined;
    const startupTimer = setTimeout(() => {
      finish({
        ok: false,
        status: 504,
        body: null,
        logs: [],
        error: "Sandbox did not start in time",
      });
    }, 15_000);
    worker.on("online", () => {
      clearTimeout(startupTimer);
      executionTimer = setTimeout(() => {
        finish({
          ok: false,
          status: 504,
          body: null,
          logs: [],
          error: `Function timed out after ${timeoutMs} ms`,
        });
      }, timeoutMs + 500);
    });

    worker.on("message", (message: Omit<SandboxResult, "durationMs">) => {
      finish(message);
    });
    worker.on("error", (error: Error) => {
      finish({
        ok: false,
        status: 500,
        body: null,
        logs: [],
        error: error.message,
      });
    });
    worker.on("exit", (exitCode: number) => {
      if (!settled) {
        finish({
          ok: false,
          status: 500,
          body: null,
          logs: [],
          error: `Sandbox exited with code ${exitCode}`,
        });
      }
    });
  });
}
