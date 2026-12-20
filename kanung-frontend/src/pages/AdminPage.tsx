import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.tsx";
import { apiFetch } from "../lib/api.ts";
import { focusRing } from "../lib/ui.ts";
import { Card, Notice, PageHeader, Table } from "../components/ui.tsx";
import { PeriodCard, type Report } from "./ReportsPage.tsx";
import type { StockVariant } from "./StockPage.tsx";
import { useT } from "../i18n/index.tsx";

// Back-office home, open to every signed-in role: bank transfers waiting for those who verify
// payments, low stock for those who handle stock (every role has at least one of the two).
export default function AdminPage() {
  const { user } = useAuth();
  const { t } = useT();
  // Set by pages that send the user here after an action, e.g. a password change.
  const notice = (useLocation().state as { notice?: string } | null)?.notice;

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      {notice && (
        <Notice tone="success" className="mb-6 max-w-md">
          {t(notice)}
        </Notice>
      )}
      <PageHeader title={t("Back office")} description={<LiveTheme />} />
      {user?.areas.includes("settings") && <EmailReminder />}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {user?.areas.includes("reports") && <SalesToday />}
        {user?.areas.includes("payments") && <PendingPayments />}
      </div>
      {user?.areas.includes("stockMove") && <LowStock />}
    </main>
  );
}

// Until an admin sets where sale emails go, they are only printed in the server console.
function EmailReminder() {
  const { t } = useT();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    apiFetch<{ alertEmails: string[] }>("/api/settings/email")
      .then((body) => setMissing(body.alertEmails.length === 0))
      .catch(() => setMissing(false));
  }, []);
  if (!missing) return null;
  return (
    <Notice className="mt-6 max-w-xl">
      {t("Add an address to receive sale emails.")}{" "}
      <Link to="/admin/email" className={`underline ${focusRing}`}>
        {t("Open Email settings")}
      </Link>
    </Notice>
  );
}

function SalesToday() {
  const { t } = useT();
  const [today, setToday] = useState<Report["sales"]["today"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiFetch<Report>("/api/reports")
      .then((report) => setToday(report.sales.today))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load sales.")));
  }, [t]);

  return (
    <Card labelledBy="today-heading">
      <h2 id="today-heading" className="text-base font-medium">
        {t("Sales today")}
      </h2>
      {error ? (
        <Notice tone="error" className="mt-3">
          {error}
        </Notice>
      ) : !today ? (
        <p role="status" className="mt-2 text-shop-muted">
          {t("Loading…")}
        </p>
      ) : (
        <div className="mt-3">
          <PeriodCard label={t("Paid so far today")} totals={today} bare />
          <Link to="/admin/reports" className={`mt-3 inline-block text-sm text-shop-muted underline ${focusRing}`}>
            {t("Week and month in Reports")}
          </Link>
        </div>
      )}
    </Card>
  );
}

function PendingPayments() {
  const { t } = useT();
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiFetch<{ items: unknown[] }>("/api/payments")
      .then((body) => setCount(body.items.length))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load payments.")));
  }, [t]);

  return (
    <Card labelledBy="payments-heading">
      <h2 id="payments-heading" className="text-base font-medium">
        {t("Bank transfers")}
      </h2>
      {error ? (
        <Notice tone="error" className="mt-3">
          {error}
        </Notice>
      ) : count === null ? (
        <p role="status" className="mt-2 text-shop-muted">
          {t("Loading…")}
        </p>
      ) : count === 0 ? (
        <p className="mt-2 text-shop-muted">{t("No transfers waiting to be checked.")}</p>
      ) : (
        <p className="mt-2">
          <span className="text-3xl font-medium tabular-nums">{count}</span> {t("waiting to be checked.")}{" "}
          <Link to="/admin/payments" className={`text-shop-muted underline ${focusRing}`}>
            {t("Open Payments")}
          </Link>
        </p>
      )}
    </Card>
  );
}

function LiveTheme() {
  const { t } = useT();
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    apiFetch<{ themeName: string }>("/api/shop/theme")
      .then((body) => setName(body.themeName))
      .catch(() => setName(null));
  }, []);
  if (!name) return null;
  return (
    <>
      {t("Current look:")} <span className="text-shop-ink">{name}</span>
    </>
  );
}

function LowStock() {
  const { t } = useT();
  const [items, setItems] = useState<StockVariant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiFetch<{ items: StockVariant[] }>("/api/stock/low")
      .then((body) => setItems(body.items))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load low stock.")));
  }, [t]);

  return (
    <section aria-labelledby="low-heading" className="mt-8">
      <h2 id="low-heading" className="text-lg font-medium">
        {t("Low stock")}
      </h2>
      {error ? (
        <Notice tone="error" className="mt-3">
          {error}
        </Notice>
      ) : !items ? (
        <p role="status" className="mt-2 text-shop-muted">
          {t("Loading…")}
        </p>
      ) : items.length === 0 ? (
        <p className="mt-2 text-shop-muted">{t("Everything is above its low-stock level.")}</p>
      ) : (
        <Table className="mt-3">
            <thead className="border-b border-shop-line text-shop-muted">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">{t("Item")}</th>
                <th scope="col" className="hidden py-2 pr-4 font-medium sm:table-cell">{t("SKU")}</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">{t("Available")}</th>
                <th scope="col" className="py-2 font-medium"><span className="sr-only">{t("Action")}</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((v) => (
                <tr key={v.id} className="border-b border-shop-line">
                  <td className="py-2 pr-4">
                    {v.productName} · {v.size} · {v.color}
                  </td>
                  <td className="hidden whitespace-nowrap py-2 pr-4 sm:table-cell font-mono text-xs text-shop-muted">{v.sku}</td>
                  <td className={`py-2 pr-4 text-right tabular-nums ${v.availableQuantity <= 0 ? "text-red-700" : ""}`}>
                    {v.availableQuantity <= 0 ? t("Out of stock") : v.availableQuantity}
                  </td>
                  <td className="py-2 text-right">
                    <Link to={`/admin/stock?search=${encodeURIComponent(v.sku)}`} className={`whitespace-nowrap text-shop-muted underline ${focusRing}`}>
                      {t("Record stock")}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
        </Table>
      )}
    </section>
  );
}
