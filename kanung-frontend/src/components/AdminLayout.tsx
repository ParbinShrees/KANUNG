import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.tsx";
import { MENU } from "../auth/menu.ts";
import { focusRing, secondaryButton } from "../lib/ui.ts";
import AlertBell from "./AlertBell.tsx";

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
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <NavLink to="/admin" end className={`rounded text-base font-semibold ${focusRing}`}>
            KANUNG
          </NavLink>
          <div className="flex items-center gap-4">
            <p className="text-sm text-stone-800">
              {user.name} <span className="ml-1 text-stone-500">{role}</span>
            </p>
            {(user.areas.includes("orders") || user.areas.includes("payments")) && <AlertBell />}
            <Link to="/admin/password" className={secondaryButton}>
              Change password
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={leaving}
              className={secondaryButton}
            >
              Sign out
            </button>
          </div>
        </div>
        <nav aria-label="Back office" className="mx-auto max-w-5xl px-6 pb-3">
          <ul className="flex flex-wrap gap-1">
            {MENU.filter((item) => user.areas.includes(item.area)).map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) =>
                    `block rounded-lg px-3 py-1.5 text-sm transition-colors ${isActive ? "bg-stone-100 font-medium text-stone-900 ring-1 ring-stone-200" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"} ${focusRing}`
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
