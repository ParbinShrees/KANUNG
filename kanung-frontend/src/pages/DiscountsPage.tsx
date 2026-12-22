import { useEffect, useState, type FormEvent } from "react";
import { ApiError, apiFetch } from "../lib/api.ts";
import { formatRupees, toPaisa, toRupeesInput } from "../lib/money.ts";
import { Badge, Button, Card, EmptyState, Field, Input, Notice, PageHeader, Select, Table } from "../components/ui.tsx";
import { useT, type T } from "../i18n/index.tsx";

// Step 16: discount codes (typed at checkout) and sales (lower the price of chosen products or categories).
// The server works out every discount; this page only sets them up.

type Kind = "PERCENT" | "AMOUNT";
interface Offer {
  id: string;
  kind: Kind;
  value: number;
  startsAt: string;
  endsAt: string;
  active: boolean;
}
interface Code extends Offer {
  code: string;
  minOrder: number;
  maxUses: number | null;
  usedCount: number;
}
interface Sale extends Offer {
  name: string;
  products: { id: string; name: string; productCode: string }[];
  categories: { id: string; name: string }[];
}
interface Category {
  id: string;
  name: string;
  parentId: string | null;
}
interface ProductHit {
  id: string;
  name: string;
  productCode: string;
}

const nepalDay = (iso: string, end = false) => new Date(new Date(iso).getTime() - (end ? 1 : 0)).toLocaleDateString("en-CA", { timeZone: "Asia/Kathmandu" });
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kathmandu" });
const offText = (o: { kind: Kind; value: number }) => (o.kind === "PERCENT" ? `${o.value}%` : formatRupees(o.value));
const errorText = (err: unknown, t: T) => (err instanceof Error ? err.message : t("Something went wrong. Please try again."));

function state(o: Offer, t: T, usedUp = false) {
  const now = Date.now();
  if (!o.active) return <Badge>{t("Off")}</Badge>;
  if (usedUp) return <Badge>{t("Used up")}</Badge>;
  if (new Date(o.endsAt).getTime() <= now) return <Badge>{t("Ended")}</Badge>;
  if (new Date(o.startsAt).getTime() > now) return <Badge tone="wait">{t("Starts {date}", { date: nepalDay(o.startsAt) })}</Badge>;
  return <Badge tone="good">{t("Running")}</Badge>;
}

/** The fields both forms share: percent or amount, how much, and the days it runs. */
interface OfferForm {
  kind: Kind;
  value: string;
  startsOn: string;
  endsOn: string;
}
const blankOffer = (): OfferForm => ({ kind: "PERCENT", value: "", startsOn: today(), endsOn: today() });
const offerForm = (o: Offer): OfferForm => ({ kind: o.kind, value: o.kind === "PERCENT" ? String(o.value) : toRupeesInput(o.value), startsOn: nepalDay(o.startsAt), endsOn: nepalDay(o.endsAt, true) });
const offerBody = (f: OfferForm) => ({ kind: f.kind, value: f.kind === "PERCENT" ? Number(f.value) || 0 : (toPaisa(f.value) ?? 0), startsOn: f.startsOn, endsOn: f.endsOn });

function OfferFields({ form, set, idPrefix }: { form: OfferForm; set: (f: OfferForm) => void; idPrefix: string }) {
  const { t } = useT();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Discount")}>
        <Select id={`${idPrefix}-kind`} value={form.kind} onChange={(e) => set({ ...form, kind: e.target.value as Kind })}>
          <option value="PERCENT">{t("Percent off")}</option>
          <option value="AMOUNT">{t("Rupees off")}</option>
        </Select>
      </Field>
      <Field label={form.kind === "PERCENT" ? t("Percent (1 to 90)") : t("Rupees")}>
        <Input id={`${idPrefix}-value`} inputMode="decimal" value={form.value} onChange={(e) => set({ ...form, value: e.target.value })} />
      </Field>
      <Field label={t("First day")}>
        <Input id={`${idPrefix}-start`} type="date" value={form.startsOn} onChange={(e) => set({ ...form, startsOn: e.target.value })} />
      </Field>
      <Field label={t("Last day")} hint={t("Runs to the end of this day, Nepal time.")}>
        <Input id={`${idPrefix}-end`} type="date" value={form.endsOn} onChange={(e) => set({ ...form, endsOn: e.target.value })} />
      </Field>
    </div>
  );
}

