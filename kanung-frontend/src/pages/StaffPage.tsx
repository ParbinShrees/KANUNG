import { Fragment, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext.tsx";
import type { Role } from "../auth/menu.ts";
import { ApiError, apiFetch } from "../lib/api.ts";
import { inputClass, noticeClass, primaryButton, secondaryButton } from "../lib/ui.ts";

interface Staff {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}

type Fields = "name" | "email" | "password" | "role";
type FieldErrors = Partial<Record<Fields, string>>;

const ROLES: Role[] = ["ADMIN", "MANAGER", "CASHIER", "STAFF"];
const roleLabel = (role: Role) => role.charAt(0) + role.slice(1).toLowerCase();
const LAST_ADMIN_MESSAGE = "At least one active administrator is required.";

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Please try again.");

export default function StaffPage() {
  const { user, refresh } = useAuth();
  const [items, setItems] = useState<Staff[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    apiFetch<{ items: Staff[] }>("/api/staff")
      .then((body) => setItems(body.items))
      .catch((err: unknown) => setLoadError(errorMessage(err)));
  }, []);

  async function update(member: Staff, change: { role?: Role; active?: boolean }) {
    setSavingId(member.id);
    setMessage(null);
    try {
      const updated = await apiFetch<Staff>(`/api/staff/${encodeURIComponent(member.id)}`, {
        method: "PATCH",
        body: JSON.stringify(change),
      });
      setItems((list) => list?.map((s) => (s.id === updated.id ? updated : s)) ?? null);
      setMessage({ text: `Saved changes for ${updated.name}.`, error: false });
      // Own role or status changed: reload the session user so the menu and access follow (m-5).
      if (updated.id === user?.id) void refresh();
    } catch (err) {
      // The list keeps the old value, so the controlled select and button show it again.
      const lastAdmin = err instanceof ApiError && err.code === "LAST_ADMIN";
      setMessage({ text: lastAdmin ? LAST_ADMIN_MESSAGE : errorMessage(err), error: true });
    } finally {
      setSavingId(null);
    }
  }

  function toggleActive(member: Staff) {
    if (member.active && !window.confirm(`Deactivate ${member.name}? They will not be able to sign in.`)) return;
    void update(member, { active: !member.active });
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-8 text-shop-ink">
      <h1 className="text-2xl font-semibold">Staff</h1>

      <section aria-labelledby="staff-list-heading" className="mt-6">
        <h2 id="staff-list-heading" className="text-lg font-medium">
          Team
        </h2>
        <div aria-live="polite" className="mt-2">
          {message && (
            <p className={noticeClass(message.error ? "error" : "success")}>
              {message.text}
            </p>
          )}
        </div>
        {loadError ? (
          <p role="alert" className="mt-2 text-red-700">
            {loadError}
          </p>
        ) : !items ? (
          <p role="status" className="mt-2 text-shop-muted">
            Loading staff…
          </p>
        ) : items.length === 0 ? (
          <p className="mt-2 text-shop-muted">No staff yet. Add the first person below.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-shop-line text-shop-muted">
                <tr>
                  <th scope="col" className="py-3 pr-4 font-medium">Name</th>
                  <th scope="col" className="py-3 pr-4 font-medium">Email</th>
                  <th scope="col" className="py-3 pr-4 font-medium">Role</th>
                  <th scope="col" className="py-3 pr-4 font-medium">Status</th>
                  <th scope="col" className="py-3 pr-4 font-medium">Added</th>
                  <th scope="col" className="py-3 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((member) => {
                  const saving = savingId === member.id;
                  const isSelf = member.id === user?.id;
                  return (
                    <Fragment key={member.id}>
                      <tr className="border-b border-shop-line align-middle">
                        <th scope="row" className="py-3 pr-4 font-normal">
                          {member.name}
                          {isSelf && <span className="text-shop-muted"> (you)</span>}
                        </th>
                        <td className="py-3 pr-4">{member.email}</td>
                        <td className="py-3 pr-4">
                          <label htmlFor={`role-${member.id}`} className="sr-only">
                            Role for {member.name}
                          </label>
                          <select
                            id={`role-${member.id}`}
                            value={member.role}
                            disabled={saving}
                            onChange={(e) => void update(member, { role: e.target.value as Role })}
                            className="rounded-lg border border-shop-line bg-white px-2 py-1 transition-colors focus:border-shop-ink focus:outline-none focus:ring-1 focus:ring-shop-ink disabled:opacity-50"
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {roleLabel(r)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={`py-3 pr-4 ${member.active ? "" : "text-shop-muted"}`}>
                          {member.active ? "Active" : "Deactivated"}
                          {member.mustChangePassword && (
                            <span className="block text-xs text-shop-muted">Must change password</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 tabular-nums text-shop-muted">
                          <time dateTime={member.createdAt}>
                            {new Date(member.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
                          </time>
                        </td>
                        <td className="space-x-2 whitespace-nowrap py-3 text-right">
                          {!isSelf && (
                            <button
                              type="button"
                              disabled={saving || resetId === member.id}
                              onClick={() => {
                                setMessage(null);
                                setResetId(member.id);
                              }}
                              aria-label={`Set new password for ${member.name}`}
                              className={secondaryButton}
                            >
                              Set new password
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => toggleActive(member)}
                            aria-label={`${member.active ? "Deactivate" : "Activate"} ${member.name}`}
                            className={secondaryButton}
                          >
                            {member.active ? "Deactivate" : "Activate"}
                          </button>
                        </td>
                      </tr>
                      {resetId === member.id && (
                        <tr className="border-b border-shop-line">
                          <td colSpan={6} className="py-3">
                            <ResetPasswordForm
                              member={member}
                              onDone={(updated) => {
                                setResetId(null);
                                if (!updated) return;
                                setItems((list) => list?.map((s) => (s.id === updated.id ? updated : s)) ?? null);
                                setMessage({ text: `New password set for ${updated.name}.`, error: false });
                              }}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AddStaffForm onCreated={(member) => setItems((list) => [...(list ?? []), member])} />
    </main>
  );
}

// Inline form under a staff row. onDone(null) means Cancel.
function ResetPasswordForm({ member, onDone }: { member: Staff; onDone: (updated: Staff | null) => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const id = `reset-${member.id}`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password) return setError("Enter a new password.");
    setSubmitting(true);
    setError(null);
    try {
      onDone(
        await apiFetch<Staff>(`/api/staff/${encodeURIComponent(member.id)}/password`, {
          method: "PUT",
          body: JSON.stringify({ password }),
        }),
      );
    } catch (err) {
      const details = err instanceof ApiError && Array.isArray(err.details) ? (err.details as { field: string; reason: string }[]) : [];
      setError(details.find((d) => d.field === "password")?.reason ?? errorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-md">
      <label htmlFor={id} className="block text-sm font-medium text-shop-ink">
        New password for {member.name}
      </label>
      {/* Stretch so the buttons match the input's height; mt-1 offsets the input's own top margin. */}
      <div className="flex items-stretch gap-2">
        <div className="min-w-0 flex-1">
          <input
            id={id}
            type="password"
            autoComplete="new-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : `${id}-hint`}
            className={inputClass}
          />
        </div>
        <div className="mt-1 flex gap-2">
          <button type="submit" disabled={submitting} className={primaryButton}>
            {submitting ? "Saving…" : "Save"}
          </button>
          <button type="button" disabled={submitting} onClick={() => onDone(null)} className={secondaryButton}>
            Cancel
          </button>
        </div>
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className="mt-1 text-xs text-shop-muted">
          8 to 128 characters. They must change it at next sign in.
        </p>
      )}
    </form>
  );
}

function AddStaffForm({ onCreated }: { onCreated: (member: Staff) => void }) {
  const empty = { name: "", email: "", password: "", role: "STAFF" as Role };
  const [form, setForm] = useState(empty);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setStatus(null);
    try {
      const member = await apiFetch<Staff>("/api/staff", { method: "POST", body: JSON.stringify(form) });
      onCreated(member);
      setForm(empty);
      setStatus({ text: `${member.name} was added.`, error: false });
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_TAKEN") {
        setFieldErrors({ email: err.message });
      } else if (err instanceof ApiError && err.code === "VALIDATION_ERROR" && Array.isArray(err.details)) {
        const errors: FieldErrors = {};
        for (const d of err.details as { field: string; reason: string }[]) {
          if (["name", "email", "password", "role"].includes(d.field)) errors[d.field as Fields] ??= d.reason;
        }
        setFieldErrors(errors);
        setStatus({ text: "Please fix the highlighted fields.", error: true });
      } else {
        setStatus({ text: errorMessage(err), error: true });
      }
    } finally {
      setSubmitting(false);
    }
  }

  function field(name: Exclude<Fields, "role">, label: string, type: string, autoComplete: string, hint?: string) {
    const error = fieldErrors[name];
    const describedBy = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(" ") || undefined;
    return (
      <div>
        <label htmlFor={`new-${name}`} className="block text-sm font-medium text-shop-ink">
          {label}
        </label>
        <input
          id={`new-${name}`}
          type={type}
          autoComplete={autoComplete}
          value={form[name]}
          onChange={(e) => setForm({ ...form, [name]: e.target.value })}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={inputClass}
        />
        {hint && (
          <p id={`${name}-hint`} className="mt-1 text-xs text-shop-muted">
            {hint}
          </p>
        )}
        {error && (
          <p id={`${name}-error`} className="mt-1 text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <section aria-labelledby="add-staff-heading" className="mt-10 max-w-md">
      <h2 id="add-staff-heading" className="text-lg font-medium">
        Add staff
      </h2>
      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        {field("name", "Name", "text", "off")}
        {field("email", "Email", "email", "off")}
        {field("password", "Password", "password", "new-password", "8 to 128 characters")}
        <div>
          <label htmlFor="new-role" className="block text-sm font-medium text-shop-ink">
            Role
          </label>
          <select
            id="new-role"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
            aria-invalid={fieldErrors.role ? true : undefined}
            aria-describedby={fieldErrors.role ? "role-error" : undefined}
            className={inputClass}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {roleLabel(r)}
              </option>
            ))}
          </select>
          {fieldErrors.role && (
            <p id="role-error" className="mt-1 text-sm text-red-700">
              {fieldErrors.role}
            </p>
          )}
        </div>
        <div aria-live="polite">
          {status && (
            <p className={noticeClass(status.error ? "error" : "success")}>
              {status.text}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={submitting}
          className={primaryButton}
        >
          {submitting ? "Adding…" : "Add staff"}
        </button>
      </form>
    </section>
  );
}
