import { useEffect, useMemo, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, apiFetch } from "../lib/api.ts";
import { matchPhotos, possibleCodes, readCsv, readSheet, type SheetCategory } from "../lib/importSheet.ts";
import { formatRupees } from "../lib/money.ts";
import { droppedFiles, photoFingerprint, removeBackground, shrinkPhoto } from "../lib/photoFiles.ts";
import { packPrint } from "../lib/photoSearch.ts";
import { buttonClass, focusRing } from "../lib/ui.ts";
import { Badge, Button, ButtonLink, Card, Notice, PageHeader, Select, Table } from "../components/ui.tsx";
import { useT } from "../i18n/index.tsx";

interface InShop {
  id: string;
  code: string;
  photos: number[]; // places already filled
}
interface Failure {
  what: string;
  reason: string;
}

const PHOTO = /\.(jpe?g|png|webp)$/i;
const OTHER_PICTURE = /\.(heic|heif|avif|gif|bmp|tiff?)$/i;
const SHOWN = 100; // rows of a long list drawn on the page
const pickClass = `${buttonClass("secondary", "sm")} cursor-pointer focus-within:ring-2 focus-within:ring-shop-primary focus-within:ring-offset-2`;

/** Asks the shop which of these codes it already has. */
async function findInShop(codes: string[]) {
  const found = new Map<string, InShop>();
  for (let i = 0; i < codes.length; i += 500) {
    const { items } = await apiFetch<{ items: InShop[] }>("/api/products/import/check", { method: "POST", body: JSON.stringify({ codes: codes.slice(i, i + 500) }) });
    for (const item of items) found.set(item.code, item);
  }
  return found;
}

