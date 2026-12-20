import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import ProductCard, { type ShopProduct } from "../components/ProductCard.tsx";
import { useShopData, type ShopCategory } from "../lib/shop.ts";
import { inputClass } from "../lib/ui.ts";
import { PageHeader } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

const chip = (active: boolean) =>
  `rounded-lg px-3 py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary ${
    active ? "bg-shop-primary text-white" : "text-shop-ink ring-1 ring-shop-line hover:bg-shop-panel"
  }`;

export default function ShopListPage() {
  const [params, setParams] = useSearchParams();
  const { t } = useT();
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
  const title = current ? (current.parentId && parent ? `${parent.name} ${current.name}` : current.name) : t("All clothing");
  const to = (slug: string) => `/products?${new URLSearchParams({ ...(slug && { category: slug }), ...(search && { search }) })}`;

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <PageHeader title={title} />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <nav aria-label={t("Categories")} className="flex flex-wrap gap-2">
          <Link to={to("")} className={chip(!category)}>
            {t("All")}
          </Link>
          {top.map((c) => (
            <Link key={c.id} to={to(c.slug)} className={chip(parent?.id === c.id && !current?.parentId)}>
              {c.name}
            </Link>
          ))}
        </nav>
        <div className="w-full sm:w-64">
          <label htmlFor="shop-search" className="sr-only">
            {t("Search")}
          </label>
          <input
            id="shop-search"
            type="search"
            placeholder={t("Search")}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>
      {children.length > 0 && (
        <nav aria-label={t("{name} categories", { name: parent?.name ?? "" })} className="mt-3 flex flex-wrap gap-2">
          {children.map((c) => (
            <Link key={c.id} to={to(c.slug)} className={chip(current?.id === c.id)}>
              {c.name}
            </Link>
          ))}
        </nav>
      )}

      {error ? (
        <p role="alert" className="mt-8 text-shop-accent">
          {t(error)}
        </p>
      ) : !data ? (
        <p role="status" className="mt-8 text-shop-muted">
          {t("Loading…")}
        </p>
      ) : data.items.length === 0 ? (
        <p className="mt-8 text-shop-muted">{search ? t("Nothing matches \"{search}\".", { search }) : t("Nothing here yet. New stock is on its way.")}</p>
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
