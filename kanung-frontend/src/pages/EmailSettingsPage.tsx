import { useEffect, useState, type FormEvent } from "react";
import { ApiError, apiFetch } from "../lib/api.ts";
import { inputClass, noticeClass, primaryButton, secondaryButton } from "../lib/ui.ts";

interface EmailSettings {
  alertEmails: string[];
  saleEmailsOn: boolean;
  dailySummaryOn: boolean;
  /** "HH:MM", Nepal time. */
  dailySummaryTime: string;
  smtpConfigured: boolean;
}

const toList = (text: string) => text.split(/[\s,;]+/).map((a) => a.trim()).filter(Boolean);

// Admins choose where sale emails go. The Gmail login itself stays in kanung-backend/.env.
export default function EmailSettingsPage() {
  const [settings, setSettings] = useState<EmailSettings | null>(null);
  const [addresses, setAddresses] = useState("");
  const [saleEmailsOn, setSaleEmailsOn] = useState(true);
  const [dailySummaryOn, setDailySummaryOn] = useState(true);
  const [dailySummaryTime, setDailySummaryTime] = useState("20:00");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState<"save" | "test" | null>(null);

  function apply(next: EmailSettings) {
    setSettings(next);
    setAddresses(next.alertEmails.join("\n"));
    setSaleEmailsOn(next.saleEmailsOn);
    setDailySummaryOn(next.dailySummaryOn);
    setDailySummaryTime(next.dailySummaryTime);
  }

  useEffect(() => {
    apiFetch<EmailSettings>("/api/settings/email")
      .then(apply)
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : "Could not load the email settings."));
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("save");
    setNotice(null);
    try {
      apply(await apiFetch<EmailSettings>("/api/settings/email", { method: "PUT", body: JSON.stringify({ alertEmails: toList(addresses), saleEmailsOn, dailySummaryOn, dailySummaryTime }) }));
      setNotice({ tone: "success", text: "Saved." });
    } catch (err) {
      const details = err instanceof ApiError && Array.isArray(err.details) ? (err.details as { reason: string }[]).map((d) => d.reason).join(" ") : "";
      setNotice({ tone: "error", text: details || (err instanceof Error ? err.message : "Could not save.") });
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
          ? { tone: "success", text: `Test email sent to ${to.join(", ")}. Check the inbox (and the spam folder).` }
          : { tone: "info", text: settings?.smtpConfigured ? "Not sent: save an address first." : "Not sent: Gmail is not connected yet, so the email was printed in the server console." },
      );
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? `Gmail refused the email: ${err.message}` : "Could not send the test email." });
    } finally {
      setBusy(null);
    }
  }

  if (!settings) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-8 text-stone-900">
        <p role={loadError ? "alert" : "status"} className={loadError ? "text-red-700" : "text-stone-600"}>
          {loadError ?? "Loading…"}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-8 text-stone-900">
      <h1 className="text-2xl font-semibold">Email</h1>
      <p className="mt-1 max-w-xl text-stone-600">Where the shop sends an email for every sale and payment, and a daily summary. Emails are sent from the shop's Gmail account.</p>

      <p className={`mt-6 max-w-xl ${noticeClass(settings.smtpConfigured ? "success" : "info")}`}>
        {settings.smtpConfigured
          ? "Gmail is connected."
          : "Gmail is not connected yet: add SMTP_USER and SMTP_PASS (a Gmail app password) to kanung-backend/.env and restart the app. Until then, emails are printed in the server console. See SETUP_GUIDE.md."}
      </p>

      <form onSubmit={save} noValidate className="mt-6 max-w-xl space-y-6">
        <div>
          <label htmlFor="alert-emails" className="block text-sm font-medium text-stone-800">
            Send sale emails to
          </label>
          <p className="text-sm text-stone-600">One address per line, up to 5.</p>
          <textarea id="alert-emails" rows={3} value={addresses} onChange={(e) => setAddresses(e.target.value)} className={inputClass} autoComplete="email" />
        </div>

        <label className="flex items-center gap-2 text-sm text-stone-800">
          <input type="checkbox" checked={saleEmailsOn} onChange={(e) => setSaleEmailsOn(e.target.checked)} className="accent-stone-900" />
          Email me for every sale and payment
        </label>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-stone-800">Daily summary</legend>
          <label className="flex items-center gap-2 text-sm text-stone-800">
            <input type="checkbox" checked={dailySummaryOn} onChange={(e) => setDailySummaryOn(e.target.checked)} className="accent-stone-900" />
            Email me a summary every day: sales, cost, profit, top products and transfers waiting
          </label>
          <div className="w-40">
            <label htmlFor="summary-time" className="block text-sm text-stone-800">
              Send it at (Nepal time)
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

        <div aria-live="polite">{notice && <p className={noticeClass(notice.tone)}>{notice.text}</p>}</div>

        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={busy !== null} className={primaryButton}>
            {busy === "save" ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => void sendTest()} disabled={busy !== null || settings.alertEmails.length === 0} className={secondaryButton}>
            {busy === "test" ? "Sending…" : "Send a test email"}
          </button>
        </div>
      </form>
    </main>
  );
}
