import { Link, useLocation, useParams } from "react-router-dom";
import { formatRupees } from "../lib/money.ts";
import { shopButton } from "../lib/shop.ts";

export default function OrderPlacedPage() {
  const { orderNumber } = useParams();
  const state = useLocation().state as { total?: number; phone?: string } | null;
  return (
    <main className="mx-auto max-w-6xl px-6 py-16">
      <p className="text-sm text-shop-muted">Thank you</p>
      <h1 className="mt-1 font-display text-3xl">Your order is placed</h1>
      <p className="mt-6 text-lg">
        Order number <span className="font-mono">{orderNumber}</span>
      </p>
      <p className="mt-4 max-w-prose leading-relaxed">
        We will call {state?.phone ?? "you"} to confirm, then send it to you.
        {state?.total !== undefined && <> Please have {formatRupees(state.total)} ready to pay in cash when it arrives.</>}
      </p>
      <Link to="/products" className={`${shopButton} mt-10 bg-shop-primary text-white hover:bg-shop-primary-hover`}>
        Keep shopping
      </Link>
    </main>
  );
}
