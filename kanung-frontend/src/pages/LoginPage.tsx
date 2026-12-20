import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, type Location } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.tsx";
import { ApiError } from "../lib/api.ts";
import { inputClass } from "../lib/ui.ts";
import { Button, Notice } from "../components/ui.tsx";
import { LanguageSwitch, useT } from "../i18n/index.tsx";

type FieldErrors = { email?: string; password?: string };

export default function LoginPage() {
  const { status, login, notice } = useAuth();
  const location = useLocation();
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [waitSeconds, setWaitSeconds] = useState(0);

  // Rate-limit countdown: one tick per second until the button is enabled again.
  useEffect(() => {
    if (waitSeconds <= 0) return;
    const id = setTimeout(() => {
      if (waitSeconds === 1) setError(null); // the "please wait" message is over
      setWaitSeconds(waitSeconds - 1);
    }, 1000);
    return () => clearTimeout(id);
  }, [waitSeconds]);

  if (status === "loading") {
    return (
      <p role="status" className="p-6 text-shop-muted">
        {t("Loading…")}
      </p>
    );
  }
  if (status === "signedIn") {
    const from = (location.state as { from?: Location } | null)?.from;
    return <Navigate to={from ? `${from.pathname}${from.search}${from.hash}` : "/admin"} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing: FieldErrors = {};
    if (!email.trim()) missing.email = t("Enter your email.");
    if (!password) missing.password = t("Enter your password.");
    setFieldErrors(missing);
    setError(null);
    if (missing.email || missing.password) return;

    setSubmitting(true);
    try {
      await login(email.trim(), password); // on success the provider re-renders this page as a redirect
    } catch (err) {
      setPassword("");
      if (err instanceof ApiError && err.code === "RATE_LIMITED") {
        const seconds = (err.details as { retryAfterSeconds?: number } | null)?.retryAfterSeconds;
        setError(err.message);
        setWaitSeconds(seconds && seconds > 0 ? Math.ceil(seconds) : 60);
      } else if (err instanceof ApiError && err.code === "VALIDATION_ERROR" && Array.isArray(err.details)) {
        const fromApi: FieldErrors = {};
        for (const d of err.details as { field: string; reason: string }[]) {
          if (d.field === "email" || d.field === "password") fromApi[d.field] = d.reason;
        }
        setFieldErrors(fromApi);
      } else {
        setError(err instanceof Error ? err.message : t("Something went wrong. Please try again."));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="admin-theme flex min-h-screen items-center justify-center bg-shop-bg px-4 py-12 text-shop-ink">
      <div className="w-full max-w-sm rounded-2xl border border-shop-line bg-white p-8">
      <div className="flex items-center justify-between gap-4">
        <p className="text-base font-semibold text-shop-ink">KANUNG</p>
        <LanguageSwitch />
      </div>
      <h1 className="mt-2 text-2xl font-semibold">{t("Staff sign in")}</h1>
      {notice && !error && (
        <Notice tone="info" className="mt-4">
          {t(notice)}
        </Notice>
      )}
      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-shop-ink">
            {t("Email")}
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={fieldErrors.email ? true : undefined}
            aria-describedby={fieldErrors.email ? "email-error" : undefined}
            className={inputClass}
          />
          {fieldErrors.email && (
            <p id="email-error" className="mt-1 text-sm text-red-700">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-shop-ink">
            {t("Password")}
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={fieldErrors.password ? true : undefined}
            aria-describedby={fieldErrors.password ? "password-error" : undefined}
            className={inputClass}
          />
          {fieldErrors.password && (
            <p id="password-error" className="mt-1 text-sm text-red-700">
              {fieldErrors.password}
            </p>
          )}
        </div>
        <div aria-live="assertive">
          {error && <Notice tone="error">{error}</Notice>}
        </div>
        {/* role="timer" is not announced every second; the error above is announced once. */}
        {waitSeconds > 0 && (
          <p role="timer" className="text-sm tabular-nums text-shop-muted">
            {waitSeconds === 1 ? t("You can try again in 1 second") : t("You can try again in {n} seconds", { n: waitSeconds })}
          </p>
        )}
        <Button
          type="submit"
          disabled={submitting || waitSeconds > 0} className="w-full"
        >
          {submitting ? t("Signing in…") : t("Sign in")}
        </Button>
      </form>
      <p className="mt-6">
        <Link to="/admin/forgot-password" className="text-sm text-shop-muted underline underline-offset-2 hover:text-shop-ink">
          {t("Forgot password?")}
        </Link>
      </p>
      </div>
    </main>
  );
}
