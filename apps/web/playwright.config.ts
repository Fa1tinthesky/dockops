import { defineConfig } from "@playwright/test";

// End-to-end tests in the installed Chrome (no browser download) against the production build on a
// throwaway database; e2e/start-server.sh sets both up. Run with make e2e.
export default defineConfig({
  testDir: "e2e",
  workers: 1, // the tests share one database
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "sh e2e/start-server.sh",
    url: "http://127.0.0.1:3100/readyz",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
