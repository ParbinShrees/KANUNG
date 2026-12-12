import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import ProductVisual from "../components/ProductVisual.tsx";
import { ApiError, apiFetch } from "../lib/api.ts";
import { imageSrc } from "../lib/products.ts";
import { FONT_CHOICES, themeStyle, type ThemeColors, type ThemeFonts } from "../lib/theme.ts";
import { focusRing, inputClass, noticeClass, primaryButton, secondaryButton } from "../lib/ui.ts";

interface Appearance {
  theme: { colors: ThemeColors; fonts: ThemeFonts; logoUrl: string | null; bannerUrl: string | null; announcementText: string | null };
  store: { storeName: string; contactPhone: string | null; address: string | null; bankName: string | null; bankAccountName: string | null; bankAccountNumber: string | null };
}

const COLOR_FIELDS: [keyof ThemeColors, string, string][] = [
  ["primary", "Main colour", "Buttons, links and the announcement bar"],
  ["accent", "Accent", "\"Only 2 left\" and other small highlights"],
  ["background", "Background", "The page behind everything"],
  ["text", "Text", "Headings and body text"],
];
const STORE_FIELDS: [keyof Appearance["store"], string][] = [
  ["storeName", "Store name"],
  ["contactPhone", "Phone"],
  ["address", "Address"],
];
const BANK_FIELDS: [keyof Appearance["store"], string][] = [
  ["bankName", "Bank"],
  ["bankAccountName", "Account name"],
  ["bankAccountNumber", "Account number"],
];

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-stone-200 pt-6">
      <legend className="float-left w-full text-lg font-medium">{title}</legend>
      {hint && <p className="clear-left pt-1 text-sm text-stone-600">{hint}</p>}
      <div className="clear-left space-y-4 pt-4">{children}</div>
    </fieldset>
  );
}

