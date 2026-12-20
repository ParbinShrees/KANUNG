import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ApiError, apiFetch } from "../lib/api.ts";
import { imageSrc } from "../lib/products.ts";
import { focusRing, inputClass, noticeClass, primaryButton } from "../lib/ui.ts";

export interface StockVariant {
  id: string;
  sku: string;
  size: string;
  color: string;
  stockQuantity: number;
  availableQuantity: number;
  lowStockThreshold: number;
  productName: string;
  productCode: string;
  image: string | null;
}

interface Movement {
  id: string;
  type: "IN" | "OUT" | "ADJUSTMENT";
  reason: string;
  quantity: number;
  note: string | null;
  createdAt: string;
  userName: string | null;
  productName: string;
  size: string;
  color: string;
}

const REASONS = {
  IN: [
    ["DELIVERY", "Delivery from supplier"],
    ["PURCHASE", "Purchase"],
    ["RETURN", "Customer return"],
  ],
  OUT: [["DAMAGE", "Damaged"]],
} as const;

const REASON_LABEL: Record<string, string> = {
  OPENING: "Opening stock",
  DELIVERY: "Delivery",
  PURCHASE: "Purchase",
  RETURN: "Customer return",
  DAMAGE: "Damaged",
  SALE: "Sale",
  CORRECTION: "Correction",
};

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Please try again.");