export default function DiscountsPage() {
  const { t } = useT();
  const [codes, setCodes] = useState<Code[] | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function load() {
    const body = await apiFetch<{ codes: Code[]; sales: Sale[] }>("/api/discounts");
    setCodes(body.codes);
    setSales(body.sales);
  }
  useEffect(() => {
    load().catch((err: unknown) => setMessage({ tone: "error", text: errorText(err, t) }));
    apiFetch<{ items: Category[] }>("/api/categories")
      .then((body) => setCategories(body.items))
      .catch(() => undefined);
  }, [t]);

  /** Saves through the server, which checks everything; its first complaint is shown. */
  async function save(url: string, method: "POST" | "PUT", body: object, done: string) {
    setMessage(null);
    try {
      await apiFetch(url, { method, body: JSON.stringify(body) });
      await load();
      setMessage({ tone: "success", text: done });
      return true;
    } catch (err) {
      const detail = err instanceof ApiError && Array.isArray(err.details) ? (err.details as { reason: string }[])[0]?.reason : null;
      setMessage({ tone: "error", text: detail ?? errorText(err, t) });
      return false;
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <PageHeader title={t("Discounts")} description={t("Codes customers type at checkout, and sales that lower prices in the shop and at the till.")} />
      <div aria-live="polite">
        {message && (
          <Notice tone={message.tone} className="mt-6">
            {message.text}
          </Notice>
        )}
      </div>
      <CodesSection codes={codes} save={save} />
      <SalesSection sales={sales} categories={categories} save={save} />
    </main>
  );
}

type Save = (url: string, method: "POST" | "PUT", body: object, done: string) => Promise<boolean>;

function CodesSection({ codes, save }: { codes: Code[] | null; save: Save }) {
  const { t } = useT();
  const blank = { code: "", offer: blankOffer(), minOrder: "", maxUses: "" };
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<Code | null>(null);
  const [saving, setSaving] = useState(false);
  const body = (f: typeof form, active = editing?.active ?? true) => ({
    code: f.code,
    ...offerBody(f.offer),
    minOrder: f.minOrder.trim() ? (toPaisa(f.minOrder) ?? -1) : 0,
    maxUses: f.maxUses.trim() ? Number(f.maxUses) : null,
    active,
  });
  const fromCode = (c: Code) => ({ code: c.code, offer: offerForm(c), minOrder: c.minOrder ? toRupeesInput(c.minOrder) : "", maxUses: c.maxUses ? String(c.maxUses) : "" });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const ok = await save(editing ? `/api/discounts/codes/${editing.id}` : "/api/discounts/codes", editing ? "PUT" : "POST", body(form), t("Code saved."));
    setSaving(false);
    if (ok) {
      setForm(blank);
      setEditing(null);
    }
  }

  return (
    <section aria-labelledby="codes-heading" className="mt-8">
      <h2 id="codes-heading" className="text-lg font-medium">
        {t("Discount codes")}
      </h2>
      <div className="mt-3 grid gap-6 lg:grid-cols-[3fr_2fr]">
        {codes === null ? (
          <p role="status" className="text-shop-muted">
            {t("Loading…")}
          </p>
        ) : codes.length === 0 ? (
          <EmptyState title={t("No codes yet.")} />
        ) : (
          <Table className="h-fit">
            <thead className="border-b border-shop-line text-shop-muted">
              <tr>
                <th scope="col" className="py-3 pr-4 font-medium">{t("Code")}</th>
                <th scope="col" className="py-3 pr-4 font-medium">{t("Discount")}</th>
                <th scope="col" className="hidden py-3 pr-4 font-medium sm:table-cell">{t("Days")}</th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">{t("Used")}</th>
                <th scope="col" className="py-3 pr-4 font-medium">{t("Status")}</th>
                <th scope="col" className="py-3 font-medium"><span className="sr-only">{t("Actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {codes.map((c) => (
                <tr key={c.id} className="border-b border-shop-line">
                  <td className="py-2 pr-4 font-mono text-xs">{c.code}</td>
                  <td className="whitespace-nowrap py-2 pr-4 tabular-nums">
                    {offText(c)}
                    {c.minOrder > 0 && <span className="block text-xs text-shop-muted">{t("from {amount}", { amount: formatRupees(c.minOrder) })}</span>}
                  </td>
                  <td className="hidden whitespace-nowrap py-2 pr-4 text-xs tabular-nums text-shop-muted sm:table-cell">
                    {nepalDay(c.startsAt)} – {nepalDay(c.endsAt, true)}
                  </td>
                  <td className="whitespace-nowrap py-2 pr-4 text-right tabular-nums">{c.maxUses ? `${c.usedCount} / ${c.maxUses}` : c.usedCount}</td>
                  <td className="py-2 pr-4">{state(c, t, c.maxUses !== null && c.usedCount >= c.maxUses)}</td>
                  <td className="whitespace-nowrap py-2 text-right">
                    <Button type="button" variant="ghost" size="sm" onClick={() => (setEditing(c), setForm(fromCode(c)))}>
                      {t("Edit")}
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => void save(`/api/discounts/codes/${c.id}`, "PUT", body(fromCode(c), !c.active), c.active ? t("Code switched off.") : t("Code switched on."))}>
                      {c.active ? t("Switch off") : t("Switch on")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Card title={editing ? t("Change code {code}", { code: editing.code }) : t("New code")} className="h-fit">
          <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
            <Field label={t("Code")} hint={t("Letters and numbers, such as DASHAIN10. Customers may type it in small letters.")}>
              <Input id="code-code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} className="font-mono" />
            </Field>
            <OfferFields form={form.offer} set={(offer) => setForm({ ...form, offer })} idPrefix="code" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Minimum order (optional)")} hint={t("In rupees, after sale prices.")}>
                <Input id="code-min" inputMode="decimal" value={form.minOrder} onChange={(e) => setForm({ ...form, minOrder: e.target.value })} />
              </Field>
              <Field label={t("Number of uses (optional)")} hint={t("Empty: no limit.")}>
                <Input id="code-uses" inputMode="numeric" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} />
              </Field>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={saving}>
                {saving ? t("Saving…") : editing ? t("Save changes") : t("Add code")}
              </Button>
              {editing && (
                <Button type="button" variant="secondary" onClick={() => (setEditing(null), setForm(blank))}>
                  {t("Cancel")}
                </Button>
              )}
            </div>
          </form>
        </Card>
      </div>
    </section>
  );
}

function SalesSection({ sales, categories, save }: { sales: Sale[]; categories: Category[]; save: Save }) {
  const { t } = useT();
  const blank = { name: "", offer: blankOffer(), categoryIds: [] as string[], products: [] as ProductHit[] };
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<Sale | null>(null);
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<ProductHit[]>([]);
  const [saving, setSaving] = useState(false);
  const body = (f: typeof form, active = editing?.active ?? true) => ({ name: f.name, ...offerBody(f.offer), categoryIds: f.categoryIds, productIds: f.products.map((p) => p.id), active });
  const fromSale = (s: Sale) => ({ name: s.name, offer: offerForm(s), categoryIds: s.categories.map((c) => c.id), products: s.products });

  useEffect(() => {
    if (!search.trim()) return setHits([]);
    const timer = setTimeout(() => {
      apiFetch<{ items: ProductHit[] }>(`/api/products?search=${encodeURIComponent(search.trim())}`)
        .then((b) => setHits(b.items.slice(0, 8)))
        .catch(() => setHits([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const ok = await save(editing ? `/api/discounts/sales/${editing.id}` : "/api/discounts/sales", editing ? "PUT" : "POST", body(form), t("Sale saved."));
    setSaving(false);
    if (ok) {
      setForm(blank);
      setEditing(null);
    }
  }

  const label = (c: Category) => {
    const parent = categories.find((p) => p.id === c.parentId);
    return parent ? `${parent.name} › ${c.name}` : c.name;
  };
  const toggle = (id: string) => setForm({ ...form, categoryIds: form.categoryIds.includes(id) ? form.categoryIds.filter((x) => x !== id) : [...form.categoryIds, id] });

  return (
    <section aria-labelledby="sales-heading" className="mt-10">
      <h2 id="sales-heading" className="text-lg font-medium">
        {t("Sale offers")}
      </h2>
      <div className="mt-3 grid gap-6 lg:grid-cols-[3fr_2fr]">
        {sales.length === 0 ? (
          <EmptyState title={t("No sales yet.")} />
        ) : (
          <Table className="h-fit">
            <thead className="border-b border-shop-line text-shop-muted">
              <tr>
                <th scope="col" className="py-3 pr-4 font-medium">{t("Offer")}</th>
                <th scope="col" className="py-3 pr-4 font-medium">{t("Discount")}</th>
                <th scope="col" className="hidden py-3 pr-4 font-medium sm:table-cell">{t("Days")}</th>
                <th scope="col" className="py-3 pr-4 font-medium">{t("Status")}</th>
                <th scope="col" className="py-3 font-medium"><span className="sr-only">{t("Actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id} className="border-b border-shop-line">
                  <td className="py-2 pr-4">
                    {s.name}
                    <span className="block text-xs text-shop-muted">{[...s.categories.map((c) => c.name), ...s.products.map((p) => p.name)].join(", ")}</span>
                  </td>
                  <td className="whitespace-nowrap py-2 pr-4 tabular-nums">{offText(s)}</td>
                  <td className="hidden whitespace-nowrap py-2 pr-4 text-xs tabular-nums text-shop-muted sm:table-cell">
                    {nepalDay(s.startsAt)} – {nepalDay(s.endsAt, true)}
                  </td>
                  <td className="py-2 pr-4">{state(s, t)}</td>
                  <td className="whitespace-nowrap py-2 text-right">
                    <Button type="button" variant="ghost" size="sm" onClick={() => (setEditing(s), setForm(fromSale(s)))}>
                      {t("Edit")}
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => void save(`/api/discounts/sales/${s.id}`, "PUT", body(fromSale(s), !s.active), s.active ? t("Sale switched off.") : t("Sale switched on."))}>
                      {s.active ? t("Switch off") : t("Switch on")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Card title={editing ? t("Change sale {name}", { name: editing.name }) : t("New sale offer")} className="h-fit">
          <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
            <Field label={t("Name")} hint={t("For you, such as Dashain sale.")}>
              <Input id="sale-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <OfferFields form={form.offer} set={(offer) => setForm({ ...form, offer })} idPrefix="sale" />
            <fieldset>
              <legend className="text-sm font-medium">{t("Categories")}</legend>
              <p className="text-xs text-shop-muted">{t("A main group also covers its subgroups.")}</p>
              <div className="mt-2 grid max-h-48 gap-1 overflow-y-auto sm:grid-cols-2">
                {categories.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={form.categoryIds.includes(c.id)} onChange={() => toggle(c.id)} className="size-4 accent-shop-ink" />
                    {label(c)}
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <Field label={t("Products")}>
                <Input id="sale-search" type="search" placeholder={t("Name, product code or SKU")} value={search} onChange={(e) => setSearch(e.target.value)} />
              </Field>
              {hits.length > 0 && (
                <ul className="mt-1 rounded-lg border border-shop-line bg-white text-sm">
                  {hits
                    .filter((h) => !form.products.some((p) => p.id === h.id))
                    .map((h) => (
                      <li key={h.id}>
                        <button type="button" className="w-full px-3 py-2 text-left hover:bg-shop-bg" onClick={() => (setForm({ ...form, products: [...form.products, h] }), setSearch(""))}>
                          {h.name} <span className="font-mono text-xs text-shop-muted">{h.productCode}</span>
                        </button>
                      </li>
                    ))}
                </ul>
              )}
              {form.products.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                  {form.products.map((p) => (
                    <li key={p.id} className="flex items-center gap-1 rounded-full bg-shop-panel py-1 pl-3 pr-1">
                      {p.name}
                      <button type="button" aria-label={t("Remove {name}", { name: p.name })} className="rounded-full px-2 text-shop-muted hover:text-shop-ink" onClick={() => setForm({ ...form, products: form.products.filter((x) => x.id !== p.id) })}>
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={saving}>
                {saving ? t("Saving…") : editing ? t("Save changes") : t("Add sale")}
              </Button>
              {editing && (
                <Button type="button" variant="secondary" onClick={() => (setEditing(null), setForm(blank))}>
                  {t("Cancel")}
                </Button>
              )}
            </div>
          </form>
        </Card>
      </div>
    </section>
  );
}
