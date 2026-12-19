import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/database.js";
import { pingDatabase } from "./repositories/health.repository.js";
import { cancelExpiredOrders } from "./services/order.service.js";

const app = createApp({
  clientUrl: env.CLIENT_URL,
  pingDatabase,
  jwtSecret: env.JWT_SECRET,
  secureCookie: env.NODE_ENV === "production",
  trustProxy: env.TRUST_PROXY,
  uploadDir: env.UPLOAD_DIR,
  proofDir: env.PROOF_DIR,
});

const server = app.listen(env.PORT, () => {
  console.log(`KANUNG API running at http://localhost:${env.PORT}/api/health`);
});

async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

// Cancels online orders whose stock hold ran out (unpaid bank transfers, unconfirmed COD).
// shortcut: an in-process timer; fine for one server, use a scheduled job if the hosting runs several.
const expiryTimer = setInterval(() => {
  cancelExpiredOrders().catch((err: unknown) => console.error("Order expiry check failed", err));
}, 5 * 60_000);
expiryTimer.unref();

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
