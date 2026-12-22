import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiError, apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { formatDateTime, PAYMENT_LABEL } from "../lib/orders.ts";
import { OrderSteps } from "../components/OrderSteps.tsx";
import { imageSrc } from "../lib/products.ts";
import { buttonClass, inputClass, noticeClass } from "../lib/ui.ts";
import { useT, type T } from "../i18n/index.tsx";

interface CustomerOrder {
  orderNumber: string;
  paymentMethod: "COD" | "BANK_TRANSFER" | "FONEPAY";
  paymentStatus: "UNPAID" | "AWAITING_VERIFICATION" | "VERIFIED" | "REJECTED" | "PAID";
  orderStatus: string;
  subtotal: number;
  discount: number;
  discountCode: string | null;
  total: number;
  createdAt: string;
  confirmedAt: string | null;
  packedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  payBy: string | null;
  bank: { bankName: string | null; bankAccountName: string | null; bankAccountNumber: string | null; fonepayQrUrl: string | null };
}

// What the customer is told, by order and payment status.
function statusText(o: CustomerOrder, t: T): string {
  if (o.orderStatus === "CANCELLED") return o.paymentStatus === "REJECTED" ? t("Cancelled: we could not find your payment. Call us if you have paid.") : t("Cancelled");
  if (o.orderStatus === "SHIPPED") return t("On its way to you");
  if (o.orderStatus === "DELIVERED" || o.orderStatus === "COMPLETED") return t("Delivered");
  if (o.orderStatus === "CONFIRMED") return o.packedAt ? t("Packed, going out with the next delivery") : t("Confirmed, being packed");
  if (o.paymentMethod !== "COD") {
    if (o.paymentStatus === "AWAITING_VERIFICATION") return t("Waiting for payment verification");
    return o.paymentMethod === "FONEPAY" ? t("Waiting for your Fonepay payment") : t("Waiting for your bank transfer");
  }
  return t("Placed, we will call you to confirm");
}

const primary = `${buttonClass("primary", "lg")}`;
const errorBox = noticeClass("error");

export default function OrderPage() {
  const { orderNumber = "" } = useParams();
  const { t } = useT();
  const state = useLocation().state as { phone?: string; placed?: boolean } | null;
  const [phone, setPhone] = useState(state?.phone ?? "");
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    (forPhone: string) => {
      setError(null);
      apiFetch<CustomerOrder>(`/api/shop/orders/${encodeURIComponent(orderNumber)}?phone=${encodeURIComponent(forPhone)}`)
        .then(setOrder)
        .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load your order.")));
    },
    [orderNumber, t],
  );

  useEffect(() => {
    if (state?.phone) load(state.phone);
  }, [state?.phone, load]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-16">
      <div className="max-w-2xl">
        {state?.placed && <p className="text-sm text-shop-muted">{t("Thank you")}</p>}
        <h1 className="mt-1 font-display text-3xl">{state?.placed ? t("Your order is placed") : t("Your order")}</h1>
        <p className="mt-6 text-lg">
          {t("Order number")} <span className="font-mono">{orderNumber}</span>
        </p>

        {!order && (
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
              {order.discount > 0 && <>{t("{amount} off with {code}", { amount: formatRupees(order.discount), code: order.discountCode ?? "" })} · </>}
              {formatRupees(order.total)} · {t(PAYMENT_LABEL[order.paymentMethod])} · {t("placed {date}", { date: formatDateTime(order.createdAt) })}
            </p>
            <p role="status" className="mt-6 rounded-lg bg-shop-panel px-4 py-3">
              {statusText(order, t)}
              {order.cancelledAt && <span className="block text-sm text-shop-muted">{formatDateTime(order.cancelledAt)}</span>}
            </p>
            <OrderSteps order={order} className="mt-6" />
            {order.paymentMethod === "COD" && order.orderStatus === "PENDING" && (
              <p className="mt-4 max-w-prose leading-relaxed">
                {t("We will call {phone} to confirm, then send it to you. Please have {amount} ready to pay in cash when it arrives.", { phone, amount: formatRupees(order.total) })}
              </p>
            )}
            {order.paymentMethod !== "COD" && order.paymentStatus === "UNPAID" && order.orderStatus === "PENDING" && (
              <SendPayment order={order} phone={phone} onSent={setOrder} />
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

/** Downloads the QR picture, for people who pay in the bank app on this same phone. */
async function saveQr(src: string) {
  try {
    const url = URL.createObjectURL(await (await fetch(src)).blob());
    const link = Object.assign(document.createElement("a"), { href: url, download: "fonepay-qr" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch {
    window.open(src, "_blank", "noopener"); // the picture opens instead; it can be saved from there
  }
}

function SendPayment({ order, phone, onSent }: { order: CustomerOrder; phone: string; onSent: (order: CustomerOrder) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const { bank } = order;
  const fonepay = order.paymentMethod === "FONEPAY";
  const { t } = useT();

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return setError(t("Choose the screenshot or photo of your payment."));
    if (!reference.trim()) return setError(t("Enter the transaction reference from your bank or app."));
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
        {fonepay ? t("Pay with Fonepay") : t("Pay by bank transfer")}
      </h2>
      {fonepay ? (
        bank.fonepayQrUrl ? (
          <div className="mt-4 rounded-xl border border-shop-line bg-white p-5">
            <div className="flex flex-wrap gap-6">
              <div className="w-full sm:w-72">
                <img src={imageSrc(bank.fonepayQrUrl)} alt={t("Fonepay QR code")} className="w-full rounded-lg" />
                <button type="button" onClick={() => void saveQr(imageSrc(bank.fonepayQrUrl!))} className={`${buttonClass("secondary")} mt-3 w-full`}>
                  {t("Save QR")}
                </button>
              </div>
              <dl className="min-w-44 flex-1 space-y-4">
                <div>
                  <dt className="text-sm text-shop-muted">{t("Pay exactly")}</dt>
                  <dd className="text-2xl tabular-nums">{formatRupees(order.total)}</dd>
                </div>
                <div>
                  <dt className="text-sm text-shop-muted">{t("Write in the remarks")}</dt>
                  <dd className="font-mono text-lg">{order.orderNumber}</dd>
                </div>
              </dl>
            </div>
            <p className="mt-4 text-sm text-shop-muted">{t("Scan the QR in your bank or wallet app. On this phone, save the QR and open it from the app's scan screen.")}</p>
          </div>
        ) : (
          <p className="mt-4">{t("Call us for the QR code, then send your proof below.")}</p>
        )
      ) : bank.bankAccountNumber ? (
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
            {t("Screenshot or photo of the payment")}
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
