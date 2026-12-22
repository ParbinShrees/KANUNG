import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ApiError, apiFetch } from "../lib/api.ts";
import { formatRupees, toPaisa, toRupeesInput } from "../lib/money.ts";
import { focusRing, inputClass, noticeClass, secondaryButton } from "../lib/ui.ts";
import { Button, ButtonLink, Notice, PageHeader, Table } from "../components/ui.tsx";
import { imageSrc, STATUS_LABEL } from "../lib/products.ts";
import { stageColor } from "../lib/swatch.ts";
import { photoFingerprint, removeBackground } from "../lib/photoFiles.ts";
import { packPrint } from "../lib/photoSearch.ts";
import { useT, type T } from "../i18n/index.tsx";
import { useAuth } from "../auth/AuthContext.tsx";

type Status = keyof typeof STATUS_LABEL;

interface Category {
  id: string;
  name: string;
  parentId: string | null;
}

interface Variant {
  id: string;
  size: string;
  color: string;
  sku: string;
  stockQuantity: number;
  lowStockThreshold: number;
}

interface Product {
  id: string;
  productCode: string;
  name: string;
  brand: string | null;
  description: string | null;
  status: Status;
  basePrice: number;
  categoryId: string;
  images: Photo[];
  variants: (Variant & { costPrice: number; price: number | null })[];
}

/** A photo as saved: the original, its background-removed copy and main colour, and whether the shop uses the copy. */
interface Photo {
  url: string;
  cutoutUrl: string | null;
  color: string | null;
  useCutout: boolean;
}

interface Similar {
  id: string;
  productCode: string;
  brand: string | null;
  basePrice: number;
}

const splitList = (value: string) => [...new Set(value.split(",").map((s) => s.trim()).filter(Boolean))];
const key = (size: string, color: string) => `${size.toLowerCase()}|${color.toLowerCase()}`;
const errorText = (err: unknown, t: T) => (err instanceof Error ? err.message : t("Something went wrong. Please try again."));

