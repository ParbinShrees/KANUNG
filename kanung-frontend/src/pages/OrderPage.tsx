import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ApiError, apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { formatDateTime } from "../lib/orders.ts";
import { shopButton, shopInput } from "../lib/shop.ts";

interface CustomerOrder {
  orderNumber: string;
  paymentMethod: "COD" | "BANK_TRANSFER";
  paymentStatus: "UNPAID" | "AWAITING_VERIFICATION" | "VERIFIED" | "REJECTED" | "PAID";
  orderStatus: string;
  total: number;
  createdAt: string;
  payBy: string | null;
  bank: { bankName: string | null; bankAccountName: string | null; bankAccountNumber: string | null };
}

// What the customer is told, by order and payment status.
function statusText(o: CustomerOrder): string {
  if (o.orderStatus === "CANCELLED") return o.paymentStatus === "REJECTED" ? "Cancelled: we could not match your transfer. Call us if you have paid." : "Cancelled";
  if (o.orderStatus === "SHIPPED") return "On its way to you";
  if (o.orderStatus === "DELIVERED" || o.orderStatus === "COMPLETED") return "Delivered";
  if (o.orderStatus === "CONFIRMED") return "Confirmed, being packed";
  if (o.paymentMethod === "BANK_TRANSFER") {
    return o.paymentStatus === "AWAITING_VERIFICATION" ? "Waiting for payment verification" : "Waiting for your bank transfer";
  }
  return "Placed, we will call you to confirm";
}

const primary = `${shopButton} bg-shop-primary text-white hover:bg-shop-primary-hover disabled:opacity-60`;
const errorBox = "rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800";

export default function OrderPage() {
  const { orderNumber = "" } = useParams();
  const state = useLocation().state as { phone?: string; placed?: boolean } | null;
  const [phone, setPhone] = useState(state?.phone ?? "");
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    (forPhone: string) => {
      setError(null);
      apiFetch<CustomerOrder>(`/api/shop/orders/${encodeURIComponent(orderNumber)}?phone=${encodeURIComponent(forPhone)}`)
        .then(setOrder)
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load your order."));
    },
    [orderNumber],
  );

  useEffect(() => {
    if (state?.phone) load(state.phone);
  }, [state?.phone, load]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-16">
      <div className="max-w-2xl">
        {state?.placed && <p className="text-sm text-shop-muted">Thank you</p>}
        <h1 className="mt-1 font-display text-3xl">{state?.placed ? "Your order is placed" : "Your order"}</h1>
        <p className="mt-6 text-lg">
          Order number <span className="font-mono">{orderNumber}</span>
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
                Phone used at checkout
              </label>
              <input id="order-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${shopInput} mt-1`} />
            </div>
            <button type="submit" className={primary}>
              Show order
            </button>
          </form>
        )}
        <div aria-live="polite" className="mt-4">
          {error && <p className={errorBox}>{error}</p>}
        </div>

        {order && (
          <>
            <p className="mt-2 text-shop-muted">
              {formatRupees(order.total)} · {order.paymentMethod === "COD" ? "Cash on delivery" : "Bank transfer"} · placed {formatDateTime(order.createdAt)}
            </p>
            <p role="status" className="mt-6 rounded-lg bg-shop-panel px-4 py-3">
              {statusText(order)}
            </p>
            {order.paymentMethod === "COD" && order.orderStatus === "PENDING" && (
              <p className="mt-4 max-w-prose leading-relaxed">
                We will call {phone} to confirm, then send it to you. Please have {formatRupees(order.total)} ready to pay in cash when it arrives.
              </p>
            )}
            {order.paymentMethod === "BANK_TRANSFER" && order.paymentStatus === "UNPAID" && order.orderStatus === "PENDING" && (
              <BankTransfer order={order} phone={phone} onSent={setOrder} />
            )}
          </>
        )}

        <Link to="/products" className={`${shopButton} mt-10 text-shop-ink ring-1 ring-shop-line hover:bg-shop-panel`}>
          Keep shopping
        </Link>
      </div>
    </main>
  );
}

function BankTransfer({ order, phone, onSent }: { order: CustomerOrder; phone: string; onSent: (order: CustomerOrder) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const { bank } = order;

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return setError("Choose the screenshot or photo of your transfer.");
    if (!reference.trim()) return setError("Enter the transaction reference from your bank.");
    setSending(true);
    setError(null);
    try {
      const query = new URLSearchParams({ phone, reference: reference.trim() });
      onSent(await apiFetch<CustomerOrder>(`/api/shop/orders/${order.orderNumber}/proof?${query}`, { method: "POST", body: file }));
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : "Could not send. Please try again.");
      setSending(false);
    }
  }

  return (
    <section aria-labelledby="pay-heading" className="mt-8">
      <h2 id="pay-heading" className="font-display text-xl">
        Pay by bank transfer
      </h2>
      {bank.bankAccountNumber ? (
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-xl bg-white p-5 ring-1 ring-shop-line">
          <dt className="text-shop-muted">Bank</dt>
          <dd>{bank.bankName}</dd>
          <dt className="text-shop-muted">Account name</dt>
          <dd>{bank.bankAccountName}</dd>
          <dt className="text-shop-muted">Account number</dt>
          <dd className="font-mono">{bank.bankAccountNumber}</dd>
          <dt className="text-shop-muted">Amount</dt>
          <dd className="tabular-nums">{formatRupees(order.total)}</dd>
          <dt className="text-shop-muted">Remarks</dt>
          <dd className="font-mono">{order.orderNumber}</dd>
        </dl>
      ) : (
        <p className="mt-4">Call us for the bank details, then send your proof below.</p>
      )}
      {order.payBy && (
        <p className="mt-3 text-sm text-shop-muted">
          Please pay and send proof by {formatDateTime(order.payBy)}, or the order is cancelled and the items go back on sale.
        </p>
      )}
      <form onSubmit={send} noValidate className="mt-6 max-w-md space-y-4">
        <div>
          <label htmlFor="proof-file" className="block text-sm font-medium">
            Screenshot or photo of the transfer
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
            Transaction reference
          </label>
          <input id="proof-reference" value={reference} onChange={(e) => setReference(e.target.value)} className={`${shopInput} mt-1`} />
        </div>
        <div aria-live="assertive">{error && <p className={errorBox}>{error}</p>}</div>
        <button type="submit" disabled={sending} className={primary}>
          {sending ? "Sending…" : "Send proof"}
        </button>
      </form>
    </section>
  );
}
