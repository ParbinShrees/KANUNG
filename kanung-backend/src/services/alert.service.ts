import type { AlertKind, PaymentMethod, Prisma, Role } from "@prisma/client";
import { prisma } from "../config/database.js";
import { badge, button, details, esc, layout, nepalTime, rupees, section, table } from "../lib/email-html.js";
import { mailConfigured, sendMail } from "../lib/mailer.js";
import { ALERT_KINDS } from "./access.js";

const KIND: Record<AlertKind, { title: string; paid: boolean }> = {
  ORDER_PLACED: { title: "New online order", paid: false },
  PROOF_SENT: { title: "Payment proof sent", paid: false },
  PAYMENT_APPROVED: { title: "Payment approved", paid: true },
  PAYMENT_REJECTED: { title: "Payment rejected", paid: false },
  COD_PAID: { title: "Cash on delivery collected", paid: true },
  POS_SALE: { title: "In-store sale", paid: true },
};

const METHOD: Record<PaymentMethod, string> = { COD: "Cash on delivery", BANK_TRANSFER: "Bank transfer", FONEPAY: "Fonepay", CASH: "Cash", CARD: "Card", WALLET: "Wallet / QR" };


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

// The order as the sale email's receipt shows it (more than the bell list needs).
const receiptSelect = {
  id: true,
  orderNumber: true,
  channel: true,
  paymentMethod: true,
  customerName: true,
  customerPhone: true,
  customerEmail: true,
  shippingAddress: true,
  shippingCity: true,
  subtotal: true,
  discount: true,
  discountCode: true,
  total: true,
  createdAt: true,
  cashier: { select: { name: true } },
  items: { select: { productName: true, sku: true, size: true, color: true, quantity: true, unitPrice: true } },
} satisfies Prisma.OrderSelect;
export type ReceiptOrder = Prisma.OrderGetPayload<{ select: typeof receiptSelect }>;
type Store = { name: string; phone?: string | null; address?: string | null };

const TONE: Record<AlertKind, "good" | "wait" | "bad"> = {
  ORDER_PLACED: "wait",
  PROOF_SENT: "wait",
  PAYMENT_APPROVED: "good",
  PAYMENT_REJECTED: "bad",
  COD_PAID: "good",
  POS_SALE: "good",
};

/** The sale email: a receipt of the order, with what happened and whether it is paid. */
export function saleEmail(kind: AlertKind, order: ReceiptOrder, store: Store, clientUrl: string) {
  const { title, paid } = KIND[kind];
  const status = kind === "PAYMENT_REJECTED" ? "Rejected" : paid ? "Paid" : "Not paid yet";
  const when = nepalTime(order.createdAt);
  const customer = order.customerName ? `${order.customerName}${order.customerPhone ? `, ${order.customerPhone}` : ""}` : "Walk-in customer";
  const address = [order.shippingAddress, order.shippingCity].filter(Boolean).join(", ");
  const link = `${clientUrl}/admin/orders/${order.id}`;
  const count = order.items.reduce((sum, i) => sum + i.quantity, 0);
  const totals: [string, string][] = [
    ...(order.discount > 0 ? ([["Subtotal", rupees(order.subtotal)], [order.discountCode ? `Discount (${order.discountCode})` : "Discount", `− ${rupees(order.discount)}`]] as [string, string][]) : []),
    ["Total", rupees(order.total)],
  ];

  const html = layout({
    preheader: `${order.orderNumber} · ${rupees(order.total)} · ${status} · ${customer}`,
    store,
    heading: title,
    sub: `Receipt ${order.orderNumber} · ${when}`,
    aside: badge(status, TONE[kind]),
    sections: [
      section(
        `${count} ${count === 1 ? "item" : "items"}`,
        table(
          ["Item", "Qty", "Price", "Amount"],
          order.items.map((i) => [
            `${esc(i.productName)}<div style="color:#78716c;font-size:12px;margin-top:2px">${esc(i.size)} · ${esc(i.color)} · ${esc(i.sku)}</div>`,
            esc(i.quantity),
            esc(rupees(i.unitPrice)),
            esc(rupees(i.unitPrice * i.quantity)),
          ]),
          totals,
        ),
      ),
      section(
        "Details",
        details([
          ["Sold", order.channel === "IN_STORE" ? "In store" : "Online"],
          ["Payment", `${METHOD[order.paymentMethod]} · ${status}`],
          ["Customer", customer],
          ["Email", order.customerEmail],
          ["Deliver to", address],
          ["Cashier", order.cashier?.name],
        ]),
      ),
    ],
    action: button("Open the order", link),
  });

  const text = [
    `${title}: ${order.orderNumber} (${when})`,
    `Payment: ${METHOD[order.paymentMethod]}, ${status.toLowerCase()}`,
    `Customer: ${customer}`,
    ...(address ? [`Deliver to: ${address}`] : []),
    ...(order.cashier ? [`Cashier: ${order.cashier.name}`] : []),
    "",
    ...order.items.map((i) => `${i.quantity} × ${i.productName} (${i.size}, ${i.color})  ${rupees(i.unitPrice)} each  ${rupees(i.unitPrice * i.quantity)}`),
    ...totals.map(([label, value]) => `${label}: ${value}`),
    "",
    `Open the order: ${link}`,
  ].join("\n");

  return { subject: `${title}: ${order.orderNumber} · ${rupees(order.total)} (${status.toLowerCase()})`, text, html };
}

