// Base URL of the Node.js API, from kanung-frontend/.env (VITE_API_URL).
export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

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
