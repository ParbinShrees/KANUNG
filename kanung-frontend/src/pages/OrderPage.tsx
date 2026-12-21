import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiError, apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { formatDateTime, PAYMENT_LABEL } from "../lib/orders.ts";
import { isWallet, openPayPage, recallPhone, rememberPhone, startPayment } from "../lib/pay.ts";
import { buttonClass, inputClass, noticeClass } from "../lib/ui.ts";
import { useT, type T } from "../i18n/index.tsx";

interface CustomerOrder {
  orderNumber: string;
  paymentMethod: "COD" | "BANK_TRANSFER" | "ESEWA" | "KHALTI";
  paymentStatus: "UNPAID" | "AWAITING_VERIFICATION" | "VERIFIED" | "REJECTED" | "PAID";
  orderStatus: string;
  total: number;
  createdAt: string;
  payBy: string | null;
  paymentTried: boolean; // the customer has been sent to eSewa or Khalti at least once
  paymentUnclear: boolean; // the provider could not say yet whether money moved
  moneyToCheck: boolean; // money came in that staff must sort out
  bank: { bankName: string | null; bankAccountName: string | null; bankAccountNumber: string | null };
}

// What the customer is told, by order and payment status.
function statusText(o: CustomerOrder, t: T): string {
  if (o.moneyToCheck) return t("We received a payment that we need to check by hand. We will call you. Please don't pay again.");
  if (o.orderStatus === "CANCELLED") return o.paymentStatus === "REJECTED" ? t("Cancelled: we could not match your transfer. Call us if you have paid.") : t("Cancelled");
  if (o.orderStatus === "SHIPPED") return t("On its way to you");
  if (o.orderStatus === "DELIVERED" || o.orderStatus === "COMPLETED") return t("Delivered");
  if (o.orderStatus === "CONFIRMED") return isWallet(o.paymentMethod) ? t("Paid and confirmed, being packed") : t("Confirmed, being packed");
  if (o.paymentUnclear) return t("We are still checking your payment with {wallet}. Please don't pay again; check back in a few minutes.", { wallet: t(PAYMENT_LABEL[o.paymentMethod]) });
  if (isWallet(o.paymentMethod)) return o.paymentTried ? t("Not paid. The payment was not finished.") : t("Not paid yet");
  if (o.paymentMethod === "BANK_TRANSFER") {
    return o.paymentStatus === "AWAITING_VERIFICATION" ? t("Waiting for payment verification") : t("Waiting for your bank transfer");
  }
  return t("Placed, we will call you to confirm");
}

const primary = `${buttonClass("primary", "lg")}`;
const errorBox = noticeClass("error");

export default function OrderPage() {
  const { orderNumber = "" } = useParams();
  const { t } = useT();
  const state = useLocation().state as { phone?: string; placed?: boolean } | null;
  const knownPhone = state?.phone ?? recallPhone(orderNumber);
  const [phone, setPhone] = useState(knownPhone);
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(knownPhone));

  const load = useCallback(
    (forPhone: string) => {
      setError(null);
      setLoading(true);
      apiFetch<CustomerOrder>(`/api/shop/orders/${encodeURIComponent(orderNumber)}?phone=${encodeURIComponent(forPhone)}`)
        .then(setOrder)
        .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load your order.")))
        .finally(() => setLoading(false));
    },
    [orderNumber, t],
  );

  useEffect(() => {
    if (knownPhone) load(knownPhone);
  }, [knownPhone, load]);

  // The browser's Back button can restore this page as it was before the customer left to pay.
  useEffect(() => {
    const refresh = (event: PageTransitionEvent) => event.persisted && window.location.reload();
    window.addEventListener("pageshow", refresh);
    return () => window.removeEventListener("pageshow", refresh);
  }, []);

  return (
    <main className="mx-auto max-w-6xl px-6 py-16">
      <div className="max-w-2xl">
        {state?.placed && <p className="text-sm text-shop-muted">{t("Thank you")}</p>}
        <h1 className="mt-1 font-display text-3xl">{state?.placed ? t("Your order is placed") : t("Your order")}</h1>
        <p className="mt-6 text-lg">
          {t("Order number")} <span className="font-mono">{orderNumber}</span>
        </p>

        {!order && loading && (
          <p role="status" className="mt-6 text-shop-muted">
            {t("Loading order…")}
          </p>
        )}
        {!order && !loading && (
          <form
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault();
              load(phone);
            }}
            className="mt-6 flex max-w-md flex-wrap items-end gap-3"
          >
            <div className="min-w-48 flex-1">
              <label htmlFor="order-phone" className="block text-sm font-medium">
                {t("Phone used at checkout")}
              </label>
              <input id="order-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
            </div>
            <button type="submit" className={primary}>
              {t("Show order")}
            </button>
          </form>
        )}
        <div aria-live="polite" className="mt-4">
          {error && <p className={errorBox}>{error}</p>}
        </div>

        {order && (
          <>
            <p className="mt-2 text-shop-muted">
              {formatRupees(order.total)} · {t(PAYMENT_LABEL[order.paymentMethod])} · {t("placed {date}", { date: formatDateTime(order.createdAt) })}
            </p>
            <p role="status" className="mt-6 rounded-lg bg-shop-panel px-4 py-3">
              {statusText(order, t)}
            </p>
            {order.paymentMethod === "COD" && order.orderStatus === "PENDING" && (
              <p className="mt-4 max-w-prose leading-relaxed">
                {t("We will call {phone} to confirm, then send it to you. Please have {amount} ready to pay in cash when it arrives.", { phone, amount: formatRupees(order.total) })}
              </p>
            )}
            {order.paymentMethod === "BANK_TRANSFER" && order.paymentStatus === "UNPAID" && order.orderStatus === "PENDING" && (
              <BankTransfer order={order} phone={phone} onSent={setOrder} />
            )}
            {isWallet(order.paymentMethod) && order.paymentStatus === "UNPAID" && order.orderStatus === "PENDING" && !order.moneyToCheck && (
              <WalletPayment order={order} phone={phone} busy={loading} onCheck={() => load(phone)} />
            )}
          </>
        )}

        <Link to="/products" className={`${buttonClass("secondary", "lg")} mt-10`}>
          {t("Keep shopping")}
        </Link>
      </div>
    </main>
  );
}

