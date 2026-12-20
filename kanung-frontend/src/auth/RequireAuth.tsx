import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext.tsx";
import { primaryButton } from "../lib/ui.ts";

// Layout guard for /admin: never shows the login page or protected content before /me answers.
export default function RequireAuth() {
  const { status, user, refresh } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <p role="status" className="admin-theme p-6 text-shop-muted">
        Loading…
      </p>
    );
  }
  if (status === "offline") {
    return (
      <main className="admin-theme mx-auto max-w-md p-6">
        <p role="alert" className="text-red-700">
          Cannot reach the server. Check your connection and try again.
        </p>
        <button
          type="button"
          onClick={() => void refresh()}
          className={`mt-4 ${primaryButton}`}
        >
          Retry
        </button>
      </main>
    );
  }
  if (status === "signedOut") {
    return <Navigate to="/admin/login" replace state={{ from: location }} />;
  }
  if (user?.mustChangePassword && location.pathname !== "/admin/password") {
    return <Navigate to="/admin/password" replace />;
  }
  return <Outlet />;
}
