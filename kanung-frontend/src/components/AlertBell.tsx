import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.tsx";
import { apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { formatDateTime } from "../lib/orders.ts";
import { focusRing } from "../lib/ui.ts";
import { useT } from "../i18n/index.tsx";

interface Alert {
  id: string;
  kind: string;
  title: string;
  paid: boolean;
  unread: boolean;
  createdAt: string;
  order: {
    id: string;
    orderNumber: string;
    customerName: string | null;
    total: number;
    items: { productName: string; size: string; color: string; quantity: number }[];
  };
}

const CHECK_EVERY_MS = 60_000;

// Sale and payment alerts for the signed-in role, in the back-office header.
export default function AlertBell() {
  const { user } = useAuth();
  const { t } = useT();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const canOpenOrders = user?.areas.includes("orders") ?? false;

  const load = useCallback(() => {
    apiFetch<{ unread: number; items: Alert[] }>("/api/alerts")
      .then((body) => {
        setAlerts(body.items);
        setUnread(body.unread);
        setError(false);
      })
      .catch(() => setError(true));
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !panel.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      setUnread(0);
      apiFetch("/api/alerts/seen", { method: "POST" }).catch(() => undefined);
    }
  }

  return (
    <div ref={panel} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={unread > 0 ? t("Sale alerts, {count} new", { count: unread }) : t("Sale alerts")}
        className={`relative flex size-9 items-center justify-center rounded-lg border border-shop-line text-shop-muted transition-colors hover:bg-shop-panel ${focusRing}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-shop-primary px-1.5 text-center text-xs leading-5 text-white tabular-nums">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-4 top-28 z-20 overflow-hidden sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 rounded-xl border border-shop-line bg-white shadow-lg">
          <p className="border-b border-shop-line px-4 py-3 text-sm font-medium">{t("Sale alerts")}</p>
          {error && alerts.length === 0 ? (
            <p role="alert" className="px-4 py-6 text-sm text-red-700">
              {t("Could not load alerts. Try again in a minute.")}
            </p>
          ) : alerts.length === 0 ? (
            <p className="px-4 py-6 text-sm text-shop-muted">{t("No sales yet. New orders and payments show up here.")}</p>
          ) : (
            <ul className="max-h-[70vh] divide-y divide-shop-line overflow-y-auto">
              {alerts.map((alert) => (
                <li key={alert.id}>
                  <Link
                    to={canOpenOrders ? `/admin/orders/${alert.order.id}` : "/admin/payments"}
                    onClick={() => setOpen(false)}
                    className={`block px-4 py-3 text-sm transition-colors hover:bg-shop-bg ${alert.unread ? "bg-shop-bg" : ""} ${focusRing}`}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-medium text-shop-ink">
                        {alert.unread && <span className="mr-1.5 inline-block size-1.5 rounded-full bg-shop-primary align-middle" aria-label={t("New")} />}
                        {t(alert.title)}
                      </span>
                      <span className={`shrink-0 text-xs ${alert.paid ? "text-emerald-700" : "text-amber-700"}`}>{alert.paid ? t("Paid") : alert.kind === "PAYMENT_PROBLEM" ? t("Needs a check") : t("Not paid yet")}</span>
                    </span>
                    <span className="mt-0.5 block text-shop-muted">
                      <span className="font-mono text-xs">{alert.order.orderNumber}</span> · {alert.order.customerName ?? t("Walk-in customer")} ·{" "}
                      <span className="tabular-nums">{formatRupees(alert.order.total)}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-shop-muted">
                      {alert.order.items.map((i) => `${i.quantity} × ${i.productName} (${i.size}, ${i.color})`).join(", ")}
                    </span>
                    <span className="mt-0.5 block text-xs text-shop-muted">{formatDateTime(alert.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
