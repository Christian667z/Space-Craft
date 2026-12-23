import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(process.cwd(), "..", ".."),
  // Permet de builder à côté d'un serveur de dev (dossiers .next distincts).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Le driver PostgreSQL reste un module Node natif (pool de connexions).
  serverExternalPackages: ["pg", "quickjs-emscripten"],
};

export default nextConfig;