function WalletPayment({ order, phone, busy, onCheck }: { order: CustomerOrder; phone: string; busy: boolean; onCheck: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const { t } = useT();
  const wallet = t(PAYMENT_LABEL[order.paymentMethod]);

  async function pay() {
    setOpening(true);
    setError(null);
    try {
      const page = await startPayment(order.orderNumber, phone);
      rememberPhone(order.orderNumber, phone);
      openPayPage(page);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("That did not work. Please try again."));
      setOpening(false);
      onCheck(); // it may have been paid or cancelled meanwhile
    }
  }

  return (
    <div className="mt-6">
      {order.paymentUnclear ? (
        <button type="button" onClick={onCheck} disabled={busy} className={primary}>
          {busy ? t("Checking…") : t("Check again")}
        </button>
      ) : (
        <>
          <button type="button" onClick={() => void pay()} disabled={opening || busy} className={primary}>
            {opening ? t("Opening {wallet}…", { wallet }) : order.paymentTried ? t("Pay again with {wallet}", { wallet }) : t("Pay with {wallet}", { wallet })}
          </button>
          {order.payBy && (
            <p className="mt-3 text-sm text-shop-muted">{t("Please pay by {date}, or the order is cancelled and the items go back on sale.", { date: formatDateTime(order.payBy) })}</p>
          )}
        </>
      )}
      <div aria-live="assertive" className="mt-4">
        {error && <p className={errorBox}>{error}</p>}
      </div>
    </div>
  );
}

function BankTransfer({ order, phone, onSent }: { order: CustomerOrder; phone: string; onSent: (order: CustomerOrder) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const { bank } = order;
  const { t } = useT();

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return setError(t("Choose the screenshot or photo of your transfer."));
    if (!reference.trim()) return setError(t("Enter the transaction reference from your bank."));
    setSending(true);
    setError(null);
    try {
      const query = new URLSearchParams({ phone, reference: reference.trim() });
      onSent(await apiFetch<CustomerOrder>(`/api/shop/orders/${order.orderNumber}/proof?${query}`, { method: "POST", body: file }));
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : t("Could not send. Please try again."));
      setSending(false);
    }
  }

  return (
    <section aria-labelledby="pay-heading" className="mt-8">
      <h2 id="pay-heading" className="font-display text-xl">
        {t("Pay by bank transfer")}
      </h2>
      {bank.bankAccountNumber ? (
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-xl border border-shop-line bg-white p-5">
          <dt className="text-shop-muted">{t("Bank")}</dt>
          <dd>{bank.bankName}</dd>
          <dt className="text-shop-muted">{t("Account name")}</dt>
          <dd>{bank.bankAccountName}</dd>
          <dt className="text-shop-muted">{t("Account number")}</dt>
          <dd className="font-mono">{bank.bankAccountNumber}</dd>
          <dt className="text-shop-muted">{t("Amount")}</dt>
          <dd className="tabular-nums">{formatRupees(order.total)}</dd>
          <dt className="text-shop-muted">{t("Remarks")}</dt>
          <dd className="font-mono">{order.orderNumber}</dd>
        </dl>
      ) : (
        <p className="mt-4">{t("Call us for the bank details, then send your proof below.")}</p>
      )}
      {order.payBy && (
        <p className="mt-3 text-sm text-shop-muted">
          {t("Please pay and send proof by {date}, or the order is cancelled and the items go back on sale.", { date: formatDateTime(order.payBy) })}
        </p>
      )}
      <form onSubmit={send} noValidate className="mt-6 max-w-md space-y-4">
        <div>
          <label htmlFor="proof-file" className="block text-sm font-medium">
            {t("Screenshot or photo of the transfer")}
          </label>
          <input
            id="proof-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-shop-panel file:px-4 file:py-2 file:text-shop-ink"
          />
        </div>
        <div>
          <label htmlFor="proof-reference" className="block text-sm font-medium">
            {t("Transaction reference")}
          </label>
          <input id="proof-reference" value={reference} onChange={(e) => setReference(e.target.value)} className={inputClass} />
        </div>
        <div aria-live="assertive">{error && <p className={errorBox}>{error}</p>}</div>
        <button type="submit" disabled={sending} className={primary}>
          {sending ? t("Sending…") : t("Send proof")}
        </button>
      </form>
    </section>
  );
}
