import { prisma } from "../config/database.js";

// All database access goes through repositories.
export async function pingDatabase(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}
