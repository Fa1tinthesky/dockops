import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output copies only the files the server needs: small Docker image, no node_modules install at runtime.
  output: "standalone",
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
