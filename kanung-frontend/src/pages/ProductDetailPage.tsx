import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { addToCart, useCart } from "../lib/cart.ts";
import ProductVisual from "../components/ProductVisual.tsx";
import { Price } from "../components/ProductCard.tsx";
import Showcase, { type ShowcaseImage } from "../components/Showcase.tsx";
import { stageColor } from "../lib/swatch.ts";
import { imageSrc } from "../lib/products.ts";
import { useShopData } from "../lib/shop.ts";
import { isLight, tone } from "../lib/swatch.ts";
import { buttonClass } from "../lib/ui.ts";
import { useT } from "../i18n/index.tsx";

interface Variant {
  id: string;
  size: string;
  color: string;
  sku: string;
  price: number;
  oldPrice: number | null;
  availableQuantity: number;
  lowStockThreshold: number;
}

interface Product {
  slug: string;
  productCode: string;
  name: string;
  brand: string | null;
  description: string | null;
  material: string | null;
  price: number;
  oldPrice: number | null;
  category: { name: string; slug: string };
  images: { url: string; alt: string | null; showcase: ShowcaseImage | null }[];
  variants: Variant[];
}

const unique = (values: string[]) => [...new Set(values)];
const pick = (selected: boolean, available: boolean) =>
  `min-w-12 rounded-lg px-3 py-2 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary focus-visible:ring-offset-2 focus-visible:ring-offset-shop-bg ${
    selected ? "bg-shop-primary text-white" : available ? "text-shop-ink ring-1 ring-shop-line hover:bg-shop-panel" : "text-shop-muted line-through ring-1 ring-shop-line"
  }`;

