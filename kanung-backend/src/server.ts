import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/database.js";
import { pingDatabase } from "./repositories/health.repository.js";

const app = createApp({
  clientUrl: env.CLIENT_URL,
  pingDatabase,
  jwtSecret: env.JWT_SECRET,
  secureCookie: env.NODE_ENV === "production",
  trustProxy: env.TRUST_PROXY,
  uploadDir: env.UPLOAD_DIR,
});

const server = app.listen(env.PORT, () => {
  console.log(`KANUNG API running at http://localhost:${env.PORT}/api/health`);
});

async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
