import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api.ts";
import { imageSrc, STATUS_LABEL } from "../lib/products.ts";
import { formatRupees } from "../lib/money.ts";
import { focusRing } from "../lib/ui.ts";
import { Badge, ButtonLink, EmptyState, Field, Input, Notice, PageHeader, Table } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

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
  const { t } = useT();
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
        .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load products.")));
    }, 250);
    return () => clearTimeout(timer);
  }, [search, archived, t]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <PageHeader title={t("Products")} actions={<ButtonLink to="/admin/products/new">{t("Add product")}</ButtonLink>} />

      <div className="mt-6 flex flex-wrap items-end gap-4">
        <Field label={t("Search")} className="w-full max-w-sm">
          <Input id="product-search" type="search" placeholder={t("Name, product code or SKU")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 pb-2 text-sm text-shop-muted">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} className="size-4 accent-shop-ink" />
          {t("Show archived")}
        </label>
      </div>

      {error ? (
        <Notice tone="error" className="mt-6">
          {error}
        </Notice>
      ) : !items ? (
        <p role="status" className="mt-6 text-shop-muted">
          {t("Loading products…")}
        </p>
      ) : items.length === 0 ? (
        <div className="mt-6">
          <EmptyState title={search ? t("No products match this search.") : t("No products yet. Add the first one.")} />
        </div>
      ) : (
        <Table className="mt-6">
            <thead className="border-b border-shop-line text-shop-muted">
              <tr>
                <th scope="col" className="py-3 pr-4 font-medium">{t("Product")}</th>
                <th scope="col" className="hidden py-3 pr-4 font-medium sm:table-cell">{t("Code")}</th>
                <th scope="col" className="hidden py-3 pr-4 font-medium sm:table-cell">{t("Category")}</th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">{t("Price")}</th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">{t("In stock")}</th>
                <th scope="col" className="py-3 font-medium">{t("Status")}</th>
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
                  <td className="hidden whitespace-nowrap py-2 pr-4 font-mono text-xs text-shop-muted sm:table-cell">{p.productCode}</td>
                  <td className="hidden py-2 pr-4 text-shop-muted sm:table-cell">{p.category}</td>
                  <td className="whitespace-nowrap py-2 pr-4 text-right tabular-nums">{formatRupees(p.basePrice)}</td>
                  <td className={`whitespace-nowrap py-2 pr-4 text-right tabular-nums ${p.stock === 0 ? "text-red-700" : ""}`}>
                    {p.stock}
                    <span className="block text-xs text-shop-muted">
                      {p.variantCount === 1 ? t("1 variant") : t("{count} variants", { count: p.variantCount })}
                    </span>
                  </td>
                  <td className="py-2">
                    <Badge tone={p.status === "ACTIVE" ? "good" : "neutral"}>{t(STATUS_LABEL[p.status])}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
        </Table>
      )}
    </main>
  );
}
