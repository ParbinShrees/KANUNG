import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation, type Location } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.tsx";
import { ApiError } from "../lib/api.ts";

type FieldErrors = { email?: string; password?: string };

const inputClass =
  "mt-1 block w-full rounded border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500";

export default function LoginPage() {
  const { status, login, notice } = useAuth();
  const location = useLocation();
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
      <p role="status" className="p-6 text-gray-600">
        Loading...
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
    if (!email.trim()) missing.email = "Enter your email.";
    if (!password) missing.password = "Enter your password.";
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
        setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-sm p-6">
      <h1 className="text-3xl font-bold">Staff sign in</h1>
      {notice && !error && (
        <p role="status" className="mt-4 rounded bg-yellow-50 p-3 text-sm text-yellow-900">
          {notice}
        </p>
      )}
      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="block text-sm font-medium">
            Email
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
          <label htmlFor="password" className="block text-sm font-medium">
            Password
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
          {error && <p className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        </div>
        {/* role="timer" is not announced every second; the error above is announced once. */}
        {waitSeconds > 0 && (
          <p role="timer" className="text-sm text-gray-700">
            You can try again in {waitSeconds} {waitSeconds === 1 ? "second" : "seconds"}.
          </p>
        )}
        <button
          type="submit"
          disabled={submitting || waitSeconds > 0}
          className="w-full rounded bg-gray-900 px-4 py-2 font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
        >
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}
