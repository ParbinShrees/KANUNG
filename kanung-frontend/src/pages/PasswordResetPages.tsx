import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch, ApiError } from "../lib/api.ts";
import { inputClass, noticeClass, primaryButton } from "../lib/ui.ts";

const linkClass = "text-sm text-shop-muted underline underline-offset-2 hover:text-shop-ink";

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="admin-theme flex min-h-screen items-center justify-center bg-shop-bg px-4 py-12 text-shop-ink">
      <div className="w-full max-w-sm rounded-2xl border border-shop-line bg-white p-8">
        <p className="text-base font-semibold text-shop-ink">KANUNG</p>
        <h1 className="mt-2 text-2xl font-semibold">{title}</h1>
        {children}
        <p className="mt-6">
          <Link to="/admin/login" className={linkClass}>
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}

function Field({ id, label, hint, ...input }: { id: string; label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-shop-ink">
        {label}
      </label>
      {hint && <p className="text-sm text-shop-muted">{hint}</p>}
      <input id={id} {...input} className={inputClass} />
    </div>
  );
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Please try again.");

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) return setError("Enter your email.");
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: email.trim() }) });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError && err.code === "VALIDATION_ERROR" ? "Enter a valid email." : messageOf(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card title="Forgot password">
      {sent ? (
        <p role="status" className={`mt-4 ${noticeClass("success")}`}>
          If {email.trim()} belongs to a staff account, a reset link is on its way. It works for 1 hour.
        </p>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <p className="text-sm text-shop-muted">Enter your staff email and we'll send you a link to choose a new password.</p>
          <Field id="email" label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          <div aria-live="assertive">{error && <p className={noticeClass("error")}>{error}</p>}</div>
          <button type="submit" disabled={submitting} className={`w-full ${primaryButton}`}>
            {submitting ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}
    </Card>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8 || password.length > 128) return setError("Use 8 to 128 characters.");
    if (password !== confirm) return setError("The two passwords don't match.");
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword: password }) });
      setDone(true);
    } catch (err) {
      const reason = err instanceof ApiError && err.code === "VALIDATION_ERROR" && Array.isArray(err.details)
        ? (err.details as { field: string; reason: string }[]).find((d) => d.field === "newPassword")?.reason
        : undefined;
      setError(reason ?? messageOf(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (!token) {
    return (
      <Card title="Choose a new password">
        <p className={`mt-4 ${noticeClass("error")}`}>
          This link is incomplete. <Link to="/admin/forgot-password" className="underline">Ask for a new one</Link>
        </p>
      </Card>
    );
  }

  return (
    <Card title="Choose a new password">
      {done ? (
        <p role="status" className={`mt-4 ${noticeClass("success")}`}>
          Your password was changed. Sign in with the new one.
        </p>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <Field id="newPassword" label="New password" hint="8 to 128 characters" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Field id="confirm" label="Confirm new password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <div aria-live="assertive">
            {error && (
              <p className={noticeClass("error")}>
                {error.replace(" Ask for a new one.", "")}
                {error.includes("Ask for a new one") && (
                  <>
                    {" "}
                    <Link to="/admin/forgot-password" className="underline">Send a new link</Link>
                  </>
                )}
              </p>
            )}
          </div>
          <button type="submit" disabled={submitting} className={`w-full ${primaryButton}`}>
            {submitting ? "Saving…" : "Save new password"}
          </button>
        </form>
      )}
    </Card>
  );
}
