// Area names come from the backend table (kanung-backend/src/services/access.ts). The server sends
// the areas a user may use in SessionUser.areas; the menu only filters by them, it keeps no role list.
export type Area =
  | "settings"
  | "staff"
  | "products"
  | "orders"
  | "reports"
  | "stockAdjust"
  | "stockMove"
  | "pos"
  | "payments";

export type Role = "ADMIN" | "MANAGER" | "CASHIER" | "STAFF";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  areas: string[];
  mustChangePassword: boolean;
}

export const MENU: { label: string; path: string; area: Area }[] = [
  { label: "Stock", path: "/admin/stock", area: "stockMove" },
  { label: "Products", path: "/admin/products", area: "products" },
  { label: "Discounts", path: "/admin/discounts", area: "products" },
  { label: "Orders", path: "/admin/orders", area: "orders" },
  { label: "Reports", path: "/admin/reports", area: "reports" },
  { label: "POS", path: "/admin/pos", area: "pos" },
  { label: "Payments", path: "/admin/payments", area: "payments" },
  { label: "Staff", path: "/admin/staff", area: "staff" },
  { label: "Appearance", path: "/admin/appearance", area: "settings" },
  { label: "Email", path: "/admin/email", area: "settings" },
];
