// Creates dockops_api_test next to the database in DATABASE_URL, migrates and seeds it with the same scripts
// as make migrate / make seed, and drops it afterwards. Dev data is never touched. Needs psql on PATH.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { TestProject } from "vitest/node";

const TEST_DB = "dockops_api_test";
const root = fileURLToPath(new URL("../../../", import.meta.url));

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

export default function setup(project: TestProject) {
  const adminUrl = process.env.DATABASE_URL;
  if (!adminUrl) {
    throw new Error(
      "set DATABASE_URL, e.g. postgres://dockops:dockops@localhost:5433/dockops (role needs CREATEDB)",
    );
  }
  const url = new URL(adminUrl);
  url.pathname = `/${TEST_DB}`;
  const testUrl = url.toString();

  const env = { ...process.env, PGOPTIONS: "-c client_min_messages=warning" };
  const psql = (db: string, ...args: string[]) =>
    execFileSync(
      "psql",
      ["-d", db, "-X", "-q", "-v", "ON_ERROR_STOP=1", ...args],
      { env, stdio: "inherit" },
    );
  const drop = () =>
    psql(adminUrl, "-c", `drop database if exists ${TEST_DB} with (force)`);

  drop();
  psql(adminUrl, "-c", `create database ${TEST_DB}`);
  execFileSync(
    "sh",
    [`${root}infra/db/migrate.sh`, `${root}supabase/migrations`],
    {
      env: { ...env, DATABASE_URL: testUrl },
      stdio: ["ignore", "ignore", "inherit"],
    },
  );
  psql(testUrl, "--single-transaction", "-f", `${root}supabase/seed.sql`);

  project.provide("databaseUrl", testUrl);
  return drop;
}
