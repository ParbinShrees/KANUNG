import type { AlertKind, PaymentMethod, Prisma, Role } from "@prisma/client";
import { prisma } from "../config/database.js";
import { sendMail } from "../lib/mailer.js";
import { ALERT_KINDS } from "./access.js";

const KIND: Record<AlertKind, { title: string; paid: boolean }> = {
  ORDER_PLACED: { title: "New online order", paid: false },
  PROOF_SENT: { title: "Bank transfer proof sent", paid: false },
  PAYMENT_APPROVED: { title: "Bank transfer approved", paid: true },
  PAYMENT_REJECTED: { title: "Bank transfer rejected", paid: false },
  COD_PAID: { title: "Cash on delivery collected", paid: true },
  POS_SALE: { title: "In-store sale", paid: true },
};

const METHOD: Record<PaymentMethod, string> = { COD: "Cash on delivery", BANK_TRANSFER: "Bank transfer", CASH: "Cash", CARD: "Card", WALLET: "Wallet / QR" };

const rupees = (paisa: number) => `Rs ${(paisa / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const alertSelect = {
  id: true,
  kind: true,
  createdAt: true,
  order: {
    select: {
      id: true,
      orderNumber: true,
      channel: true,
      paymentMethod: true,
      customerName: true,
      customerPhone: true,
      total: true,
      items: { select: { productName: true, size: true, color: true, quantity: true, unitPrice: true } },
    },
  },
} satisfies Prisma.AlertSelect;
type AlertRow = Prisma.AlertGetPayload<{ select: typeof alertSelect }>;

const shape = (alert: AlertRow) => ({ ...alert, ...KIND[alert.kind] });

function saleEmail(alert: AlertRow, clientUrl: string) {
  const { title, paid } = KIND[alert.kind];
  const { order } = alert;
  const customer = order.customerName ? `${order.customerName}${order.customerPhone ? `, ${order.customerPhone}` : ""}` : "Walk-in customer";
  const lines = order.items.map((i) => `- ${i.quantity} × ${i.productName} (${i.size}, ${i.color}): ${rupees(i.unitPrice * i.quantity)}`);
  return {
    subject: `${title}: ${order.orderNumber} (${paid ? "paid" : "not paid yet"})`,
    text: [
      `${title}: ${order.orderNumber}`,
      `Payment: ${METHOD[order.paymentMethod]}, ${paid ? "paid" : "not paid yet"}`,
      `Customer: ${customer}`,
      "Items:",
      ...lines,
      `Total: ${rupees(order.total)}`,
      "",
      `Open the order: ${clientUrl}/admin/orders/${order.id}`,
    ].join("\n"),
  };
}

export const splitAddresses = (value: string | null | undefined) => (value ?? "").split(",").map((a) => a.trim()).filter(Boolean);

/**
 * Records a sale or payment event for the back-office bell and emails it to the addresses on the
 * Email settings page. Called after the sale is saved; never throws, so email trouble never undoes a sale.
 */
export async function notifySale(kind: AlertKind, orderId: string): Promise<void> {
  try {
    const alert = await prisma.alert.create({ data: { kind, orderId }, select: alertSelect });
    const settings = await prisma.siteSettings.findUnique({ where: { key: "default" }, select: { alertEmails: true, saleEmailsOn: true } });
    if (settings && !settings.saleEmailsOn) return;
    const mail = { to: splitAddresses(settings?.alertEmails), ...saleEmail(alert, process.env.CLIENT_URL ?? "http://localhost:5173") };
    // Not awaited: the customer or cashier should not wait for Gmail.
    sendMail(mail).catch((error: unknown) => console.error("Sale email could not be sent:", error));
  } catch (error) {
    console.error("Sale alert could not be recorded:", error);
  }
}

/** The last 30 alerts this user's role may see, and how many arrived since they last opened the list. */
export async function listAlerts(user: { id: string; role: Role }) {
  const kinds = [...ALERT_KINDS[user.role]];
  const me = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { alertsSeenAt: true, createdAt: true } });
  const seen = me.alertsSeenAt ?? me.createdAt;
  const [alerts, unread] = await Promise.all([
    prisma.alert.findMany({ where: { kind: { in: kinds } }, orderBy: { createdAt: "desc" }, take: 30, select: alertSelect }),
    prisma.alert.count({ where: { kind: { in: kinds }, createdAt: { gt: seen } } }),
  ]);
  return { unread, items: alerts.map((alert) => ({ ...shape(alert), unread: alert.createdAt > seen })) };
}

export async function markAlertsSeen(userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { alertsSeenAt: new Date() } });
}

// ---- Email settings page (admins) ----

export async function getEmailSettings() {
  const settings = await prisma.siteSettings.findUnique({
    where: { key: "default" },
    select: { alertEmails: true, saleEmailsOn: true, dailySummaryOn: true, dailySummaryTime: true },
  });
  return {
    alertEmails: splitAddresses(settings?.alertEmails),
    saleEmailsOn: settings?.saleEmailsOn ?? true,
    dailySummaryOn: settings?.dailySummaryOn ?? true,
    dailySummaryTime: settings?.dailySummaryTime ?? "20:00",
    // Whether the Gmail login is in .env (never the login itself).
    smtpConfigured: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
  };
}

export async function saveEmailSettings(input: { alertEmails: string[]; saleEmailsOn: boolean; dailySummaryOn: boolean; dailySummaryTime: string }) {
  const { alertEmails, ...rest } = input;
  const data = { alertEmails: alertEmails.join(", ") || null, ...rest };
  await prisma.siteSettings.upsert({ where: { key: "default" }, update: data, create: { key: "default", storeName: "KANUNG", ...data } });
  return getEmailSettings();
}

/** Sends a short test email to the saved addresses; says whether it really went or was only printed. */
export async function sendTestEmail() {
  const { alertEmails } = await getEmailSettings();
  const result = await sendMail({
    to: alertEmails,
    subject: "KANUNG test email",
    text: "This is a test from the KANUNG back office. Sale emails and the daily summary will arrive at this address.",
  });
  return { result, to: alertEmails };
}
