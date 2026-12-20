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
  image: string | null;
  showcase: ShowcaseImage | null;
  colors: string[];
  inStock: boolean;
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
        <p className="tabular-nums text-shop-ink">{formatRupees(product.price)}</p>
        {product.inStock ? <ColorDots colors={product.colors} /> : <span className="text-sm text-shop-accent">{t("Out of stock")}</span>}
      </div>
    </Link>
  );
}