export const splitAddresses = (value: string | null | undefined) => (value ?? "").split(",").map((a) => a.trim()).filter(Boolean);

/**
 * Records a sale or payment event for the back-office bell and emails it to the addresses on the
 * Email settings page. Called after the sale is saved; never throws, so email trouble never undoes a sale.
 */
export async function notifySale(kind: AlertKind, orderId: string): Promise<void> {
  try {
    await prisma.alert.create({ data: { kind, orderId } });
    const settings = await prisma.siteSettings.findUnique({
      where: { key: "default" },
      select: { alertEmails: true, saleEmailsOn: true, storeName: true, contactPhone: true, address: true },
    });
    if (settings && !settings.saleEmailsOn) return;
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, select: receiptSelect });
    const store = { name: settings?.storeName ?? "KANUNG", phone: settings?.contactPhone, address: settings?.address };
    const mail = { to: splitAddresses(settings?.alertEmails), ...saleEmail(kind, order, store, process.env.CLIENT_URL ?? "http://localhost:5173") };
    // Not awaited: the customer or cashier should not wait for Gmail.
    sendMail(mail).catch((error: unknown) => console.error("Sale email could not be sent:", error));
  } catch (error) {
    console.error("Sale alert could not be recorded:", error);
  }
}

/**
 * Emails the Email settings addresses about each item of a sale that is now at or below its low-stock level, once per
 * item until it is restocked (the mark is claimed with a conditional update, so two sales at once send one email).
 * Called after the sale is saved; never throws and does not wait for Gmail, so email trouble never stops a sale.
 */
export async function emailLowStock(variantIds: string[]): Promise<void> {
  try {
    const settings = await prisma.siteSettings.findUnique({
      where: { key: "default" },
      select: { alertEmails: true, lowStockEmailsOn: true, storeName: true, contactPhone: true, address: true },
    });
    const to = splitAddresses(settings?.alertEmails);
    if (!(settings?.lowStockEmailsOn ?? true) || to.length === 0) return; // nobody to tell: keep the item unmarked
    const variants = await prisma.variant.findMany({
      where: { id: { in: [...new Set(variantIds)] }, lowStockAlertedAt: null, product: { status: { not: "ARCHIVED" } } },
      select: { id: true, sku: true, size: true, color: true, availableQuantity: true, lowStockThreshold: true, product: { select: { id: true, name: true } } },
    });
    const store = { name: settings?.storeName ?? "KANUNG", phone: settings?.contactPhone, address: settings?.address };
    const clientUrl = process.env.CLIENT_URL ?? "http://localhost:5173";
    for (const v of variants.filter((x) => x.availableQuantity <= x.lowStockThreshold)) {
      const claimed = await prisma.variant.updateMany({ where: { id: v.id, lowStockAlertedAt: null }, data: { lowStockAlertedAt: new Date() } });
      if (claimed.count === 0) continue;
      const item = `${v.product.name} (${v.size}, ${v.color})`;
      const left = Math.max(0, v.availableQuantity);
      const title = left === 0 ? "Out of stock" : "Low stock";
      const link = `${clientUrl}/admin/products/${v.product.id}`;
      const line = left === 0 ? "Nothing is left to sell." : `${left} left to sell; its low-stock level is ${v.lowStockThreshold}.`;
      sendMail({
        to,
        subject: `${title}: ${item}, ${left} left`,
        text: `${title}: ${item}, SKU ${v.sku}. ${line}\nYou get this once until the item is restocked.\n\nAdd stock: ${link}\n`,
        html: layout({
          preheader: `${item}: ${line}`,
          store,
          heading: `${title}: ${item}`,
          sub: `${line} You get this once until the item is restocked.`,
          aside: badge(`${left} left`, left === 0 ? "bad" : "wait"),
          sections: [details([["SKU", v.sku], ["Left to sell", String(left)], ["Low-stock level", String(v.lowStockThreshold)]])],
          action: button("Add stock", link),
        }),
      }).catch((error: unknown) => console.error("Low-stock email could not be sent:", error));
    }
  } catch (error) {
    console.error("Low-stock email could not be prepared:", error);
  }
}

