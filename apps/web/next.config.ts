import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(process.cwd(), "..", ".."),
  // Le driver PostgreSQL reste un module Node natif (pool de connexions).
  serverExternalPackages: ["pg", "quickjs-emscripten"],
};

export default nextConfig;
