import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext.tsx";
import type { Role } from "../auth/menu.ts";
import { ApiError, apiFetch } from "../lib/api.ts";

interface Staff {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: string;
}

type Fields = "name" | "email" | "password" | "role";
type FieldErrors = Partial<Record<Fields, string>>;

const ROLES: Role[] = ["ADMIN", "MANAGER", "CASHIER", "STAFF"];
const roleLabel = (role: Role) => role.charAt(0) + role.slice(1).toLowerCase();
const LAST_ADMIN_MESSAGE = "At least one active administrator is required.";
const focusRing = "focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2";
const inputClass =
  "mt-1 block w-full rounded border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500";

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Please try again.");

export default function StaffPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Staff[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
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
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="text-3xl font-bold">Staff</h1>

      <section aria-labelledby="staff-list-heading" className="mt-6">
        <h2 id="staff-list-heading" className="text-xl font-semibold">
          Team
        </h2>
        <div aria-live="polite" className="mt-2">
          {message && (
            <p className={`rounded p-3 text-sm ${message.error ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}>
              {message.text}
            </p>
          )}
        </div>
        {loadError ? (
          <p role="alert" className="mt-2 text-red-700">
            {loadError}
          </p>
        ) : !items ? (
          <p role="status" className="mt-2 text-gray-600">
            Loading staff...
          </p>
        ) : items.length === 0 ? (
          <p className="mt-2 text-gray-600">No staff yet. Add the first person below.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-300">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">Name</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Email</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Role</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Status</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Added</th>
                  <th scope="col" className="py-2 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((member) => {
                  const saving = savingId === member.id;
                  return (
                    <tr key={member.id} className="border-b border-gray-200">
                      <th scope="row" className="py-2 pr-4 font-normal">
                        {member.name}
                        {member.id === user?.id && <span className="text-gray-500"> (you)</span>}
                      </th>
                      <td className="py-2 pr-4">{member.email}</td>
                      <td className="py-2 pr-4">
                        <label htmlFor={`role-${member.id}`} className="sr-only">
                          Role for {member.name}
                        </label>
                        <select
                          id={`role-${member.id}`}
                          value={member.role}
                          disabled={saving}
                          onChange={(e) => void update(member, { role: e.target.value as Role })}
                          className="rounded border border-gray-300 px-2 py-1 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {roleLabel(r)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-4">{member.active ? "Active" : "Deactivated"}</td>
                      <td className="py-2 pr-4">
                        <time dateTime={member.createdAt}>
                          {new Date(member.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
                        </time>
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => toggleActive(member)}
                          aria-label={`${member.active ? "Deactivate" : "Activate"} ${member.name}`}
                          className={`rounded border border-gray-300 px-3 py-1 hover:bg-gray-100 disabled:opacity-50 ${focusRing}`}
                        >
                          {member.active ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    </tr>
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
        <label htmlFor={`new-${name}`} className="block text-sm font-medium">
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
          <p id={`${name}-hint`} className="mt-1 text-xs text-gray-500">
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
      <h2 id="add-staff-heading" className="text-xl font-semibold">
        Add staff
      </h2>
      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        {field("name", "Name", "text", "off")}
        {field("email", "Email", "email", "off")}
        {field("password", "Password", "password", "new-password", "8 to 128 characters.")}
        <div>
          <label htmlFor="new-role" className="block text-sm font-medium">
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
            <p className={`rounded p-3 text-sm ${status.error ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}>
              {status.text}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={submitting}
          className={`rounded bg-gray-900 px-4 py-2 font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
        >
          {submitting ? "Adding..." : "Add staff"}
        </button>
      </form>
    </section>
  );
}
