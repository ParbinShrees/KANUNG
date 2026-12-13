import { defineConfig } from "vitest/config";

// Two groups of tests:
// - unit: no database, fast (`npm run test:unit`).
// - db:   files named *.db.test.ts, run against a throwaway MySQL in Docker that is
//         started once and removed afterwards (`npm run test:db`). Needs Docker running.
// `npm test` runs both. The owner's own database is never used.
export default defineConfig({
  test: {
    // `npm run test:coverage`: line coverage of the app code (src/) across both groups.
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/server.ts"],
      reporter: ["text-summary", "json-summary"],
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/**/*.test.ts"],
          exclude: ["tests/**/*.db.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          include: ["tests/**/*.db.test.ts"],
          globalSetup: ["tests/setup/db-global.ts"],
          setupFiles: ["tests/setup/db-env.ts"],
          // All db test files share one database, so they run one after another.
          fileParallelism: false,
          // The first run pulls the MySQL image (cached afterwards); the container itself
          // can take a few seconds to accept connections.
          hookTimeout: 300_000,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
