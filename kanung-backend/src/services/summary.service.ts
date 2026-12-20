import { prisma } from "../config/database.js";
import { button, esc, layout, rupees, section, stats, table } from "../lib/email-html.js";
import { sendMail } from "../lib/mailer.js";
import { splitAddresses } from "./alert.service.js";
import { pendingVerifications, salesSince, startOfToday, topProducts } from "./report.service.js";

// Nepal has no daylight saving: always UTC+5:45.
const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60_000;

/** Nepal date and time as "YYYY-MM-DD" and "HH:MM". */
export function nepalClock(now: Date) {
  const iso = new Date(now.getTime() + NEPAL_OFFSET_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

type Store = { name: string; phone?: string | null; address?: string | null };

export async function dailySummaryEmail(date: string, store: Store = { name: "KANUNG" }) {
  // shortcut: "today" is the server's local day, like Reports; fine while the server runs on Nepal time.
  const since = startOfToday();
  const [sales, top, waiting] = await Promise.all([salesSince(since), topProducts(5, since), pendingVerifications()]);
  const total = sales.online.total + sales.inStore.total;
  const orders = sales.online.count + sales.inStore.count;
  const reports = `${process.env.CLIENT_URL ?? "http://localhost:5173"}/admin/reports`;
  const missing = sales.costMissing > 0 ? `Cost missing for ${sales.costMissing} ${sales.costMissing === 1 ? "item" : "items"}, not counted in cost or profit.` : "";
  const day = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  const html = layout({
    preheader: `${rupees(total)} from ${orders} ${orders === 1 ? "sale" : "sales"} · profit ${rupees(sales.profit)}`,
    store,
    heading: rupees(total),
    sub: `Sales paid so far on ${day}`,
    sections: [
      section(
        "Today",
        stats([
          [`Online (${sales.online.count})`, rupees(sales.online.total)],
          [`In store (${sales.inStore.count})`, rupees(sales.inStore.total)],
          ["Items sold", String(sales.itemsSold)],
          ["Cost", rupees(sales.cost)],
          ["Profit", rupees(sales.profit)],
          ["Transfers to check", String(waiting)],
        ]) + (missing ? `<div style="margin-top:4px;color:#92400e;font-size:12px">${esc(missing)}</div>` : ""),
      ),
      section(
        "Top products today",
        top.length
          ? table(
              ["Product", "Sold", "Revenue"],
              top.map((p) => [`${esc(p.productName)}<div style="color:#78716c;font-size:12px;margin-top:2px">${esc(p.productCode)}</div>`, esc(p.quantity), esc(rupees(p.revenue))]),
            )
          : `<div style="font-size:14px;color:#78716c">No sales yet today.</div>`,
      ),
    ],
    action: button("Open Reports", reports),
  });

  const text = [
    `Sales for ${day} (paid so far)`,
    "",
    `Total: ${rupees(total)}`,
    `Online: ${rupees(sales.online.total)} (${sales.online.count} orders)`,
    `In-store: ${rupees(sales.inStore.total)} (${sales.inStore.count} sales)`,
    `Items sold: ${sales.itemsSold}`,
    `Cost: ${rupees(sales.cost)}`,
    `Profit: ${rupees(sales.profit)}`,
    ...(missing ? [missing] : []),
    "",
    "Top products today:",
    ...(top.length ? top.map((p) => `- ${p.productName} (${p.productCode}): ${p.quantity} sold, ${rupees(p.revenue)}`) : ["- No sales yet"]),
    "",
    `Bank transfers waiting to be checked: ${waiting}`,
    "",
    `Reports: ${reports}`,
  ].join("\n");

  return { subject: `${store.name} daily summary ${date}: ${rupees(total)}`, text, html };
}

/**
 * Sends today's summary once, at the first call after the set time. Called every minute.
 * The date is claimed in the database first, so two calls (or two servers) never both send.
 */
export async function sendDailySummaryIfDue(now = new Date()): Promise<boolean> {
  const settings = await prisma.siteSettings.findUnique({
    where: { key: "default" },
    select: { alertEmails: true, dailySummaryOn: true, dailySummaryTime: true, dailySummarySent: true, storeName: true, contactPhone: true, address: true },
  });
  const { date, time } = nepalClock(now);
  if (!settings?.dailySummaryOn || time < settings.dailySummaryTime || settings.dailySummarySent === date) return false;
  const claimed = await prisma.siteSettings.updateMany({
    where: { key: "default", OR: [{ dailySummarySent: null }, { dailySummarySent: { not: date } }] },
    data: { dailySummarySent: date },
  });
  if (claimed.count === 0) return false;
  const store = { name: settings.storeName, phone: settings.contactPhone, address: settings.address };
  await sendMail({ to: splitAddresses(settings.alertEmails), ...(await dailySummaryEmail(date, store)) });
  return true;
}