export default function ImportPage() {
  const { t } = useT();
  const [categories, setCategories] = useState<SheetCategory[] | null>(null);
  const [rows, setRows] = useState<unknown[][] | null>(null);
  const [fileName, setFileName] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [wrongType, setWrongType] = useState<string[]>([]);
  const [inShop, setInShop] = useState<Map<string, InShop> | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<{ items: number; photos: number; failures: Failure[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = progress !== null;

  const reason = (err: unknown) => (err instanceof Error ? err.message : t("Something went wrong. Please try again."));

  useEffect(() => {
    apiFetch<{ items: SheetCategory[] }>("/api/categories")
      .then((body) => setCategories(body.items))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Something went wrong. Please try again.")));
  }, [t]);

  const sheet = useMemo(() => (rows && categories ? readSheet(rows, categories) : null), [rows, categories]);
  const codes = useMemo(() => [...new Set([...(sheet?.items ?? []).map((i) => i.code), ...possibleCodes(photos.map((p) => p.name))])].filter((code) => code.length <= 30), [sheet, photos]);

  useEffect(() => {
    let current = true;
    setInShop(null);
    findInShop(codes)
      .then((found) => current && setInShop(found))
      .catch((err: unknown) => current && setError(err instanceof Error ? err.message : t("Something went wrong. Please try again.")));
    return () => {
      current = false;
    };
  }, [codes, t]);

  // Closing the page stops the import; what is already added stays, and the sheet can simply be opened again.
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const match = useMemo(() => matchPhotos(photos, new Set([...(sheet?.items ?? []).map((i) => i.code), ...(inShop?.keys() ?? [])])), [photos, sheet, inShop]);
  const photoCount = new Map<string, number>();
  for (const { code } of match.photos) photoCount.set(code, (photoCount.get(code) ?? 0) + 1);

  const items = sheet?.items ?? [];
  const ready = items.filter((i) => i.problems === 0 && inShop && !inShop.has(i.code));
  const skipped = items.filter((i) => inShop?.has(i.code) && !added.has(i.code));
  const readyCodes = new Set(ready.map((i) => i.code));
  const toSend = match.photos.filter((p) => readyCodes.has(p.code) || inShop?.get(p.code)?.photos.includes(p.position) === false);
  const withoutPhoto = items.filter((i) => !photoCount.has(i.code) && !inShop?.get(i.code)?.photos.length);

  async function openSheet(file: File | undefined) {
    if (!file) return;
    setError(null);
    setResult(null);
    setAdded(new Set());
    setFileName(file.name);
    setRows(null);
    try {
      if (/\.csv$/i.test(file.name)) setRows(readCsv(await file.text()));
      // Loaded only here, so the shop's pages stay small.
      else setRows(await (await import("read-excel-file/browser")).readSheet(file));
    } catch {
      setError(t("This file could not be read. Save it as an Excel workbook (.xlsx) or CSV and choose it again."));
    }
  }

  function addPhotos(files: File[]) {
    setResult(null);
    const usable = files.filter((f) => PHOTO.test(f.name));
    setPhotos((list) => [...new Map([...list, ...usable].map((f) => [f.name.toLowerCase(), f])).values()]);
    setWrongType((list) => [...new Set([...list, ...files.filter((f) => OTHER_PICTURE.test(f.name)).map((f) => f.name)])]);
  }

  async function drop(event: DragEvent) {
    event.preventDefault();
    if (busy) return;
    try {
      addPhotos(await droppedFiles(event.dataTransfer));
    } catch (err) {
      setError(reason(err));
    }
  }

  async function addCategory(typed: string, group: string) {
    setError(null);
    try {
      const parts = typed.split(/[>›/]/).map((p) => p.trim()).filter(Boolean);
      const create = (name: string, parentId?: string) => apiFetch<SheetCategory>("/api/categories", { method: "POST", body: JSON.stringify({ name, parentId }) });
      if (parts.length > 1) {
        const top = categories?.find((c) => !c.parentId && c.name.toLowerCase() === parts[0].toLowerCase()) ?? (await create(parts[0]));
        await create(parts[1], top.id);
      } else await create(parts[0], group || undefined);
      setCategories((await apiFetch<{ items: SheetCategory[] }>("/api/categories")).items);
    } catch (err) {
      setError(reason(err));
    }
  }

  /** Adds the items, then sends the photos one at a time. Safe to run again: only what is still missing is sent. */
  async function run() {
    const failures: Failure[] = [];
    const done = new Set(added);
    let itemsAdded = 0;
    let photosSent = 0;
    let stopped = false;
    setError(null);
    setResult(null);
    // Without a connection or a session every later request fails too, so stop instead of listing them all.
    const failed = (what: string, err: unknown) => {
      failures.push({ what, reason: reason(err) });
      stopped = err instanceof ApiError && [0, 401, 403].includes(err.status);
    };
    try {
      for (const [i, item] of ready.entries()) {
        if (stopped) break;
        setProgress(t("Adding item {done} of {total}…", { done: i + 1, total: ready.length }));
        try {
          await apiFetch("/api/products/import", { method: "POST", body: JSON.stringify(item) });
          itemsAdded++;
          done.add(item.code);
        } catch (err) {
          if (!(err instanceof ApiError && err.status === 409)) failed(item.code, err); // 409: someone else has just added it
        }
      }
      if (!stopped) {
        const now = await findInShop(codes);
        const missing = match.photos.filter((p) => now.get(p.code)?.photos.includes(p.position) === false);
        for (const [i, { file, code, position }] of missing.entries()) {
          if (stopped) break;
          setProgress(t("Sending photo {done} of {total}…", { done: i + 1, total: missing.length }));
          try {
            const photo = await shrinkPhoto(file).catch(() => {
              throw new Error(t("This photo could not be opened. Save it again as JPEG."));
            });
            const upload = (body: Blob, query = "") => apiFetch<{ url: string }>(`/api/${query ? `products/${now.get(code)!.id}/photos?${query}` : "uploads"}`, { method: "POST", body, headers: { "Content-Type": body.type } });
            // Cut out here in the browser; when that fails the photo still goes in, and the shop shows it as it is.
            const cutout = await removeBackground(photo);
            const cutoutUrl = cutout && (await upload(cutout.image).then((r) => r.url, () => null));
            const print = await photoFingerprint(photo); // for "Find by photo" at the till
            await upload(photo, new URLSearchParams({ position: String(position), ...(cutout && cutoutUrl && { cutoutUrl, color: cutout.color }), ...(print && { vector: packPrint(print) }) }).toString());
            photosSent++;
          } catch (err) {
            failed(file.name, err);
          }
        }
        setInShop(await findInShop(codes));
      }
    } catch (err) {
      failed(t("The shop"), err);
    }
    // Stopped early: still mark what went in, so the counts and the button stay right.
    if (stopped) {
      setInShop((map) => {
        const next = new Map(map);
        for (const code of done) if (!next.has(code)) next.set(code, { id: "", code, photos: [] }); // the next run asks for the real ids
        return next;
      });
    }
    setAdded(done);
    setResult({ items: itemsAdded, photos: photosSent, failures });
    setProgress(null);
  }

  const groups = categories?.filter((c) => !c.parentId) ?? [];
  const nothingToDo = ready.length === 0 && toSend.length === 0;

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <Link to="/admin/products" className={`rounded text-sm text-shop-muted hover:underline ${focusRing}`}>
        {t("Products")}
      </Link>
      <div className="mt-2">
        <PageHeader title={t("Import products")} description={t("Add many products at once from an Excel or CSV sheet and a folder of photos.")} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card title={t("1. The sheet")}>
          <p className="text-sm text-shop-muted">{t("One row for each size and colour. Rows with the same item code become one product. Prices in rupees.")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a href="/kanung-products-template.xlsx" download className={buttonClass("secondary", "sm")}>
              {t("Download template")}
            </a>
            <label className={pickClass}>
              {t("Choose sheet")}
              <input
                type="file"
                accept=".xlsx,.csv"
                disabled={busy}
                className="sr-only"
                onChange={(e) => {
                  void openSheet(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          {fileName && <p className="mt-3 break-all text-sm">{fileName}</p>}
        </Card>

        <Card title={t("2. The photos (optional)")}>
          <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => void drop(e)} className="rounded-lg border border-dashed border-shop-line p-4">
            <p className="text-sm text-shop-muted">{t("Name each photo after its item code: TSH-001.jpg, then TSH-001-2.jpg for more. Drop a folder here, or choose one.")}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {[
                { label: t("Choose a folder"), extra: { webkitdirectory: "" } },
                { label: t("Choose photos"), extra: { accept: "image/*" } },
              ].map(({ label, extra }) => (
                <label key={label} className={pickClass}>
                  {label}
                  <input
                    type="file"
                    multiple
                    disabled={busy}
                    className="sr-only"
                    {...extra}
                    onChange={(e) => {
                      addPhotos([...(e.target.files ?? [])]);
                      e.target.value = "";
                    }}
                  />
                </label>
              ))}
              {photos.length > 0 && !busy && (
                <button
                  type="button"
                  className={`rounded text-sm text-red-700 underline ${focusRing}`}
                  onClick={() => {
                    setPhotos([]);
                    setWrongType([]);
                  }}
                >
                  {t("Remove all")}
                </button>
              )}
            </div>
          </div>
          {photos.length > 0 && <p className="mt-3 text-sm">{t("{count} photos chosen, {matched} matched to an item", { count: photos.length, matched: match.photos.length })}</p>}
          <NameList title={t("Photos without an item")} names={match.withoutItem.map((f) => f.name)} />
          <NameList title={t("Second photo for the same place, left out")} names={match.repeated.map((f) => f.name)} />
          <NameList title={t("Not JPEG, PNG or WebP, left out")} names={wrongType} />
        </Card>
      </div>

      {error && (
        <Notice tone="error" className="mt-6">
          {error}
        </Notice>
      )}
      {sheet && sheet.missingColumns.length > 0 && (
        <Notice tone="error" className="mt-6">
          {t("The first row must have these column names too: {columns}. The template has them all.", { columns: sheet.missingColumns.join(", ") })}
        </Notice>
      )}

      {sheet && sheet.unknownCategories.length > 0 && (
        <Card title={t("Categories not in the shop yet")} className="mt-6">
          <ul className="space-y-3">
            {sheet.unknownCategories.map((name) => (
              <NewCategory key={name} name={name} groups={groups} onAdd={addCategory} />
            ))}
          </ul>
        </Card>
      )}

      {sheet && sheet.problems.length > 0 && (
        <Card title={t("Mistakes to fix in the sheet ({count})", { count: sheet.problems.length })} className="mt-6">
          <p className="text-sm text-shop-muted">{t("Fix them in the sheet and choose it again. An item with a mistake is left out completely until it is fixed.")}</p>
          <ul className="mt-3 max-h-80 space-y-1 overflow-y-auto text-sm">
            {sheet.problems.slice(0, SHOWN).map((p, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-20 shrink-0 tabular-nums text-shop-muted">{t("Row {row}", { row: p.row })}</span>
                <span className="min-w-0 break-words">{t(p.text, p.vars)}</span>
              </li>
            ))}
          </ul>
          <More total={sheet.problems.length} />
        </Card>
      )}

      {items.length > 0 && (
        <section aria-labelledby="items-heading" className="mt-8">
          <h2 id="items-heading" className="text-lg font-medium">
            {t("Items in the sheet ({count})", { count: items.length })}
          </h2>
          {skipped.length > 0 && (
            <>
              <p className="mt-1 text-sm text-shop-muted">{t("Items already in the shop are skipped: nothing about them changes, and no stock is added.")}</p>
              <NameList title={t("Already in the shop")} names={skipped.map((i) => i.code)} />
            </>
          )}
          <NameList title={t("Items without a photo")} names={withoutPhoto.map((i) => i.code)} />
          <Table className="mt-3">
            <thead className="border-b border-shop-line text-shop-muted">
              <tr>
                <th scope="col" className="py-3 pr-4 font-medium">{t("Code")}</th>
                <th scope="col" className="py-3 pr-4 font-medium">{t("Name")}</th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">{t("Price")}</th>
                <th scope="col" className="hidden py-3 pr-4 text-right font-medium sm:table-cell">{t("Variants")}</th>
                <th scope="col" className="hidden py-3 pr-4 text-right font-medium sm:table-cell">{t("Stock")}</th>
                <th scope="col" className="hidden py-3 pr-4 text-right font-medium sm:table-cell">{t("Photos")}</th>
                <th scope="col" className="py-3 font-medium">{t("Status")}</th>
              </tr>
            </thead>
            <tbody>
              {items.slice(0, SHOWN).map((i) => (
                <tr key={i.code} className="border-b border-shop-line">
                  <td className="whitespace-nowrap py-2 pr-4 font-mono text-xs">{i.code}</td>
                  <td className="py-2 pr-4">{i.name || "—"}</td>
                  <td className="whitespace-nowrap py-2 pr-4 text-right tabular-nums">{i.price ? formatRupees(i.price) : "—"}</td>
                  <td className="hidden py-2 pr-4 text-right tabular-nums sm:table-cell">{i.variants.length}</td>
                  <td className="hidden py-2 pr-4 text-right tabular-nums sm:table-cell">{i.variants.reduce((sum, v) => sum + v.openingStock, 0)}</td>
                  <td className="hidden py-2 pr-4 text-right tabular-nums sm:table-cell">{photoCount.get(i.code) ?? 0}</td>
                  <td className="py-2">
                    {added.has(i.code) ? (
                      <Badge tone="good">{t("Added now")}</Badge>
                    ) : inShop?.has(i.code) ? (
                      <Badge>{t("In the shop")}</Badge>
                    ) : i.problems > 0 ? (
                      <Badge tone="bad">{t("Has mistakes")}</Badge>
                    ) : (
                      <Badge tone="wait">{t("Ready")}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <More total={items.length} />
        </section>
      )}

      {(items.length > 0 || match.photos.length > 0) && (
        <div className="sticky bottom-0 -mx-6 mt-6 border-t border-shop-line bg-shop-bg px-6 py-4">
          <div aria-live="polite">
            {result && (
              <Notice tone={result.failures.length > 0 ? "error" : "success"} className="mb-3 max-h-60 overflow-y-auto">
                <p>{t("{items} items added as drafts, {photos} photos sent.", { items: result.items, photos: result.photos })}</p>
                {result.failures.length > 0 && (
                  <>
                    <p className="mt-1">{t("These did not go through. Press the button again to try only what is missing.")}</p>
                    <ul className="mt-1">
                      {result.failures.map((f) => (
                        <li key={f.what}>
                          {f.what}: {f.reason}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Notice>
            )}
            {progress && (
              <p className="mb-3 text-sm">
                {progress} {t("Keep this page open.")}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" disabled={busy || !inShop || nothingToDo} onClick={() => void run()}>
              {busy
                ? t("Working…")
                : result?.failures.length
                  ? t("Try the rest again")
                  : nothingToDo
                    ? t("Nothing to add")
                    : ready.length > 0
                    ? t("Add {items} items and {photos} photos", { items: ready.length, photos: toSend.length })
                    : t("Send {photos} photos", { photos: toSend.length })}
            </Button>
            {result && !busy && (
              <ButtonLink to="/admin/products?drafts=1" variant="secondary">
                {t("See the drafts")}
              </ButtonLink>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

function NameList({ title, names }: { title: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <details className="mt-3 text-sm">
      <summary className={`cursor-pointer rounded text-shop-ink ${focusRing}`}>
        {title} ({names.length})
      </summary>
      <p className="mt-1 max-h-40 overflow-y-auto break-words font-mono text-xs leading-5 text-shop-muted">{names.join(", ")}</p>
    </details>
  );
}

function More({ total }: { total: number }) {
  const { t } = useT();
  return total > SHOWN ? <p className="mt-2 text-sm text-shop-muted">{t("and {count} more", { count: total - SHOWN })}</p> : null;
}

/** A category from the sheet that the shop does not have; "Women > Sarees" already says its group, "Sarees" asks for it. */
function NewCategory({ name, groups, onAdd }: { name: string; groups: SheetCategory[]; onAdd: (name: string, group: string) => Promise<void> }) {
  const { t } = useT();
  const [group, setGroup] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const hasGroup = /[>›/]/.test(name);
  return (
    <li className="flex flex-wrap items-center gap-3 text-sm">
      <span className="min-w-32 font-medium">{name}</span>
      {!hasGroup && (
        <Select aria-label={t("Group for {name}", { name })} value={group ?? "choose"} onChange={(e) => setGroup(e.target.value)} className="!mt-0 !w-48">
          <option value="choose" disabled>
            {t("Choose a group…")}
          </option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
          <option value="">{t("New main group")}</option>
        </Select>
      )}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={adding || (!hasGroup && group === null)}
        onClick={() => {
          setAdding(true);
          void onAdd(name, group ?? "").finally(() => setAdding(false));
        }}
      >
        {t("Create category")}
      </Button>
    </li>
  );
}
