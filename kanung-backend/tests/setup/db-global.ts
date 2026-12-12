import { exec } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { PrismaClient } from "@prisma/client";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { TestProject } from "vitest/node";
import { ensureIndexes } from "../../prisma/indexes.js";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

const backendDir = fileURLToPath(new URL("../..", import.meta.url));

// Starts a single-node replica set in memory (transactions need a replica set) and
// creates the same collections and indexes as the real database.
export default async function setup(project: TestProject) {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  const databaseUrl = replSet.getUri("kanung_test");

  // Must be async: a blocking execSync stops this process from reading mongod's log
  // output, mongod then stalls on a full pipe, and prisma waits for it forever.
  const { stdout: output } = await promisify(exec)("npx prisma db push --skip-generate", {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  // Stop if Prisma ever reports a database other than the throwaway one.
  if (!output.includes('"kanung_test"')) {
    await replSet.stop();
    throw new Error(`prisma db push did not target the test database:\n${output}`);
  }

  const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  await ensureIndexes(prisma);
  await prisma.$disconnect();

  project.provide("databaseUrl", databaseUrl);

  return async () => {
    await replSet.stop();
  };
}
