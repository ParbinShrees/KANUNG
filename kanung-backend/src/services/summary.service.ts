import { prisma } from "../config/database.js";
import { sendMail } from "../lib/mailer.js";
import { splitAddresses } from "./alert.service.js";
import { pendingVerifications, salesSince, startOfToday, topProducts } from "./report.service.js";

// Nepal has no daylight saving: always UTC+5:45.
const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60_000;
const rupees = (paisa: number) => `Rs ${(paisa / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Nepal date and time as "YYYY-MM-DD" and "HH:MM". */
export function nepalClock(now: Date) {
  const iso = new Date(now.getTime() + NEPAL_OFFSET_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export async function dailySummaryEmail(date: string) {
  // shortcut: "today" is the server's local day, like Reports; fine while the server runs on Nepal time.
  const since = startOfToday();
  const [sales, top, waiting] = await Promise.all([salesSince(since), topProducts(5, since), pendingVerifications()]);
  const total = sales.online.total + sales.inStore.total;
  const lines = [
    `Sales for ${date} (paid so far)`,
    "",
    `Total: ${rupees(total)}`,
    `Online: ${rupees(sales.online.total)} (${sales.online.count} orders)`,
    `In-store: ${rupees(sales.inStore.total)} (${sales.inStore.count} sales)`,
    `Items sold: ${sales.itemsSold}`,
    `Cost: ${rupees(sales.cost)}`,
    `Profit: ${rupees(sales.profit)}`,
    ...(sales.costMissing > 0 ? [`Cost missing for ${sales.costMissing} items, not counted in cost or profit.`] : []),
    "",
    "Top products today:",
    ...(top.length ? top.map((p) => `- ${p.productName} (${p.productCode}): ${p.quantity} sold, ${rupees(p.revenue)}`) : ["- No sales yet"]),
    "",
    `Bank transfers waiting to be checked: ${waiting}`,
    "",
    `Reports: ${process.env.CLIENT_URL ?? "http://localhost:5173"}/admin/reports`,
  ];
  return { subject: `KANUNG daily summary ${date}: ${rupees(total)}`, text: lines.join("\n") };
}

/**
 * Sends today's summary once, at the first call after the set time. Called every minute.
 * The date is claimed in the database first, so two calls (or two servers) never both send.
 */
export async function sendDailySummaryIfDue(now = new Date()): Promise<boolean> {
  const settings = await prisma.siteSettings.findUnique({
    where: { key: "default" },
    select: { alertEmails: true, dailySummaryOn: true, dailySummaryTime: true, dailySummarySent: true },
  });
  const { date, time } = nepalClock(now);
  if (!settings?.dailySummaryOn || time < settings.dailySummaryTime || settings.dailySummarySent === date) return false;
  const claimed = await prisma.siteSettings.updateMany({
    where: { key: "default", OR: [{ dailySummarySent: null }, { dailySummarySent: { not: date } }] },
    data: { dailySummarySent: date },
  });
  if (claimed.count === 0) return false;
  await sendMail({ to: splitAddresses(settings.alertEmails), ...(await dailySummaryEmail(date)) });
  return true;
}
