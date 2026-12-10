import { defineConfig } from "vitest/config";

// Unit tests need nothing; *.db.test.ts and the agent eval (eval/, real Gemini) run on a throwaway database (test/db-setup.ts).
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
      {
        extends: true,
        test: {
          name: "eval",
          include: ["eval/**/*.eval.ts"],
          globalSetup: ["test/db-setup.ts"],
          setupFiles: ["test/db-env.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
});
