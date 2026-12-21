import { createHmac } from "node:crypto";

// eSewa (ePay v2) and Khalti (KPG-2). Keys come only from the environment, never from code:
// https://developer.esewa.com.np/pages/Epay and https://docs.khalti.com/khalti-epayment

export type Wallet = "ESEWA" | "KHALTI";
export const isWallet = (method: string): method is Wallet => method === "ESEWA" || method === "KHALTI";

const setting = (name: string) => process.env[name]?.trim() || undefined;

/** Real money moves only when PAYMENTS_MODE is exactly "live". */
export const paymentsLive = () => setting("PAYMENTS_MODE") === "live";

/** The wallets whose keys are set; only these show at checkout. */
export const walletsOn = (): Wallet[] => [
  ...(setting("ESEWA_PRODUCT_CODE") && setting("ESEWA_SECRET_KEY") ? (["ESEWA"] as const) : []),
  ...(setting("KHALTI_SECRET_KEY") ? (["KHALTI"] as const) : []),
];

function need(name: string): string {
  const value = setting(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const TIMEOUT_MS = 10_000;

/** Where to send the customer: open `url`, or post `fields` to it when there are any. */
export interface PayPage {
  url: string;
  fields?: Record<string, string>;
}

/**
 * What the provider says about a try. `open`: not paid yet, may still be. `unclear`: the money may be
 * on its way, so the order must not be cancelled or paid again until the provider decides.
 */
export type WalletAnswer = { state: "paid"; amount: number; transactionId: string | null } | { state: "failed" | "open" | "unclear" };

// ---- eSewa ----

const rupees = (paisa: number) => String(paisa / 100);

/** eSewa's signature: these three fields, in this order, HMAC-SHA256 in base64. */
export function esewaSignature(totalAmount: string, transactionUuid: string, productCode: string, secret: string): string {
  return createHmac("sha256", secret).update(`total_amount=${totalAmount},transaction_uuid=${transactionUuid},product_code=${productCode}`).digest("base64");
}

export function esewaPage(input: { id: string; amount: number; returnUrl: string }): PayPage {
  const productCode = need("ESEWA_PRODUCT_CODE");
  const total = rupees(input.amount);
  return {
    url: `https://${paymentsLive() ? "epay" : "rc-epay"}.esewa.com.np/api/epay/main/v2/form`,
    fields: {
      amount: total,
      tax_amount: "0",
      product_service_charge: "0",
      product_delivery_charge: "0",
      total_amount: total,
      transaction_uuid: input.id,
      product_code: productCode,
      success_url: input.returnUrl,
      failure_url: input.returnUrl,
      signed_field_names: "total_amount,transaction_uuid,product_code",
      signature: esewaSignature(total, input.id, productCode, need("ESEWA_SECRET_KEY")),
    },
  };
}

// eSewa also answers NOT_FOUND before the customer has signed in there, so a young try stays open.
const ESEWA_NOT_FOUND_FINAL_MS = 60 * 60_000;

export async function askEsewa(input: { id: string; amount: number; createdAt: Date }): Promise<WalletAnswer> {
  const productCode = need("ESEWA_PRODUCT_CODE");
  const query = new URLSearchParams({ product_code: productCode, total_amount: rupees(input.amount), transaction_uuid: input.id });
  const res = await fetch(`https://${paymentsLive() ? "epay" : "rc"}.esewa.com.np/api/epay/transaction/status/?${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body = (await res.json()) as { status?: string; total_amount?: number | string; transaction_uuid?: string; product_code?: string; ref_id?: string | null };
  if (!body.status) throw new Error(`eSewa status check failed: HTTP ${res.status}`);
  if (body.transaction_uuid !== input.id || body.product_code !== productCode) throw new Error("eSewa answered about another payment");
  switch (body.status) {
    case "COMPLETE":
      // Amounts can come back as "1,000.0".
      return { state: "paid", amount: Math.round(Number(String(body.total_amount).replace(/,/g, "")) * 100), transactionId: body.ref_id ?? null };
    case "PENDING":
      return { state: "open" };
    case "NOT_FOUND":
      return { state: Date.now() - input.createdAt.getTime() > ESEWA_NOT_FOUND_FINAL_MS ? "failed" : "open" };
    case "CANCELED":
    case "FULL_REFUND":
      return { state: "failed" };
    default: // AMBIGUOUS, PARTIAL_REFUND
      return { state: "unclear" };
  }
}

// ---- Khalti ----

/** Khalti refuses payments under Rs 10. */
export const KHALTI_MIN = 1000; // paisa

async function khalti(path: "initiate" | "lookup", body: object) {
  const res = await fetch(`https://${paymentsLive() ? "khalti.com" : "dev.khalti.com"}/api/v2/epayment/${path}/`, {
    method: "POST",
    headers: { Authorization: `Key ${need("KHALTI_SECRET_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Cancelled and expired payments are answered with HTTP 400 and a normal body, so the body decides.
  return { http: res.status, body: (await res.json()) as Record<string, unknown> };
}

export async function khaltiPage(input: { amount: number; orderNumber: string; returnUrl: string; websiteUrl: string }): Promise<PayPage & { pidx: string }> {
  const { http, body } = await khalti("initiate", {
    return_url: input.returnUrl,
    website_url: input.websiteUrl,
    amount: input.amount,
    purchase_order_id: input.orderNumber,
    purchase_order_name: `Order ${input.orderNumber}`,
  });
  if (typeof body.pidx !== "string" || typeof body.payment_url !== "string") throw new Error(`Khalti did not start the payment: HTTP ${http} ${JSON.stringify(body)}`);
  return { url: body.payment_url, pidx: body.pidx };
}

export async function askKhalti(pidx: string): Promise<WalletAnswer> {
  const { http, body } = await khalti("lookup", { pidx });
  if (typeof body.status !== "string") throw new Error(`Khalti lookup failed: HTTP ${http}`);
  if (body.pidx !== pidx) throw new Error("Khalti answered about another payment");
  switch (body.status) {
    case "Completed":
      return { state: "paid", amount: Number(body.total_amount), transactionId: (body.transaction_id as string | null) ?? null };
    case "Initiated":
      return { state: "open" };
    case "Expired":
    case "User canceled":
    case "Refunded":
      return { state: "failed" };
    default: // Pending, Partially Refunded: Khalti says to hold these
      return { state: "unclear" };
  }
}
