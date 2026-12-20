// Base URL of the Node.js API, from kanung-frontend/.env (VITE_API_URL). A production build with no
// VITE_API_URL uses the same address as the page, because the Node app serves the site itself (DEPLOY.md).
export const API_URL = import.meta.env.VITE_API_URL ?? (import.meta.env.PROD ? "" : "http://localhost:4000");

/** Error from the API's one error shape `{ error: { code, message, details } }`, or NETWORK_ERROR. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details: unknown = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let onSessionLost: (() => void) | null = null;

/** The AuthProvider registers this; apiFetch calls it when a session ends mid-use (401). */
export function setSessionLostHandler(handler: (() => void) | null) {
  onSessionLost = handler;
}

let onPasswordChangeRequired: (() => void) | null = null;

/** The AuthProvider registers this; apiFetch calls it on 403 PASSWORD_CHANGE_REQUIRED. */
export function setPasswordChangeHandler(handler: (() => void) | null) {
  onPasswordChangeRequired = handler;
}

// A 401 from these is an expected answer (wrong password, not signed in yet), not a lost session.
const SESSION_CHECK_PATHS = ["/api/auth/login", "/api/auth/me"];

/** Calls the API with the session cookie. Resolves with the JSON body; throws ApiError otherwise. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = typeof init.body === "string" ? { "Content-Type": "application/json", ...init.headers } : init.headers;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers, credentials: "include" });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Cannot reach the server. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;

  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return body as T;

  const error = (body as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
  // Shop customer accounts have their own session; their 401s never end the staff one.
  if (res.status === 401 && !SESSION_CHECK_PATHS.includes(path) && !path.startsWith("/api/account/")) onSessionLost?.();
  if (res.status === 403 && error?.code === "PASSWORD_CHANGE_REQUIRED") onPasswordChangeRequired?.();
  throw new ApiError(
    res.status,
    error?.code ?? "INTERNAL_ERROR",
    error?.message ?? "Something went wrong. Please try again.",
    error?.details ?? null,
  );
}

export interface HealthResponse {
  status: "ok" | "error";
  database: "connected" | "disconnected";
  time: string;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_URL}/api/health`);
  // A 503 means the API answered but the database did not (body uses the error format).
  if (res.status === 503) return { status: "error", database: "disconnected", time: new Date().toISOString() };
  return (await res.json()) as HealthResponse;
}
