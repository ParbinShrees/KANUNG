import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import JsBarcode from "jsbarcode";
import { apiFetch } from "../lib/api.ts";
import { formatRupees } from "../lib/money.ts";
import { copiesOf, LABEL_FORMATS, labelPages, MAX_COPIES, type LabelFormat, type LabelRow } from "../lib/labels.ts";
import { focusRing, inputClass } from "../lib/ui.ts";
import { Button, Notice, PageHeader, Table } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

interface Product {
  id: string;
  name: string;
  basePrice: number;
  variants: { id: string; size: string; color: string; sku: string; price: number | null; stockQuantity: number }[];
}

/** Code 128 of the SKU, with its quiet zone, stretched to the label's width. */
function Barcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = ref.current!;
    JsBarcode(svg, value, { format: "CODE128", displayValue: false, width: 1, height: 40, margin: 10, background: "#ffffff" });
    svg.setAttribute("viewBox", `0 0 ${parseFloat(svg.getAttribute("width") ?? "0")} 40`);
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("shape-rendering", "crispEdges"); // bars snap to printer dots instead of blurring
  }, [value]);
  return <svg ref={ref} role="img" aria-label={value} className="block h-full w-full" />;
}

function Label({ row, store, format }: { row: LabelRow; store: string; format: LabelFormat }) {
  const { width, height } = LABEL_FORMATS[format];
  const small = format === "roll";
  return (
    <div
      className="flex flex-col overflow-hidden bg-white text-black"
      style={{ width: `${width}mm`, height: `${height}mm`, padding: small ? "1mm 0.5mm" : "2.5mm 3mm", fontSize: small ? "6.5pt" : "8pt", lineHeight: 1.15 }}
    >
      <div className="truncate" style={{ fontSize: small ? "5.5pt" : "6.5pt", paddingInline: small ? "1mm" : 0 }}>{store}</div>
      <div className="truncate font-medium" style={{ paddingInline: small ? "1mm" : 0 }}>{row.productName}</div>
      <div className="flex justify-between gap-2" style={{ paddingInline: small ? "1mm" : 0 }}>
        <span className="truncate">
          {row.size} · {row.color}
        </span>
        <span className="whitespace-nowrap font-medium tabular-nums">{formatRupees(row.price)}</span>
      </div>
      <div className="min-h-0 flex-1" style={{ marginTop: small ? "0.6mm" : "1.2mm" }}>
        <Barcode value={row.sku} />
      </div>
      <div className="text-center font-mono" style={{ fontSize: small ? "5.5pt" : "6.5pt" }}>{row.sku}</div>
    </div>
  );
}

