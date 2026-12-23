import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const webDir = fileURLToPath(new URL("./apps/web", import.meta.url));

export default defineConfig({
  resolve: {
    // Même alias que apps/web/tsconfig.json ("@/*" → apps/web)
    alias: { "@": webDir },
  },
  test: {
    include: [
      "packages/*/src/**/*.test.{ts,tsx}",
      "apps/web/lib/**/*.test.ts",
    ],
    environment: "node",
    // bcrypt (cost 12) + SQLite + workers WASM sur machine chargée :
    // 5 s par défaut est trop court, 20 s peut l'être sous forte parallélisation.
    testTimeout: 30_000,
    // Les tests sandbox/SQL démarrent des workers Node : trop de fichiers en
    // parallèle affame la machine et provoque des timeouts aléatoires.
    maxWorkers: 8,
  },
});
