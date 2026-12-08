import { defineConfig } from "vitest/config";

// Two projects: unit tests need nothing; *.db.test.ts run against a throwaway database (test/db-setup.ts).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.db.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          include: ["src/**/*.db.test.ts"],
          globalSetup: ["test/db-setup.ts"],
          setupFiles: ["test/db-env.ts"],
          fileParallelism: false, // files share one database; one at a time keeps them from racing
        },
      },
    ],
  },
});
