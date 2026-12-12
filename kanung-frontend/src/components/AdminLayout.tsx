import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.tsx";
import { MENU } from "../auth/menu.ts";

const focusRing = "focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2";

// Shell for every /admin page. Rendered inside RequireAuth, so a user is always present.
export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  if (!user) return null;

  const role = user.role.charAt(0) + user.role.slice(1).toLowerCase();

  async function handleLogout() {
    setLeaving(true);
    // The cookie may survive a failed request, but the screen is signed out either way.
    await logout().catch(() => undefined);
    navigate("/admin/login", { replace: true });
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-gray-200">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 p-4">
          <NavLink to="/admin" end className={`text-xl font-bold ${focusRing}`}>
            KANUNG
          </NavLink>
          <div className="flex items-center gap-4">
            <p className="text-sm text-gray-700">
              {user.name} <span className="text-gray-500">({role})</span>
            </p>
            <button
              type="button"
              onClick={handleLogout}
              disabled={leaving}
              className={`rounded border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-100 disabled:opacity-50 ${focusRing}`}
            >
              Logout
            </button>
          </div>
        </div>
        <nav aria-label="Back office" className="mx-auto max-w-5xl px-4 pb-2">
          <ul className="flex flex-wrap gap-1">
            {MENU.filter((item) => user.areas.includes(item.area)).map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) =>
                    `block rounded px-3 py-1.5 text-sm ${isActive ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100"} ${focusRing}`
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <Outlet />
    </div>
  );
}
