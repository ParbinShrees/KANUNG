import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { noticeClass } from "../lib/ui.ts";

interface ChannelTotals {
  online: { total: number; count: number };
  inStore: { total: number; count: number };
}
interface Report {
  sales: { today: ChannelTotals; week: ChannelTotals; month: ChannelTotals };
  topProducts: { productCode: string; productName: string; quantity: number; revenue: number }[];
  stock: { stockValue: number; lowStockCount: number; outOfStockCount: number };
  pendingVerifications: number;
}

const PERIODS: [keyof Report["sales"], string][] = [
  ["today", "Today"],
  ["week", "This week"],
  ["month", "This month"],
];

export default function ReportsPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Report>("/api/reports")
      .then(setReport)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load reports."));
  }, []);

  return (
    <main className="mx-auto max-w-5xl px-6 py-8 text-stone-900">
      <h1 className="text-2xl font-semibold">Reports</h1>
      {error ? (
        <p role="alert" className={`mt-4 max-w-md ${noticeClass("error")}`}>
          {error}
        </p>
      ) : !report ? (
        <p role="status" className="mt-4 text-stone-600">
          Loading…
        </p>
      ) : (
        <div className="mt-6 space-y-8">
          <section aria-labelledby="sales-heading">
            <h2 id="sales-heading" className="text-lg font-medium">
              Sales
            </h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              {PERIODS.map(([key, label]) => {
                const { online, inStore } = report.sales[key];
                return (
                  <div key={key} className="rounded-lg border border-stone-200 p-4">
                    <p className="text-sm font-medium text-stone-600">{label}</p>
                    <p className="mt-1 text-xl font-semibold tabular-nums">{formatRupees(online.total + inStore.total)}</p>
                    <dl className="mt-2 space-y-0.5 text-sm text-stone-600">
                      <div className="flex justify-between">
                        <dt>Online ({online.count})</dt>
                        <dd className="tabular-nums">{formatRupees(online.total)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>In-store ({inStore.count})</dt>
                        <dd className="tabular-nums">{formatRupees(inStore.total)}</dd>
                      </div>
                    </dl>
                  </div>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="top-heading">
            <h2 id="top-heading" className="text-lg font-medium">
              Top-selling products this month
            </h2>
            {report.topProducts.length === 0 ? (
              <p className="mt-2 text-stone-600">No sales yet this month.</p>
            ) : (
              <div className="relative mt-2 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-stone-300 text-stone-600">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">Product</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Code</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Sold</th>
                      <th scope="col" className="py-2 text-right font-medium">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.topProducts.map((p) => (
                      <tr key={p.productCode} className="border-b border-stone-200">
                        <td className="py-2 pr-4">{p.productName}</td>
                        <td className="whitespace-nowrap py-2 pr-4 font-mono text-xs text-stone-600">{p.productCode}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{p.quantity}</td>
                        <td className="py-2 text-right tabular-nums">{formatRupees(p.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-labelledby="stock-heading">
            <h2 id="stock-heading" className="text-lg font-medium">
              Stock and payments
            </h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-4">
              <Stat label="Stock value (at cost)" value={formatRupees(report.stock.stockValue)} />
              <Stat label="Low stock" value={String(report.stock.lowStockCount)} link={report.stock.lowStockCount > 0 ? "/admin" : undefined} />
              <Stat label="Out of stock" value={String(report.stock.outOfStockCount)} link={report.stock.outOfStockCount > 0 ? "/admin" : undefined} />
              <Stat
                label="Awaiting payment verification"
                value={String(report.pendingVerifications)}
                link={report.pendingVerifications > 0 ? "/admin/payments" : undefined}
              />
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function Stat({ label, value, link }: { label: string; value: string; link?: string }) {
  const body = (
    <div className="rounded-lg border border-stone-200 p-4">
      <p className="text-sm font-medium text-stone-600">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
  return link ? (
    <Link to={link} className="rounded-lg transition-colors hover:bg-stone-50">
      {body}
    </Link>
  ) : (
    body
  );
}
