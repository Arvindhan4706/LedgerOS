import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:3100",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npx next start -p 3100",
    url: "http://localhost:3100/api/health",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DB_DRIVER: "pglite",
      PGLITE_DATA_DIR: ".pglite-e2e",
      NEXT_PUBLIC_APP_URL: "http://localhost:3100",
      SESSION_SECRET: "e2e-test-session-secret-key-1234567890",
      OWNER_EMAIL: "e2e-owner@ledgeros.test",
      OWNER_PASSWORD: "E2eOwner@1234",
      OWNER_NAME: "E2E Owner",
    },
  },
});

