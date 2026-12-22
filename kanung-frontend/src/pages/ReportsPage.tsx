import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { focusRing } from "../lib/ui.ts";
import { EmptyState, Notice, PageHeader, Table } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

export interface ChannelTotals {
  online: { total: number; count: number };
  inStore: { total: number; count: number };
  itemsSold: number;
  cost: number;
  profit: number;
  /** Discount codes taken off orders; already subtracted from profit. */
  discounts: number;
  /** Items sold without a cost price; left out of cost and profit. */
  costMissing: number;
}
export interface Report {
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
  const { t } = useT();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Report>("/api/reports")
      .then(setReport)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load reports.")));
  }, [t]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <PageHeader title={t("Reports")} description={t("Paid sales, profit, best sellers and stock, counted in Nepal time.")} />
      {error ? (
        <Notice tone="error" className="mt-4 max-w-md">
          {error}
        </Notice>
      ) : !report ? (
        <p role="status" className="mt-4 text-shop-muted">
          {t("Loading…")}
        </p>
      ) : (
        <div className="mt-6 space-y-8">
          <section aria-labelledby="sales-heading">
            <h2 id="sales-heading" className="text-lg font-medium">
              {t("Sales")}
            </h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              {PERIODS.map(([key, label]) => (
                <PeriodCard key={key} label={t(label)} totals={report.sales[key]} />
              ))}
            </div>
          </section>

          <section aria-labelledby="top-heading">
            <h2 id="top-heading" className="text-lg font-medium">
              {t("Top-selling products this month")}
            </h2>
            {report.topProducts.length === 0 ? (
              <div className="mt-3">
                <EmptyState title={t("No sales yet this month.")} />
              </div>
            ) : (
              <Table className="mt-3">
                  <thead className="border-b border-shop-line text-shop-muted">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">{t("Product")}</th>
                      <th scope="col" className="py-2 pr-4 font-medium">{t("Code")}</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">{t("Sold")}</th>
                      <th scope="col" className="py-2 text-right font-medium">{t("Revenue")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.topProducts.map((p) => (
                      <tr key={p.productCode} className="border-b border-shop-line">
                        <td className="py-2 pr-4">{p.productName}</td>
                        <td className="whitespace-nowrap py-2 pr-4 font-mono text-xs text-shop-muted">{p.productCode}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{p.quantity}</td>
                        <td className="py-2 text-right tabular-nums">{formatRupees(p.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
              </Table>
            )}
          </section>

          <section aria-labelledby="stock-heading">
            <h2 id="stock-heading" className="text-lg font-medium">
              {t("Stock and payments")}
            </h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label={t("Stock value (at cost)")} value={formatRupees(report.stock.stockValue)} />
              <Stat label={t("Low stock")} value={String(report.stock.lowStockCount)} link={report.stock.lowStockCount > 0 ? "/admin" : undefined} />
              <Stat label={t("Out of stock")} value={String(report.stock.outOfStockCount)} link={report.stock.outOfStockCount > 0 ? "/admin" : undefined} />
              <Stat
                label={t("Awaiting payment verification")}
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
    <div className="h-full rounded-xl border border-shop-line bg-white p-5 transition-colors hover:border-shop-muted/40">
      <p className="text-sm text-shop-muted">{label}</p>
      <p className="mt-1 text-2xl font-medium tabular-nums">{value}</p>
    </div>
  );
  return link ? (
    <Link to={link} className={`rounded-xl ${focusRing}`}>
      {body}
    </Link>
  ) : (
    body
  );
}

const row = (label: string, value: string) => (
  <div className="flex justify-between">
    <dt>{label}</dt>
    <dd className="tabular-nums">{value}</dd>
  </div>
);

/** One period's sales: total, online vs in-store, then items, cost and profit. */
export function PeriodCard({ label, totals, bare }: { label: string; totals: ChannelTotals; bare?: boolean }) {
  const { t } = useT();
  const { online, inStore, itemsSold, cost, profit, discounts, costMissing } = totals;
  return (
    <div className={bare ? "" : "rounded-xl border border-shop-line bg-white p-5"}>
      <p className="text-sm text-shop-muted">{label}</p>
      <p className="mt-1 text-2xl font-medium tabular-nums">{formatRupees(online.total + inStore.total)}</p>
      <dl className="mt-2 space-y-0.5 text-sm text-shop-muted">
        {row(t("Online ({count})", { count: online.count }), formatRupees(online.total))}
        {row(t("In-store ({count})", { count: inStore.count }), formatRupees(inStore.total))}
      </dl>
      <dl className="mt-2 space-y-0.5 border-t border-shop-line pt-2 text-sm text-shop-muted">
        {row(t("Items sold"), String(itemsSold))}
        {row(t("Cost"), formatRupees(cost))}
        {discounts > 0 && row(t("Discount codes"), `− ${formatRupees(discounts)}`)}
        <div className="flex justify-between font-medium text-shop-ink">
          <dt>{t("Profit")}</dt>
          <dd className="tabular-nums">{formatRupees(profit)}</dd>
        </div>
      </dl>
      {costMissing > 0 && (
        <p className="mt-2 text-xs text-amber-800">
          {costMissing === 1 ? t("Cost missing for 1 item, not counted in cost or profit") : t("Cost missing for {count} items, not counted in cost or profit", { count: costMissing })}
        </p>
      )}
    </div>
  );
}
