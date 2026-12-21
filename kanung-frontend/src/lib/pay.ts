import { apiFetch } from "./api.ts";

export type Wallet = "ESEWA" | "KHALTI";
export const isWallet = (method: string): method is Wallet => method === "ESEWA" || method === "KHALTI";

/** The provider's page: a plain address (Khalti), or one that wants a signed form posted to it (eSewa). */
interface PayPage {
  url: string;
  fields?: Record<string, string>;
}

export const startPayment = (orderNumber: string, phone: string) =>
  apiFetch<PayPage>(`/api/shop/orders/${encodeURIComponent(orderNumber)}/pay?${new URLSearchParams({ phone })}`, { method: "POST" });

export function openPayPage({ url, fields }: PayPage) {
  if (!fields) return window.location.assign(url);
  const form = document.createElement("form");
  form.method = "POST";
  form.action = url;
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    Object.assign(input, { type: "hidden", name, value });
    form.append(input);
  }
  document.body.append(form);
  form.submit();
}

// The order page needs the checkout phone, and the trip to the provider loses the page's state. Kept for this tab only.
const phoneKey = (orderNumber: string) => `kanung-order-phone:${orderNumber}`;
export const recallPhone = (orderNumber: string) => sessionStorage.getItem(phoneKey(orderNumber)) ?? "";
export const rememberPhone = (orderNumber: string, phone: string) => sessionStorage.setItem(phoneKey(orderNumber), phone);
