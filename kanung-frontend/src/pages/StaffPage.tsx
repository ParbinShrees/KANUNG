import { Fragment, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext.tsx";
import type { Role } from "../auth/menu.ts";
import { ApiError, apiFetch } from "../lib/api.ts";
import { inputClass } from "../lib/ui.ts";
import { Badge, Button, Card, EmptyState, Field, Input, Notice, PageHeader, Select, Table } from "../components/ui.tsx";
import { useT, type T } from "../i18n/index.tsx";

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

const errorMessage = (err: unknown, t: T) => (err instanceof Error ? err.message : t("Something went wrong. Please try again."));

export default function StaffPage() {
  const { user, refresh } = useAuth();
  const { t } = useT();
  const [items, setItems] = useState<Staff[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    apiFetch<{ items: Staff[] }>("/api/staff")
      .then((body) => setItems(body.items))
      .catch((err: unknown) => setLoadError(errorMessage(err, t)));
  }, [t]);

  async function update(member: Staff, change: { role?: Role; active?: boolean }) {
    setSavingId(member.id);
    setMessage(null);
    try {
      const updated = await apiFetch<Staff>(`/api/staff/${encodeURIComponent(member.id)}`, {
        method: "PATCH",
        body: JSON.stringify(change),
      });
      setItems((list) => list?.map((s) => (s.id === updated.id ? updated : s)) ?? null);
      setMessage({ text: t("Saved changes for {name}.", { name: updated.name }), error: false });
      // Own role or status changed: reload the session user so the menu and access follow (m-5).
      if (updated.id === user?.id) void refresh();
    } catch (err) {
      // The list keeps the old value, so the controlled select and button show it again.
      const lastAdmin = err instanceof ApiError && err.code === "LAST_ADMIN";
      setMessage({ text: lastAdmin ? t("At least one active administrator is required.") : errorMessage(err, t), error: true });
    } finally {
      setSavingId(null);
    }
  }

  function toggleActive(member: Staff) {
    if (member.active && !window.confirm(t("Deactivate {name}? They will not be able to sign in.", { name: member.name }))) return;
    void update(member, { active: !member.active });
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <PageHeader title={t("Staff")} description={t("Who can sign in to the back office, and what each person can do.")} />

      <section aria-labelledby="staff-list-heading" className="mt-8">
        <h2 id="staff-list-heading" className="text-lg font-medium">
          {t("Team")}
        </h2>
        {message && (
          <Notice tone={message.error ? "error" : "success"} className="mt-3">
            {message.text}
          </Notice>
        )}
        {loadError ? (
          <Notice tone="error" className="mt-3">
            {loadError}
          </Notice>
        ) : !items ? (
          <p role="status" className="mt-3 text-shop-muted">
            {t("Loading staff…")}
          </p>
        ) : items.length === 0 ? (
          <div className="mt-3">
            <EmptyState title={t("No staff yet. Add the first person below.")} />
          </div>
        ) : (
          <Table className="mt-3">
              <thead className="border-b border-shop-line text-shop-muted">
                <tr>
                  <th scope="col" className="py-3 pr-4 font-medium">{t("Name")}</th>
                  <th scope="col" className="py-3 pr-4 font-medium">{t("Email")}</th>
                  <th scope="col" className="py-3 pr-4 font-medium">{t("Role")}</th>
                  <th scope="col" className="py-3 pr-4 font-medium">{t("Status")}</th>
                  <th scope="col" className="py-3 pr-4 font-medium">{t("Added")}</th>
                  <th scope="col" className="py-3 font-medium"><span className="sr-only">{t("Actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((member) => {
                  const saving = savingId === member.id;
                  const isSelf = member.id === user?.id;
                  return (
                    <Fragment key={member.id}>
                      <tr className="border-b border-shop-line align-middle">
                        <th scope="row" className="whitespace-nowrap py-3 pr-4 font-normal">
                          {member.name}
                          {isSelf && <span className="text-shop-muted"> {t("(you)")}</span>}
                        </th>
                        <td className="whitespace-nowrap py-3 pr-4">{member.email}</td>
                        <td className="py-3 pr-4">
                          <label htmlFor={`role-${member.id}`} className="sr-only">
                            {t("Role for {name}", { name: member.name })}
                          </label>
                          <select
                            id={`role-${member.id}`}
                            value={member.role}
                            disabled={saving}
                            onChange={(e) => void update(member, { role: e.target.value as Role })}
                            className="rounded-lg border border-shop-line bg-white px-2 py-1 transition-colors focus:border-shop-primary focus:outline-none focus:ring-1 focus:ring-shop-primary disabled:opacity-50"
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {t(roleLabel(r))}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone={member.active ? "good" : "neutral"}>{member.active ? t("Active") : t("Deactivated")}</Badge>
                          {member.mustChangePassword && (
                            <span className="block text-xs text-shop-muted">{t("Must change password")}</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 tabular-nums text-shop-muted">
                          <time dateTime={member.createdAt}>
                            {new Date(member.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
                          </time>
                        </td>
                        <td className="space-x-2 whitespace-nowrap py-3 text-right">
                          {!isSelf && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={saving || resetId === member.id}
                              onClick={() => {
                                setMessage(null);
                                setResetId(member.id);
                              }}
                              aria-label={t("Set new password for {name}", { name: member.name })}
                            >
                              {t("Set new password")}
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant={member.active ? "danger" : "secondary"}
                            size="sm"
                            disabled={saving}
                            onClick={() => toggleActive(member)}
                            aria-label={t(member.active ? "Deactivate {name}" : "Activate {name}", { name: member.name })}
                          >
                            {member.active ? t("Deactivate") : t("Activate")}
                          </Button>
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
                                setMessage({ text: t("New password set for {name}.", { name: updated.name }), error: false });
                              }}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
          </Table>
        )}
      </section>

      <AddStaffForm onCreated={(member) => setItems((list) => [...(list ?? []), member])} />
    </main>
  );
}

// Inline form under a staff row. onDone(null) means Cancel.
function ResetPasswordForm({ member, onDone }: { member: Staff; onDone: (updated: Staff | null) => void }) {
  const { t } = useT();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const id = `reset-${member.id}`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password) return setError(t("Enter a new password."));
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
      setError(details.find((d) => d.field === "password")?.reason ?? errorMessage(err, t));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-md">
      <label htmlFor={id} className="block text-sm font-medium text-shop-ink">
        {t("New password for {name}", { name: member.name })}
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
          <Button type="submit" disabled={submitting}>
            {submitting ? t("Saving…") : t("Save")}
          </Button>
          <Button type="button" variant="secondary" disabled={submitting} onClick={() => onDone(null)}>
            {t("Cancel")}
          </Button>
        </div>
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className="mt-1 text-xs text-shop-muted">
          {t("8 to 128 characters. They must change it at next sign in.")}
        </p>
      )}
    </form>
  );
}

function AddStaffForm({ onCreated }: { onCreated: (member: Staff) => void }) {
  const { t } = useT();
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
      setStatus({ text: t("{name} was added.", { name: member.name }), error: false });
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_TAKEN") {
        setFieldErrors({ email: err.message });
      } else if (err instanceof ApiError && err.code === "VALIDATION_ERROR" && Array.isArray(err.details)) {
        const errors: FieldErrors = {};
        for (const d of err.details as { field: string; reason: string }[]) {
          if (["name", "email", "password", "role"].includes(d.field)) errors[d.field as Fields] ??= d.reason;
        }
        setFieldErrors(errors);
        setStatus({ text: t("Please fix the highlighted fields."), error: true });
      } else {
        setStatus({ text: errorMessage(err, t), error: true });
      }
    } finally {
      setSubmitting(false);
    }
  }

  function field(name: Exclude<Fields, "role">, label: string, type: string, autoComplete: string, hint?: string) {
    return (
      <Field label={label} hint={hint} error={fieldErrors[name]}>
        <Input id={`new-${name}`} type={type} autoComplete={autoComplete} value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
      </Field>
    );
  }

  return (
    <Card labelledBy="add-staff-heading" className="mt-10 max-w-md">
      <h2 id="add-staff-heading" className="text-lg font-medium">
        {t("Add staff")}
      </h2>
      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        {field("name", t("Name"), "text", "off")}
        {field("email", t("Email"), "email", "off")}
        {field("password", t("Password"), "password", "new-password", t("8 to 128 characters"))}
        <Field label={t("Role")} error={fieldErrors.role}>
          <Select id="new-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {t(roleLabel(r))}
              </option>
            ))}
          </Select>
        </Field>
        {status && <Notice tone={status.error ? "error" : "success"}>{status.text}</Notice>}
        <Button type="submit" disabled={submitting}>
          {submitting ? t("Adding…") : t("Add staff")}
        </Button>
      </form>
    </Card>
  );
}
