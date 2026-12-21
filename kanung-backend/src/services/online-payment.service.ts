import type { OnlinePayment } from "@prisma/client";
import { prisma } from "../config/database.js";
import { AppError } from "../lib/app-error.js";
import { askEsewa, askKhalti, esewaPage, khaltiPage, walletsOn, type PayPage, type Wallet, type WalletAnswer } from "../lib/wallets.js";
import { inTransaction } from "../repositories/transaction.js";
import { notifySale } from "./alert.service.js";
import { commitHeldStock } from "./stock.service.js";

/** Starts one try at paying an order and says where to send the customer. */
export async function startWalletPayment(order: { id: string; orderNumber: string; total: number }, provider: Wallet, clientUrl: string): Promise<PayPage> {
  if (!walletsOn().includes(provider)) throw new AppError(409, "CONFLICT", "This way to pay is not available right now. Please call us.");
  const returnUrl = `${clientUrl}/order/${order.orderNumber}`;
  const data = { orderId: order.id, provider, amount: order.total };
  if (provider === "ESEWA") {
    const { id } = await prisma.onlinePayment.create({ data });
    return esewaPage({ id, amount: order.total, returnUrl });
  }
  const { pidx, ...page } = await khaltiPage({ amount: order.total, orderNumber: order.orderNumber, returnUrl, websiteUrl: clientUrl }).catch((err: unknown) => {
    console.error("Khalti payment could not be started:", err);
    throw new AppError(503, "SERVICE_UNAVAILABLE", "We could not reach Khalti. Your order is saved; please try to pay again in a minute.");
  });
  await prisma.onlinePayment.create({ data: { ...data, pidx } });
  return page;
}

/**
 * Records money the provider confirmed. All or nothing: the try is claimed, the order becomes paid and
 * confirmed, and its held stock goes out. Money that fits no payable order is flagged for staff.
 */
async function settle(payment: OnlinePayment, answer: Extract<WalletAnswer, { state: "paid" }>) {
  const alert = await inTransaction(async (db) => {
    // Only one request can claim the try, so returning twice never counts twice.
    const claimed = await db.onlinePayment.updateMany({ where: { id: payment.id, status: "STARTED" }, data: { status: "PAID", transactionId: answer.transactionId } });
    if (claimed.count === 0) return null;
    if (answer.amount === payment.amount) {
      const paid = await db.order.updateMany({
        where: { id: payment.orderId, total: payment.amount, orderStatus: "PENDING", paymentStatus: "UNPAID" },
        data: { paymentStatus: "PAID", orderStatus: "CONFIRMED" },
      });
      if (paid.count > 0) {
        await commitHeldStock(db, { orderId: payment.orderId });
        return "ONLINE_PAID" as const;
      }
    }
    await db.onlinePayment.update({ where: { id: payment.id }, data: { status: "REVIEW" } });
    return "PAYMENT_PROBLEM" as const;
  });
  if (alert) await notifySale(alert, payment.orderId);
}

/** Asks the provider about one open try and acts on the answer. Never throws: no answer is "unclear". */
async function checkPayment(payment: OnlinePayment): Promise<WalletAnswer["state"]> {
  try {
    const answer = payment.provider === "KHALTI" ? await askKhalti(payment.pidx!) : await askEsewa(payment);
    if (answer.state === "paid") await settle(payment, answer);
    if (answer.state === "failed") await prisma.onlinePayment.updateMany({ where: { id: payment.id, status: "STARTED" }, data: { status: "FAILED" } });
    return answer.state;
  } catch (err) {
    console.error(`Payment ${payment.id} (${payment.provider}) could not be checked:`, err);
    return "unclear";
  }
}

/** Checks every open try of an order. True when the provider could not say yet whether money moved. */
export async function checkOrderPayments(orderId: string): Promise<boolean> {
  const open = await prisma.onlinePayment.findMany({ where: { orderId, status: "STARTED" } });
  return (await Promise.all(open.map(checkPayment))).includes("unclear");
}

/**
 * Finds payments whose customer never came back: paid and closed the page, or paid after the order was
 * cancelled. Runs on the timer. shortcut: stops asking about a try after 7 days; both providers end theirs within hours.
 */
export async function checkOpenPayments(now: Date = new Date()): Promise<void> {
  const open = await prisma.onlinePayment.findMany({
    where: { status: "STARTED", createdAt: { lt: new Date(now.getTime() - 5 * 60_000), gt: new Date(now.getTime() - 7 * 86_400_000) } },
  });
  for (const payment of open) await checkPayment(payment);
}
