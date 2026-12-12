import { useEffect, useState } from "react";
import { fetchHealth, type HealthResponse } from "../lib/api.ts";

// Shows whether the API and database respond. Placeholder for the real layout.
export default function ApiStatus() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setFailed(true));
  }, []);

  if (failed) {
    return <p className="text-sm text-red-600">API not reachable. Is the backend running?</p>;
  }
  if (!health) {
    return <p className="text-sm text-gray-500">Checking API...</p>;
  }
  const ok = health.database === "connected";
  return (
    <p className={`text-sm ${ok ? "text-green-700" : "text-red-600"}`}>
      API: {health.status} · Database: {health.database}
    </p>
  );
}
