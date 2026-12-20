import type { ReactElement } from "react";
import { Link } from "react-router-dom";
import ProductCard, { type ShopProduct } from "../components/ProductCard.tsx";
import ProductVisual from "../components/ProductVisual.tsx";
import { imageSrc } from "../lib/products.ts";
import { useShopData } from "../lib/shop.ts";
import { DEFAULT_LAYOUT, useShopTheme, type LayoutSection } from "../lib/theme.ts";
import { buttonClass } from "../lib/ui.ts";
import { useT } from "../i18n/index.tsx";

const CATEGORIES = [
  ["Women", "women"],
  ["Men", "men"],
  ["Kids", "kids"],
] as const;

export default function StorefrontPage() {
  const theme = useShopTheme();
  const { t } = useT();
  const { data, error } = useShopData<{ items: ShopProduct[] }>("/api/shop/products?limit=8");
  const products = data?.items ?? [];
  const heroColors = [...new Set(products.flatMap((p) => p.colors))];
  const layout = theme?.layout ?? DEFAULT_LAYOUT;

  const otherSections: Partial<Record<LayoutSection["type"], ReactElement>> = {
    categories: (
      <section key="categories" aria-labelledby="categories-heading" className="mx-auto max-w-6xl px-6 py-8">
        <h2 id="categories-heading" className="font-display text-2xl">
          {t("Shop by category")}
        </h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-3">
          {CATEGORIES.map(([label, slug]) => (
            <li key={slug}>
              <Link
                to={`/products?category=${slug}`}
                className="block rounded-xl bg-shop-panel px-6 py-8 transition-colors hover:bg-shop-line focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary"
              >
                <span className="font-display text-xl">{t(label)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    ),
    newArrivals: (
      <section key="newArrivals" aria-labelledby="new-heading" className="mx-auto max-w-6xl px-6 py-12">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="new-heading" className="font-display text-2xl">
            {t("New in")}
          </h2>
          <Link to="/products" className="text-sm text-shop-muted underline-offset-4 hover:text-shop-ink hover:underline">
            {t("See all")}
          </Link>
        </div>
        {error ? (
          <p role="alert" className="mt-6 text-shop-accent">
            {t(error)}
          </p>
        ) : !data ? (
          <p role="status" className="mt-6 text-shop-muted">
            {t("Loading…")}
          </p>
        ) : (
          <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
            {products.map((p) => (
              <li key={p.id}>
                <ProductCard product={p} />
              </li>
            ))}
          </ul>
        )}
      </section>
    ),
  };

  return (
    <main>
      {layout.map((section) => {
        if (!section.show) return null;
        if (section.type === "hero") {
          return (
            <section key="hero" className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-12 md:grid-cols-2 md:py-20">
              <div>
                <h1 className="font-display text-4xl leading-tight text-shop-ink sm:text-5xl">{section.title}</h1>
                <p className="mt-4 max-w-md text-lg text-shop-muted">{section.subtitle}</p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link to="/products" className={buttonClass("primary", "lg")}>
                    {t("Shop all")}
                  </Link>
                  <Link to="/products?category=women" className={buttonClass("secondary", "lg")}>
                    {t("Women")}
                  </Link>
                </div>
              </div>
              <div className="aspect-[5/4] overflow-hidden rounded-2xl">
                {theme?.bannerUrl ? (
                  <img src={imageSrc(theme.bannerUrl)} alt="" className="size-full object-cover" />
                ) : (
                  <ProductVisual image={products.find((p) => p.image)?.image ?? null} colors={heroColors.slice(0, 4)} name={t("Clothes from the KANUNG collection")} />
                )}
              </div>
            </section>
          );
        }
        return otherSections[section.type] ?? null;
      })}
    </main>
  );
}
