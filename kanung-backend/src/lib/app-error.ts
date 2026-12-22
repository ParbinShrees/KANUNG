// API conventions, shared by every endpoint:
// - Success: a single resource is returned as itself; a list is `{ items: [...] }`; no envelope.
// - Error, the only shape: `{ "error": { "code": string, "message": string, "details": object | array | null } }`.
//   Throw AppError (or StockError) and let middleware/error-handler.ts write the response.
// - Validation details: `[{ "field": "email", "reason": "Invalid email address" }]` (Zod path joined with ".").
// - Money: integer paisa in every amount field (price, cost*, total, subtotal, discount, amount, value).
// - Times: Date values serialised by JSON.stringify, i.e. ISO 8601 UTC ending in "Z".

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_CREDENTIALS"
  | "UNAUTHENTICATED"
  | "SESSION_EXPIRED"
  | "ACCOUNT_DISABLED"
  | "FORBIDDEN"
  | "PASSWORD_CHANGE_REQUIRED"
  | "NOT_FOUND"
  | "EMAIL_TAKEN"
  | "LAST_ADMIN"
  | "CONFLICT"
  | "DISCOUNT_CODE"
  | "RATE_LIMITED"
  | "RESET_LINK_INVALID"
  | "INTERNAL_ERROR"
  | "SERVICE_UNAVAILABLE";

export type ErrorDetails = Record<string, unknown> | unknown[] | null;

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details: ErrorDetails = null,
  ) {
    super(message);
    this.name = "AppError";
  }
}
