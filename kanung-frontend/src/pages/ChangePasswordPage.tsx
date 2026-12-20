import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.tsx";
import { ApiError } from "../lib/api.ts";
import { inputClass } from "../lib/ui.ts";
import { Button, Notice, PageHeader } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

type Field = "currentPassword" | "newPassword" | "confirm";
type FieldErrors = Partial<Record<Field, string>>;

// Rendered inside RequireAuth, so a user is always present. A pending user is held here until done.
export default function ChangePasswordPage() {
  const { user, changePassword } = useAuth();
  const navigate = useNavigate();
  const { t } = useT();
  const [form, setForm] = useState<Record<Field, string>>({ currentPassword: "", newPassword: "", confirm: "" });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing: FieldErrors = {};
    if (!form.currentPassword) missing.currentPassword = t("Enter your current password.");
    if (!form.newPassword) missing.newPassword = t("Enter a new password.");
    // The server never sees the confirmation; the match is checked only here.
    if (form.confirm !== form.newPassword) missing.confirm = t("The passwords do not match.");
    setFieldErrors(missing);
    setError(null);
    if (Object.keys(missing).length > 0) return;

    setSubmitting(true);
    try {
      await changePassword(form.currentPassword, form.newPassword);
      navigate("/admin", { replace: true, state: { notice: "Your password was changed." } });
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_ERROR" && Array.isArray(err.details)) {
        const fromApi: FieldErrors = {};
        for (const d of err.details as { field: string; reason: string }[]) {
          if (d.field === "currentPassword" || d.field === "newPassword") fromApi[d.field] ??= d.reason;
        }
        setFieldErrors(fromApi);
        if (!fromApi.currentPassword && !fromApi.newPassword) setError(err.message);
      } else {
        // Includes 429 RATE_LIMITED, whose message tells the user to wait.
        setError(err instanceof Error ? err.message : t("Something went wrong. Please try again."));
      }
    } finally {
      setSubmitting(false);
    }
  }

  function field(name: Field, label: string, autoComplete: string, hint?: string) {
    const fieldError = fieldErrors[name];
    const describedBy = [hint && `${name}-hint`, fieldError && `${name}-error`].filter(Boolean).join(" ") || undefined;
    return (
      <div>
        <label htmlFor={name} className="block text-sm font-medium text-shop-ink">
          {label}
        </label>
        <input
          id={name}
          type="password"
          autoComplete={autoComplete}
          value={form[name]}
          onChange={(e) => setForm({ ...form, [name]: e.target.value })}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={describedBy}
          className={inputClass}
        />
        {hint && (
          <p id={`${name}-hint`} className="mt-1 text-xs text-shop-muted">
            {hint}
          </p>
        )}
        {fieldError && (
          <p id={`${name}-error`} className="mt-1 text-sm text-red-700">
            {fieldError}
          </p>
        )}
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <PageHeader title={t("Change password")} />
      {user?.mustChangePassword && (
        <Notice tone="info" className="mt-4 max-w-md">
          {t("Choose a new password before you continue.")}
        </Notice>
      )}
      <form onSubmit={handleSubmit} noValidate className="mt-6 max-w-md space-y-4">
        {/* Lets password managers file the new password under the right account. */}
        <input type="text" autoComplete="username" value={user?.email ?? ""} readOnly hidden />
        {field("currentPassword", t("Current password"), "current-password")}
        {field("newPassword", t("New password"), "new-password", t("8 to 128 characters"))}
        {field("confirm", t("Confirm new password"), "new-password")}
        <div aria-live="assertive">{error && <Notice tone="error">{error}</Notice>}</div>
        <Button type="submit" disabled={submitting}>
          {submitting ? t("Saving…") : t("Change password")}
        </Button>
      </form>
    </main>
  );
}
