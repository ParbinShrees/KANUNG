import { PrismaClient } from "@prisma/client";
import { config as loadEnv } from "dotenv";
import { pathToFileURL } from "node:url";

// Indexes that Prisma cannot express for MongoDB. Safe to run many times.
export async function ensureIndexes(prisma: PrismaClient): Promise<void> {
  await prisma.$runCommandRaw({
    createIndexes: "variants",
    indexes: [
      {
        key: { barcode: 1 },
        name: "variants_barcode_unique",
        unique: true,
        // Only variants that have a barcode take part, so many can have none.
        partialFilterExpression: { barcode: { $type: "string" } },
      },
    ],
  });
}

// Run directly with `npm run db:push` (after `prisma db push`).
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  // .env is read only when run as a command, never when imported (for example by tests).
  loadEnv({ quiet: true });
  const prisma = new PrismaClient();
  ensureIndexes(prisma)
    .then(() => console.log("Extra indexes are in place."))
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
