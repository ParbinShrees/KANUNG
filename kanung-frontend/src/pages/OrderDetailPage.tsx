import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { formatDateTime, ORDER_STATUS_LABEL, ORDER_STATUS_TONE, PAYMENT_LABEL, PAYMENT_STATUS_LABEL, type OrderStatus } from "../lib/orders.ts";
import { imageSrc } from "../lib/products.ts";
import { focusRing } from "../lib/ui.ts";
import { Badge, Button, Notice, PageHeader, Table } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

interface Order {
  id: string;
  orderNumber: string;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: OrderStatus;
  total: number;
  createdAt: string;
  paymentProofs: { id: string; imageUrl: string; bankReference: string | null; uploadedAt: string; verifiedAt: string | null; rejectionReason: string | null; verifiedBy: { name: string } | null }[];
  onlinePayments: { id: string; provider: string; amount: number; status: "STARTED" | "PAID" | "FAILED" | "REVIEW"; transactionId: string | null; createdAt: string }[];
  items: { id: string; productName: string; sku: string; size: string; color: string; quantity: number; unitPrice: number }[];
}

type Action = "confirm" | "ship" | "deliver" | "cancel";

// The next step for each status, as [action, button label, note shown after it].
const NEXT: Partial<Record<OrderStatus, [Action, string, string]>> = {
  PENDING: ["confirm", "Confirm order", "Order confirmed. Its stock has been taken out."],
  CONFIRMED: ["ship", "Mark as shipped", "Marked as shipped."],
  SHIPPED: ["deliver", "Delivered, cash collected", "Marked as delivered and paid."],
};

const TRY_LABEL = { STARTED: "Not finished", PAID: "Paid", FAILED: "Did not go through", REVIEW: "Needs a check" } as const;

