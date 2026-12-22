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
    // bcrypt (cost 12) + SQLite sur machine lente : 5 s par défaut est trop court.
    testTimeout: 20_000,
  },
});
