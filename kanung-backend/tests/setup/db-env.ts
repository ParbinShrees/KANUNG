import { inject } from "vitest";

// Runs in each test worker before the test file is loaded, so the app's Prisma client
// (src/config/database.ts) connects to the throwaway database and nothing else.
const databaseUrl = inject("databaseUrl");
process.env.DATABASE_URL = databaseUrl;
process.env.KANUNG_TEST_DATABASE_URL = databaseUrl;
// Prisma loads .env but keeps what is already set: tests never see the owner's payment keys or live mode.
Object.assign(process.env, { PAYMENTS_MODE: "test", ESEWA_PRODUCT_CODE: "", ESEWA_SECRET_KEY: "", KHALTI_SECRET_KEY: "" });
