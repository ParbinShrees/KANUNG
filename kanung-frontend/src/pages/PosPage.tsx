import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { PAYMENT_LABEL } from "../lib/orders.ts";
import { focusRing, inputClass } from "../lib/ui.ts";
import { Button, Notice, PageHeader } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";
import { CameraScanner, type ScanResult } from "../components/CameraScanner.tsx";
import { PhotoFinder } from "../components/PhotoFinder.tsx";

interface Item {
  id: string;
  sku: string;
  size: string;
  color: string;
  price: number;
  oldPrice: number | null; // before a running sale; the server prices the sale again
  availableQuantity: number;
  productName: string;
  productCode: string;
  image: string | null; // the product's first photo
}

interface Line extends Item {
  quantity: number;
}

interface Sale {
  id: string;
  orderNumber: string;
  paymentMethod: string;
  customerName: string | null;
  total: number;
  createdAt: string;
  cashier: { name: string } | null;
  store: { storeName: string; address: string | null; contactPhone: string | null };
  items: { productName: string; productCode: string; sku: string; size: string; color: string; quantity: number; unitPrice: number }[];
}

const METHODS = [
  ["CASH", "Cash"],
  ["FONEPAY", "Fonepay"],
  ["BANK_TRANSFER", "Bank transfer"],
] as const;