export default function StockPage() {
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get("search") ?? "");
  const [results, setResults] = useState<StockVariant[] | null>(null);
  const [selected, setSelected] = useState<StockVariant | null>(null);
  const [movements, setMovements] = useState<Movement[] | null>(null);

  useEffect(() => {
    const term = search.trim();
    if (!term) return setResults(null);
    const timer = setTimeout(() => {
      apiFetch<{ items: StockVariant[] }>(`/api/stock/variants?search=${encodeURIComponent(term)}`)
        .then((body) => setResults(body.items))
        .catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadMovements = useCallback(() => {
    const query = selected ? `?variantId=${encodeURIComponent(selected.id)}` : "";
    apiFetch<{ items: Movement[] }>(`/api/stock/movements${query}`)
      .then((body) => setMovements(body.items))
      .catch(() => setMovements([]));
  }, [selected]);
  useEffect(loadMovements, [loadMovements]);

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <h1 className="text-2xl font-semibold">Stock</h1>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_1fr]">
        <section aria-labelledby="find-heading">
          <h2 id="find-heading" className="text-lg font-medium">
            Find an item
          </h2>
          <label htmlFor="stock-search" className="mt-3 block text-sm font-medium text-shop-ink">
            Product name, code or SKU
          </label>
          <input id="stock-search" type="search" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} className={inputClass} />
          {results && results.length === 0 && <p className="mt-3 text-sm text-shop-muted">No items match.</p>}
          {results && results.length > 0 && (
            <ul className="mt-3 divide-y divide-shop-line rounded-lg border border-shop-line bg-white">
              {results.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(v)}
                    aria-pressed={selected?.id === v.id}
                    className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-shop-bg ${selected?.id === v.id ? "bg-shop-panel" : ""} ${focusRing}`}
                  >
                    {v.image ? <img src={imageSrc(v.image)} alt="" className="size-9 shrink-0 rounded object-cover" /> : <span aria-hidden className="size-9 shrink-0 rounded bg-shop-panel" />}
                    <span className="min-w-0 flex-1">
                      {v.productName} · {v.size} · {v.color}
                      <span className="block font-mono text-xs text-shop-muted">{v.sku}</span>
                    </span>
                    <span className="tabular-nums">{v.stockQuantity} in stock</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="record-heading">
          <h2 id="record-heading" className="text-lg font-medium">
            Record stock
          </h2>
          {selected ? (
            <MovementForm
              key={selected.id}
              variant={selected}
              onSaved={(change) => {
                const update = (v: StockVariant) => (v.id === selected.id ? { ...v, stockQuantity: v.stockQuantity + change, availableQuantity: v.availableQuantity + change } : v);
                setSelected(update(selected));
                setResults((list) => list?.map(update) ?? null);
                loadMovements();
              }}
            />
          ) : (
            <p className="mt-3 text-sm text-shop-muted">Search for an item and pick it from the list.</p>
          )}
        </section>
      </div>

      <section aria-labelledby="history-heading" className="mt-10">
        <h2 id="history-heading" className="text-lg font-medium">
          {selected ? `History for ${selected.sku}` : "Recent stock changes"}
        </h2>
        {!movements ? (
          <p role="status" className="mt-3 text-sm text-shop-muted">
            Loading…
          </p>
        ) : movements.length === 0 ? (
          <p className="mt-3 text-sm text-shop-muted">No stock changes yet.</p>
        ) : (
          <div className="relative mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-shop-line text-shop-muted">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">When</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Item</th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">Change</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Reason</th>
                  <th scope="col" className="py-2 pr-4 font-medium">By</th>
                  <th scope="col" className="py-2 font-medium">Note</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id} className="border-b border-shop-line">
                    <td className="whitespace-nowrap py-2 pr-4 tabular-nums text-shop-muted">
                      {new Date(m.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                    </td>
                    <td className="py-2 pr-4">
                      {m.productName} · {m.size} · {m.color}
                    </td>
                    <td className={`whitespace-nowrap py-2 pr-4 text-right tabular-nums ${m.quantity < 0 ? "text-red-700" : "text-emerald-800"}`}>
                      {m.quantity > 0 ? `+${m.quantity}` : `−${-m.quantity}`}
                    </td>
                    <td className="py-2 pr-4">{REASON_LABEL[m.reason] ?? m.reason}</td>
                    <td className="py-2 pr-4 text-shop-muted">{m.userName ?? "System"}</td>
                    <td className="py-2 text-shop-muted">{m.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

function MovementForm({ variant, onSaved }: { variant: StockVariant; onSaved: (change: number) => void }) {
  const [direction, setDirection] = useState<"IN" | "OUT">("IN");
  const [reason, setReason] = useState<string>("DELIVERY");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(quantity);
    if (!Number.isInteger(amount) || amount < 1) return setMessage({ text: "Enter a whole number of 1 or more.", error: true });
    setSaving(true);
    setMessage(null);
    try {
      await apiFetch("/api/stock/movements", {
        method: "POST",
        body: JSON.stringify({ variantId: variant.id, direction, reason, quantity: amount, note: note.trim() || undefined }),
      });
      onSaved(direction === "IN" ? amount : -amount);
      setQuantity("");
      setNote("");
      setMessage({ text: `${direction === "IN" ? "Added" : "Removed"} ${amount}. Stock is now ${variant.stockQuantity + (direction === "IN" ? amount : -amount)}.`, error: false });
    } catch (err) {
      const short = err instanceof ApiError && err.code === "INSUFFICIENT_STOCK";
      setMessage({ text: short ? `Only ${variant.availableQuantity} can be taken out.` : errorText(err), error: true });
    } finally {
      setSaving(false);
    }
  }

  const tab = (value: "IN" | "OUT", label: string) => (
    <button
      type="button"
      aria-pressed={direction === value}
      onClick={() => {
        setDirection(value);
        setReason(REASONS[value][0][0]);
        setMessage(null);
      }}
      className={`flex-1 rounded-md px-3 py-1.5 text-sm transition-colors ${direction === value ? "bg-white font-medium shadow-sm" : "text-shop-muted hover:text-shop-ink"} ${focusRing}`}
    >
      {label}
    </button>
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-3 space-y-4 rounded-lg border border-shop-line bg-white p-5">
      <div>
        <p className="font-medium">
          {variant.productName} · {variant.size} · {variant.color}
        </p>
        <p className="text-sm text-shop-muted">
          <span className="font-mono text-xs">{variant.sku}</span> · <span className="tabular-nums">{variant.stockQuantity}</span> in stock
          {variant.stockQuantity !== variant.availableQuantity && <span className="tabular-nums">, {variant.availableQuantity} free (rest held for orders)</span>}
        </p>
      </div>
      <div className="flex gap-1 rounded-lg bg-shop-panel p-1">
        {tab("IN", "Stock in")}
        {tab("OUT", "Stock out")}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="reason" className="block text-sm font-medium text-shop-ink">
            Reason
          </label>
          <select id="reason" value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass}>
            {REASONS[direction].map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="quantity" className="block text-sm font-medium text-shop-ink">
            Quantity
          </label>
          <input id="quantity" type="number" min={1} inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} className={`${inputClass} tabular-nums`} />
        </div>
      </div>
      <div>
        <label htmlFor="note" className="block text-sm font-medium text-shop-ink">
          Note <span className="font-normal text-shop-muted">(optional)</span>
        </label>
        <input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Supplier, bill number, what happened" className={inputClass} />
      </div>
      <div aria-live="polite">{message && <p className={noticeClass(message.error ? "error" : "success")}>{message.text}</p>}</div>
      <button type="submit" disabled={saving} className={primaryButton}>
        {saving ? "Saving…" : direction === "IN" ? "Add to stock" : "Take out of stock"}
      </button>
    </form>
  );
}
