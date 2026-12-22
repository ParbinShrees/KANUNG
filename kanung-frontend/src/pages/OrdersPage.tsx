import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { formatDateTime, ORDER_STATUS_TONE, PAYMENT_LABEL, statusLabel, type OrderStatus } from "../lib/orders.ts";
import { focusRing } from "../lib/ui.ts";
import { Badge, EmptyState, Field, Input, Notice, PageHeader, Table } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

interface OrderRow {
  id: string;
  orderNumber: string;
  customerName: string | null;
  customerPhone: string | null;
  shippingCity: string | null;
  paymentMethod: string;
  orderStatus: OrderStatus;
  packedAt: string | null;
  total: number;
  createdAt: string;
}

const TABS: [OrderStatus | "", string][] = [
  ["PENDING", "New"],
  ["CONFIRMED", "Confirmed"],
  ["SHIPPED", "Shipped"],
  ["DELIVERED", "Delivered"],
  ["CANCELLED", "Cancelled"],
  ["", "All"],
];

export default function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const { t } = useT();
  const status = params.get("status") ?? "PENDING";
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<OrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const query = new URLSearchParams({ ...(status && { status }), ...(search.trim() && { search: search.trim() }) });
      apiFetch<{ items: OrderRow[] }>(`/api/orders?${query}`)
        .then((body) => {
          setItems(body.items);
          setError(null);
        })
        .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load orders.")));
    }, 250);
    return () => clearTimeout(timer);
  }, [status, search, t]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <PageHeader title={t("Orders")} />

      <nav aria-label={t("Order status")} className="mt-6 flex flex-wrap gap-1 border-b border-shop-line">
        {TABS.map(([value, label]) => (
          <button
            key={label}
            type="button"
            aria-current={status === value ? "page" : undefined}
            onClick={() => setParams(value === "PENDING" ? {} : { status: value }, { replace: true })}
            className={`-mb-px border-b-2 px-3 py-2 text-sm transition-colors ${status === value ? "border-shop-ink font-medium" : "border-transparent text-shop-muted hover:text-shop-ink"} ${focusRing}`}
          >
            {t(label)}
          </button>
        ))}
      </nav>

      <Field label={t("Search")} className="mt-4 w-full max-w-sm">
        <Input id="order-search" type="search" placeholder={t("Order number, name or phone")} value={search} onChange={(e) => setSearch(e.target.value)} />
      </Field>

      {error ? (
        <Notice tone="error" className="mt-6">
          {error}
        </Notice>
      ) : !items ? (
        <p role="status" className="mt-6 text-shop-muted">
          {t("Loading orders…")}
        </p>
      ) : items.length === 0 ? (
        <div className="mt-6">
          <EmptyState title={search ? t("No orders match this search.") : t("No orders here.")} />
        </div>
      ) : (
        <Table className="mt-6">
            <thead className="border-b border-shop-line text-shop-muted">
              <tr>
                <th scope="col" className="py-3 pr-4 font-medium">{t("Order")}</th>
                <th scope="col" className="py-3 pr-4 font-medium">{t("Customer")}</th>
                <th scope="col" className="hidden py-3 pr-4 font-medium md:table-cell">{t("Placed")}</th>
                <th scope="col" className="hidden py-3 pr-4 font-medium sm:table-cell">{t("Payment")}</th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">{t("Total")}</th>
                <th scope="col" className="py-3 font-medium">{t("Status")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((o) => (
                <tr key={o.id} className="border-b border-shop-line">
                  <th scope="row" className="whitespace-nowrap py-3 pr-4 font-normal">
                    <Link to={`/admin/orders/${o.id}`} className={`rounded font-mono text-sm underline-offset-4 hover:underline ${focusRing}`}>
                      {o.orderNumber}
                    </Link>
                  </th>
                  <td className="min-w-40 py-3 pr-4">
                    {o.customerName}
                    <span className="block text-xs text-shop-muted">
                      {o.customerPhone} · {o.shippingCity}
                    </span>
                  </td>
                  <td className="hidden whitespace-nowrap py-3 pr-4 text-shop-muted md:table-cell">{formatDateTime(o.createdAt)}</td>
                  <td className="hidden py-3 pr-4 text-shop-muted sm:table-cell">{t(PAYMENT_LABEL[o.paymentMethod] ?? o.paymentMethod)}</td>
                  <td className="whitespace-nowrap py-3 pr-4 text-right tabular-nums">{formatRupees(o.total)}</td>
                  <td className="py-3">
                    <Badge tone={ORDER_STATUS_TONE[o.orderStatus]}>{t(statusLabel(o))}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
        </Table>
      )}
    </main>
  );
}
