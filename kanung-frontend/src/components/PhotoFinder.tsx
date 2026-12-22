import { useRef, useState } from "react";
import { useT } from "../i18n/index.tsx";
import { apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { photoFingerprint } from "../lib/photoFiles.ts";
import { closestProducts, unpackPrint } from "../lib/photoSearch.ts";
import { imageSrc } from "../lib/products.ts";
import { focusRing } from "../lib/ui.ts";
import { Button } from "./ui.tsx";

interface Size {
  id: string;
  size: string;
  color: string;
  price: number;
  availableQuantity: number;
  productName: string;
  image: string | null;
}

interface Product<T extends Size> {
  id: string;
  photos: { url: string; vector: Float32Array }[];
  variants: T[];
}

/**
 * "Find by photo" (step 25): a picture from the phone's camera, or a file on a computer, and the 5 products whose photos
 * look most like it. Staff pick the product and then its size and colour: nothing is added by itself.
 */
export function PhotoFinder<T extends Size>({ onPick, onClose }: { onPick: (item: T) => void; onClose: () => void }) {
  const { t } = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const catalogue = useRef<Promise<Product<T>[]> | null>(null);
  const [state, setState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [found, setFound] = useState<Product<T>[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);

  // The shop's fingerprints, fetched once while this is open.
  const products = () =>
    (catalogue.current ??= apiFetch<{ items: (Omit<Product<T>, "photos"> & { photos: { url: string; vector: string }[] })[] }>("/api/pos/photoprints").then(({ items }) =>
      items.map((p) => ({ ...p, photos: p.photos.map((ph) => ({ url: ph.url, vector: unpackPrint(ph.vector) })) })),
    )).catch((err: unknown) => {
      catalogue.current = null;
      throw err;
    });

  async function search(file: File | undefined) {
    if (!file) return;
    setState("working");
    setOpen(null);
    const started = performance.now();
    try {
      const [picture, all] = await Promise.all([photoFingerprint(file), products()]);
      if (!picture) throw new Error("no fingerprint");
      const best = closestProducts(picture, all);
      setFound(best);
      setOpen(best.length === 1 ? best[0].id : null);
      setSeconds((performance.now() - started) / 1000);
      setState("done");
    } catch (err) {
      console.error("Find by photo:", err);
      setState("error");
    } finally {
      if (inputRef.current) inputRef.current.value = ""; // the same picture can be chosen again
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-shop-line bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className={`inline-flex cursor-pointer items-center justify-center rounded-lg bg-shop-ink px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-shop-ink/90 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${state === "working" ? "pointer-events-none opacity-50" : ""}`}>
          {state === "idle" ? t("Take a picture") : t("Take another picture")}
          <input ref={inputRef} type="file" accept="image/*" capture="environment" className="sr-only" disabled={state === "working"} onChange={(e) => void search(e.target.files?.[0])} />
        </label>
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>
          {t("Close")}
        </Button>
      </div>
      <div id="photo-status" aria-live="polite" className="mt-3 text-sm">
        {state === "idle" && <p className="text-shop-muted">{t("Photograph the item on a plain surface. The first search downloads the photo model (24 MB).")}</p>}
        {state === "working" && <p className="text-shop-muted">{t("Looking for this item…")}</p>}
        {state === "error" && <p className="text-red-700">{t("This picture could not be searched. Try again, or search by name.")}</p>}
        {state === "done" &&
          (found.length ? (
            <p className="text-shop-muted">
              {t("Closest products. Tap the right one, then its size and colour.")} <span className="text-xs tabular-nums">{seconds.toFixed(1)} s</span>
            </p>
          ) : (
            <p className="text-shop-muted">{t("No products have photos ready for search yet.")}</p>
          ))}
      </div>
      {state === "done" && found.length > 0 && (
        <ul className="mt-2 divide-y divide-shop-line rounded-lg border border-shop-line">
          {found.map((p) => {
            const first = p.variants[0];
            const prices = p.variants.map((v) => v.price);
            const low = Math.min(...prices);
            const stock = p.variants.reduce((sum, v) => sum + Math.max(0, v.availableQuantity), 0);
            const photo = first?.image ?? p.photos[0].url;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  aria-expanded={open === p.id}
                  onClick={() => setOpen(open === p.id ? null : p.id)}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-shop-bg ${focusRing}`}
                >
                  <img src={imageSrc(photo)} alt="" className="size-16 shrink-0 rounded-md bg-shop-bg object-cover" />
                  <span className="min-w-0 flex-1">{first?.productName ?? ""}</span>
                  <span className="text-right tabular-nums">
                    {prices.some((x) => x !== low) ? t("from {price}", { price: formatRupees(low) }) : formatRupees(low)}
                    <span className="block text-xs text-shop-muted">{stock ? t("{count} left", { count: stock }) : t("Out of stock")}</span>
                  </span>
                </button>
                {open === p.id && (
                  <div className="flex flex-wrap gap-2 px-3 pb-3">
                    {p.variants.map((v) => (
                      <Button key={v.id} type="button" variant="secondary" size="sm" disabled={v.availableQuantity <= 0} onClick={() => onPick(v)}>
                        {v.size} · {v.color} · {v.availableQuantity <= 0 ? t("Out of stock") : t("{count} left", { count: v.availableQuantity })}
                      </Button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
