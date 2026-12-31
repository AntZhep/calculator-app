import { defineConfig, devices } from "@playwright/test";

const origin = "http://localhost:8080";

export default defineConfig({
  fullyParallel: true,
  forbidOnly: true,
  reporter: "list",
  use: { baseURL: origin, trace: "retain-on-failure" },
  // `make e2e` builds both. An older server left on the port would hide the current code.
  webServer: {
    command: "../backend/bin/server",
    env: { STATIC_DIR: "../frontend/dist" },
    url: `${origin}/healthz`,
    reuseExistingServer: false,
  },
  projects: [
    {
      name: "desktop",
      testMatch: ["expressions.spec.ts", "paste.spec.ts"],
      use: { ...devices["Desktop Chrome"] },
    },
    { name: "phone", testMatch: "expressions.spec.ts", use: { ...devices["Pixel 7"] } },
    { name: "api", testMatch: "api.spec.ts" },
  ],
});
