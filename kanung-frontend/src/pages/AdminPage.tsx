import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.tsx";
import { apiFetch } from "../lib/api.ts";
import { focusRing, noticeClass } from "../lib/ui.ts";
import { PeriodCard, type Report } from "./ReportsPage.tsx";
import type { StockVariant } from "./StockPage.tsx";

// Back-office home, open to every signed-in role: bank transfers waiting for those who verify
// payments, low stock for those who handle stock (every role has at least one of the two).
export default function AdminPage() {
  const { user } = useAuth();
  // Set by pages that send the user here after an action, e.g. a password change.
  const notice = (useLocation().state as { notice?: string } | null)?.notice;

  return (
    <main className="mx-auto max-w-5xl px-6 py-8 text-shop-ink">
      {notice && (
        <p role="status" className={`mb-6 max-w-md ${noticeClass("success")}`}>
          {notice}
        </p>
      )}
      <h1 className="text-2xl font-semibold">Back office</h1>
      <LiveTheme />
      {user?.areas.includes("settings") && <EmailReminder />}
      {user?.areas.includes("reports") && <SalesToday />}
      {user?.areas.includes("payments") && <PendingPayments />}
      {user?.areas.includes("stockMove") && <LowStock />}
    </main>
  );
}

// Until an admin sets where sale emails go, they are only printed in the server console.
function EmailReminder() {
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    apiFetch<{ alertEmails: string[] }>("/api/settings/email")
      .then((body) => setMissing(body.alertEmails.length === 0))
      .catch(() => setMissing(false));
  }, []);
  if (!missing) return null;
  return (
    <p className={`mt-6 max-w-xl ${noticeClass("info")}`}>
      Add an address to receive sale emails.{" "}
      <Link to="/admin/email" className={`underline ${focusRing}`}>
        Open Email settings
      </Link>
    </p>
  );
}

function SalesToday() {
  const [today, setToday] = useState<Report["sales"]["today"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiFetch<Report>("/api/reports")
      .then((report) => setToday(report.sales.today))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load sales."));
  }, []);

  return (
    <section aria-labelledby="today-heading" className="mt-6">
      <h2 id="today-heading" className="text-lg font-medium">
        Sales today
      </h2>
      {error ? (
        <p role="alert" className="mt-2 text-red-700">
          {error}
        </p>
      ) : !today ? (
        <p role="status" className="mt-2 text-shop-muted">
          Loading�
        </p>
      ) : (
        <div className="mt-3 max-w-xs">
          <PeriodCard label="Paid so far today" totals={today} />
          <Link to="/admin/reports" className={`mt-2 inline-block text-sm text-shop-muted underline ${focusRing}`}>
            Week and month in Reports
          </Link>
        </div>
      )}
    </section>
  );
}

function PendingPayments() {
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiFetch<{ items: unknown[] }>("/api/payments")
      .then((body) => setCount(body.items.length))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load payments."));
  }, []);

  return (
    <section aria-labelledby="payments-heading" className="mt-6">
      <h2 id="payments-heading" className="text-lg font-medium">
        Bank transfers
      </h2>
      {error ? (
        <p role="alert" className="mt-2 text-red-700">
          {error}
        </p>
      ) : count === null ? (
        <p role="status" className="mt-2 text-shop-muted">
          Loading…
        </p>
      ) : count === 0 ? (
        <p className="mt-2 text-shop-muted">No transfers waiting to be checked.</p>
      ) : (
        <p className="mt-2">
          <span className="tabular-nums">{count}</span> waiting to be checked.{" "}
          <Link to="/admin/payments" className={`text-shop-muted underline ${focusRing}`}>
            Open Payments
          </Link>
        </p>
      )}
    </section>
  );
}

function LiveTheme() {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    apiFetch<{ themeName: string }>("/api/shop/theme")
      .then((body) => setName(body.themeName))
      .catch(() => setName(null));
  }, []);
  if (!name) return null;
  return (
    <p className="mt-1 text-sm text-shop-muted">
      Current look: <span className="text-shop-ink">{name}</span>
    </p>
  );
}

function LowStock() {
  const [items, setItems] = useState<StockVariant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    apiFetch<{ items: StockVariant[] }>("/api/stock/low")
      .then((body) => setItems(body.items))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load low stock."));
  }, []);

  return (
    <section aria-labelledby="low-heading" className="mt-6">
      <h2 id="low-heading" className="text-lg font-medium">
        Low stock
      </h2>
      {error ? (
        <p role="alert" className="mt-2 text-red-700">
          {error}
        </p>
      ) : !items ? (
        <p role="status" className="mt-2 text-shop-muted">
          Loading…
        </p>
      ) : items.length === 0 ? (
        <p className="mt-2 text-shop-muted">Everything is above its low-stock level.</p>
      ) : (
        <div className="relative mt-2 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-shop-line text-shop-muted">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">Item</th>
                <th scope="col" className="py-2 pr-4 font-medium">SKU</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Available</th>
                <th scope="col" className="py-2 font-medium"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((v) => (
                <tr key={v.id} className="border-b border-shop-line">
                  <td className="py-2 pr-4">
                    {v.productName} · {v.size} · {v.color}
                  </td>
                  <td className="whitespace-nowrap py-2 pr-4 font-mono text-xs text-shop-muted">{v.sku}</td>
                  <td className={`py-2 pr-4 text-right tabular-nums ${v.availableQuantity <= 0 ? "text-red-700" : ""}`}>
                    {v.availableQuantity <= 0 ? "Out of stock" : v.availableQuantity}
                  </td>
                  <td className="py-2 text-right">
                    <Link to={`/admin/stock?search=${encodeURIComponent(v.sku)}`} className={`whitespace-nowrap text-shop-muted underline ${focusRing}`}>
                      Record stock
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
