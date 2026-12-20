import { parseSeedEnv } from "../prisma/seed-env.js";
import { startTestDatabase } from "./helpers/test-database.js";

// API for the Playwright smoke test (`npm run e2e` at the root): a throwaway in-memory
// database, seeded, on port 4100. Never imports dotenv or src/config/env.ts, so the
// owner's .env and database are never used.

// Prisma loads .env by itself and does not overwrite variables that are already set: blank the
// Gmail login first, so this server prints emails and never sends real ones.
process.env.SMTP_USER = "";
process.env.SMTP_PASS = "";

const PORT = 4100;
const CLIENT_URL = "http://localhost:5174";
const JWT_SECRET = "e2e-only-jwt-secret-not-used-anywhere-else";

// Parsed before anything loads Prisma, so only the env Playwright passes is used.
const seedEnv = parseSeedEnv(process.env);
const { stop, databaseUrl } = await startTestDatabase();

// Set before the imports below: they all load the shared Prisma client, which reads DATABASE_URL.
process.env.DATABASE_URL = databaseUrl;
const { prisma } = await import("../src/config/database.js");
const { seedDatabase } = await import("../prisma/seed.js");
const { createApp } = await import("../src/app.js");
const { pingDatabase } = await import("../src/repositories/health.repository.js");

await seedDatabase(prisma, seedEnv);

const server = createApp({ clientUrl: CLIENT_URL, jwtSecret: JWT_SECRET, pingDatabase }).listen(PORT, () => {
  console.log(`e2e API on http://localhost:${PORT} (database ${databaseUrl})`);
});

async function shutdown(): Promise<void> {
  server.close();
  await prisma.$disconnect();
  await stop();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
