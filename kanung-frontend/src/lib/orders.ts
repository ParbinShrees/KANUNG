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
  ESEWA: "eSewa",
  KHALTI: "Khalti",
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

export const formatDateTime = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