export default function ProductDetailPage() {
  const { slug = "" } = useParams();
  const { t } = useT();
  const { data: product, error } = useShopData<Product>(`/api/shop/products/${encodeURIComponent(slug)}`);
  const [color, setColor] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [photo, setPhoto] = useState(0);
  const [added, setAdded] = useState<string | null>(null);
  const cart = useCart();

  if (error) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-16">
        <h1 className="font-display text-3xl">{t(error)}</h1>
        <Link to="/products" className="mt-4 inline-block text-shop-muted underline underline-offset-4 hover:text-shop-ink">
          {t("See all clothing")}
        </Link>
      </main>
    );
  }
  if (!product) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-16">
        <p role="status" className="text-shop-muted">
          {t("Loading…")}
        </p>
      </main>
    );
  }

  const shown = product.images[photo] ?? product.images[0];
  const colors = unique(product.variants.map((v) => v.color));
  const sizes = unique(product.variants.map((v) => v.size));
  // Start on the first colour that has stock, so the page opens on something you can buy.
  const activeColor = color ?? product.variants.find((v) => v.availableQuantity > 0)?.color ?? colors[0];
  const variantFor = (s: string) => product.variants.find((v) => v.color === activeColor && v.size === s);
  const selected = size ? variantFor(size) : undefined;
  const colorInStock = (c: string) => product.variants.some((v) => v.color === c && v.availableQuantity > 0);

  let stockText = t("Choose a size");
  let stockTone = "text-shop-muted";
  if (!product.variants.some((v) => v.availableQuantity > 0)) {
    stockText = t("Out of stock");
    stockTone = "text-shop-accent";
  } else if (selected) {
    const left = selected.availableQuantity;
    stockText = left <= 0 ? t("Out of stock in this size") : left <= selected.lowStockThreshold ? t("Only {count} left", { count: left }) : t("In stock");
    stockTone = left > 0 && left > selected.lowStockThreshold ? "text-shop-ink" : "text-shop-accent";
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <nav aria-label={t("Breadcrumb")} className="text-sm text-shop-muted">
        <Link to="/products" className="hover:text-shop-ink hover:underline">
          {t("All clothing")}
        </Link>
        <span aria-hidden> / </span>
        <Link to={`/products?category=${product.category.slug}`} className="hover:text-shop-ink hover:underline">
          {product.category.name}
        </Link>
      </nav>

      <div className="mt-6 grid gap-10 md:grid-cols-2">
        <div>
          <div className="aspect-[4/5] overflow-hidden rounded-2xl">
            {shown?.showcase ? (
              <Showcase key={shown.url} image={shown.showcase} alt={shown.alt ?? product.name} />
            ) : shown ? (
              <img src={imageSrc(shown.url)} alt={shown.alt ?? product.name} className="h-full w-full object-cover" />
            ) : (
              <ProductVisual image={null} colors={[activeColor, ...colors.filter((c) => c !== activeColor)]} name={product.name} />
            )}
          </div>
          {product.images.length > 1 && (
            <ul className="mt-3 flex gap-2">
              {product.images.map((img, i) => (
                <li key={img.url}>
                  <button
                    type="button"
                    onClick={() => setPhoto(i)}
                    aria-label={t("Photo {number}", { number: i + 1 })}
                    aria-pressed={photo === i}
                    className={`size-16 overflow-hidden rounded-lg ring-offset-2 ring-offset-shop-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary ${photo === i ? "ring-2 ring-shop-primary" : ""}`}
                  >
                    {img.showcase ? (
                      <img src={imageSrc(img.showcase.url)} alt="" className="h-full w-full object-contain p-1" style={{ background: stageColor(img.showcase.color) }} />
                    ) : (
                      <img src={imageSrc(img.url)} alt="" className="h-full w-full object-cover" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          {product.brand && <p className="text-sm text-shop-muted">{product.brand}</p>}
          <h1 className="mt-1 font-display text-3xl leading-tight sm:text-4xl">{product.name}</h1>
          <Price price={selected?.price ?? product.price} oldPrice={selected ? selected.oldPrice : product.oldPrice} className="mt-3 text-xl" />

          <fieldset className="mt-8">
            <legend className="text-sm text-shop-muted">
              {t("Colour:")} <span className="text-shop-ink">{activeColor}</span>
            </legend>
            <div className="mt-3 flex flex-wrap gap-3">
              {colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setColor(c);
                    setSize(null);
                  }}
                  aria-pressed={c === activeColor}
                  aria-label={colorInStock(c) ? c : t("{name}, out of stock", { name: c })}
                  title={c}
                  className={`size-9 rounded-full ring-offset-2 ring-offset-shop-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary ${
                    c === activeColor ? "ring-2 ring-shop-primary" : isLight(tone(c)) ? "ring-1 ring-black/15" : ""
                  } ${colorInStock(c) ? "" : "opacity-40"}`}
                  style={{ background: tone(c) }}
                />
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-6">
            <legend className="text-sm text-shop-muted">{t("Size")}</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {sizes.map((s) => {
                const variant = variantFor(s);
                const available = (variant?.availableQuantity ?? 0) > 0;
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={!available}
                    onClick={() => setSize(s)}
                    aria-pressed={size === s}
                    aria-label={available ? s : t("{name}, out of stock", { name: s })}
                    className={pick(size === s, available)}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <p aria-live="polite" className={`mt-4 text-sm ${stockTone}`}>
            {stockText}
          </p>

          {(() => {
            const inCart = selected ? (cart.find((l) => l.variantId === selected.id)?.quantity ?? 0) : 0;
            const canAdd = !!selected && selected.availableQuantity > inCart;
            return (
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                <button
                  type="button"
                  disabled={!canAdd}
                  onClick={() => {
                    if (!selected) return;
                    addToCart({
                      variantId: selected.id,
                      slug: product.slug,
                      name: product.name,
                      size: selected.size,
                      color: selected.color,
                      sku: selected.sku,
                      price: selected.price,
                      image: product.images[0]?.url ?? null,
                      max: selected.availableQuantity,
                    });
                    setAdded(`${selected.size} · ${selected.color}`);
                  }}
                  className={buttonClass("primary", "lg")}
                >
                  {selected && inCart > 0 && !canAdd ? t("All in your cart") : t("Add to cart")}
                </button>
                <p aria-live="polite" className="text-sm">
                  {added && (
                    <>
                      {t("Added {item}.", { item: added })}{" "}
                      <Link to="/cart" className="text-shop-primary underline underline-offset-4">
                        {t("View cart")}
                      </Link>
                    </>
                  )}
                </p>
              </div>
            );
          })()}

          {product.description && <p className="mt-8 max-w-prose leading-relaxed text-shop-ink">{product.description}</p>}
          <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
            {product.material && (
              <>
                <dt className="text-shop-muted">{t("Material")}</dt>
                <dd>{product.material}</dd>
              </>
            )}
            <dt className="text-shop-muted">{t("Product code")}</dt>
            <dd className="font-mono text-xs leading-5">{selected?.sku ?? product.productCode}</dd>
          </dl>
        </div>
      </div>
    </main>
  );
}
