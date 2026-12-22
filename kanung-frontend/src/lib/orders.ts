export type OrderStatus = "PENDING" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "COMPLETED" | "CANCELLED" | "RETURNED";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "New",
  CONFIRMED: "Confirmed",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
};

export const ORDER_STATUS_TONE: Record<OrderStatus, "neutral" | "good" | "wait" | "bad"> = {
  PENDING: "wait",
  CONFIRMED: "neutral",
  SHIPPED: "neutral",
  DELIVERED: "good",
  COMPLETED: "good",
  CANCELLED: "bad",
  RETURNED: "bad",
};

export const PAYMENT_LABEL: Record<string, string> = {
  COD: "Cash on delivery",
  BANK_TRANSFER: "Bank transfer",
  FONEPAY: "Fonepay",
  CASH: "Cash",
  CARD: "Card",
  WALLET: "Wallet / QR",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  UNPAID: "Not paid",
  AWAITING_VERIFICATION: "Waiting for verification",
  VERIFIED: "Verified",
  REJECTED: "Rejected",
  PAID: "Paid",
};

/** The badge text: a confirmed order with a packed time reads "Packed". */
export const statusLabel = (o: { orderStatus: OrderStatus; packedAt?: string | null }) =>
  o.orderStatus === "CONFIRMED" && o.packedAt ? "Packed" : ORDER_STATUS_LABEL[o.orderStatus];

export const ORDER_STEPS = ["Order placed", "Confirmed", "Packed", "Shipped", "Delivered"] as const;

export interface StepOrder {
  orderStatus: string;
  createdAt: string;
  confirmedAt?: string | null;
  packedAt?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
}

/**
 * The step line: each step, whether it is reached, and when. Orders from before the step times existed have none,
 * so how far they got comes from the status alone and their steps show without a time. Cancelled orders have no line.
 */
export function orderSteps(o: StepOrder): { label: (typeof ORDER_STEPS)[number]; done: boolean; at: string | null }[] | null {
  const reached: Record<string, number> = { PENDING: 0, CONFIRMED: o.packedAt ? 2 : 1, SHIPPED: 3, DELIVERED: 4, COMPLETED: 4, RETURNED: 4 };
  if (!(o.orderStatus in reached)) return null;
  const times = [o.createdAt, o.confirmedAt, o.packedAt, o.shippedAt, o.deliveredAt];
  return ORDER_STEPS.map((label, i) => ({ label, done: i <= reached[o.orderStatus], at: i <= reached[o.orderStatus] ? (times[i] ?? null) : null }));
}

export const formatDateTime = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