export default function OrderDetailPage() {
  const { t } = useT();
  const { id } = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch<Order>(`/api/orders/${id}`)
      .then(setOrder)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load this order.")));
  }, [id, t]);

  async function run(action: Action, done: string) {
    if (action === "cancel" && !window.confirm(t("Cancel this order? Its held stock goes back on sale."))) return;
    setBusy(true);
    setNotice(null);
    try {
      setOrder(await apiFetch<Order>(`/api/orders/${id}/status`, { method: "POST", body: JSON.stringify({ action }) }));
      setNotice({ tone: "success", text: done });
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : t("That did not work. Please try again.") });
    } finally {
      setBusy(false);
    }
  }

  if (error || !order) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
        <p role={error ? "alert" : "status"} className={error ? "text-red-700" : "text-shop-muted"}>
          {error ?? t("Loading order…")}
        </p>
      </main>
    );
  }

  // Only cash orders are confirmed here: a bank transfer is verified under Payments, eSewa and Khalti confirm by themselves.
  const cash = order.paymentMethod === "COD";
  const next: [Action, string, string] | undefined =
    !cash && order.orderStatus === "PENDING" ? undefined : !cash && order.orderStatus === "SHIPPED" ? ["deliver", "Mark as delivered", "Marked as delivered."] : NEXT[order.orderStatus];
  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <Link to="/admin/orders" className={`rounded text-sm text-shop-muted hover:text-shop-ink ${focusRing}`}>
        {t("← Orders")}
      </Link>
      <div className="mt-2">
        <PageHeader
          title={<span className="font-mono">{order.orderNumber}</span>}
          description={
            <span className="inline-flex flex-wrap items-center gap-2">
              <Badge tone={ORDER_STATUS_TONE[order.orderStatus]}>{t(ORDER_STATUS_LABEL[order.orderStatus])}</Badge> {t("placed {date}", { date: formatDateTime(order.createdAt) })}
            </span>
          }
        />
      </div>

      <div aria-live="polite" className="mt-4 max-w-xl">
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      </div>

      {(next || order.orderStatus === "PENDING") && (
        <div className="mt-4 flex flex-wrap gap-3">
          {next && (
            <Button type="button" disabled={busy} onClick={() => void run(next[0], t(next[2]))}>
              {t(next[1])}
            </Button>
          )}
          {order.orderStatus === "PENDING" && (
            <Button type="button" disabled={busy} onClick={() => void run("cancel", t("Order cancelled. Its stock is back on sale."))} variant="secondary" size="sm">
              {t("Cancel order")}
            </Button>
          )}
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[2fr_1fr]">
        <section aria-labelledby="items-heading">
          <h2 id="items-heading" className="text-lg font-medium">
            {t("Items")}
          </h2>
          <Table className="mt-3">
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} className="border-b border-shop-line">
                  <td className="py-3 pr-4">
                    {item.productName} · {item.size} · {item.color}
                    <span className="block font-mono text-xs text-shop-muted">{item.sku}</span>
                  </td>
                  <td className="whitespace-nowrap py-3 pr-4 text-right tabular-nums text-shop-muted">
                    {item.quantity} × {formatRupees(item.unitPrice)}
                  </td>
                  <td className="whitespace-nowrap py-3 text-right tabular-nums">{formatRupees(item.quantity * item.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2} className="py-3 pr-4 text-right font-medium">
                  {t("Total")}
                </th>
                <td className="py-3 text-right text-base font-semibold tabular-nums">{formatRupees(order.total)}</td>
              </tr>
            </tfoot>
          </Table>
        </section>

        <section aria-labelledby="customer-heading" className="h-fit rounded-xl border border-shop-line bg-white p-6 text-sm">
          <h2 id="customer-heading" className="text-lg font-medium">
            {t("Customer")}
          </h2>
          <p className="mt-3">{order.customerName}</p>
          {order.customerPhone && (
            <a href={`tel:${order.customerPhone}`} className={`mt-1 block w-fit rounded underline underline-offset-4 ${focusRing}`}>
              {order.customerPhone}
            </a>
          )}
          {order.customerEmail && <p className="mt-1 text-shop-muted">{order.customerEmail}</p>}
          <h3 className="mt-5 font-medium">{t("Deliver to")}</h3>
          <p className="mt-1 whitespace-pre-line text-shop-muted">
            {order.shippingAddress}
            {order.shippingCity && `\n${order.shippingCity}`}
          </p>
          <h3 className="mt-5 font-medium">{t("Payment")}</h3>
          <p className="mt-1 text-shop-muted">
            {t(PAYMENT_LABEL[order.paymentMethod] ?? order.paymentMethod)} · {t(PAYMENT_STATUS_LABEL[order.paymentStatus] ?? order.paymentStatus)}
          </p>
          {order.onlinePayments.map((attempt) => (
            <p key={attempt.id} className="mt-3 text-shop-muted">
              <Badge tone={attempt.status === "PAID" ? "good" : attempt.status === "REVIEW" ? "bad" : "neutral"}>{t(TRY_LABEL[attempt.status])}</Badge>{" "}
              <span className="tabular-nums">{formatRupees(attempt.amount)}</span> · {formatDateTime(attempt.createdAt)}
              {attempt.transactionId && (
                <span className="mt-1 block">
                  {t("Ref")} <span className="break-all font-mono text-shop-ink">{attempt.transactionId}</span>
                </span>
              )}
              {attempt.status === "REVIEW" && (
                <span className="mt-1 block text-shop-ink">
                  {t("This money came in after the order was cancelled or already paid, or the amount did not match. Check it in your {wallet} merchant account, then call the customer.", { wallet: t(PAYMENT_LABEL[attempt.provider]) })}
                </span>
              )}
            </p>
          ))}
          {order.paymentProofs.map((proof) => (
            <div key={proof.id} className="mt-3 flex gap-3">
              <a href={imageSrc(proof.imageUrl)} target="_blank" rel="noreferrer" className={`shrink-0 rounded ${focusRing}`}>
                <img src={imageSrc(proof.imageUrl)} alt={t("Transfer proof")} className="h-16 w-12 rounded bg-shop-panel object-cover" />
              </a>
              <p className="text-shop-muted">
                {t("Ref")} <span className="font-mono text-shop-ink">{proof.bankReference}</span>
                <span className="block">{t("Sent {date}", { date: formatDateTime(proof.uploadedAt) })}</span>
                {proof.verifiedAt && (
                  <span className="block">
                    {proof.rejectionReason ? t("Rejected: {reason}", { reason: proof.rejectionReason }) : t("Verified")}
                    {proof.verifiedBy && ` ${t("by {name}", { name: proof.verifiedBy.name })}`}
                  </span>
                )}
              </p>
            </div>
          ))}
          {order.paymentMethod === "BANK_TRANSFER" && order.paymentStatus === "AWAITING_VERIFICATION" && (
            <Link to="/admin/payments" className={`mt-3 inline-block rounded underline underline-offset-4 ${focusRing}`}>
              {t("Verify under Payments")}
            </Link>
          )}
        </section>
      </div>
    </main>
  );
}
