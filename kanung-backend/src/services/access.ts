import type { Role } from "@prisma/client";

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

export const areasFor = (role: Role): Area[] =>
  (Object.keys(ACCESS) as Area[]).filter((area) => (ACCESS[area] as readonly Role[]).includes(role));
