import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { formatDateTime, PAYMENT_LABEL } from "../lib/orders.ts";
import { imageSrc } from "../lib/products.ts";
import { focusRing } from "../lib/ui.ts";
import { Button, EmptyState, Notice, PageHeader } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

interface Pending {
  id: string;
  orderNumber: string;
  customerName: string | null;
  customerPhone: string | null;
  paymentMethod: string;
  total: number;
  createdAt: string;
  paymentProofs: { id: string; imageUrl: string; bankReference: string | null; amount: number; uploadedAt: string }[];
}

export default function PaymentsPage() {
  const [items, setItems] = useState<Pending[] | null>(null);
  const { t } = useT();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ items: Pending[] }>("/api/payments")
      .then((body) => setItems(body.items))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load payments.")));
  }, [t]);

  async function decide(order: Pending, decision: "approve" | "reject") {
    let reason: string | undefined;
    if (decision === "reject") {
      const answer = window.prompt(t("Reject the payment for {order}? The order is cancelled and its items go back on sale.", { order: order.orderNumber }) + "\n\n" + t("Reason (optional):"), t("Payment not received"));
      if (answer === null) return;
      reason = answer.trim() || undefined;
    }
    setBusy(order.id);
    setNotice(null);
    try {
      await apiFetch(`/api/payments/${order.id}`, { method: "POST", body: JSON.stringify({ decision, reason }) });
      setItems((list) => list?.filter((o) => o.id !== order.id) ?? null);
      setNotice({
        tone: "success",
        text: decision === "approve" ? t("{order} verified. The order is confirmed and its stock taken out.", { order: order.orderNumber }) : t("{order} rejected and cancelled.", { order: order.orderNumber }),
      });
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : t("That did not work. Please try again.") });
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <PageHeader title={t("Payments to verify")} description={t("Bank transfers and Fonepay payments sent by customers.")} />
      <Notice className="mt-4 max-w-2xl">{t("A screenshot can be faked. Approve only after you see the money in the bank or Fonepay app, with the same amount and reference.")}</Notice>
      {notice && (
        <Notice tone={notice.tone} className="mt-4 max-w-2xl">
          {notice.text}
        </Notice>
      )}

      {error ? (
        <Notice tone="error" className="mt-6">
          {error}
        </Notice>
      ) : !items ? (
        <p role="status" className="mt-6 text-shop-muted">
          {t("Loading payments…")}
        </p>
      ) : items.length === 0 ? (
        <div className="mt-6">
          <EmptyState title={t("Nothing to verify right now.")} />
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {items.map((order) => {
            const proof = order.paymentProofs[0];
            return (
              <li key={order.id} className="flex flex-wrap gap-6 rounded-xl border border-shop-line bg-white p-5">
                {proof && (
                  <a href={imageSrc(proof.imageUrl)} target="_blank" rel="noreferrer" className={`shrink-0 rounded-lg ${focusRing}`}>
                    <img src={imageSrc(proof.imageUrl)} alt={t("Payment proof for {order}", { order: order.orderNumber })} className="h-40 w-32 rounded-lg bg-shop-panel object-cover" />
                    <span className="mt-1 block text-xs text-shop-muted underline">{t("Open full size")}</span>
                  </a>
                )}
                <div className="min-w-56 flex-1">
                  <p className="font-mono">{order.orderNumber}</p>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
                    <dt className="text-shop-muted">{t("Paid by")}</dt>
                    <dd className="font-medium">{t(PAYMENT_LABEL[order.paymentMethod] ?? order.paymentMethod)}</dd>
                    <dt className="text-shop-muted">{t("Amount due")}</dt>
                    <dd className="font-medium tabular-nums">{formatRupees(order.total)}</dd>
                    <dt className="text-shop-muted">{t("Reference")}</dt>
                    <dd className="font-mono">{proof?.bankReference ?? "—"}</dd>
                    <dt className="text-shop-muted">{t("Customer")}</dt>
                    <dd>
                      {order.customerName} · {order.customerPhone}
                    </dd>
                    <dt className="text-shop-muted">{t("Sent")}</dt>
                    <dd>{proof ? formatDateTime(proof.uploadedAt) : "—"}</dd>
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Button type="button" disabled={busy === order.id} onClick={() => void decide(order, "approve")}>
                      {t("Approve")}
                    </Button>
                    <Button type="button" variant="danger" disabled={busy === order.id} onClick={() => void decide(order, "reject")}>
                      {t("Reject")}
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
