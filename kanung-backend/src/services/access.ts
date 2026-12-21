import type { AlertKind, Role } from "@prisma/client";

// The one role table (PRD "Role rights"). Every protected route belongs to one area and uses
// requireRole(...ACCESS.<area>). Login and /me send areasFor(role) so the menu follows this table.
export const ACCESS = {
  settings: ["ADMIN"],
  staff: ["ADMIN"],
  products: ["ADMIN", "MANAGER"],
  orders: ["ADMIN", "MANAGER"],
  reports: ["ADMIN", "MANAGER"],
  stockAdjust: ["ADMIN", "MANAGER"],
  stockMove: ["ADMIN", "MANAGER", "STAFF"],
  pos: ["ADMIN", "MANAGER", "CASHIER"],
  payments: ["ADMIN", "CASHIER"],
} as const satisfies Record<string, readonly Role[]>;

export type Area = keyof typeof ACCESS;

// Which sale alerts each role sees in the back-office bell: managers follow orders, cashiers bank transfers.
const ORDER_ALERTS = ["ORDER_PLACED", "COD_PAID", "POS_SALE", "ONLINE_PAID", "PAYMENT_PROBLEM"] as const satisfies readonly AlertKind[];
const PAYMENT_ALERTS = ["PROOF_SENT", "PAYMENT_APPROVED", "PAYMENT_REJECTED"] as const satisfies readonly AlertKind[];
export const ALERT_KINDS: Record<Role, readonly AlertKind[]> = {
  ADMIN: [...ORDER_ALERTS, ...PAYMENT_ALERTS],
  MANAGER: ORDER_ALERTS,
  CASHIER: PAYMENT_ALERTS,
  STAFF: [],
};

export const areasFor = (role: Role): Area[] =>
  (Object.keys(ACCESS) as Area[]).filter((area) => (ACCESS[area] as readonly Role[]).includes(role));
