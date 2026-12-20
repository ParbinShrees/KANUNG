import { useEffect, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { CustomerProvider, useCustomer } from "../auth/CustomerContext.tsx";
import { cartCount, useCart } from "../lib/cart.ts";
import { imageSrc } from "../lib/products.ts";
import { useShopData } from "../lib/shop.ts";
import { themeStyle, type ShopTheme } from "../lib/theme.ts";

const link = "rounded px-1 py-1 text-shop-muted transition-colors hover:text-shop-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary";
const NAV = [
  ["Shop all", "/products"],
  ["Women", "/products?category=women"],
  ["Men", "/products?category=men"],
  ["Kids", "/products?category=kids"],
] as const;

const THEME_KEY = "kanung-theme";
function readCachedTheme(): ShopTheme | null {
  try {
    return JSON.parse(localStorage.getItem(THEME_KEY) ?? "null") as ShopTheme | null;
  } catch {
    return null;
  }
}

// Shell for the public storefront pages. The customer session lives here, apart from staff pages.
export default function ShopLayout() {
  return (
    <CustomerProvider>
      <ShopShell />
    </CustomerProvider>
  );
}

function AccountLink() {
  const { customer } = useCustomer();
  if (customer === undefined) return null;
  return customer ? (
    <NavLink to="/account" className={link}>
      Account
    </NavLink>
  ) : (
    <NavLink to="/account/sign-in" className={link}>
      Sign in
    </NavLink>
  );
}

function ShopShell() {
  const count = cartCount(useCart());
  // The last theme seen is kept in the browser so returning visitors get the right colours at once.
  // shortcut: a first-ever visit still shows the built-in colours until the theme arrives.
  const fetched = useShopData<ShopTheme>("/api/shop/theme").data;
  const [cached] = useState(readCachedTheme);
  useEffect(() => {
    if (fetched) localStorage.setItem(THEME_KEY, JSON.stringify(fetched));
  }, [fetched]);
  const theme = fetched ?? cached;
  const storeName = theme?.storeName ?? "KANUNG";
  return (
    <div className="flex min-h-screen flex-col bg-shop-bg text-shop-ink" style={theme ? themeStyle(theme.colors, theme.fonts) : undefined}>
      {theme?.announcementText && <p className="bg-shop-primary px-6 py-2 text-center text-sm text-white">{theme.announcementText}</p>}
      <header className="border-b border-shop-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-6 py-5">
          <Link to="/" className={`font-display text-2xl tracking-wide text-shop-ink ${link}`}>
            {theme?.logoUrl ? <img src={imageSrc(theme.logoUrl)} alt={storeName} className="h-10 w-auto" /> : storeName}
          </Link>
          <nav aria-label="Shop" className="flex flex-wrap gap-x-3 text-sm sm:gap-x-5">
            {NAV.map(([label, to]) => (
              <NavLink key={to} to={to} end className={link}>
                {label}
              </NavLink>
            ))}
            <AccountLink />
            <NavLink to="/cart" className={`${link} text-shop-ink`}>
              Cart{count > 0 && <span className="tabular-nums"> ({count})</span>}
            </NavLink>
          </nav>
        </div>
      </header>
      <div className="flex-1">
        <Outlet context={theme} />
      </div>
      <footer className="border-t border-shop-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-shop-muted">
          <p>
            <span className="font-display text-shop-ink">{storeName}</span> clothing store
          </p>
          <Link to="/admin" className={link}>
            Staff sign in
          </Link>
        </div>
      </footer>
    </div>
  );
}