/** Labels for the chosen products: how many of each size and colour, the sheet or label size, then print. */
export default function LabelsPage() {
  const { t } = useT();
  const idList = useSearchParams()[0].get("ids") ?? "";
  const ids = useMemo(() => idList.split(",").filter(Boolean), [idList]);
  const [rows, setRows] = useState<LabelRow[] | null>(null);
  const [store, setStore] = useState("KANUNG");
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [format, setFormat] = useState<LabelFormat>("a4");

  useEffect(() => {
    apiFetch<{ storeName: string }>("/api/shop/theme").then((theme) => setStore(theme.storeName)).catch(() => {});
    Promise.all(ids.map((id) => apiFetch<Product>(`/api/products/${encodeURIComponent(id)}`)))
      .then((products) =>
        setRows(
          products.flatMap((p) =>
            p.variants.map((v) => ({ id: v.id, productName: p.name, size: v.size, color: v.color, sku: v.sku, price: v.price ?? p.basePrice, stock: v.stockQuantity })),
          ),
        ),
      )
      .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load products.")));
  }, [ids, t]);

  const pages = useMemo(() => (rows ? labelPages(rows, typed, format) : []), [rows, typed, format]);
  const count = pages.reduce((sum, page) => sum + page.length, 0);
  const { page } = LABEL_FORMATS[format];

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink print:m-0 print:max-w-none print:p-0">
      {/* Exact label sizes when printing; only the labels are printed. */}
      <style>{`@page { size: ${page}; margin: 0 } @media print { body { background: #fff } }`}</style>
      <div className="print:hidden">
        <Link to="/admin/products" className={`rounded text-sm text-shop-muted hover:text-shop-ink ${focusRing}`}>
          {t("← Products")}
        </Link>
        <div className="mt-2">
          <PageHeader title={t("Print labels")} description={t("One label per item, with its barcode. The number starts at the stock; change it per size and colour.")} />
        </div>
        {error && <Notice tone="error" className="mt-6">{error}</Notice>}
        {ids.length === 0 && <Notice className="mt-6">{t("Choose products on the Products page first.")}</Notice>}
        {!rows && !error && ids.length > 0 && <p role="status" className="mt-6 text-shop-muted">{t("Loading products…")}</p>}
        {rows && (
          <>
            <Table className="mt-6 max-w-3xl">
              <thead className="border-b border-shop-line text-shop-muted">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">{t("Product")}</th>
                  <th scope="col" className="py-2 pr-4 font-medium">{t("Size")}</th>
                  <th scope="col" className="py-2 pr-4 font-medium">{t("Colour")}</th>
                  <th scope="col" className="hidden py-2 pr-4 font-medium sm:table-cell">{t("SKU")}</th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">{t("Stock")}</th>
                  <th scope="col" className="py-2 text-right font-medium">{t("Labels")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-shop-line">
                    <td className="py-2 pr-4">{row.productName}</td>
                    <td className="py-2 pr-4">{row.size}</td>
                    <td className="py-2 pr-4">{row.color}</td>
                    <td className="hidden py-2 pr-4 font-mono text-xs text-shop-muted sm:table-cell">{row.sku}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{row.stock}</td>
                    <td className="py-2 text-right">
                      <label htmlFor={`copies-${row.id}`} className="sr-only">
                        {t("Labels for {item}", { item: `${row.productName} ${row.size} ${row.color}` })}
                      </label>
                      <input
                        id={`copies-${row.id}`}
                        type="number"
                        min={0}
                        max={MAX_COPIES}
                        inputMode="numeric"
                        value={typed[row.id] ?? String(copiesOf(row))}
                        onChange={(e) => setTyped({ ...typed, [row.id]: e.target.value })}
                        className="w-20 rounded-lg border border-shop-line px-2 py-1 text-right tabular-nums focus:border-shop-ink focus:outline-none focus:ring-1 focus:ring-shop-ink"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <div className="mt-6 flex flex-wrap items-end gap-4">
              <div>
                <label htmlFor="label-format" className="block text-sm font-medium">
                  {t("Labels")}
                </label>
                <select id="label-format" value={format} onChange={(e) => setFormat(e.target.value as LabelFormat)} className={inputClass}>
                  <option value="a4">{t("A4 sticker sheet, 24 per sheet (70 × 37 mm)")}</option>
                  <option value="roll">{t("Label printer, 50 × 25 mm")}</option>
                </select>
              </div>
              <Button type="button" disabled={count === 0} onClick={() => window.print()}>
                {t("Print {count} labels", { count })}
              </Button>
            </div>
            <p className="mt-2 text-sm text-shop-muted">
              {format === "a4"
                ? t("{pages} sheets. In the print window, choose A4, scale 100% (actual size) and no margins.", { pages: pages.length })
                : t("In the print window, choose your label printer and the 50 × 25 mm paper size, scale 100%.")}
            </p>
          </>
        )}
      </div>
      {pages.length > 0 && (
        <div id="labels-print" className="mt-8 overflow-x-auto print:m-0 print:overflow-visible">
          {pages.map((labels, i) => (
            <div
              key={i}
              className="mb-6 w-max bg-white shadow-sm ring-1 ring-shop-line print:mb-0 print:shadow-none print:ring-0 [break-after:page] last:[break-after:auto]"
              style={format === "a4" ? { width: "210mm", height: "296mm", display: "grid", gridTemplateColumns: "repeat(3, 70mm)", gridAutoRows: "37mm" } : undefined}
            >
              {labels.map((row, j) => (
                <Label key={j} row={row} store={store} format={format} />
              ))}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
