import { createRequire } from "node:module";
import type { Worker as WorkerType } from "node:worker_threads";

/**
 * Sandbox d'exécution des fonctions du Backend Studio.
 *
 * Isolation réelle, en profondeur :
 * 1. **QuickJS compilé en WASM** : le code utilisateur s'exécute dans un
 *    interpréteur invité, sans accès au système (pas de `require`, `process`,
 *    `fs`, `net`, `fetch`), et ne peut pas échapper au contexte via des
 *    objets de l'hôte : seules des valeurs JSON traversent la frontière.
 * 2. **Limites strictes** : mémoire WASM plafonnée, taille de pile bornée,
 *    interruption forcée à la deadline (CPU), timeout côté thread.
 * 3. **Worker dédié** : le code ne bloque jamais le serveur principal et le
 *    thread est terminé de force si nécessaire.
 *
 * Ce que le code reçoit : `input` (JSON) et `console` (capturé).
 * Ce qu'il ne reçoit pas : réseau, fichiers, variables d'environnement du
 * serveur, modules. L'accès réseau est donc contrôlé par construction.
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

const HEADER_NAME = /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,64}$/;
const MAX_HEADERS = 50;
const MAX_HEADER_BYTES = 8 * 1024;

/**
 * Valide la sortie d'une fonction avant d'en faire une réponse HTTP :
 * statut entier 100-599, en-têtes sûrs (noms valides, pas de CRLF, taille
 * limitée). Tout ce qui est invalide est retiré et signalé dans les logs.
 */
export function sanitizeSandboxResult(
  raw: Omit<SandboxResult, "durationMs">,
): Omit<SandboxResult, "durationMs"> {
  if (!raw.ok) return raw;
  const logs = [...(raw.logs ?? [])];

  const status = raw.status;
  if (!Number.isInteger(status) || status < 100 || status > 599) {
    logs.push({
      level: "error",
      message: `Invalid status "${String(status)}" returned by function - using 500.`,
    });
    return {
      ok: false,
      status: 500,
      body: { error: "Function returned an invalid HTTP status" },
      logs,
      error: "Invalid HTTP status",
    };
  }
  // 204/304 ne peuvent pas porter de corps.
  if (status === 204 || status === 304) {
    return { ok: true, status, body: null, logs };
  }

  let headers: Record<string, string> | undefined;
  if (raw.headers !== undefined) {
    if (
      raw.headers === null ||
      typeof raw.headers !== "object" ||
      Array.isArray(raw.headers)
    ) {
      logs.push({ level: "warn", message: "Headers must be an object - ignored." });
    } else {
      headers = {};
      let bytes = 0;
      let count = 0;
      for (const [name, value] of Object.entries(raw.headers)) {
        if (count >= MAX_HEADERS) {
          logs.push({ level: "warn", message: "Too many headers - extras ignored." });
          break;
        }
        if (!HEADER_NAME.test(name)) {
          logs.push({
            level: "warn",
            message: `Invalid header name "${name}" - ignored.`,
          });
          continue;
        }
        const text = typeof value === "string" ? value : String(value);
        if (/[\r\n]/.test(text)) {
          logs.push({
            level: "warn",
            message: `Header "${name}" contains line breaks - ignored.`,
          });
          continue;
        }
        bytes += name.length + text.length;
        if (bytes > MAX_HEADER_BYTES) {
          logs.push({ level: "warn", message: "Headers too large - extras ignored." });
          break;
        }
        headers[name] = text;
        count++;
      }
    }
  }

  return {
    ok: true,
    status,
    body: raw.body === undefined ? null : raw.body,
    headers: headers && Object.keys(headers).length ? headers : undefined,
    logs,
  };
}

