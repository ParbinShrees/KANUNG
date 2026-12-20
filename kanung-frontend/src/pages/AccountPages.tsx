import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useCustomer, type Customer } from "../auth/CustomerContext.tsx";
import { ApiError, apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { formatDateTime, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, type OrderStatus } from "../lib/orders.ts";
import { shopButton, shopInput } from "../lib/shop.ts";

// Shop customer pages: sign in, sign up, my account, forgot and reset password.

const primary = `${shopButton} bg-shop-primary text-white hover:bg-shop-primary-hover disabled:opacity-60`;
const quiet = `${shopButton} text-shop-ink ring-1 ring-shop-line hover:bg-shop-panel`;
const textLink = "underline underline-offset-2 hover:text-shop-ink";

type Errors = Record<string, string>;

/** Field errors from a 400 response, keyed by field name, or a single message. */
function readError(err: unknown): { fields: Errors; message: string | null } {
  if (err instanceof ApiError && err.code === "VALIDATION_ERROR" && Array.isArray(err.details)) {
    const fields: Errors = {};
    for (const d of err.details as { field: string; reason: string }[]) fields[d.field] ??= d.reason;
    return { fields, message: Object.keys(fields).length ? null : err.message };
  }
  return { fields: {}, message: err instanceof Error ? err.message : "Something went wrong. Please try again." };
}

function Field({ name, label, error, hint, ...input }: { name: string; label: string; error?: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium">
        {label}
      </label>
      {hint && <p className="text-sm text-shop-muted">{hint}</p>}
      <input
        id={name}
        name={name}
        {...input}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className={`${shopInput} mt-1`}
      />
      {error && (
        <p id={`${name}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

const Message = ({ text, tone = "error" }: { text: string | null; tone?: "error" | "success" }) => (
  <div aria-live="polite">
    {text && <p className={`rounded-lg px-4 py-3 text-sm ${tone === "error" ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}>{text}</p>}
  </div>
);

function Narrow({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-md px-6 py-12">
      <h1 className="font-display text-3xl">{title}</h1>
      {intro && <p className="mt-2 text-shop-muted">{intro}</p>}
      <div className="mt-8">{children}</div>
    </main>
  );
}

/** Where to go after signing in: back to checkout when the customer came from there. */
const nextPath = (state: unknown) => ((state as { from?: string } | null)?.from === "/checkout" ? "/checkout" : "/account");

export function CustomerSignInPage() {
  const { customer, signIn } = useCustomer();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (customer) return <Navigate to={nextPath(location.state)} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password) return setMessage("Enter your email and password.");
    setBusy(true);
    setMessage(null);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setPassword("");
      setMessage(readError(err).message ?? "Enter a valid email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Narrow title="Sign in" intro="See your orders and check out faster with your saved address.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field name="email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field name="password" label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Message text={message} />
        <button type="submit" disabled={busy} className={`${primary} w-full`}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <div className="mt-6 space-y-2 text-sm text-shop-muted">
        <p>
          <Link to="/account/forgot-password" className={textLink}>
            Forgot password?
          </Link>
        </p>
        <p>
          New here?{" "}
          <Link to="/account/sign-up" state={location.state} className={textLink}>
            Create an account
          </Link>
        </p>
      </div>
    </Narrow>
  );
}

export function CustomerSignUpPage() {
  const { customer, signUp } = useCustomer();
  const location = useLocation();
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (customer) return <Navigate to={nextPath(location.state)} replace />;
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      await signUp({ ...form, name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() });
    } catch (err) {
      const { fields, message: text } = readError(err);
      setErrors(fields);
      setMessage(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Narrow title="Create an account" intro="You can still buy without one.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field name="name" label="Full name" autoComplete="name" value={form.name} onChange={set("name")} error={errors.name} />
        <Field name="email" label="Email" type="email" autoComplete="email" value={form.email} onChange={set("email")} error={errors.email} />
        <Field name="phone" label="Phone" type="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} error={errors.phone} />
        <Field name="password" label="Password" hint="8 to 128 characters" type="password" autoComplete="new-password" value={form.password} onChange={set("password")} error={errors.password} />
        <Message text={message} />
        <button type="submit" disabled={busy} className={`${primary} w-full`}>
          {busy ? "Creating…" : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-sm text-shop-muted">
        Already have an account?{" "}
        <Link to="/account/sign-in" state={location.state} className={textLink}>
          Sign in
        </Link>
      </p>
    </Narrow>
  );
}

interface MyOrder {
  orderNumber: string;
  createdAt: string;
  total: number;
  orderStatus: OrderStatus;
  paymentStatus: string;
  customerPhone: string | null;
  items: { productName: string; size: string; color: string; quantity: number }[];
}

export function AccountPage() {
  const { customer, signOut } = useCustomer();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<MyOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!customer) return;
    apiFetch<{ items: MyOrder[] }>("/api/account/orders")
      .then((body) => setOrders(body.items))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load your orders."));
  }, [customer]);

  if (customer === undefined) return <p role="status" className="mx-auto max-w-6xl px-6 py-12 text-shop-muted">Loading…</p>;
  if (!customer) return <Navigate to="/account/sign-in" replace />;

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">My account</h1>
          <p className="mt-1 text-shop-muted">
            {customer.name} · {customer.email}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await signOut();
            navigate("/", { replace: true });
          }}
          className={quiet}
        >
          Sign out
        </button>
      </div>

      <div className="mt-10 grid gap-12 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="orders-heading">
          <h2 id="orders-heading" className="font-display text-xl">
            Your orders
          </h2>
          {error ? (
            <p className="mt-4 text-red-700">{error}</p>
          ) : !orders ? (
            <p role="status" className="mt-4 text-shop-muted">
              Loading…
            </p>
          ) : orders.length === 0 ? (
            <div className="mt-4 rounded-xl bg-white px-6 py-8 ring-1 ring-shop-line">
              <p>No orders yet. Orders you place while signed in show here.</p>
              <Link to="/products" className={`${primary} mt-4`}>
                Start shopping
              </Link>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-shop-line rounded-xl bg-white ring-1 ring-shop-line">
              {orders.map((o) => (
                <li key={o.orderNumber}>
                  <Link
                    to={`/order/${o.orderNumber}`}
                    state={{ phone: o.customerPhone ?? "" }}
                    className="block px-5 py-4 transition-colors hover:bg-shop-panel focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-mono text-sm">{o.orderNumber}</span>
                      <span className="tabular-nums font-medium">{formatRupees(o.total)}</span>
                    </div>
                    <p className="mt-1 text-sm text-shop-muted">
                      {formatDateTime(o.createdAt)} · {ORDER_STATUS_LABEL[o.orderStatus]} · {PAYMENT_STATUS_LABEL[o.paymentStatus] ?? o.paymentStatus}
                    </p>
                    <p className="mt-1 truncate text-sm">
                      {o.items.map((i) => `${i.quantity} × ${i.productName} (${i.size}, ${i.color})`).join(", ")}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <AddressForm customer={customer} />
      </div>
    </main>
  );
}

function AddressForm({ customer }: { customer: Customer }) {
  const { setCustomer } = useCustomer();
  const [form, setForm] = useState({ name: customer.name, phone: customer.phone, address: customer.address ?? "", city: customer.city ?? "" });
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<{ text: string; tone: "error" | "success" } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      setCustomer(await apiFetch<Customer>("/api/account/address", { method: "PUT", body: JSON.stringify(form) }));
      setMessage({ text: "Saved. Checkout will fill this in for you.", tone: "success" });
    } catch (err) {
      const { fields, message: text } = readError(err);
      setErrors(fields);
      if (text) setMessage({ text, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="address-heading">
      <h2 id="address-heading" className="font-display text-xl">
        Delivery address
      </h2>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4 rounded-xl bg-white p-6 ring-1 ring-shop-line">
        <Field name="name" label="Full name" autoComplete="name" value={form.name} onChange={set("name")} error={errors.name} />
        <Field name="phone" label="Phone" type="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} error={errors.phone} />
        <Field name="address" label="Delivery address" autoComplete="street-address" value={form.address} onChange={set("address")} error={errors.address} />
        <Field name="city" label="City" autoComplete="address-level2" value={form.city} onChange={set("city")} error={errors.city} />
        <Message text={message?.text ?? null} tone={message?.tone} />
        <button type="submit" disabled={busy} className={primary}>
          {busy ? "Saving…" : "Save address"}
        </button>
      </form>
    </section>
  );
}

export function CustomerForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) return setMessage("Enter your email.");
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch("/api/account/forgot-password", { method: "POST", body: JSON.stringify({ email: email.trim() }) });
      setSent(true);
    } catch (err) {
      setMessage(readError(err).message ?? "Enter a valid email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Narrow title="Forgot password">
      {sent ? (
        <Message tone="success" text={`If ${email.trim()} has an account, a link to choose a new password is on its way. It works for 1 hour.`} />
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <p className="text-shop-muted">Enter the email you signed up with and we'll send you a link to choose a new password.</p>
          <Field name="email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Message text={message} />
          <button type="submit" disabled={busy} className={`${primary} w-full`}>
            {busy ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}
      <p className="mt-6 text-sm text-shop-muted">
        <Link to="/account/sign-in" className={textLink}>
          Back to sign in
        </Link>
      </p>
    </Narrow>
  );
}

export function CustomerResetPasswordPage() {
  const token = useSearchParams()[0].get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8 || password.length > 128) return setMessage("Use 8 to 128 characters.");
    if (password !== confirm) return setMessage("The two passwords don't match.");
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch("/api/account/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword: password }) });
      setDone(true);
    } catch (err) {
      const { fields, message: text } = readError(err);
      setMessage(fields.newPassword ?? text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Narrow title="Choose a new password">
      {done ? (
        <>
          <Message tone="success" text="Your password was changed. Sign in with the new one." />
          <Link to="/account/sign-in" className={`${primary} mt-6 w-full`}>
            Sign in
          </Link>
        </>
      ) : !token ? (
        <Message text="This link is incomplete. Ask for a new one from Forgot password." />
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field name="newPassword" label="New password" hint="8 to 128 characters" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Field name="confirm" label="Confirm new password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <Message text={message} />
          {message?.includes("Ask for a new one") && (
            <Link to="/account/forgot-password" className={`${textLink} text-sm`}>
              Send a new link
            </Link>
          )}
          <button type="submit" disabled={busy} className={`${primary} w-full`}>
            {busy ? "Saving…" : "Save new password"}
          </button>
        </form>
      )}
    </Narrow>
  );
}
