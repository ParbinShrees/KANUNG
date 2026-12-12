// Base URL of the Node.js API, from kanung-frontend/.env (VITE_API_URL).
export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

export interface HealthResponse {
  status: "ok" | "error";
  database: "connected" | "disconnected";
  time: string;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_URL}/api/health`);
  // A 503 still returns the health body, so parse it either way.
  return (await res.json()) as HealthResponse;
}
