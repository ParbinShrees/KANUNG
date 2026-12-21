import { Link } from "react-router-dom";
import ProductVisual from "../components/ProductVisual.tsx";
import { cartTotal, setCartQuantity, useCart } from "../lib/cart.ts";
import { formatRupees } from "../lib/money.ts";
import { useShopTheme } from "../lib/theme.ts";
import { buttonClass } from "../lib/ui.ts";
import { PageHeader } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

const stepper =
  "size-9 rounded-lg ring-1 ring-shop-line transition-colors hover:bg-shop-panel disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary";

export default function CartPage() {
  const lines = useCart();
  const { t } = useT();
  const theme = useShopTheme();

  if (lines.length === 0) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-16">
        <h1 className="font-display text-3xl">{t("Your cart is empty")}</h1>
        <p className="mt-3 text-shop-muted">{t("Pick a size on any product and add it here.")}</p>
        <Link to="/products" className={`${buttonClass("primary", "lg")} mt-8`}>
          {t("Shop all")}
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <PageHeader title={t("Your cart")} />
      <div className="mt-8 grid gap-10 lg:grid-cols-[2fr_1fr]">
        <ul className="divide-y divide-shop-line border-y border-shop-line">
          {lines.map((l) => (
            <li key={l.variantId} className="flex gap-4 py-5">
              <Link to={`/products/${l.slug}`} className="w-20 shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary">
                <ProductVisual image={l.image} colors={[l.color]} name={l.name} className="aspect-[4/5] rounded-lg" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div className="min-w-40">
                  <Link to={`/products/${l.slug}`} className="hover:underline">
                    {l.name}
                  </Link>
                  <p className="text-sm text-shop-muted">
                    {l.size} · {l.color} · {formatRupees(l.price)}
                  </p>
                  <button type="button" onClick={() => setCartQuantity(l.variantId, 0)} className="mt-2 text-sm text-shop-muted underline underline-offset-4 hover:text-shop-ink">
                    {t("Remove")}
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <button type="button" aria-label={t("One less {item}", { item: `${l.name} ${l.size}` })} onClick={() => setCartQuantity(l.variantId, l.quantity - 1)} className={stepper}>
                    −
                  </button>
                  <span className="w-6 text-center tabular-nums" aria-label={t("Quantity")}>
                    {l.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label={t("One more {item}", { item: `${l.name} ${l.size}` })}
                    disabled={l.quantity >= l.max}
                    onClick={() => setCartQuantity(l.variantId, l.quantity + 1)}
                    className={stepper}
                  >
                    +
                  </button>
                  <span className="w-24 text-right tabular-nums">{formatRupees(l.price * l.quantity)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <aside className="h-fit rounded-xl bg-shop-panel p-6">
          <p className="flex items-baseline justify-between">
            <span className="text-shop-muted">{t("Subtotal")}</span>
            <span className="text-2xl tabular-nums">{formatRupees(cartTotal(lines))}</span>
          </p>
          <p className="mt-2 text-sm text-shop-muted">{theme?.fonepay ? t("Pay cash on delivery, with Fonepay or by bank transfer.") : t("Pay cash on delivery or by bank transfer.")}</p>
          <Link to="/checkout" className={`${buttonClass("primary", "lg")} mt-6 w-full`}>
            {t("Checkout")}
          </Link>
        </aside>
      </div>
    </main>
  );
}
