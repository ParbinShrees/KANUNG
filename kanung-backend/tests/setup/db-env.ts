import { inject } from "vitest";

// Runs in each test worker before the test file is loaded, so the app's Prisma client
// (src/config/database.ts) connects to the throwaway database and nothing else.
const databaseUrl = inject("databaseUrl");
process.env.DATABASE_URL = databaseUrl;
process.env.KANUNG_TEST_DATABASE_URL = databaseUrl;
