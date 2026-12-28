import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output copies only the files the server needs: small Docker image, no node_modules install at runtime.
  output: "standalone",
  // A hostile page could otherwise load the console in an invisible frame and trick the operator into clicking
  // Approve. That click comes from our own origin, so the Origin check on writes would let it through.
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "X-Frame-Options", value: "DENY" },
      ],
    },
  ],
  // next dev would otherwise write AGENTS.md (instructions for AI coding agents, incl. upgrade nudges).
  // Dependency upgrades here are deliberate and reviewed (release-age floor, Dependabot), so keep it off.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
