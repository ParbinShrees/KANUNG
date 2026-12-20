import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { formatDateTime, ORDER_STATUS_LABEL, PAYMENT_LABEL, type OrderStatus } from "../lib/orders.ts";
import { focusRing, inputClass } from "../lib/ui.ts";

interface OrderRow {
  id: string;
  orderNumber: string;
  customerName: string | null;
  customerPhone: string | null;
  shippingCity: string | null;
  paymentMethod: string;
  orderStatus: OrderStatus;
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
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load orders."));
    }, 250);
    return () => clearTimeout(timer);
  }, [status, search]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <h1 className="text-2xl font-semibold">Orders</h1>

      <nav aria-label="Order status" className="mt-6 flex flex-wrap gap-1 border-b border-shop-line">
        {TABS.map(([value, label]) => (
          <button
            key={label}
            type="button"
            aria-current={status === value ? "page" : undefined}
            onClick={() => setParams(value === "PENDING" ? {} : { status: value }, { replace: true })}
            className={`-mb-px border-b-2 px-3 py-2 text-sm transition-colors ${status === value ? "border-shop-ink font-medium" : "border-transparent text-shop-muted hover:text-shop-ink"} ${focusRing}`}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-4 w-full max-w-sm">
        <label htmlFor="order-search" className="block text-sm font-medium text-shop-ink">
          Search
        </label>
        <input id="order-search" type="search" placeholder="Order number, name or phone" value={search} onChange={(e) => setSearch(e.target.value)} className={inputClass} />
      </div>

      {error ? (
        <p role="alert" className="mt-6 text-red-700">
          {error}
        </p>
      ) : !items ? (
        <p role="status" className="mt-6 text-shop-muted">
          Loading orders…
        </p>
      ) : items.length === 0 ? (
        <p className="mt-6 text-shop-muted">{search ? "No orders match this search." : "No orders here."}</p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-shop-line text-shop-muted">
              <tr>
                <th scope="col" className="py-3 pr-4 font-medium">Order</th>
                <th scope="col" className="py-3 pr-4 font-medium">Customer</th>
                <th scope="col" className="hidden py-3 pr-4 font-medium md:table-cell">Placed</th>
                <th scope="col" className="hidden py-3 pr-4 font-medium sm:table-cell">Payment</th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">Total</th>
                <th scope="col" className="py-3 font-medium">Status</th>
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
                  <td className="hidden py-3 pr-4 text-shop-muted sm:table-cell">{PAYMENT_LABEL[o.paymentMethod] ?? o.paymentMethod}</td>
                  <td className="whitespace-nowrap py-3 pr-4 text-right tabular-nums">{formatRupees(o.total)}</td>
                  <td className="whitespace-nowrap py-3">{ORDER_STATUS_LABEL[o.orderStatus]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
