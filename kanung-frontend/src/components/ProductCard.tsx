import { Link } from "react-router-dom";
import { formatRupees } from "../lib/money.ts";
import ColorDots from "./ColorDots.tsx";
import ProductVisual from "./ProductVisual.tsx";
import Showcase, { type ShowcaseImage } from "./Showcase.tsx";
import { useT } from "../i18n/index.tsx";

export interface ShopProduct {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  price: number;
  oldPrice: number | null; // before a running sale
  image: string | null;
  showcase: ShowcaseImage | null;
  colors: string[];
  inStock: boolean;
}

/** A price, with the price before a sale struck through next to it. The server works out both. */
export function Price({ price, oldPrice, className = "" }: { price: number; oldPrice: number | null; className?: string }) {
  const { t } = useT();
  return (
    <p className={`tabular-nums text-shop-ink ${className}`}>
      {oldPrice !== null && (
        <>
          <span className="sr-only">{t("Was")} </span>
          <s className="mr-2 whitespace-nowrap text-shop-muted">{formatRupees(oldPrice)}</s>
          <span className="sr-only">{t("now")} </span>
        </>
      )}
      <span className={`whitespace-nowrap ${oldPrice !== null ? "text-shop-accent" : ""}`}>{formatRupees(price)}</span>
    </p>
  );
}

export default function ProductCard({ product }: { product: ShopProduct }) {
  const { t } = useT();
  return (
    <Link
      to={`/products/${product.slug}`}
      className="group block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary focus-visible:ring-offset-4 focus-visible:ring-offset-shop-bg"
    >
      <div className="aspect-[4/5] overflow-hidden rounded-xl">
        {product.showcase ? (
          <Showcase image={product.showcase} alt={product.name} />
        ) : (
          <ProductVisual image={product.image} colors={product.colors} name={product.name} className="transition-opacity group-hover:opacity-90" />
        )}
      </div>
      <p className="mt-3 text-shop-ink group-hover:underline">{product.name}</p>
      {product.brand && <p className="text-sm text-shop-muted">{product.brand}</p>}
      <div className="mt-2 flex items-center justify-between gap-3">
        <Price price={product.price} oldPrice={product.oldPrice} />
        {product.inStock ? <ColorDots colors={product.colors} /> : <span className="text-sm text-shop-accent">{t("Out of stock")}</span>}
      </div>
    </Link>
  );
}
