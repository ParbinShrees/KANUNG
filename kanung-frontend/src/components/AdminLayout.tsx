import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.tsx";
import { MENU } from "../auth/menu.ts";
import { focusRing, secondaryButton } from "../lib/ui.ts";
import AlertBell from "./AlertBell.tsx";
import { LanguageSwitch, useT } from "../i18n/index.tsx";

// Shell for every /admin page. Rendered inside RequireAuth, so a user is always present.
export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { t } = useT();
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
    <div className="admin-theme min-h-screen bg-shop-bg text-shop-ink">
      <header className="border-b border-shop-line bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <NavLink to="/admin" end className={`rounded text-base font-semibold ${focusRing}`}>
            KANUNG
          </NavLink>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="hidden text-sm text-shop-ink sm:block">
              {user.name} <span className="ml-1 text-shop-muted">{t(role)}</span>
            </p>
            <LanguageSwitch />
            {(user.areas.includes("orders") || user.areas.includes("payments")) && <AlertBell />}
            <Link to="/admin/password" className={secondaryButton}>
              {t("Change password")}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={leaving}
              className={secondaryButton}
            >
              {t("Sign out")}
            </button>
          </div>
        </div>
        <nav aria-label={t("Back office")} className="mx-auto max-w-6xl px-6 pb-3">
          <ul className="flex flex-wrap gap-1">
            {MENU.filter((item) => user.areas.includes(item.area)).map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) =>
                    `block rounded-lg px-3 py-1.5 text-sm transition-colors ${isActive ? "bg-shop-panel font-medium text-shop-ink ring-1 ring-shop-line" : "text-shop-muted hover:bg-shop-panel hover:text-shop-ink"} ${focusRing}`
                  }
                >
                  {t(item.label)}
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
