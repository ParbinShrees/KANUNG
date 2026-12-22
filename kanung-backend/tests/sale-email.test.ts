import { describe, expect, it } from "vitest";
import { saleEmail, type ReceiptOrder } from "../src/services/alert.service.js";

const order: ReceiptOrder = {
  id: "ord1",
  orderNumber: "ORD-000042",
  channel: "ONLINE",
  paymentMethod: "COD",
  customerName: `<script>alert("x")</script> Sita`,
  customerPhone: "9800000000",
  customerEmail: null,
  discountCode: null,
  shippingAddress: "Ward 4, Lakeside",
  shippingCity: "Pokhara",
  subtotal: 3_998_00,
  discount: 0,
  total: 3_998_00,
  createdAt: new Date("2026-12-20T08:00:00Z"),
  cashier: null,
  items: [{ productName: "Cotton Kurta Set", sku: "KAN-000005-S-GRN", size: "S", color: "Green", quantity: 2, unitPrice: 1_999_00 }],
};

describe("sale email receipt", () => {
  it("lists the items, total and status, in Nepal time, with a link to the order", () => {
    const mail = saleEmail("ORDER_PLACED", order, { name: "KANUNG", phone: "01-5550000" }, "http://localhost:5173");
    expect(mail.subject).toBe("New online order: ORD-000042 · Rs 3,998 (not paid yet)");
    expect(mail.html).toContain("Cotton Kurta Set");
    expect(mail.html).toContain("Rs 3,998");
    expect(mail.html).toContain("Not paid yet");
    expect(mail.html).toContain("20 Dec 2026, 1:45 pm");
    expect(mail.html).toContain('href="http://localhost:5173/admin/orders/ord1"');
    expect(mail.text).toContain("2 × Cotton Kurta Set (S, Green)  Rs 1,999 each  Rs 3,998");
    expect(mail.text).toContain("Deliver to: Ward 4, Lakeside, Pokhara");
  });

  it("escapes what customers typed, so it cannot change the email", () => {
    const { html } = saleEmail("ORDER_PLACED", order, { name: "KANUNG" }, "http://localhost:5173");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; Sita");
  });
});
