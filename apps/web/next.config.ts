import path from "node:path";

import type { NextConfig } from "next";

// The web app imports types from services/api/src (`@api/*`, type-only since Hour 3: data goes
// through the PublicApi Receiver over Graft A), so Turbopack's root is the repository root.
const repoRoot = path.join(__dirname, "..", "..");

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Graft A runs in the Node.js server runtime only and is loaded by Node, not bundled
  // (it opens a WebSocket to the public Gateway; Gate 1 spike 5).
  serverExternalPackages: ["@graft/npm-civicsignal-public-api_rh4k6r", "hypertube-nodejs-sdk"],
  partialPrefetching: true,
  outputFileTracingRoot: repoRoot,
  turbopack: {
    root: repoRoot,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
