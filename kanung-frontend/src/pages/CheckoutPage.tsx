import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useCustomer } from "../auth/CustomerContext.tsx";
import { ApiError, apiFetch } from "../lib/api.ts";
import { cartTotal, clearCart, useCart } from "../lib/cart.ts";
import { formatRupees } from "../lib/money.ts";
import { isWallet, openPayPage, rememberPhone, startPayment, type Wallet } from "../lib/pay.ts";
import { buttonClass, inputClass, noticeClass } from "../lib/ui.ts";
import { PageHeader } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

const FIELDS = [
  ["customerName", "Full name", "name", "text"],
  ["customerPhone", "Phone", "tel", "tel"],
  ["customerEmail", "Email (optional)", "email", "email"],
  ["shippingAddress", "Delivery address", "street-address", "text"],
  ["shippingCity", "City", "address-level2", "text"],
] as const;
type Field = (typeof FIELDS)[number][0];

const METHODS = [
  ["COD", "Cash on delivery", "Pay in cash when your order arrives."],
  ["ESEWA", "eSewa", "Pay now on eSewa's page, then come back here."],
  ["KHALTI", "Khalti", "Pay now on Khalti's page, then come back here."],
  ["BANK_TRANSFER", "Bank transfer", "We show our bank details next; send a screenshot of your transfer."],
] as const;

export default function CheckoutPage() {
  const lines = useCart();
  const { t } = useT();
  const navigate = useNavigate();
  const [form, setForm] = useState<Record<Field, string>>({ customerName: "", customerPhone: "", customerEmail: "", shippingAddress: "", shippingCity: "" });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [payment, setPayment] = useState<(typeof METHODS)[number][0]>("COD");
  // eSewa and Khalti show only when the shop has set them up.
  const [online, setOnline] = useState<{ wallets: Wallet[]; testMode: boolean }>({ wallets: [], testMode: false });
  useEffect(() => {
    apiFetch<typeof online>("/api/shop/wallets")
      .then(setOnline)
      .catch(() => undefined);
  }, []);
  const { customer } = useCustomer();
  // A signed-in customer starts with their saved details; anything they type wins.
  useEffect(() => {
    if (!customer) return;
    setForm((f) => ({
      customerName: f.customerName || customer.name,
      customerPhone: f.customerPhone || customer.phone,
      customerEmail: f.customerEmail || customer.email,
      shippingAddress: f.shippingAddress || (customer.address ?? ""),
      shippingCity: f.shippingCity || (customer.city ?? ""),
    }));
  }, [customer]);

  if (lines.length === 0 && !saving) return <Navigate to="/cart" replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      const order = await apiFetch<{ orderNumber: string; total: number }>("/api/shop/orders", {
        method: "POST",
        body: JSON.stringify({ ...form, paymentMethod: payment, items: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })) }),
      });
      // If the payment page cannot be opened, the order page has the pay button.
      const payPage = isWallet(payment) ? await startPayment(order.orderNumber, form.customerPhone).catch(() => null) : null;
      if (payPage) rememberPhone(order.orderNumber, form.customerPhone);
      navigate(`/order/${order.orderNumber}`, { replace: true, state: { phone: form.customerPhone, placed: true } });
      clearCart();
      if (payPage) openPayPage(payPage);
    } catch (err) {
      setSaving(false);
      if (err instanceof ApiError && err.code === "VALIDATION_ERROR" && Array.isArray(err.details)) {
        const found: Partial<Record<Field, string>> = {};
        for (const d of err.details as { field: string; reason: string }[]) {
          const key = d.field.split(".")[0] as Field;
          if (FIELDS.some(([name]) => name === key)) found[key] ??= d.reason;
        }
        setErrors(found);
        if (Object.keys(found).length === 0) setMessage(err.message);
      } else {
        setMessage(err instanceof Error ? err.message : t("Your order could not be placed. Please try again."));
      }
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <PageHeader title={t("Checkout")} />
      <div className="mt-8 grid gap-10 lg:grid-cols-[3fr_2fr]">
        <form onSubmit={handleSubmit} noValidate className="max-w-xl space-y-4">
          {customer === null && (
            <p className="rounded-lg border border-shop-line bg-white px-4 py-3 text-sm text-shop-muted">
              {t("Have an account?")}{" "}
              <Link to="/account/sign-in" state={{ from: "/checkout" }} className="underline underline-offset-2 hover:text-shop-ink">
                {t("Sign in")}
              </Link>{" "}
              {t("to fill this in and keep the order in your account. Or just continue as a guest.")}
            </p>
          )}
          {FIELDS.map(([name, label, autoComplete, type]) => (
            <div key={name}>
              <label htmlFor={name} className="block text-sm font-medium">
                {t(label)}
              </label>
              <input
                id={name}
                type={type}
                autoComplete={autoComplete}
                value={form[name]}
                onChange={(e) => setForm({ ...form, [name]: e.target.value })}
                aria-invalid={errors[name] ? true : undefined}
                aria-describedby={errors[name] ? `${name}-error` : undefined}
                className={inputClass}
              />
              {errors[name] && (
                <p id={`${name}-error`} className="mt-1 text-sm text-red-700">
                  {errors[name]}
                </p>
              )}
            </div>
          ))}
          <fieldset className="pt-2">
            <legend className="text-sm font-medium">{t("Payment")}</legend>
            {METHODS.filter(([value]) => !isWallet(value) || online.wallets.includes(value)).map(([value, label, hint]) => (
              <label key={value} className="mt-2 flex cursor-pointer items-start gap-3 rounded-lg bg-white px-4 py-3 ring-1 ring-shop-line has-[:checked]:ring-2 has-[:checked]:ring-shop-primary">
                <input type="radio" name="payment" value={value} checked={payment === value} onChange={() => setPayment(value)} className="mt-1 accent-shop-primary" />
                <span>
                  {t(label)}
                  <span className="block text-sm text-shop-muted">{t(hint)}</span>
                </span>
              </label>
            ))}
            {online.testMode && isWallet(payment) && <p className={`${noticeClass("info")} mt-3`}>{t("Test mode: no real money is taken.")}</p>}
          </fieldset>
          <div aria-live="assertive">{message && <p className={noticeClass("error")}>{message}</p>}</div>
          <button type="submit" disabled={saving} className={`${buttonClass("primary", "lg")} w-full sm:w-auto`}>
            {saving ? t("Placing order…") : isWallet(payment) ? t("Place order and pay") : t("Place order")}
          </button>
        </form>
        <aside className="h-fit rounded-xl bg-shop-panel p-6">
          <h2 className="font-display text-xl">{t("Your order")}</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {lines.map((l) => (
              <li key={l.variantId} className="flex justify-between gap-4">
                <span>
                  {l.name} · {l.size} · {l.color} × {l.quantity}
                </span>
                <span className="tabular-nums">{formatRupees(l.price * l.quantity)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-baseline justify-between border-t border-shop-line pt-4">
            <span className="text-shop-muted">{t("Total")}</span>
            <span className="text-2xl tabular-nums">{formatRupees(cartTotal(lines))}</span>
          </p>
          <Link to="/cart" className="mt-4 inline-block text-sm text-shop-muted underline underline-offset-4 hover:text-shop-ink">
            {t("Edit cart")}
          </Link>
        </aside>
      </div>
    </main>
  );
}
