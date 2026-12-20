import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api.ts";
import { imageSrc, STATUS_LABEL } from "../lib/products.ts";
import { formatRupees } from "../lib/money.ts";
import { focusRing, inputClass, primaryButton } from "../lib/ui.ts";

interface ProductRow {
  id: string;
  productCode: string;
  name: string;
  brand: string | null;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  basePrice: number;
  category: string;
  image: string | null;
  variantCount: number;
  stock: number;
}

export default function ProductsPage() {
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const [items, setItems] = useState<ProductRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Small delay so typing does not send a request per key.
    const timer = setTimeout(() => {
      const query = new URLSearchParams({ ...(search.trim() && { search: search.trim() }), ...(archived && { archived: "true" }) });
      apiFetch<{ items: ProductRow[] }>(`/api/products?${query}`)
        .then((body) => {
          setItems(body.items);
          setError(null);
        })
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load products."));
    }, 250);
    return () => clearTimeout(timer);
  }, [search, archived]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Products</h1>
        <Link to="/admin/products/new" className={primaryButton}>
          Add product
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap items-end gap-4">
        <div className="w-full max-w-sm">
          <label htmlFor="product-search" className="block text-sm font-medium text-shop-ink">
            Search
          </label>
          <input
            id="product-search"
            type="search"
            placeholder="Name, product code or SKU"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={inputClass}
          />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm text-shop-muted">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} className="size-4 accent-shop-ink" />
          Show archived
        </label>
      </div>

      {error ? (
        <p role="alert" className="mt-6 text-red-700">
          {error}
        </p>
      ) : !items ? (
        <p role="status" className="mt-6 text-shop-muted">
          Loading products…
        </p>
      ) : items.length === 0 ? (
        <p className="mt-6 text-shop-muted">{search ? "No products match this search." : "No products yet. Add the first one."}</p>
      ) : (
        <div className="relative mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-shop-line text-shop-muted">
              <tr>
                <th scope="col" className="py-3 pr-4 font-medium">Product</th>
                <th scope="col" className="py-3 pr-4 font-medium">Code</th>
                <th scope="col" className="hidden py-3 pr-4 font-medium sm:table-cell">Category</th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">Price</th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">In stock</th>
                <th scope="col" className="py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id} className="border-b border-shop-line align-middle">
                  <th scope="row" className="min-w-48 py-2 pr-4 font-normal">
                    <Link to={`/admin/products/${p.id}`} className={`flex items-center gap-3 rounded-lg hover:underline ${focusRing}`}>
                      {p.image ? (
                        <img src={imageSrc(p.image)} alt="" className="size-10 shrink-0 rounded-md object-cover" />
                      ) : (
                        <span aria-hidden className="size-10 shrink-0 rounded-md bg-shop-panel" />
                      )}
                      <span>
                        {p.name}
                        {p.brand && <span className="block text-xs text-shop-muted">{p.brand}</span>}
                      </span>
                    </Link>
                  </th>
                  <td className="whitespace-nowrap py-2 pr-4 font-mono text-xs text-shop-muted">{p.productCode}</td>
                  <td className="hidden py-2 pr-4 text-shop-muted sm:table-cell">{p.category}</td>
                  <td className="whitespace-nowrap py-2 pr-4 text-right tabular-nums">{formatRupees(p.basePrice)}</td>
                  <td className={`whitespace-nowrap py-2 pr-4 text-right tabular-nums ${p.stock === 0 ? "text-red-700" : ""}`}>
                    {p.stock}
                    <span className="block text-xs text-shop-muted">
                      {p.variantCount} {p.variantCount === 1 ? "variant" : "variants"}
                    </span>
                  </td>
                  <td className={`py-2 ${p.status === "ACTIVE" ? "" : "text-shop-muted"}`}>{STATUS_LABEL[p.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
