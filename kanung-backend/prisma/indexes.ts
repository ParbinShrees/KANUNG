import { PrismaClient } from "@prisma/client";
import { config as loadEnv } from "dotenv";
import { pathToFileURL } from "node:url";

// Indexes that Prisma cannot express for MongoDB, plus backfills for fields added
// after data already existed. Safe to run many times.
export async function ensureIndexes(prisma: PrismaClient): Promise<void> {
  // Task 3 added reservedQuantity and availableQuantity to variants. Older variants get
  // nothing reserved and everything available. Variants that have the fields are skipped.
  await prisma.$runCommandRaw({
    update: "variants",
    updates: [
      {
        q: { availableQuantity: { $exists: false } },
        u: [{ $set: { reservedQuantity: 0, availableQuantity: "$stockQuantity" } }],
        multi: true,
      },
    ],
  });

  // Staff login added User.active. Users stored before that are active.
  await prisma.$runCommandRaw({
    update: "users",
    updates: [{ q: { active: { $exists: false } }, u: { $set: { active: true } }, multi: true }],
  });

  // Login follow-ups added sessionVersion and mustChangePassword. Existing users start at
  // version 0 and are not forced to change their password.
  await prisma.$runCommandRaw({
    update: "users",
    updates: [
      { q: { sessionVersion: { $exists: false } }, u: { $set: { sessionVersion: 0 } }, multi: true },
      { q: { mustChangePassword: { $exists: false } }, u: { $set: { mustChangePassword: false } }, multi: true },
    ],
  });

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
