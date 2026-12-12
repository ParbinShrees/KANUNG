import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext.tsx";

// Layout guard for /admin: never shows the login page or protected content before /me answers.
export default function RequireAuth() {
  const { status, refresh } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <p role="status" className="p-6 text-gray-600">
        Loading...
      </p>
    );
  }
  if (status === "offline") {
    return (
      <main className="mx-auto max-w-md p-6">
        <p role="alert" className="text-red-700">
          Cannot reach the server. Check your connection and try again.
        </p>
        <button
          type="button"
          onClick={() => void refresh()}
          className="mt-4 rounded bg-gray-900 px-4 py-2 text-white hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
        >
          Retry
        </button>
      </main>
    );
  }
  if (status === "signedOut") {
    return <Navigate to="/admin/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}