export default function PosPage() {
  const { t } = useT();
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Item[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [method, setMethod] = useState<string>("CASH");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sale, setSale] = useState<Sale | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const term = search.trim();
    if (!term) return setResults([]);
    const timer = setTimeout(() => {
      apiFetch<{ items: Item[] }>(`/api/pos/variants?search=${encodeURIComponent(term)}`)
        .then((body) => setResults(body.items))
        .catch(() => setResults([]));
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  const [scanning, setScanning] = useState(false);
  const [finding, setFinding] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const cart = useRef(lines);
  cart.current = lines;

  // A short high beep for an added item, a lower one when nothing was added.
  function tone(ok: boolean) {
    const ctx = audio.current;
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = ok ? 1500 : 400;
      gain.gain.value = 0.15;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (ok ? 0.08 : 0.25));
    } catch {
      // no sound on this device
    }
  }

  function openCamera() {
    setScanning(true);
    try {
      // Made on the tap, so phones allow the sound; older Safari names it webkitAudioContext. No sound never stops scanning.
      const Audio = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      audio.current ??= Audio ? new Audio() : null;
      void audio.current?.resume().catch(() => {});
    } catch {
      audio.current = null;
    }
  }

  // A label read by the camera: only the exact SKU is added, never a guess.
  async function addScanned(code: string): Promise<ScanResult> {
    const found = (await apiFetch<{ items: Item[] }>(`/api/pos/variants?search=${encodeURIComponent(code)}`).catch(() => ({ items: [] as Item[] }))).items;
    const item = found.find((i) => i.sku === code);
    if (!item) {
      tone(false);
      return { ok: false, text: t("No item with SKU {sku}", { sku: code }) };
    }
    const inCart = cart.current.find((l) => l.id === item.id)?.quantity ?? 0;
    if (item.availableQuantity <= inCart) {
      tone(false);
      return { ok: false, text: t("No more {item} in stock", { item: `${item.productName} ${item.size} ${item.color}` }) };
    }
    add(item, false);
    tone(true);
    return { ok: true, text: `${item.productName} · ${item.size} · ${item.color} · ${formatRupees(item.price)}` };
  }

  // Picked by staff from "Find by photo": added only on that tap, never by the search itself.
  function addPicked(item: Item) {
    const inCart = cart.current.find((l) => l.id === item.id)?.quantity ?? 0;
    if (item.availableQuantity <= inCart) return setMessage(t("No more {item} in stock", { item: `${item.productName} ${item.size} ${item.color}` }));
    add(item, false);
    setFinding(false);
  }

  function add(item: Item, focusSearch = true) {
    setMessage(null);
    setLines((list) => {
      const existing = list.find((l) => l.id === item.id);
      if (existing) return list.map((l) => (l.id === item.id ? { ...l, quantity: l.quantity + 1 } : l));
      return [...list, { ...item, quantity: 1 }];
    });
    setSearch("");
    setResults([]);
    if (focusSearch) searchRef.current?.focus(); // not after a camera scan: it would open the phone's keyboard
  }

  // A barcode scanner types the code and presses Enter: add the exact match straight away.
  async function handleScan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = search.trim();
    if (!term) return;
    const found = (await apiFetch<{ items: Item[] }>(`/api/pos/variants?search=${encodeURIComponent(term)}`).catch(() => ({ items: [] as Item[] }))).items;
    const exact = found.find((i) => i.sku.toLowerCase() === term.toLowerCase()) ?? (found.length === 1 ? found[0] : undefined);
    if (exact) add(exact);
    else setResults(found);
  }

  const setQuantity = (id: string, quantity: number) =>
    setLines((list) => (quantity <= 0 ? list.filter((l) => l.id !== id) : list.map((l) => (l.id === id ? { ...l, quantity } : l))));

  const total = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
  const count = lines.reduce((sum, l) => sum + l.quantity, 0);

  async function completeSale() {
    setSaving(true);
    setMessage(null);
    try {
      setSale(
        await apiFetch<Sale>("/api/pos/sales", {
          method: "POST",
          body: JSON.stringify({ paymentMethod: method, customerName, customerPhone, items: lines.map((l) => ({ variantId: l.id, quantity: l.quantity })) }),
        }),
      );
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : t("The sale could not be saved. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  function newSale() {
    setSale(null);
    setLines([]);
    setCustomerName("");
    setCustomerPhone("");
    setMethod("CASH");
    setTimeout(() => searchRef.current?.focus());
  }

  if (sale) return <Receipt sale={sale} onNew={newSale} />;

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <PageHeader title={t("Point of sale")} />
      <div className="mt-6 grid gap-8 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="items-heading">
          <h2 id="items-heading" className="sr-only">
            {t("Add items")}
          </h2>
          <form onSubmit={handleScan}>
            <label htmlFor="pos-search" className="block text-sm font-medium text-shop-ink">
              {t("Scan or search")}
            </label>
            <input
              id="pos-search"
              ref={searchRef}
              type="search"
              autoFocus
              autoComplete="off"
              placeholder={t("SKU, barcode or product name")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputClass} py-3 text-lg`}
            />
          </form>
          {(!scanning || !finding) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {!scanning && (
                <Button type="button" variant="secondary" onClick={openCamera}>
                  {t("Scan with camera")}
                </Button>
              )}
              {!finding && (
                <Button type="button" variant="secondary" onClick={() => setFinding(true)}>
                  {t("Find by photo")}
                </Button>
              )}
            </div>
          )}
          {scanning && <CameraScanner onCode={addScanned} onClose={() => setScanning(false)} />}
          {finding && <PhotoFinder<Item> onPick={addPicked} onClose={() => setFinding(false)} />}
          {results.length > 0 && (
            <ul className="mt-2 divide-y divide-shop-line rounded-lg border border-shop-line bg-white">
              {results.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={item.availableQuantity <= 0}
                    onClick={() => add(item)}
                    className={`flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-shop-bg disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
                  >
                    <span className="min-w-0 flex-1">
                      {item.productName} · {item.size} · {item.color}
                      <span className="block font-mono text-xs text-shop-muted">{item.sku}</span>
                    </span>
                    <span className="text-right tabular-nums">
                      {item.oldPrice !== null && <s className="mr-2 text-xs text-shop-muted">{formatRupees(item.oldPrice)}</s>}
                      {formatRupees(item.price)}
                      <span className="block text-xs text-shop-muted">{item.availableQuantity <= 0 ? t("Out of stock") : t("{count} left", { count: item.availableQuantity })}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <h2 className="mt-8 text-lg font-medium">
            {t("Items")} <span className="text-shop-muted">{count > 0 && `(${count})`}</span>
          </h2>
          {lines.length === 0 ? (
            <p className="mt-2 text-shop-muted">{t("Scan an item or search to add it.")}</p>
          ) : (
            <ul className="mt-2 divide-y divide-shop-line border-y border-shop-line">
              {lines.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-4 py-3">
                  <span className="min-w-48 flex-1">
                    {l.productName} · {l.size} · {l.color}
                    <span className="block font-mono text-xs text-shop-muted">
                      {l.sku} · {t("{price} each", { price: formatRupees(l.price) })}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <Button type="button" aria-label={t("One less {item}", { item: `${l.productName} ${l.size}` })} onClick={() => setQuantity(l.id, l.quantity - 1)} variant="secondary" size="sm" className="size-10 px-0 text-lg">
                      −
                    </Button>
                    <span className="w-8 text-center tabular-nums" aria-label={t("Quantity")}>
                      {l.quantity}
                    </span>
                    <Button
                      type="button"
                      aria-label={t("One more {item}", { item: `${l.productName} ${l.size}` })}
                      disabled={l.quantity >= l.availableQuantity}
                      onClick={() => setQuantity(l.id, l.quantity + 1)} variant="secondary" size="sm" className="size-10 px-0 text-lg"
                    >
                      +
                    </Button>
                  </span>
                  <span className="w-24 text-right tabular-nums">{formatRupees(l.price * l.quantity)}</span>
                  <button type="button" onClick={() => setQuantity(l.id, 0)} className={`text-sm text-red-700 underline ${focusRing}`}>
                    {t("Remove")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="pay-heading" className="h-fit rounded-xl border border-shop-line bg-white p-6">
          <h2 id="pay-heading" className="text-lg font-medium">
            {t("Payment")}
          </h2>
          <p className="mt-4 flex items-baseline justify-between">
            <span className="text-shop-muted">{t("Total")}</span>
            <span className="text-3xl font-semibold tabular-nums">{formatRupees(total)}</span>
          </p>
          <fieldset className="mt-6">
            <legend className="text-sm font-medium text-shop-ink">{t("Paid by")}</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {METHODS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={method === value}
                  onClick={() => setMethod(value)}
                  className={`rounded-lg px-3 py-3 text-sm transition-colors ${method === value ? "bg-shop-primary text-white" : "border border-shop-line hover:bg-shop-panel"} ${focusRing}`}
                >
                  {t(label)}
                </button>
              ))}
            </div>
          </fieldset>
          <details className="mt-4 text-sm">
            <summary className={`cursor-pointer rounded text-shop-muted ${focusRing}`}>{t("Customer details (optional)")}</summary>
            <div className="mt-2 space-y-3">
              <div>
                <label htmlFor="cust-name" className="block text-sm font-medium text-shop-ink">
                  {t("Name")}
                </label>
                <input id="cust-name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="cust-phone" className="block text-sm font-medium text-shop-ink">
                  {t("Phone")}
                </label>
                <input id="cust-phone" type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className={inputClass} />
              </div>
            </div>
          </details>
          <div aria-live="polite" className="mt-4">
            {message && <Notice tone="error">{message}</Notice>}
          </div>
          <Button type="button" disabled={lines.length === 0 || saving} onClick={() => void completeSale()} className="mt-4 w-full py-3 text-base">
            {saving ? t("Saving…") : t("Complete sale")}
          </Button>
        </section>
      </div>
    </main>
  );
}

function Receipt({ sale, onNew }: { sale: Sale; onNew: () => void }) {
  const { t } = useT();
  return (
    <main className="mx-auto max-w-md px-6 py-8 text-shop-ink print:max-w-none print:p-0">
      <Notice tone="success" className="print:hidden">
        {t("Sale {order} saved. Stock has been updated.", { order: sale.orderNumber })}
      </Notice>
      <article aria-label="Receipt" className="mt-6 rounded-xl border border-shop-line bg-white p-6 font-mono text-sm print:mt-0 print:border-0 print:p-0">
        <header className="text-center">
          <p className="font-sans text-lg font-semibold">{sale.store.storeName}</p>
          {sale.store.address && <p>{sale.store.address}</p>}
          {sale.store.contactPhone && <p>{sale.store.contactPhone}</p>}
        </header>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 border-t border-dashed border-shop-line pt-3">
          <dt>Receipt</dt>
          <dd className="text-right">{sale.orderNumber}</dd>
          <dt>Date</dt>
          <dd className="text-right">{new Date(sale.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</dd>
          {sale.cashier && (
            <>
              <dt>Cashier</dt>
              <dd className="text-right">{sale.cashier.name}</dd>
            </>
          )}
          {sale.customerName && (
            <>
              <dt>Customer</dt>
              <dd className="text-right">{sale.customerName}</dd>
            </>
          )}
        </dl>
        <ul className="mt-3 space-y-2 border-t border-dashed border-shop-line pt-3">
          {sale.items.map((item) => (
            <li key={item.sku}>
              <p>
                {item.productName} {item.size}/{item.color}
              </p>
              <p className="flex justify-between text-shop-muted">
                <span>
                  {item.sku} · {item.quantity} × {formatRupees(item.unitPrice)}
                </span>
                <span className="text-shop-ink">{formatRupees(item.quantity * item.unitPrice)}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex justify-between border-t border-dashed border-shop-line pt-3 text-base font-semibold">
          <span>Total</span>
          <span>{formatRupees(sale.total)}</span>
        </p>
        <p className="mt-1 flex justify-between">
          <span>Paid by</span>
          <span>{PAYMENT_LABEL[sale.paymentMethod] ?? sale.paymentMethod}</span>
        </p>
        <p className="mt-4 text-center font-sans text-shop-muted">Thank you for shopping with us</p>
      </article>
      <div className="mt-6 flex gap-3 print:hidden">
        <Button type="button" onClick={() => window.print()} variant="secondary" size="sm">
          {t("Print receipt")}
        </Button>
        <Button type="button" autoFocus onClick={onNew}>
          {t("New sale")}
        </Button>
      </div>
    </main>
  );
}
