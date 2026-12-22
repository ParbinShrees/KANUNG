import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch } from "../lib/api.ts";
import { imageSrc, STATUS_LABEL } from "../lib/products.ts";
import { formatRupees } from "../lib/money.ts";
import { photoFingerprint } from "../lib/photoFiles.ts";
import { packPrint } from "../lib/photoSearch.ts";
import { focusRing } from "../lib/ui.ts";
import { Badge, Button, ButtonLink, EmptyState, Field, Input, Notice, PageHeader, Table } from "../components/ui.tsx";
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
  const [params, setParams] = useSearchParams();
  const drafts = params.has("drafts");
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [publishing, setPublishing] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [photoNote, setPhotoNote] = useState<string | null>(null); // progress, then the result, next to the button
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [reload, setReload] = useState(0);
  const [items, setItems] = useState<ProductRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Small delay so typing does not send a request per key.
    const timer = setTimeout(() => {
      const query = new URLSearchParams({ ...(search.trim() && { search: search.trim() }), ...(archived && { archived: "true" }), ...(drafts && { drafts: "true" }) });
      apiFetch<{ items: ProductRow[] }>(`/api/products?${query}`)
        .then((body) => {
          setItems(body.items);
          setChosen(new Set()); // only what is on the page can be published
          setError(null);
        })
        .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load products.")));
    }, 250);
    return () => clearTimeout(timer);
  }, [search, archived, drafts, reload, t]);

  const shownDrafts = (items ?? []).filter((p) => p.status === "DRAFT").map((p) => p.id);
  const chosenDrafts = shownDrafts.filter((id) => chosen.has(id)); // publishing acts on these; labels on every chosen product

  function choose(id: string, on: boolean) {
    const next = new Set(chosen);
    if (on) next.add(id);
    else next.delete(id);
    setChosen(next);
  }

  async function publish() {
    setPublishing(true);
    setNotice(null);
    try {
      const { published } = await apiFetch<{ published: number }>("/api/products/publish", { method: "POST", body: JSON.stringify({ ids: chosenDrafts }) });
      setNotice({ tone: "success", text: t("{count} products are now on the website.", { count: published }) });
      setReload((n) => n + 1);
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : t("That did not work. Please try again.") });
    } finally {
      setPublishing(false);
    }
  }

  /** Fingerprints, in this browser, the photos that have none yet, so "Find by photo" at the till can find them (step 25). */
  async function preparePhotos() {
    setPreparing(true);
    setPhotoNote(t("Looking for photos…"));
    let ready = 0;
    let failed = 0;
    try {
      const { urls } = await apiFetch<{ urls: string[] }>("/api/products/photoprints/missing");
      for (const [i, url] of urls.entries()) {
        setPhotoNote(t("Preparing photo {done} of {total}…", { done: i + 1, total: urls.length }));
        try {
          const res = await fetch(imageSrc(url));
          const print = res.ok ? await photoFingerprint(await res.blob()) : null;
          if (!print) throw new Error("no fingerprint");
          await apiFetch("/api/products/photoprints", { method: "POST", body: JSON.stringify({ url, vector: packPrint(print) }) });
          ready++;
        } catch {
          failed++;
        }
      }
      setPhotoNote(
        failed
          ? t("{ready} photos are ready for search; {failed} could not be prepared. Try again later.", { ready, failed })
          : urls.length
            ? t("{ready} photos are ready for search.", { ready })
            : t("All photos are ready for search."),
      );
    } catch (err) {
      setPhotoNote(err instanceof Error ? err.message : t("That did not work. Please try again."));
    } finally {
      setPreparing(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <PageHeader
        title={t("Products")}
        actions={
          <>
            <ButtonLink to="/admin/products/import" variant="secondary">
              {t("Import products")}
            </ButtonLink>
            <ButtonLink to="/admin/products/new">{t("Add product")}</ButtonLink>
          </>
        }
      />

      <div className="mt-6 flex flex-wrap items-end gap-4">
        <Field label={t("Search")} className="w-full max-w-sm">
          <Input id="product-search" type="search" placeholder={t("Name, product code or SKU")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 pb-2 text-sm text-shop-muted">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} className="size-4 accent-shop-ink" />
          {t("Show archived")}
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-shop-muted">
          <input type="checkbox" checked={drafts} onChange={(e) => setParams(e.target.checked ? { drafts: "1" } : {}, { replace: true })} className="size-4 accent-shop-ink" />
          {t("Drafts only")}
        </label>
      </div>

      {notice && (
        <Notice tone={notice.tone} className="mt-4">
          {notice.text}
        </Notice>
      )}
      {(shownDrafts.length > 0 || chosen.size > 0) && (
        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          {shownDrafts.length > 0 && (
            <>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={shownDrafts.every((id) => chosen.has(id))}
                  onChange={(e) => setChosen(new Set(e.target.checked ? shownDrafts : []))}
                  className="size-4 accent-shop-ink"
                />
                {t("Choose all {count} drafts below", { count: shownDrafts.length })}
              </label>
              <Button type="button" size="sm" disabled={chosenDrafts.length === 0 || publishing} onClick={() => void publish()}>
                {publishing ? t("Publishing…") : t("Publish {count}", { count: chosenDrafts.length })}
              </Button>
            </>
          )}
          {chosen.size > 0 && (
            <ButtonLink to={`/admin/labels?ids=${[...chosen].join(",")}`} variant="secondary" size="sm">
              {t("Print labels for {count}", { count: chosen.size })}
            </ButtonLink>
          )}
        </div>
      )}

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
                <td className="w-8" />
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
                  <td className="py-2 pr-3">
                    <input type="checkbox" aria-label={t("Choose {name}", { name: p.name })} checked={chosen.has(p.id)} onChange={(e) => choose(p.id, e.target.checked)} className="block size-4 accent-shop-ink" />
                  </td>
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
      {items && items.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <ButtonLink to="/admin/products/new">{t("Add product")}</ButtonLink>
          <Button type="button" variant="secondary" disabled={preparing} onClick={() => void preparePhotos()}>
            {t("Prepare photos for search")}
          </Button>
          <span className="text-sm text-shop-muted" aria-live="polite">
            {photoNote ?? t("For Find by photo in Point of sale.")}
          </span>
        </div>
      )}
    </main>
  );
}
