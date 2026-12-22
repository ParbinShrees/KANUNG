import { useEffect, useState, type FormEvent } from "react";
import { ApiError, apiFetch } from "../lib/api.ts";
import { inputClass } from "../lib/ui.ts";
import { Button, Notice, PageHeader } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

interface EmailSettings {
  alertEmails: string[];
  saleEmailsOn: boolean;
  lowStockEmailsOn: boolean;
  dailySummaryOn: boolean;
  /** "HH:MM", Nepal time. */
  dailySummaryTime: string;
  smtpConfigured: boolean;
}

const toList = (text: string) => text.split(/[\s,;]+/).map((a) => a.trim()).filter(Boolean);

// Admins choose where sale emails go. The Gmail login itself stays in kanung-backend/.env.
export default function EmailSettingsPage() {
  const [settings, setSettings] = useState<EmailSettings | null>(null);
  const { t } = useT();
  const [addresses, setAddresses] = useState("");
  const [saleEmailsOn, setSaleEmailsOn] = useState(true);
  const [lowStockEmailsOn, setLowStockEmailsOn] = useState(true);
  const [dailySummaryOn, setDailySummaryOn] = useState(true);
  const [dailySummaryTime, setDailySummaryTime] = useState("20:00");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState<"save" | "test" | null>(null);

  function apply(next: EmailSettings) {
    setSettings(next);
    setAddresses(next.alertEmails.join("\n"));
    setSaleEmailsOn(next.saleEmailsOn);
    setLowStockEmailsOn(next.lowStockEmailsOn);
    setDailySummaryOn(next.dailySummaryOn);
    setDailySummaryTime(next.dailySummaryTime);
  }

  useEffect(() => {
    apiFetch<EmailSettings>("/api/settings/email")
      .then(apply)
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : t("Could not load the email settings.")));
  }, [t]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("save");
    setNotice(null);
    try {
      apply(await apiFetch<EmailSettings>("/api/settings/email", { method: "PUT", body: JSON.stringify({ alertEmails: toList(addresses), saleEmailsOn, lowStockEmailsOn, dailySummaryOn, dailySummaryTime }) }));
      setNotice({ tone: "success", text: t("Saved.") });
    } catch (err) {
      const details = err instanceof ApiError && Array.isArray(err.details) ? (err.details as { reason: string }[]).map((d) => d.reason).join(" ") : "";
      setNotice({ tone: "error", text: details || (err instanceof Error ? err.message : t("Could not save.")) });
    } finally {
      setBusy(null);
    }
  }

  async function sendTest() {
    setBusy("test");
    setNotice(null);
    try {
      const { result, to } = await apiFetch<{ result: "sent" | "printed"; to: string[] }>("/api/settings/email/test", { method: "POST" });
      setNotice(
        result === "sent"
          ? { tone: "success", text: t("Test email sent to {to}. Check the inbox (and the spam folder).", { to: to.join(", ") }) }
          : { tone: "info", text: settings?.smtpConfigured ? t("Not sent: save an address first.") : t("Not sent: Gmail is not connected yet, so the email was printed in the server console.") },
      );
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? t("Gmail refused the email: {reason}", { reason: err.message }) : t("Could not send the test email.") });
    } finally {
      setBusy(null);
    }
  }

  if (!settings) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
        <p role={loadError ? "alert" : "status"} className={loadError ? "text-red-700" : "text-shop-muted"}>
          {loadError ?? t("Loading…")}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <PageHeader title={t("Email")} description={t("Where the shop sends an email for every sale and payment, and a daily summary. Emails are sent from the shop's Gmail account.")} />

      <Notice tone={settings.smtpConfigured ? "success" : "info"} className="mt-6 max-w-xl">
        {settings.smtpConfigured
          ? t("Gmail is connected.")
          : t("Gmail is not connected yet: add SMTP_USER and SMTP_PASS (a Gmail app password) to kanung-backend/.env and restart the app. Until then, emails are printed in the server console. See SETUP_GUIDE.md.")}
      </Notice>

      <form onSubmit={save} noValidate className="mt-6 max-w-xl space-y-6">
        <div>
          <label htmlFor="alert-emails" className="block text-sm font-medium text-shop-ink">
            {t("Send sale emails to")}
          </label>
          <p className="text-sm text-shop-muted">{t("One address per line, up to 5.")}</p>
          <textarea id="alert-emails" rows={3} value={addresses} onChange={(e) => setAddresses(e.target.value)} className={inputClass} autoComplete="email" />
        </div>

        <label className="flex items-center gap-2 text-sm text-shop-ink">
          <input type="checkbox" checked={saleEmailsOn} onChange={(e) => setSaleEmailsOn(e.target.checked)} className="accent-shop-ink" />
          {t("Email me for every sale and payment")}
        </label>
        <label className="flex items-center gap-2 text-sm text-shop-ink">
          <input type="checkbox" checked={lowStockEmailsOn} onChange={(e) => setLowStockEmailsOn(e.target.checked)} className="accent-shop-ink" />
          {t("Email me when a sale leaves an item at its low-stock level, once until it is restocked")}
        </label>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-shop-ink">{t("Daily summary")}</legend>
          <label className="flex items-center gap-2 text-sm text-shop-ink">
            <input type="checkbox" checked={dailySummaryOn} onChange={(e) => setDailySummaryOn(e.target.checked)} className="accent-shop-ink" />
            {t("Email me a summary every day: sales, cost, profit, top products and payments waiting")}
          </label>
          <div className="w-40">
            <label htmlFor="summary-time" className="block text-sm text-shop-ink">
              {t("Send it at (Nepal time)")}
            </label>
            <input
              id="summary-time"
              type="time"
              required
              value={dailySummaryTime}
              disabled={!dailySummaryOn}
              onChange={(e) => setDailySummaryTime(e.target.value)}
              className={`${inputClass} tabular-nums disabled:opacity-50`}
            />
          </div>
        </fieldset>

        <div aria-live="polite">{notice && <Notice tone={notice.tone}>{notice.text}</Notice>}</div>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy !== null}>
            {busy === "save" ? t("Saving…") : t("Save")}
          </Button>
          <Button type="button" onClick={() => void sendTest()} disabled={busy !== null || settings.alertEmails.length === 0} variant="secondary" size="sm">
            {busy === "test" ? t("Sending…") : t("Send a test email")}
          </Button>
        </div>
      </form>
    </main>
  );
}
