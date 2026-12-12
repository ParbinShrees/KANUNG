import { prisma } from "../config/database.js";

// All database access goes through repositories, so MySQL later means changing this layer only.
export async function pingDatabase(): Promise<void> {
  await prisma.$runCommandRaw({ ping: 1 });
}