const WORKER_SOURCE = String.raw`
const { parentPort, workerData } = require("node:worker_threads");
const { getQuickJS } = require(workerData.quickjsPath);

(async () => {
  let runtime;
  let context;
  try {
    const QuickJS = await getQuickJS();
    runtime = QuickJS.newRuntime();
    runtime.setMemoryLimit(workerData.memoryLimit);
    runtime.setMaxStackSize(workerData.maxStackSize);
    const deadline = Date.now() + workerData.timeoutMs;
    runtime.setInterruptHandler(() => Date.now() > deadline);
    context = runtime.newContext();

    const inputJson = JSON.stringify(workerData.input);
    const bootstrap =
      "globalThis.input = JSON.parse(" + JSON.stringify(inputJson) + ");" +
      "globalThis.__logs = [];" +
      "globalThis.console = {" +
      '  log: (...a) => __logs.push({ level: "log", message: a.map(String).join(" ") }),' +
      '  info: (...a) => __logs.push({ level: "info", message: a.map(String).join(" ") }),' +
      '  warn: (...a) => __logs.push({ level: "warn", message: a.map(String).join(" ") }),' +
      '  error: (...a) => __logs.push({ level: "error", message: a.map(String).join(" ") })' +
      "};";
    const bootstrapResult = context.evalCode(bootstrap, "bootstrap.js");
    if (bootstrapResult.error) {
      const dumped = context.dump(bootstrapResult.error);
      bootstrapResult.error.dispose();
      parentPort.postMessage({
        ok: false,
        status: 500,
        body: null,
        logs: [],
        error: "Sandbox bootstrap failed: " + String(dumped && dumped.message ? dumped.message : dumped),
      });
      return;
    }
    bootstrapResult.value.dispose();

    const wrapper =
      "(async () => {\n" +
      '  "use strict";\n' +
      "  let raw;\n" +
      "  try {\n" +
      "    raw = await (async () => {\n" +
      workerData.code +
      "\n    })();\n" +
      "  } catch (error) {\n" +
      "    return JSON.stringify({ error: String(error && error.message ? error.message : error), logs: __logs });\n" +
      "  }\n" +
      "  let status = 200;\n" +
      "  let headers;\n" +
      "  let body = raw;\n" +
      '  if (raw && typeof raw === "object" && ("status" in raw || "body" in raw || "headers" in raw)) {\n' +
      '    status = raw.status === undefined ? 200 : Number(raw.status);\n' +
      "    headers = raw.headers;\n" +
      "    body = raw.body === undefined ? null : raw.body;\n" +
      "  }\n" +
      "  try {\n" +
      "    return JSON.stringify({ status, headers, body, logs: __logs });\n" +
      "  } catch (error) {\n" +
      "    return JSON.stringify({ status, headers, body: String(body), logs: __logs });\n" +
      "  }\n" +
      "})()";

    const evalResult = context.evalCode(wrapper, "function.js");
    if (evalResult.error) {
      const dumped = context.dump(evalResult.error);
      evalResult.error.dispose();
      const message = String(dumped && dumped.message ? dumped.message : dumped);
      parentPort.postMessage({
        ok: false,
        status: /interrupted|timed out/i.test(message) ? 504 : 500,
        body: null,
        logs: [],
        error: /interrupted/i.test(message)
          ? "Function timed out after " + workerData.timeoutMs + " ms"
          : message,
      });
      return;
    }

    let handle = evalResult.value;
    for (;;) {
      const state = context.getPromiseState(handle);
      if (state.type === "fulfilled") {
        const text = context.getString(state.value);
        state.value.dispose();
        handle.dispose();
        const parsed = JSON.parse(text);
        if (parsed.error) {
          const message = String(parsed.error);
          const timedOut = /interrupted|timed out/i.test(message);
          parentPort.postMessage({
            ok: false,
            status: timedOut ? 504 : 500,
            body: null,
            logs: parsed.logs || [],
            error: timedOut
              ? "Function timed out after " + workerData.timeoutMs + " ms"
              : message,
          });
        } else {
          parentPort.postMessage({
            ok: true,
            status: parsed.status,
            body: parsed.body,
            headers: parsed.headers,
            logs: parsed.logs || [],
          });
        }
        return;
      }
      if (state.type === "rejected") {
        const dumped = context.dump(state.reason);
        state.reason.dispose();
        handle.dispose();
        const message = String(dumped && dumped.message ? dumped.message : dumped);
        parentPort.postMessage({
          ok: false,
          status: /interrupted|timed out/i.test(message) ? 504 : 500,
          body: null,
          logs: [],
          error: /interrupted|timed out/i.test(message)
            ? "Function timed out after " + workerData.timeoutMs + " ms"
            : message,
        });
        return;
      }
      if (state.type === "not-a-promise") {
        const dumped = context.dump(handle);
        handle.dispose();
        parentPort.postMessage({
          ok: false,
          status: 500,
          body: null,
          logs: [],
          error: "Function must return a value (got " + typeof dumped + ")",
        });
        return;
      }
      const jobs = runtime.executePendingJobs();
      if (jobs.error) {
        const dumped = context.dump(jobs.error);
        jobs.error.dispose();
        handle.dispose();
        const message = String(dumped && dumped.message ? dumped.message : dumped);
        parentPort.postMessage({
          ok: false,
          status: /interrupted/i.test(message) ? 504 : 500,
          body: null,
          logs: [],
          error: /interrupted/i.test(message)
            ? "Function timed out after " + workerData.timeoutMs + " ms"
            : message,
        });
        return;
      }
      if (jobs.value === 0) {
        handle.dispose();
        parentPort.postMessage({
          ok: false,
          status: 500,
          body: null,
          logs: [],
          error: "Function returned a promise that never resolves (no timers or network in the sandbox)",
        });
        return;
      }
    }
  } catch (error) {
    const message = String(error && error.message ? error.message : error);
    parentPort.postMessage({
      ok: false,
      status: /interrupted|timed out/i.test(message) ? 504 : 500,
      body: null,
      logs: [],
      error: /interrupted|timed out/i.test(message)
        ? "Function timed out after " + workerData.timeoutMs + " ms"
        : message,
    });
  } finally {
    if (context) context.dispose();
    if (runtime) runtime.dispose();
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
  const requireFromHere = createRequire(import.meta.url);
  let quickjsPath = "quickjs-emscripten";
  try {
    quickjsPath = requireFromHere.resolve("quickjs-emscripten");
  } catch {
    // résolution par le worker lui-même en dernier recours
  }

  return new Promise<SandboxResult>((resolve) => {
    let settled = false;
    const worker: WorkerType = new Worker(WORKER_SOURCE, {
      eval: true,
      workerData: {
        code,
        input,
        timeoutMs,
        quickjsPath,
        memoryLimit: 32 * 1024 * 1024,
        maxStackSize: 512 * 1024,
      },
      resourceLimits: {
        maxOldGenerationSizeMb: 64,
        maxYoungGenerationSizeMb: 16,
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
      finish(sanitizeSandboxResult(message));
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
