import type { PrismaClient } from "@prisma/client";
import { clearDatabase } from "../../prisma/clear.js";

// Deletes all data, but only in the throwaway test database, never a real one.
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  const testUrl = process.env.KANUNG_TEST_DATABASE_URL;
  if (!testUrl || process.env.DATABASE_URL !== testUrl || !testUrl.includes("/kanung_test")) {
    throw new Error("Database tests must run through `npm run test:db`, which starts a throwaway database.");
  }
  await clearDatabase(prisma);
}
