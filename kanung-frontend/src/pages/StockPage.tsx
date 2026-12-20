import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ApiError, apiFetch } from "../lib/api.ts";
import { imageSrc } from "../lib/products.ts";
import { focusRing } from "../lib/ui.ts";
import { Button, Card, EmptyState, Field, Input, Notice, PageHeader, Select, Table } from "../components/ui.tsx";
import { useT, type T } from "../i18n/index.tsx";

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

const errorText = (err: unknown, t: T) => (err instanceof Error ? err.message : t("Something went wrong. Please try again."));

export default function StockPage() {
  const [params] = useSearchParams();
  const { t } = useT();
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
      <PageHeader title={t("Stock")} description={t("Record deliveries, returns and damage, and see every change.")} />

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_1fr]">
        <section aria-labelledby="find-heading">
          <h2 id="find-heading" className="text-lg font-medium">
            {t("Find an item")}
          </h2>
          <Field label={t("Product name, code or SKU")} className="mt-3">
            <Input id="stock-search" type="search" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} />
          </Field>
          {results && results.length === 0 && <p className="mt-3 text-sm text-shop-muted">{t("No items match.")}</p>}
          {results && results.length > 0 && (
            <ul className="mt-3 divide-y divide-shop-line overflow-hidden rounded-xl border border-shop-line bg-white">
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
                    <span className="tabular-nums">{t("{count} in stock", { count: v.stockQuantity })}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="record-heading">
          <h2 id="record-heading" className="text-lg font-medium">
            {t("Record stock")}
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
            <div className="mt-3">
              <EmptyState title={t("No item picked")}>{t("Search for an item and pick it from the list.")}</EmptyState>
            </div>
          )}
        </section>
      </div>

      <section aria-labelledby="history-heading" className="mt-10">
        <h2 id="history-heading" className="text-lg font-medium">
          {selected ? t("History for {sku}", { sku: selected.sku }) : t("Recent stock changes")}
        </h2>
        {!movements ? (
          <p role="status" className="mt-3 text-sm text-shop-muted">
            {t("Loading…")}
          </p>
        ) : movements.length === 0 ? (
          <div className="mt-3">
            <EmptyState title={t("No stock changes yet.")} />
          </div>
        ) : (
          <Table className="mt-3">
              <thead className="border-b border-shop-line text-shop-muted">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">{t("When")}</th>
                  <th scope="col" className="py-2 pr-4 font-medium">{t("Item")}</th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">{t("Change")}</th>
                  <th scope="col" className="py-2 pr-4 font-medium">{t("Reason")}</th>
                  <th scope="col" className="py-2 pr-4 font-medium">{t("By")}</th>
                  <th scope="col" className="py-2 font-medium">{t("Note")}</th>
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
                    <td className="py-2 pr-4">{t(REASON_LABEL[m.reason] ?? m.reason)}</td>
                    <td className="py-2 pr-4 text-shop-muted">{m.userName ?? t("System")}</td>
                    <td className="py-2 text-shop-muted">{m.note}</td>
                  </tr>
                ))}
              </tbody>
          </Table>
        )}
      </section>
    </main>
  );
}

function MovementForm({ variant, onSaved }: { variant: StockVariant; onSaved: (change: number) => void }) {
  const { t } = useT();
  const [direction, setDirection] = useState<"IN" | "OUT">("IN");
  const [reason, setReason] = useState<string>("DELIVERY");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(quantity);
    if (!Number.isInteger(amount) || amount < 1) return setMessage({ text: t("Enter a whole number of 1 or more."), error: true });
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
      setMessage({ text: t(direction === "IN" ? "Added {amount}. Stock is now {stock}." : "Removed {amount}. Stock is now {stock}.", { amount, stock: variant.stockQuantity + (direction === "IN" ? amount : -amount) }), error: false });
    } catch (err) {
      const short = err instanceof ApiError && err.code === "INSUFFICIENT_STOCK";
      setMessage({ text: short ? t("Only {count} can be taken out.", { count: variant.availableQuantity }) : errorText(err, t), error: true });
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
    <Card className="mt-3">
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <p className="font-medium">
          {variant.productName} · {variant.size} · {variant.color}
        </p>
        <p className="text-sm text-shop-muted">
          <span className="font-mono text-xs">{variant.sku}</span> · <span className="tabular-nums">{t("{count} in stock", { count: variant.stockQuantity })}</span>
          {variant.stockQuantity !== variant.availableQuantity && <span className="tabular-nums">, {t("{count} free (rest held for orders)", { count: variant.availableQuantity })}</span>}
        </p>
      </div>
      <div className="flex gap-1 rounded-lg bg-shop-panel p-1">
        {tab("IN", t("Stock in"))}
        {tab("OUT", t("Stock out"))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Reason")}>
          <Select id="reason" value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS[direction].map(([value, label]) => (
              <option key={value} value={value}>
                {t(label)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("Quantity")}>
          <Input id="quantity" type="number" min={1} inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="tabular-nums" />
        </Field>
      </div>
      <Field label={<>{t("Note")} <span className="font-normal text-shop-muted">{t("(optional)")}</span></>}>
        <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Supplier, bill number, what happened")} />
      </Field>
      {message && <Notice tone={message.error ? "error" : "success"}>{message.text}</Notice>}
      <Button type="submit" disabled={saving}>
        {saving ? t("Saving…") : direction === "IN" ? t("Add to stock") : t("Take out of stock")}
      </Button>
    </form>
    </Card>
  );
}
