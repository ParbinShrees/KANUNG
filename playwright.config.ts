import { defineConfig } from "@playwright/test";
import { SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD } from "./e2e/constants";

// `npm run e2e`: starts its own API (port 4100, in-memory database) and Vite (port 5174),
// never the dev servers on 4000/5173, and runs the smoke test in e2e/.
export default defineConfig({
  // The one smoke test signs in several users; a cold dev server can take ~27s, close to the 30s default.
  timeout: 60_000,
  testDir: "e2e",
  workers: 1,
  // The spec changes passwords on a server seeded once, so a retry would fail at its first sign-in.
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:5174",
    trace: "retain-on-failure",
    // Locally the installed Chrome; CI installs Playwright's Chromium.
    channel: process.env.CI ? undefined : "chrome",
  },
  webServer: [
    {
      command: "npm run e2e:server -w kanung-backend",
      url: "http://localhost:4100/api/health",
      env: { SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD },
      reuseExistingServer: false,
      timeout: 300_000, // the first run downloads a MongoDB binary
      stdout: "pipe",
    },
    {
      command: "npm run dev -w kanung-frontend -- --port 5174 --strictPort",
      url: "http://localhost:5174",
      env: { VITE_API_URL: "http://localhost:4100" },
      reuseExistingServer: false,
    },
  ],
});