export default function ProductFormPage() {
  const { t } = useT();
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const justAdded = (useLocation().state as { saved?: boolean } | null)?.saved === true;

  const [categories, setCategories] = useState<Category[]>([]);
  const [product, setProduct] = useState<Product | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brand, setBrand] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [status, setStatus] = useState<Status>("ACTIVE");
  const [sizes, setSizes] = useState("");
  const [colors, setColors] = useState("");
  const [opening, setOpening] = useState<Record<string, string>>({});
  const [levels, setLevels] = useState<Record<string, string>>({}); // low-stock level per size and colour, as typed
  // A blank or unreadable level keeps the saved one (5 for a new size).
  const levelOf = (k: string, existing?: Variant) => {
    const typed = Number(levels[k]);
    return levels[k]?.trim() && Number.isInteger(typed) && typed >= 0 && typed <= 100_000 ? typed : (existing?.lowStockThreshold ?? 5);
  };
  const [images, setImages] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);

  const [similar, setSimilar] = useState<Similar[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(justAdded ? { text: t("Product added."), error: false } : null);
  const [saving, setSaving] = useState(false);
  // Adding stock: one quantity per saved size and colour, sent as stock movements (never sets the number).
  const canMoveStock = useAuth().user?.areas.includes("stockMove") ?? false;
  const [adding, setAdding] = useState<Record<string, string> | null>(null);
  const [stockReason, setStockReason] = useState<"DELIVERY" | "PURCHASE" | "RETURN">("DELIVERY");
  const [stockMessage, setStockMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [savingStock, setSavingStock] = useState(false);
  const stockBusy = useRef(false); // a ref, so a double click cannot start a second save before the button disables

  useEffect(() => {
    apiFetch<{ items: Category[] }>("/api/categories")
      .then((body) => setCategories(body.items))
      .catch((err: unknown) => setLoadError(errorText(err, t)));
  }, [t]);

  useEffect(() => {
    if (isNew) return;
    apiFetch<Product>(`/api/products/${encodeURIComponent(id)}`)
      .then((p) => {
        setProduct(p);
        setName(p.name);
        setCategoryId(p.categoryId);
        setBrand(p.brand ?? "");
        setDescription(p.description ?? "");
        setPrice(toRupeesInput(p.basePrice));
        setCost(p.variants[0]?.costPrice ? toRupeesInput(p.variants[0].costPrice) : "");
        setStatus(p.status);
        setSizes([...new Set(p.variants.map((v) => v.size))].join(", "));
        setColors([...new Set(p.variants.map((v) => v.color))].join(", "));
        setImages(p.images);
      })
      .catch((err: unknown) => setLoadError(errorText(err, t)));
  }, [id, isNew, t]);

  async function saveStock() {
    if (stockBusy.current || !adding || !product) return;
    const items = Object.entries(adding)
      .filter(([, value]) => value.trim() !== "")
      .map(([variantId, value]) => ({ variantId, quantity: Number(value) }));
    if (items.length === 0) return setStockMessage({ text: t("Enter how many arrived for at least one size and colour."), error: true });
    if (items.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100_000))
      return setStockMessage({ text: t("Quantities are whole numbers from 1 to 100,000."), error: true });
    stockBusy.current = true;
    setSavingStock(true);
    setStockMessage(null);
    try {
      const { variants } = await apiFetch<{ variants: { id: string; stockQuantity: number }[] }>("/api/stock/movements/batch", {
        method: "POST",
        body: JSON.stringify({ reason: stockReason, items }),
      });
      const now = new Map(variants.map((v) => [v.id, v.stockQuantity]));
      // Only the stock numbers change, so unsaved edits elsewhere on the page stay.
      setProduct((p) => p && { ...p, variants: p.variants.map((v) => ({ ...v, stockQuantity: now.get(v.id) ?? v.stockQuantity })) });
      setAdding(null);
      setStockMessage({ text: t("Stock added. It is in the stock history."), error: false });
    } catch (err) {
      setStockMessage({ text: errorText(err, t), error: true });
    } finally {
      stockBusy.current = false;
      setSavingStock(false);
    }
  }

  // The grid: every size × colour, plus any existing variant (those always stay).
  const grid = useMemo(() => {
    const existing = new Map((product?.variants ?? []).map((v) => [key(v.size, v.color), v]));
    const rows: { size: string; color: string; existing?: Variant }[] = [];
    const seen = new Set<string>();
    for (const color of splitList(colors)) {
      for (const size of splitList(sizes)) {
        const k = key(size, color);
        seen.add(k);
        rows.push({ size, color, existing: existing.get(k) });
      }
    }
    for (const [k, v] of existing) if (!seen.has(k)) rows.push({ size: v.size, color: v.color, existing: v });
    return rows;
  }, [sizes, colors, product]);

  async function checkName() {
    const trimmed = name.trim();
    if (!trimmed) return setSimilar([]);
    const query = new URLSearchParams({ name: trimmed, ...(id && { exclude: id }) });
    try {
      setSimilar((await apiFetch<{ items: Similar[] }>(`/api/products/similar?${query}`)).items);
    } catch {
      setSimilar([]); // only a warning; never blocks saving
    }
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setMessage(null);
    try {
      for (const file of Array.from(files)) {
        const upload = (body: Blob) => apiFetch<{ url: string }>("/api/uploads", { method: "POST", body, headers: { "Content-Type": body.type } });
        const { url } = await upload(file);
        // The cut-out is made here in the browser; without one the shop shows the original photo.
        const cutout = await removeBackground(file);
        const cutoutUrl = cutout && (await upload(cutout.image).then((r) => r.url, () => null));
        setImages((list) => [...list, { url, cutoutUrl, color: cutoutUrl ? cutout.color : null, useCutout: true }]);
        // For "Find by photo" at the till; "Prepare photos for search" on Products catches any that fail here.
        const print = await photoFingerprint(file);
        if (print) await apiFetch("/api/products/photoprints", { method: "POST", body: JSON.stringify({ url, vector: packPrint(print) }) }).catch(() => undefined);
      }
    } catch (err) {
      setMessage({ text: errorText(err, t), error: true });
    } finally {
      setUploading(false);
    }
  }

  const moveImage = (index: number, to: number) =>
    setImages((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(to, 0, item);
      return next;
    });

  async function save(nextStatus: Status = status) {
    const found: Record<string, string> = {};
    const pricePaisa = toPaisa(price);
    const costPaisa = cost.trim() ? toPaisa(cost) : 0;
    if (!name.trim()) found.name = t("Enter a name");
    if (!categoryId) found.categoryId = t("Choose a category");
    if (!pricePaisa) found.price = "Enter a price above 0";
    if (costPaisa === null) found.costPrice = t("Enter a number, or leave empty");
    if (grid.length === 0) found.variants = t("Enter at least one size and one colour");
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length > 0) return setMessage({ text: t("Please fix the highlighted fields."), error: true });

    const body = {
      name,
      categoryId,
      brand,
      description,
      price: pricePaisa,
      costPrice: costPaisa,
      status: nextStatus,
      images,
      variants: grid.map(({ size, color, existing }) => ({
        size,
        color,
        openingStock: existing ? 0 : Math.max(0, Math.floor(Number(opening[key(size, color)] || 0))),
        lowStockThreshold: levelOf(key(size, color), existing),
      })),
    };
    setSaving(true);
    try {
      const saved = await apiFetch<Product>(isNew ? "/api/products" : `/api/products/${encodeURIComponent(id)}`, {
        method: isNew ? "POST" : "PUT",
        body: JSON.stringify(body),
      });
      if (isNew) return navigate(`/admin/products/${saved.id}`, { replace: true, state: { saved: true } });
      setProduct(saved);
      setStatus(saved.status);
      setOpening({});
      setMessage({ text: nextStatus === "ARCHIVED" ? t("Product archived. It is hidden from the website.") : t("Changes saved."), error: false });
    } catch (err) {
      if (err instanceof ApiError && Array.isArray(err.details)) {
        const fieldErrors: Record<string, string> = {};
        for (const d of err.details as { field: string; reason: string }[]) fieldErrors[d.field.split(".")[0]] ??= d.reason;
        setErrors(fieldErrors);
      }
      setMessage({ text: errorText(err, t), error: true });
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }

  if (loadError) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-8">
        <p role="alert" className="text-red-700">
          {loadError}
        </p>
      </main>
    );
  }
  if (!isNew && !product) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-8">
        <p role="status" className="text-shop-muted">
          {t("Loading product…")}
        </p>
      </main>
    );
  }

  const fieldError = (field: string) =>
    errors[field] && (
      <p id={`${field}-error`} className="mt-1 text-sm text-red-700">
        {errors[field]}
      </p>
    );
  const invalid = (field: string) => (errors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {});

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <Link to="/admin/products" className={`text-sm text-shop-muted hover:underline ${focusRing}`}>
        {t("Products")}
      </Link>
      <div className="mt-2">
        <PageHeader title={isNew ? t("Add product") : product?.name} actions={product && <span className="font-mono text-sm text-shop-muted">{product.productCode}</span>} />
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 max-w-4xl space-y-8">
        <section aria-labelledby="details-heading" className="grid gap-4 sm:grid-cols-2">
          <h2 id="details-heading" className="sr-only">
            {t("Details")}
          </h2>
          <div className="sm:col-span-2">
            <label htmlFor="name" className="block text-sm font-medium text-shop-ink">
              {t("Name")}
            </label>
            <input id="name" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => void checkName()} className={inputClass} {...invalid("name")} />
            {fieldError("name")}
            {similar.length > 0 && (
              <div className={`mt-2 ${noticeClass("info")}`}>
                <p>
                  {similar.length === 1
                    ? t("A product with this name already exists. Is this a new product, or a new size or colour of an existing one?")
                    : t("{count} products with this name already exist. Is this a new product, or a new size or colour of an existing one?", { count: similar.length })}
                </p>
                <ul className="mt-2 space-y-1">
                  {similar.map((s) => (
                    <li key={s.id}>
                      <Link to={`/admin/products/${s.id}`} className={`underline ${focusRing}`}>
                        {s.productCode}
                      </Link>{" "}
                      <span className="text-shop-muted">
                        {[s.brand, formatRupees(s.basePrice)].filter(Boolean).join(" · ")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div>
            <label htmlFor="category" className="block text-sm font-medium text-shop-ink">
              {t("Category")}
            </label>
            <select id="category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass} {...invalid("categoryId")}>
              <option value="">{t("Choose…")}</option>
              {categories
                .map((c) => ({ id: c.id, label: [categories.find((p) => p.id === c.parentId)?.name, c.name].filter(Boolean).join(" › ") }))
                .sort((a, b) => a.label.localeCompare(b.label))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
            </select>
            {fieldError("categoryId")}
          </div>
          <div>
            <label htmlFor="brand" className="block text-sm font-medium text-shop-ink">
              {t("Brand")} <span className="font-normal text-shop-muted">{t("(optional)")}</span>
            </label>
            <input id="brand" value={brand} onChange={(e) => setBrand(e.target.value)} className={inputClass} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="description" className="block text-sm font-medium text-shop-ink">
              {t("Description")} <span className="font-normal text-shop-muted">{t("(optional)")}</span>
            </label>
            <textarea id="description" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="price" className="block text-sm font-medium text-shop-ink">
              {t("Price (Rs)")}
            </label>
            <input id="price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={`${inputClass} tabular-nums`} {...invalid("price")} />
            {fieldError("price")}
          </div>
          <div>
            <label htmlFor="cost" className="block text-sm font-medium text-shop-ink">
              {t("Cost price (Rs)")} <span className="font-normal text-shop-muted">{t("(optional, not shown to customers)")}</span>
            </label>
            <input id="cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} className={`${inputClass} tabular-nums`} {...invalid("costPrice")} />
            {fieldError("costPrice")}
          </div>
          <ProfitLine price={price} cost={cost} />
        </section>

        <section aria-labelledby="photos-heading">
          <h2 id="photos-heading" className="text-lg font-medium">
            {t("Photos")}
          </h2>
          <p className="mt-1 text-sm text-shop-muted">{t("The first photo is the main one. JPEG, PNG or WebP, up to 5 MB each.")}</p>
          <p className="mt-1 text-sm text-shop-muted">{t("The shop shows each photo without its background, on a stage in its main colour. If a cut-out looks wrong, tick \"Use the original photo\".")}</p>
          {images.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-3">
              {images.map((img, i) => (
                <li key={img.url} className="w-28">
                  {img.cutoutUrl && img.color && img.useCutout ? (
                    <img
                      src={imageSrc(img.cutoutUrl)}
                      alt={t("Photo {number}", { number: i + 1 })}
                      className="aspect-square w-28 rounded-lg border border-shop-line object-contain p-1"
                      style={{ background: stageColor(img.color) }}
                    />
                  ) : (
                    <img src={imageSrc(img.url)} alt={t("Photo {number}", { number: i + 1 })} className="aspect-square w-28 rounded-lg border border-shop-line object-cover" />
                  )}
                  {img.cutoutUrl && (
                    <label className="mt-1 flex items-start gap-1.5 text-xs text-shop-muted">
                      <input
                        type="checkbox"
                        checked={!img.useCutout}
                        onChange={(e) => setImages((list) => list.map((p) => (p.url === img.url ? { ...p, useCutout: !e.target.checked } : p)))}
                        className="mt-0.5 accent-shop-ink"
                      />
                      {t("Use the original photo")}
                    </label>
                  )}
                  <div className="mt-1 flex justify-between text-xs">
                    <button type="button" disabled={i === 0} onClick={() => moveImage(i, 0)} className={`text-shop-muted underline disabled:no-underline disabled:text-shop-muted ${focusRing}`}>
                      {i === 0 ? t("Main") : t("Make main")}
                    </button>
                    <button type="button" onClick={() => setImages((list) => list.filter((p) => p.url !== img.url))} className={`text-red-700 underline ${focusRing}`}>
                      {t("Remove")}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <label className={`mt-3 inline-block cursor-pointer ${secondaryButton}`}>
            {uploading ? t("Uploading and removing the background…") : t("Add photos")}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={uploading}
              onChange={(e) => {
                void addPhotos(e.target.files);
                e.target.value = "";
              }}
              className="sr-only"
            />
          </label>
          {uploading && <p className="mt-2 text-xs text-shop-muted">{t("Each photo takes up to a minute. The first time, this browser also downloads the background remover (46 MB).")}</p>}
        </section>

        <section aria-labelledby="variants-heading">
          <h2 id="variants-heading" className="text-lg font-medium">
            {t("Sizes and colours")}
          </h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sizes" className="block text-sm font-medium text-shop-ink">
                {t("Sizes")}
              </label>
              <input id="sizes" placeholder="S, M, L, XL" value={sizes} onChange={(e) => setSizes(e.target.value)} className={inputClass} {...invalid("variants")} />
            </div>
            <div>
              <label htmlFor="colors" className="block text-sm font-medium text-shop-ink">
                {t("Colours")}
              </label>
              <input id="colors" placeholder="Black, White" value={colors} onChange={(e) => setColors(e.target.value)} className={inputClass} {...invalid("variants")} />
            </div>
          </div>
          <p className="mt-1 text-xs text-shop-muted">{t("Separate with commas.")} {!isNew && t("Saved sizes and colours stay, because they have stock history.")}</p>
          {fieldError("variants")}

          {grid.length > 0 && (
            <Table className="mt-4 max-w-2xl">
                <thead className="border-b border-shop-line text-shop-muted">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-medium">{t("Size")}</th>
                    <th scope="col" className="py-2 pr-4 font-medium">{t("Colour")}</th>
                    <th scope="col" className="py-2 pr-4 font-medium">{t("SKU")}</th>
                    <th scope="col" className="py-2 text-right font-medium">{isNew ? t("Opening stock") : t("Stock")}</th>
                    <th scope="col" className="py-2 pl-4 text-right font-medium">{t("Low-stock level")}</th>
                    {adding && <th scope="col" className="py-2 pl-4 text-right font-medium">{t("Add")}</th>}
                  </tr>
                </thead>
                <tbody>
                  {grid.map(({ size, color, existing }) => {
                    const k = key(size, color);
                    const ownPrice = product?.variants.find((v) => v.id === existing?.id)?.price; // a size imported with its own price
                    return (
                      <tr key={k} className="border-b border-shop-line">
                        <td className="py-2 pr-4">
                          {size}
                          {ownPrice != null && <span className="ml-2 text-xs tabular-nums text-shop-muted">{formatRupees(ownPrice)}</span>}
                        </td>
                        <td className="py-2 pr-4">{color}</td>
                        <td className="py-2 pr-4 font-mono text-xs text-shop-muted">{existing?.sku ?? t("New")}</td>
                        <td className="py-2 text-right tabular-nums">
                          {existing ? (
                            existing.stockQuantity
                          ) : (
                            <>
                              <label htmlFor={`open-${k}`} className="sr-only">
                                {t("Opening stock for {item}", { item: `${size} ${color}` })}
                              </label>
                              <input
                                id={`open-${k}`}
                                type="number"
                                min={0}
                                inputMode="numeric"
                                placeholder="0"
                                value={opening[k] ?? ""}
                                onChange={(e) => setOpening({ ...opening, [k]: e.target.value })}
                                className="w-20 rounded-lg border border-shop-line px-2 py-1 text-right tabular-nums focus:border-shop-ink focus:outline-none focus:ring-1 focus:ring-shop-ink"
                              />
                            </>
                          )}
                        </td>
                        <td className="py-2 pl-4 text-right">
                          <label htmlFor={`low-${k}`} className="sr-only">
                            {t("Low-stock level for {item}", { item: `${size} ${color}` })}
                          </label>
                          <input
                            id={`low-${k}`}
                            type="number"
                            min={0}
                            inputMode="numeric"
                            value={levels[k] ?? String(existing?.lowStockThreshold ?? 5)}
                            onChange={(e) => setLevels({ ...levels, [k]: e.target.value })}
                            className="w-16 rounded-lg border border-shop-line px-2 py-1 text-right tabular-nums focus:border-shop-ink focus:outline-none focus:ring-1 focus:ring-shop-ink"
                          />
                        </td>
                        {adding && (
                          <td className="py-2 pl-4 text-right">
                            {existing && (
                              <>
                                <label htmlFor={`add-${k}`} className="sr-only">
                                  {t("Stock to add for {item}", { item: `${size} ${color}` })}
                                </label>
                                <input
                                  id={`add-${k}`}
                                  type="number"
                                  min={1}
                                  inputMode="numeric"
                                  placeholder="0"
                                  value={adding[existing.id] ?? ""}
                                  onChange={(e) => setAdding({ ...adding, [existing.id]: e.target.value })}
                                  onKeyDown={(e) => {
                                    if (e.key !== "Enter") return;
                                    e.preventDefault(); // Enter saves the stock, not the product form around it
                                    void saveStock();
                                  }}
                                  className="w-20 rounded-lg border border-shop-line px-2 py-1 text-right tabular-nums focus:border-shop-ink focus:outline-none focus:ring-1 focus:ring-shop-ink"
                                />
                              </>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
            </Table>
          )}
          {!isNew && grid.some((row) => row.existing) && (
            <div className="mt-3 flex max-w-xl flex-wrap items-end gap-3">
              {adding ? (
                <>
                  <div>
                    <label htmlFor="stock-reason" className="block text-sm font-medium text-shop-ink">
                      {t("Reason")}
                    </label>
                    <select id="stock-reason" value={stockReason} onChange={(e) => setStockReason(e.target.value as typeof stockReason)} className={inputClass}>
                      <option value="DELIVERY">{t("Delivery from supplier")}</option>
                      <option value="PURCHASE">{t("Purchase")}</option>
                      <option value="RETURN">{t("Customer return")}</option>
                    </select>
                  </div>
                  <Button type="button" onClick={() => void saveStock()} disabled={savingStock}>
                    {savingStock ? t("Saving…") : t("Save stock")}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => { setAdding(null); setStockMessage(null); }} disabled={savingStock}>
                    {t("Cancel")}
                  </Button>
                </>
              ) : (
                <>
                  {canMoveStock && (
                    <Button type="button" variant="secondary" onClick={() => { setAdding({}); setStockMessage(null); }}>
                      {t("Add stock")}
                    </Button>
                  )}
                  <ButtonLink to={`/admin/labels?ids=${id}`} variant="secondary">
                    {t("Print labels")}
                  </ButtonLink>
                </>
              )}
            </div>
          )}
          {stockMessage && <Notice tone={stockMessage.error ? "error" : "success"} className="mt-3 max-w-xl">{stockMessage.text}</Notice>}
        </section>

        <section aria-labelledby="status-heading" className="max-w-xs">
          <h2 id="status-heading" className="sr-only">
            {t("Visibility")}
          </h2>
          <label htmlFor="status" className="block text-sm font-medium text-shop-ink">
            {t("Visibility")}
          </label>
          <select id="status" value={status} onChange={(e) => setStatus(e.target.value as Status)} className={inputClass}>
            <option value="ACTIVE">{t("On the website")}</option>
            <option value="DRAFT">{t("Draft (hidden)")}</option>
            <option value="ARCHIVED">{t("Archived (hidden, kept for records)")}</option>
          </select>
        </section>

        <div aria-live="polite">{message && <Notice tone={message.error ? "error" : "success"}>{message.text}</Notice>}</div>

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={saving || uploading}>
            {saving ? t("Saving…") : isNew ? t("Add product") : t("Save changes")}
          </Button>
          {!isNew && product?.status !== "ARCHIVED" && (
            <Button
              type="button"
              disabled={saving}
              onClick={() => window.confirm(t("Archive this product? It is hidden from the website but kept for orders and stock history.")) && void save("ARCHIVED")} variant="secondary" size="sm"
            >
              {t("Archive")}
            </Button>
          )}
        </div>
      </form>
    </main>
  );
}

/** Live profit per item from the typed price and cost; % is of the sale price. */
function ProfitLine({ price, cost }: { price: string; cost: string }) {
  const { t } = useT();
  const pricePaisa = toPaisa(price);
  const costPaisa = cost.trim() ? toPaisa(cost) : null;
  let text = t("Add a cost price to see the profit per item");
  let tone = "text-shop-muted";
  if (pricePaisa && costPaisa !== null) {
    const profit = pricePaisa - costPaisa;
    const percent = Math.round((profit / pricePaisa) * 100);
    text = profit >= 0 ? t("Profit {amount} per item ({percent}%)", { amount: formatRupees(profit), percent }) : t("Loss {amount} per item: the cost is above the price", { amount: formatRupees(-profit) });
    tone = profit >= 0 ? "text-shop-ink" : "text-red-700";
  }
  return (
    <p aria-live="polite" className={`text-sm tabular-nums sm:col-span-2 ${tone}`}>
      {text}
    </p>
  );
}
