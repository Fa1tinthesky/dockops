import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output copies only the files the server needs: small Docker image, no node_modules install at runtime.
  output: "standalone",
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
