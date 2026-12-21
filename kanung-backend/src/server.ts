import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/database.js";
import { pingDatabase } from "./repositories/health.repository.js";
import { checkOpenPayments } from "./services/online-payment.service.js";
import { cancelExpiredOrders } from "./services/order.service.js";
import { sendDailySummaryIfDue } from "./services/summary.service.js";

const app = createApp({
  clientUrl: env.CLIENT_URL,
  pingDatabase,
  jwtSecret: env.JWT_SECRET,
  secureCookie: env.NODE_ENV === "production",
  trustProxy: env.TRUST_PROXY,
  uploadDir: env.UPLOAD_DIR,
  proofDir: env.PROOF_DIR,
  webDir: env.WEB_DIR,
});

const server = app.listen(env.PORT, () => {
  console.log(`KANUNG API running at http://localhost:${env.PORT}/api/health`);
});

async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

// Finds eSewa and Khalti payments whose customer never came back, then cancels online orders whose stock
// hold ran out (unpaid orders, unconfirmed COD).
// shortcut: an in-process timer; fine for one server, use a scheduled job if the hosting runs several.
const expiryTimer = setInterval(() => {
  checkOpenPayments().then(() => cancelExpiredOrders()).catch((err: unknown) => console.error("Order expiry check failed", err));
}, 5 * 60_000);
expiryTimer.unref();

// The daily summary email goes out at the first check after its set time (Email settings).
const summaryTimer = setInterval(() => {
  sendDailySummaryIfDue().catch((err: unknown) => console.error("Daily summary failed", err));
}, 60_000);
summaryTimer.unref();

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
