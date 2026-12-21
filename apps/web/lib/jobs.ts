/**
 * File de tâches simple, en mémoire, pour sortir les traitements lourds
 * (génération de miniatures…) du cycle de requête HTTP.
 *
 * - En local / serveur Node : les tâches tournent après la réponse.
 * - En production serverless : la queue en mémoire n'est pas durable ;
 *   remplacer par un vrai runner (Vercel Cron, QStash, Inngest…).
 */
type Job = () => Promise<unknown> | unknown;

const queue: Job[] = [];
let running = false;

async function run(): Promise<void> {
  if (running) return;
  running = true;
  try {
    while (queue.length > 0) {
      const job = queue.shift();
      if (!job) continue;
      try {
        await job();
      } catch (error) {
        console.error("[jobs] task failed", error);
      }
    }
  } finally {
    running = false;
  }
}

/** Ajoute une tâche et la lance en arrière-plan (jamais bloquant). */
export function enqueue(job: Job): void {
  queue.push(job);
  setImmediate(() => {
    void run();
  });
}

/** Pour les tests : attend la fin de la file. */
export async function drainJobs(): Promise<void> {
  await run();
}
