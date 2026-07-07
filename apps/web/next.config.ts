import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@immortal/db",
    "@immortal/agent-tools",
    "@immortal/agent-runtime",
  ],
  serverExternalPackages: ["pg", "@prisma/adapter-pg"],
  turbopack: {
    root: path.resolve(process.cwd(), "../.."),
  },
};

export default nextConfig;