export default function AppearancePage() {
  const [form, setForm] = useState<Appearance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<"logoUrl" | "bannerUrl" | null>(null);

  useEffect(() => {
    apiFetch<Appearance>("/api/settings/appearance")
      .then(setForm)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load the appearance settings."));
  }, []);

  if (!form) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-8 text-stone-900">
        <p role={error ? "alert" : "status"} className={error ? "text-red-700" : "text-stone-600"}>
          {error ?? "Loading…"}
        </p>
      </main>
    );
  }

  const { theme, store } = form;
  const setTheme = (patch: Partial<Appearance["theme"]>) => setForm({ ...form, theme: { ...theme, ...patch } });
  const setStore = (key: keyof Appearance["store"], value: string) => setForm({ ...form, store: { ...store, [key]: value } });

  async function upload(key: "logoUrl" | "bannerUrl", file: File | undefined) {
    if (!file) return;
    setUploading(key);
    setNotice(null);
    try {
      const { url } = await apiFetch<{ url: string }>("/api/uploads", { method: "POST", body: file, headers: { "Content-Type": file.type } });
      setTheme({ [key]: url });
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "The photo could not be uploaded." });
    } finally {
      setUploading(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      setForm(await apiFetch<Appearance>("/api/settings/appearance", { method: "PUT", body: JSON.stringify(form) }));
      setNotice({ tone: "success", text: "Saved. The shop shows the new look on its next page load." });
    } catch (err) {
      const details = err instanceof ApiError && Array.isArray(err.details) ? (err.details as { reason: string }[]).map((d) => d.reason).join(" ") : "";
      setNotice({ tone: "error", text: details || (err instanceof Error ? err.message : "Could not save.") });
    } finally {
      setSaving(false);
    }
  }

  const imageField = (key: "logoUrl" | "bannerUrl", label: string, hint: string) => (
    <div>
      <p className="text-sm font-medium text-stone-800">{label}</p>
      <p className="text-sm text-stone-600">{hint}</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {theme[key] && <img src={imageSrc(theme[key])} alt="" className={`rounded-md bg-stone-100 object-cover ${key === "logoUrl" ? "h-10 w-auto" : "h-16 w-24"}`} />}
        <label className={`${secondaryButton} cursor-pointer`}>
          {uploading === key ? "Uploading…" : theme[key] ? "Replace" : "Upload"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void upload(key, e.target.files?.[0])} />
        </label>
        {theme[key] && (
          <button type="button" onClick={() => setTheme({ [key]: null })} className={`rounded text-sm text-red-700 underline ${focusRing}`}>
            Remove
          </button>
        )}
      </div>
    </div>
  );

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-stone-900">
      <h1 className="text-2xl font-semibold">Appearance</h1>
      <p className="mt-1 text-stone-600">How the online shop looks, and the store details customers see.</p>

      <div className="mt-6 grid gap-10 lg:grid-cols-[3fr_2fr]">
        <form onSubmit={save} noValidate className="space-y-8">
          <Section title="Colours">
            <div className="grid gap-4 sm:grid-cols-2">
              {COLOR_FIELDS.map(([key, label, hint]) => (
                <div key={key}>
                  <label htmlFor={`color-${key}`} className="block text-sm font-medium text-stone-800">
                    {label}
                  </label>
                  <p className="text-xs text-stone-500">{hint}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      id={`color-${key}`}
                      type="color"
                      value={theme.colors[key]}
                      onChange={(e) => setTheme({ colors: { ...theme.colors, [key]: e.target.value.toUpperCase() } })}
                      className={`h-10 w-12 shrink-0 cursor-pointer rounded-md border border-stone-300 bg-white p-1 ${focusRing}`}
                    />
                    <span className="font-mono text-sm text-stone-700">{theme.colors[key]}</span>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Fonts">
            <div className="grid gap-4 sm:grid-cols-2">
              {(["heading", "body"] as const).map((key) => (
                <div key={key}>
                  <label htmlFor={`font-${key}`} className="block text-sm font-medium text-stone-800">
                    {key === "heading" ? "Headings" : "Body text"}
                  </label>
                  <select id={`font-${key}`} value={theme.fonts[key]} onChange={(e) => setTheme({ fonts: { ...theme.fonts, [key]: e.target.value } })} className={inputClass}>
                    {!FONT_CHOICES.some(([, stack]) => stack === theme.fonts[key]) && <option value={theme.fonts[key]}>Current font</option>}
                    {FONT_CHOICES.map(([label, stack]) => (
                      <option key={stack} value={stack}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Logo and banner">
            {imageField("logoUrl", "Logo", "Shown in the shop header instead of the store name. A wide PNG with a clear background works best.")}
            {imageField("bannerUrl", "Home page banner", "The large picture on the home page. Without one, the home page shows your products' colours.")}
            <div>
              <label htmlFor="announcement" className="block text-sm font-medium text-stone-800">
                Announcement
              </label>
              <p className="text-sm text-stone-600">A line across the top of every shop page. Leave empty to hide it.</p>
              <input id="announcement" maxLength={200} value={theme.announcementText ?? ""} onChange={(e) => setTheme({ announcementText: e.target.value })} className={inputClass} />
            </div>
          </Section>

          <Section title="Store details">
            {STORE_FIELDS.map(([key, label]) => (
              <div key={key}>
                <label htmlFor={key} className="block text-sm font-medium text-stone-800">
                  {label}
                </label>
                <input id={key} value={store[key] ?? ""} onChange={(e) => setStore(key, e.target.value)} className={inputClass} />
              </div>
            ))}
          </Section>

          <Section title="Bank details" hint="Shown to customers who choose bank transfer, with their order number to put in the remarks.">
            {BANK_FIELDS.map(([key, label]) => (
              <div key={key}>
                <label htmlFor={key} className="block text-sm font-medium text-stone-800">
                  {label}
                </label>
                <input id={key} value={store[key] ?? ""} onChange={(e) => setStore(key, e.target.value)} className={inputClass} />
              </div>
            ))}
          </Section>

          <div className="sticky bottom-0 -mx-6 border-t border-stone-200 bg-stone-50/95 px-6 py-4">
            <div aria-live="polite">{notice && <p className={`mb-3 ${noticeClass(notice.tone)}`}>{notice.text}</p>}</div>
            <button type="submit" disabled={saving || uploading !== null} className={primaryButton}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>

        <aside aria-label="Preview" className="lg:sticky lg:top-6 lg:h-fit">
          <p className="text-sm font-medium text-stone-800">Preview</p>
          <div style={themeStyle(theme.colors, theme.fonts)} className="mt-2 overflow-hidden rounded-xl border border-stone-200 bg-shop-bg text-shop-ink">
            {theme.announcementText && <p className="bg-shop-primary px-4 py-1.5 text-center text-xs text-white">{theme.announcementText}</p>}
            <div className="flex items-center justify-between border-b border-shop-line px-4 py-3">
              {theme.logoUrl ? <img src={imageSrc(theme.logoUrl)} alt={store.storeName} className="h-6 w-auto" /> : <span className="font-display text-lg">{store.storeName || "Store name"}</span>}
              <span className="text-xs text-shop-muted">Shop all · Cart (1)</span>
            </div>
            <div className="grid grid-cols-2 items-center gap-4 p-4">
              <div>
                <p className="font-display text-xl leading-tight">Everyday clothes, from T-shirts to kurta sets</p>
                <span className="mt-3 inline-block rounded-md bg-shop-primary px-3 py-1.5 text-xs text-white">Shop all</span>
              </div>
              <div className="aspect-[5/4] overflow-hidden rounded-lg">
                {theme.bannerUrl ? (
                  <img src={imageSrc(theme.bannerUrl)} alt="" className="size-full object-cover" />
                ) : (
                  <ProductVisual image={null} colors={["Maroon", "Green", "White"]} name="Banner preview" />
                )}
              </div>
            </div>
            <div className="mx-4 mb-4 rounded-lg bg-shop-panel p-3 text-sm">
              <p>Cotton Kurta Set</p>
              <p className="text-xs text-shop-muted">Kanung · Rs 3,499</p>
              <p className="mt-1 text-xs text-shop-accent">Only 2 left</p>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
