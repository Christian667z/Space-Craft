import { defineConfig, mergeConfig } from "vitest/config";
import base from "./vitest.config";

/**
 * Rejoue toute la suite sur le driver PostgreSQL (PGlite, PostgreSQL réel
 * compilé en WASM) : `pnpm test:postgres`.
 */
export default mergeConfig(
  base,
  defineConfig({
    test: {
      env: { SPACECRAFT_TEST_DRIVER: "postgres" },
      // PGlite (PostgreSQL en WASM) est plus lent qu'un serveur natif,
      // surtout quand toute la suite tourne en parallèle.
      testTimeout: 60_000,
      // Parallélisme réduit : 18 instances WASM simultanées saturent la machine.
      maxWorkers: 2,
    },
  }),
);
