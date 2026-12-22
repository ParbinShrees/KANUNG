import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { jwtVerify, SignJWT } from "jose";
import { prisma } from "../config/database.js";
import { AppError } from "../lib/app-error.js";
import { button, layout } from "../lib/email-html.js";
import { sendMail } from "../lib/mailer.js";
import { hasCode } from "../repositories/transaction.js";
import type { LoginLimiter } from "./login-limiter.js";

// Shop customers, kept apart from staff. Tokens carry their own audience, so a staff token can
// never pass as a customer one and the other way round.
const AUDIENCE = "customer";
const RESET_AUDIENCE = "customer-reset";
export const CUSTOMER_SESSION_DAYS = 30;

const publicSelect = { id: true, name: true, email: true, phone: true, address: true, city: true } as const;
export type PublicCustomer = { id: string; name: string; email: string; phone: string; address: string | null; city: string | null };

const key = (secret: string) => new TextEncoder().encode(secret);
const invalidLogin = () => new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");

// Compared against when the email is unknown, so both cases take the same time.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hash("kanung-no-such-customer", 12));

function signSession(id: string, sessionVersion: number, secret: string) {
  return new SignJWT({ sv: sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(id)
    .setAudience(AUDIENCE)
    .setExpirationTime(`${CUSTOMER_SESSION_DAYS}d`)
    .sign(key(secret));
}

/** The customer behind a cookie, or null for a missing, bad, expired or ended session. */
export async function customerFromToken(token: string | undefined, secret: string): Promise<PublicCustomer | null> {
  if (!token) return null;
  const payload = await jwtVerify(token, key(secret), { algorithms: ["HS256"], audience: AUDIENCE, requiredClaims: ["sub", "exp", "sv"] })
    .then((r) => r.payload)
    .catch(() => null);
  if (!payload) return null;
  const found = await prisma.customer.findUnique({ where: { id: payload.sub! }, select: { ...publicSelect, sessionVersion: true } });
  if (!found || found.sessionVersion !== payload.sv) return null;
  return { id: found.id, name: found.name, email: found.email, phone: found.phone, address: found.address, city: found.city };
}

export async function signUp(input: { name: string; email: string; phone: string; password: string }, secret: string) {
  try {
    const created = await prisma.customer.create({
      data: { name: input.name, email: input.email, phone: input.phone, passwordHash: await bcrypt.hash(input.password, 12) },
      select: { ...publicSelect, sessionVersion: true },
    });
    const { sessionVersion, ...customer } = created;
    return { customer, token: await signSession(customer.id, sessionVersion, secret) };
  } catch (error) {
    if (hasCode(error, "P2002")) throw new AppError(409, "EMAIL_TAKEN", "An account with this email already exists. Sign in, or reset your password.");
    throw error;
  }
}

/** `email` must already be trimmed and lower case. */
export async function signIn({ email, password, ip }: { email: string; password: string; ip: string }, secret: string, limiter: LoginLimiter) {
  const limitKey = `customer|${ip}|${email}`;
  const retryAfterSeconds = limiter.check(limitKey);
  if (retryAfterSeconds > 0) {
    throw new AppError(429, "RATE_LIMITED", "Too many failed sign-in attempts. Please wait and try again.", { retryAfterSeconds });
  }
  limiter.fail(limitKey);
  const found = await prisma.customer.findUnique({ where: { email }, select: { ...publicSelect, sessionVersion: true, passwordHash: true } });
  const ok = await bcrypt.compare(password, found?.passwordHash ?? (await getDummyHash()));
  if (!found || !ok) throw invalidLogin();
  limiter.reset(limitKey);
  const customer = { id: found.id, name: found.name, email: found.email, phone: found.phone, address: found.address, city: found.city };
  return { customer, token: await signSession(found.id, found.sessionVersion, secret) };
}

/** Ends every session of this customer (sign out on all devices). */
export async function signOut(id: string) {
  await prisma.customer.update({ where: { id }, data: { sessionVersion: { increment: 1 } } });
}

export function saveAddress(id: string, data: { name: string; phone: string; address: string; city: string }) {
  return prisma.customer.update({ where: { id }, data, select: publicSelect });
}

/** Only this customer's own orders, newest first. */
export function listMyOrders(customerId: string) {
  return prisma.order.findMany({
    where: { customerId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      orderNumber: true,
      createdAt: true,
      total: true,
      orderStatus: true,
      packedAt: true,
      paymentStatus: true,
      paymentMethod: true,
      customerPhone: true,
      items: { select: { productName: true, size: true, color: true, quantity: true } },
    },
  });
}

// ---- Forgot password: a one-time link, valid 1 hour, tied to the current password. ----

const stamp = (hash: string) => createHash("sha256").update(hash).digest("base64url").slice(0, 16);

/** Emails a reset link when the email has an account. Says nothing either way. */
export async function requestCustomerReset(email: string, { secret, clientUrl, storeName }: { secret: string; clientUrl: string; storeName: string }) {
  const found = await prisma.customer.findUnique({ where: { email }, select: { id: true, name: true, email: true, passwordHash: true } });
  if (!found) return;
  const token = await new SignJWT({ ph: stamp(found.passwordHash) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(found.id)
    .setAudience(RESET_AUDIENCE)
    .setExpirationTime("1h")
    .sign(key(secret));
  const link = `${clientUrl}/account/reset-password?token=${token}`;
  const html = layout({
    preheader: "Choose a new password. The link works for 1 hour.",
    store: { name: storeName },
    heading: "Reset your password",
    sub: `Hello ${found.name}, use the button below within 1 hour to choose a new password. If you did not ask for this, ignore this email; your password stays the same.`,
    sections: [],
    action: button("Choose a new password", link),
  });
  sendMail({
    to: [found.email],
    subject: `${storeName}: reset your password`,
    text: `Hello ${found.name},\n\nTo choose a new password, open this link within 1 hour:\n${link}\n\nIf you did not ask for this, ignore this email; your password stays the same.\n`,
    html,
  }).catch((error: unknown) => console.error("Customer reset email could not be sent:", error));
}

export async function resetCustomerPassword({ token, newPassword }: { token: string; newPassword: string }, secret: string) {
  const invalid = new AppError(400, "RESET_LINK_INVALID", "This reset link has expired or was already used. Ask for a new one.");
  const payload = await jwtVerify(token, key(secret), { algorithms: ["HS256"], audience: RESET_AUDIENCE, requiredClaims: ["sub", "exp", "ph"] })
    .then((r) => r.payload)
    .catch(() => null);
  if (!payload) throw invalid;
  const found = await prisma.customer.findUnique({ where: { id: payload.sub! }, select: { id: true, passwordHash: true } });
  if (!found || payload.ph !== stamp(found.passwordHash)) throw invalid;
  // Conditional on the old hash, so two uses of one link can't both succeed. Ends every session.
  const { count } = await prisma.customer.updateMany({
    where: { id: found.id, passwordHash: found.passwordHash },
    data: { passwordHash: await bcrypt.hash(newPassword, 12), sessionVersion: { increment: 1 } },
  });
  if (count === 0) throw invalid;
}