// What the customer is told when their order moves a step: [subject words, heading, line under it].
const CUSTOMER_STEP: Record<string, [string, string, string]> = {
  CONFIRMED: ["confirmed", "Your order is confirmed", "We are getting it ready."],
  PACKED: ["packed", "Your order is packed", "It goes out with the next delivery."],
  SHIPPED: ["on its way", "Your order is on its way", "It is with the delivery person now."],
  DELIVERED: ["delivered", "Your order is delivered", "Thank you for shopping with us."],
  CANCELLED: ["cancelled", "Your order is cancelled", "Call us if this is a mistake or if you have already paid."],
};

/**
 * Emails the customer that their order moved a step, when they gave an address. Called after the change is saved;
 * never throws and does not wait for Gmail, so email trouble never stops a status change.
 */
export async function emailCustomerStep(orderId: string): Promise<void> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { orderNumber: true, customerName: true, customerEmail: true, orderStatus: true, packedAt: true },
    });
    const step = order && CUSTOMER_STEP[order.orderStatus === "CONFIRMED" && order.packedAt ? "PACKED" : order.orderStatus];
    if (!order?.customerEmail || !step) return;
    const settings = await prisma.siteSettings.findUnique({ where: { key: "default" }, select: { storeName: true, contactPhone: true, address: true } });
    const store = { name: settings?.storeName ?? "KANUNG", phone: settings?.contactPhone, address: settings?.address };
    const [words, heading, line] = step;
    const link = `${process.env.CLIENT_URL ?? "http://localhost:5173"}/order/${encodeURIComponent(order.orderNumber)}`;
    const hello = order.customerName ? `Hello ${order.customerName}, ` : "";
    sendMail({
      to: [order.customerEmail],
      subject: `${store.name}: order ${order.orderNumber} ${words}`,
      text: `${hello}${heading.toLowerCase()} (order ${order.orderNumber}). ${line}\n\nTrack your order with the phone number you used at checkout:\n${link}\n`,
      html: layout({ preheader: `${heading}. ${line}`, store, heading, sub: `${hello}order ${order.orderNumber}. ${line}`, sections: [], action: button("Track your order", link) }),
    }).catch((error: unknown) => console.error("Customer order email could not be sent:", error));
  } catch (error) {
    console.error("Customer order email could not be prepared:", error);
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
    select: { alertEmails: true, saleEmailsOn: true, lowStockEmailsOn: true, dailySummaryOn: true, dailySummaryTime: true },
  });
  return {
    alertEmails: splitAddresses(settings?.alertEmails),
    saleEmailsOn: settings?.saleEmailsOn ?? true,
    lowStockEmailsOn: settings?.lowStockEmailsOn ?? true,
    dailySummaryOn: settings?.dailySummaryOn ?? true,
    dailySummaryTime: settings?.dailySummaryTime ?? "20:00",
    // Whether the shop can send email (Gmail login or the Apps Script relay is set up; never the login itself).
    smtpConfigured: mailConfigured(),
  };
}

export async function saveEmailSettings(input: { alertEmails: string[]; saleEmailsOn: boolean; lowStockEmailsOn: boolean; dailySummaryOn: boolean; dailySummaryTime: string }) {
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
