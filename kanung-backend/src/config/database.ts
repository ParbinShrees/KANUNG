import { PrismaClient } from "@prisma/client";

// One shared client for the whole API. Only repositories should import this.
export const prisma = new PrismaClient();
