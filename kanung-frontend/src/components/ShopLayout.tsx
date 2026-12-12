import { Link, NavLink, Outlet } from "react-router-dom";
import { cartCount, useCart } from "../lib/cart.ts";

const link = "rounded px-1 py-1 text-shop-muted transition-colors hover:text-shop-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary";
const NAV = [
  ["Shop all", "/products"],
  ["Women", "/products?category=women"],
  ["Men", "/products?category=men"],
  ["Kids", "/products?category=kids"],
] as const;

// Shell for the public storefront pages.
export default function ShopLayout() {
  const count = cartCount(useCart());
  return (
    <div className="flex min-h-screen flex-col bg-shop-bg text-shop-ink">
      <header className="border-b border-shop-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-6 py-5">
          <Link to="/" className={`font-display text-2xl tracking-wide text-shop-ink ${link}`}>
            KANUNG
          </Link>
          <nav aria-label="Shop" className="flex flex-wrap gap-x-5 text-sm">
            {NAV.map(([label, to]) => (
              <NavLink key={to} to={to} end className={link}>
                {label}
              </NavLink>
            ))}
            <NavLink to="/cart" className={`${link} text-shop-ink`}>
              Cart{count > 0 && <span className="tabular-nums"> ({count})</span>}
            </NavLink>
          </nav>
        </div>
      </header>
      <div className="flex-1">
        <Outlet />
      </div>
      <footer className="border-t border-shop-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-shop-muted">
          <p>
            <span className="font-display text-shop-ink">KANUNG</span> clothing store
          </p>
          <Link to="/admin" className={link}>
            Staff sign in
          </Link>
        </div>
      </footer>
    </div>
  );
}
