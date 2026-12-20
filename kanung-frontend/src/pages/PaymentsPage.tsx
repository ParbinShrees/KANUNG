import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { formatDateTime } from "../lib/orders.ts";
import { imageSrc } from "../lib/products.ts";
import { focusRing, noticeClass, primaryButton, secondaryButton } from "../lib/ui.ts";

interface Pending {
  id: string;
  orderNumber: string;
  customerName: string | null;
  customerPhone: string | null;
  total: number;
  createdAt: string;
  paymentProofs: { id: string; imageUrl: string; bankReference: string | null; amount: number; uploadedAt: string }[];
}

export default function PaymentsPage() {
  const [items, setItems] = useState<Pending[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ items: Pending[] }>("/api/payments")
      .then((body) => setItems(body.items))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load payments."));
  }, []);

  async function decide(order: Pending, decision: "approve" | "reject") {
    let reason: string | undefined;
    if (decision === "reject") {
      const answer = window.prompt(`Reject the payment for ${order.orderNumber}? The order is cancelled and its items go back on sale.\n\nReason (optional):`, "Payment not received");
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
        text: decision === "approve" ? `${order.orderNumber} verified. The order is confirmed and its stock taken out.` : `${order.orderNumber} rejected and cancelled.`,
      });
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "That did not work. Please try again." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <h1 className="text-2xl font-semibold">Payments to verify</h1>
      <p className="mt-1 text-shop-muted">Bank transfers sent by customers. Check each one against the bank statement before approving.</p>
      <div aria-live="polite" className="mt-4 max-w-2xl">
        {notice && <p className={noticeClass(notice.tone)}>{notice.text}</p>}
      </div>

      {error ? (
        <p role="alert" className="mt-6 text-red-700">
          {error}
        </p>
      ) : !items ? (
        <p role="status" className="mt-6 text-shop-muted">
          Loading payments…
        </p>
      ) : items.length === 0 ? (
        <p className="mt-6 text-shop-muted">Nothing to verify right now.</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {items.map((order) => {
            const proof = order.paymentProofs[0];
            return (
              <li key={order.id} className="flex flex-wrap gap-6 rounded-xl border border-shop-line bg-white p-5">
                {proof && (
                  <a href={imageSrc(proof.imageUrl)} target="_blank" rel="noreferrer" className={`shrink-0 rounded-lg ${focusRing}`}>
                    <img src={imageSrc(proof.imageUrl)} alt={`Transfer proof for ${order.orderNumber}`} className="h-40 w-32 rounded-lg bg-shop-panel object-cover" />
                    <span className="mt-1 block text-xs text-shop-muted underline">Open full size</span>
                  </a>
                )}
                <div className="min-w-56 flex-1">
                  <p className="font-mono">{order.orderNumber}</p>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
                    <dt className="text-shop-muted">Amount due</dt>
                    <dd className="font-medium tabular-nums">{formatRupees(order.total)}</dd>
                    <dt className="text-shop-muted">Reference</dt>
                    <dd className="font-mono">{proof?.bankReference ?? "—"}</dd>
                    <dt className="text-shop-muted">Customer</dt>
                    <dd>
                      {order.customerName} · {order.customerPhone}
                    </dd>
                    <dt className="text-shop-muted">Sent</dt>
                    <dd>{proof ? formatDateTime(proof.uploadedAt) : "—"}</dd>
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button type="button" disabled={busy === order.id} onClick={() => void decide(order, "approve")} className={primaryButton}>
                      Approve
                    </button>
                    <button type="button" disabled={busy === order.id} onClick={() => void decide(order, "reject")} className={secondaryButton}>
                      Reject
                    </button>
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
