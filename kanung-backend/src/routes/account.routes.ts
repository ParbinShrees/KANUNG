import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../config/database.js";
import { AppError } from "../lib/app-error.js";
import { newPasswordSchema } from "../lib/password-policy.js";
import { readCookie, type AuthConfig } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  CUSTOMER_SESSION_DAYS,
  customerFromToken,
  listMyOrders,
  requestCustomerReset,
  resetCustomerPassword,
  saveAddress,
  signIn,
  signOut,
  signUp,
  type PublicCustomer,
} from "../services/customer.service.js";
import { createLoginLimiter } from "../services/login-limiter.js";
import { emailSchema } from "./auth.routes.js";

export const CUSTOMER_COOKIE = "kanung_customer";

const text = (max: number, message: string) => z.string().trim().min(1, message).max(max);
const phone = z.string().trim().regex(/^\+?[0-9 -]{7,20}$/, "Enter a phone number we can call");
const signUpBody = z.object({ name: text(100, "Enter your name"), email: emailSchema, phone, password: newPasswordSchema });
const signInBody = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
const addressBody = z.object({ name: text(100, "Enter your name"), phone, address: text(300, "Enter your delivery address"), city: text(100, "Enter your city") });
const forgotBody = z.object({ email: emailSchema });
const resetBody = z.object({ token: z.string().min(1).max(2000), newPassword: newPasswordSchema });

/** The signed-in shop customer, or null. Never throws: a bad cookie just means a guest. */
export const currentCustomer = (req: Request, secret: string) => customerFromToken(readCookie(req, CUSTOMER_COOKIE), secret);

export function accountRouter(config: AuthConfig & { clientUrl: string }): Router {
  const router = Router();
  const cookie = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: config.secureCookie };
  const signInLimiter = createLoginLimiter({ max: 5, windowMs: 60_000 });
  // shortcut: per-process memory, like the staff limits; the same "Later" item covers all of them.
  const signUpLimiter = createLoginLimiter({ max: 10, windowMs: 60 * 60_000 });
  const forgotLimiter = createLoginLimiter({ max: 5, windowMs: 15 * 60_000 });

  const limit = (limiter: ReturnType<typeof createLoginLimiter>, key: string) => {
    const retryAfterSeconds = limiter.check(key);
    if (retryAfterSeconds > 0) throw new AppError(429, "RATE_LIMITED", "Too many attempts. Please wait and try again.", { retryAfterSeconds });
    limiter.fail(key);
  };
  const startSession = (res: Response, customer: PublicCustomer, token: string) => {
    res.cookie(CUSTOMER_COOKIE, token, { ...cookie, maxAge: CUSTOMER_SESSION_DAYS * 24 * 60 * 60_000 });
    res.json(customer);
  };
  const requireCustomer = async (req: Request, res: Response, next: NextFunction) => {
    const customer = await currentCustomer(req, config.jwtSecret);
    if (!customer) {
      res.clearCookie(CUSTOMER_COOKIE, cookie);
      return next(new AppError(401, "UNAUTHENTICATED", "Please sign in."));
    }
    res.locals.customer = customer;
    next();
  };

  router.post("/account/signup", validate({ body: signUpBody }), async (req, res) => {
    limit(signUpLimiter, req.ip ?? "");
    const { customer, token } = await signUp(req.body, config.jwtSecret);
    res.status(201);
    startSession(res, customer, token);
  });
  router.post("/account/login", validate({ body: signInBody }), async (req, res) => {
    const { customer, token } = await signIn({ ...req.body, ip: req.ip ?? "" }, config.jwtSecret, signInLimiter);
    startSession(res, customer, token);
  });
  router.post("/account/logout", async (req, res) => {
    const customer = await currentCustomer(req, config.jwtSecret);
    res.clearCookie(CUSTOMER_COOKIE, cookie);
    if (customer) await signOut(customer.id);
    res.status(204).end();
  });
  router.get("/account/me", requireCustomer, (_req, res) => {
    res.json(res.locals.customer);
  });
  router.put("/account/address", requireCustomer, validate({ body: addressBody }), async (req, res) => {
    res.json(await saveAddress(res.locals.customer.id, req.body));
  });
  router.get("/account/orders", requireCustomer, async (_req, res) => {
    res.json({ items: await listMyOrders(res.locals.customer.id) });
  });
  // Same answer for every email, so it never tells who has an account.
  router.post("/account/forgot-password", validate({ body: forgotBody }), async (req, res) => {
    limit(forgotLimiter, req.ip ?? "");
    const settings = await prisma.siteSettings.findUnique({ where: { key: "default" }, select: { storeName: true } });
    await requestCustomerReset(req.body.email, { secret: config.jwtSecret, clientUrl: config.clientUrl, storeName: settings?.storeName ?? "KANUNG" });
    res.status(204).end();
  });
  router.post("/account/reset-password", validate({ body: resetBody }), async (req, res) => {
    await resetCustomerPassword(req.body, config.jwtSecret);
    res.status(204).end();
  });
  return router;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Locals {
      /** Set by the account routes' requireCustomer. */
      customer: PublicCustomer;
    }
  }
}
