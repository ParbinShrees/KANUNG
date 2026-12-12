import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import ProductCard, { type ShopProduct } from "../components/ProductCard.tsx";
import { useShopData, type ShopCategory } from "../lib/shop.ts";

const chip = (active: boolean) =>
  `rounded-lg px-3 py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary ${
    active ? "bg-shop-primary text-white" : "text-shop-ink ring-1 ring-shop-line hover:bg-shop-panel"
  }`;

export default function ShopListPage() {
  const [params, setParams] = useSearchParams();
  const category = params.get("category") ?? "";
  const search = params.get("search") ?? "";
  const [typed, setTyped] = useState(search);

  // Put the search in the URL a moment after typing stops, so the page can be shared.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (typed.trim() === search) return;
      const next = new URLSearchParams(params);
      if (typed.trim()) next.set("search", typed.trim());
      else next.delete("search");
      setParams(next, { replace: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [typed, search, params, setParams]);

  const categories = useShopData<{ items: ShopCategory[] }>("/api/shop/categories").data?.items ?? [];
  const query = new URLSearchParams({ ...(category && { category }), ...(search && { search }) });
  const { data, error } = useShopData<{ items: ShopProduct[] }>(`/api/shop/products?${query}`);

  const current = categories.find((c) => c.slug === category);
  const parent = current?.parentId ? categories.find((c) => c.id === current.parentId) : current;
  const top = categories.filter((c) => !c.parentId);
  const children = parent ? categories.filter((c) => c.parentId === parent.id) : [];
  const title = current ? (current.parentId && parent ? `${parent.name} ${current.name}` : current.name) : "All clothing";
  const to = (slug: string) => `/products?${new URLSearchParams({ ...(slug && { category: slug }), ...(search && { search }) })}`;

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <h1 className="font-display text-3xl">{title}</h1>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <nav aria-label="Categories" className="flex flex-wrap gap-2">
          <Link to={to("")} className={chip(!category)}>
            All
          </Link>
          {top.map((c) => (
            <Link key={c.id} to={to(c.slug)} className={chip(parent?.id === c.id && !current?.parentId)}>
              {c.name}
            </Link>
          ))}
        </nav>
        <div className="w-full sm:w-64">
          <label htmlFor="shop-search" className="sr-only">
            Search
          </label>
          <input
            id="shop-search"
            type="search"
            placeholder="Search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="w-full rounded-lg border border-shop-line bg-white px-3 py-2 text-shop-ink focus:border-shop-primary focus:outline-none focus:ring-1 focus:ring-shop-primary"
          />
        </div>
      </div>
      {children.length > 0 && (
        <nav aria-label={`${parent?.name} categories`} className="mt-3 flex flex-wrap gap-2">
          {children.map((c) => (
            <Link key={c.id} to={to(c.slug)} className={chip(current?.id === c.id)}>
              {c.name}
            </Link>
          ))}
        </nav>
      )}

      {error ? (
        <p role="alert" className="mt-8 text-shop-accent">
          {error}
        </p>
      ) : !data ? (
        <p role="status" className="mt-8 text-shop-muted">
          Loading…
        </p>
      ) : data.items.length === 0 ? (
        <p className="mt-8 text-shop-muted">{search ? `Nothing matches "${search}".` : "Nothing here yet. New stock is on its way."}</p>
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
          {data.items.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
