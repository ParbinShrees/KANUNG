import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import ProductVisual from "../components/ProductVisual.tsx";
import { ApiError, apiFetch } from "../lib/api.ts";
import { imageSrc } from "../lib/products.ts";
import { FONT_CHOICES, themeStyle, type LayoutSection, type ThemeColors, type ThemeFonts } from "../lib/theme.ts";
import { focusRing, inputClass, secondaryButton } from "../lib/ui.ts";
import { Button, Notice, PageHeader } from "../components/ui.tsx";
import { useT, type T } from "../i18n/index.tsx";

interface FullTheme {
  id: string;
  name: string;
  isDefault: boolean;
  live: boolean;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  colors: ThemeColors;
  fonts: ThemeFonts;
  logoUrl: string | null;
  bannerUrl: string | null;
  announcementText: string | null;
  layout: LayoutSection[];
}
interface Store {
  storeName: string;
  contactPhone: string | null;
  address: string | null;
  bankName: string | null;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
  fonepayQrUrl: string | null;
}
type ImageKey = "logoUrl" | "bannerUrl" | "fonepayQrUrl";
type Mode = "off" | "on" | "scheduled";
type Activation = { mode: "off" } | { mode: "on" } | { mode: "scheduled"; startsAt: string; endsAt: string };

const today = () => new Date().toISOString().slice(0, 10);
const modeOf = (t: FullTheme): Mode => (t.startsAt ? "scheduled" : t.isActive ? "on" : "off");
const statusLabel = (th: FullTheme, t: T): string => {
  if (th.isDefault) return t("Shown when nothing else is active");
  if (th.live) return th.startsAt ? t("Live now (through {end})", { end: th.endsAt ?? "" }) : t("Live now");
  if (th.startsAt) return t("Scheduled {start} to {end}", { start: th.startsAt, end: th.endsAt ?? "" });
  return t("Off");
};

const COLOR_FIELDS: [keyof ThemeColors, string, string][] = [
  ["primary", "Main colour", "Buttons, links and the announcement bar"],
  ["accent", "Accent", "\"Only 2 left\" and other small highlights"],
  ["background", "Background", "The page behind everything"],
  ["text", "Text", "Headings and body text"],
];
const STORE_FIELDS: [keyof Store, string][] = [
  ["storeName", "Store name"],
  ["contactPhone", "Phone"],
  ["address", "Address"],
];
const BANK_FIELDS: [keyof Store, string][] = [
  ["bankName", "Bank"],
  ["bankAccountName", "Account name"],
  ["bankAccountNumber", "Account number"],
];
const SECTION_LABEL: Record<LayoutSection["type"], string> = { hero: "Hero", categories: "Shop by category", newArrivals: "New in" };

function moveSection(layout: LayoutSection[], index: number, by: 1 | -1): LayoutSection[] {
  const target = index + by;
  if (target < 0 || target >= layout.length) return layout;
  const next = [...layout];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const { t } = useT();
  return (
    <fieldset className="border-t border-shop-line pt-6">
      <legend className="float-left w-full text-lg font-medium">{t(title)}</legend>
      {hint && <p className="clear-left pt-1 text-sm text-shop-muted">{t(hint)}</p>}
      <div className="clear-left space-y-4 pt-4">{children}</div>
    </fieldset>
  );
}

export default function AppearancePage() {
  const { t } = useT();
  const [themes, setThemes] = useState<FullTheme[] | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<FullTheme | null>(null);
  const [mode, setMode] = useState<Mode>("off");
  const [scheduleDates, setScheduleDates] = useState({ startsAt: today(), endsAt: today() });
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState<ImageKey | null>(null);

  function selectTheme(list: FullTheme[], id: string) {
    const theme = list.find((th) => th.id === id);
    if (!theme) return;
    setSelectedId(id);
    setDraft(theme);
    setMode(modeOf(theme));
    setScheduleDates({ startsAt: theme.startsAt ?? today(), endsAt: theme.endsAt ?? today() });
  }

  useEffect(() => {
    apiFetch<{ themes: FullTheme[]; store: Store }>("/api/settings/appearance")
      .then(({ themes, store }) => {
        setThemes(themes);
        setStore(store);
        selectTheme(themes, themes.find((th) => th.live)?.id ?? themes[0]?.id ?? "");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : t("Could not load the appearance settings.")));
  }, [t]);

  if (!themes || !store || !draft) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
        <p role={error ? "alert" : "status"} className={error ? "text-red-700" : "text-shop-muted"}>
          {error ?? t("Loading…")}
        </p>
      </main>
    );
  }

  const setTheme = (patch: Partial<FullTheme>) => setDraft({ ...draft, ...patch });
  const setStoreField = (key: keyof Store, value: string) => setStore({ ...store, [key]: value });
  // The logo and banner belong to the theme; the QR belongs to the store.
  const setImage = (key: ImageKey, url: string | null) => (key === "fonepayQrUrl" ? setStore({ ...store, fonepayQrUrl: url }) : setTheme({ [key]: url }));

  async function createTheme() {
    const name = newName.trim();
    if (!name || !draft || !themes) return;
    setCreating(true);
    setNotice(null);
    try {
      const { themes: updated } = await apiFetch<{ themes: FullTheme[] }>("/api/settings/themes", {
        method: "POST",
        body: JSON.stringify({ name, copyFromId: draft.id }),
      });
      setThemes(updated);
      setNewName("");
      const created = updated.find((th) => th.name === name);
      if (created) selectTheme(updated, created.id);
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : t("Could not create the theme.") });
    } finally {
      setCreating(false);
    }
  }

  async function upload(key: ImageKey, file: File | undefined) {
    if (!file) return;
    setUploading(key);
    setNotice(null);
    try {
      const { url } = await apiFetch<{ url: string }>("/api/uploads", { method: "POST", body: file, headers: { "Content-Type": file.type } });
      setImage(key, url);
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : t("The photo could not be uploaded.") });
    } finally {
      setUploading(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !themes) return;
    setSaving(true);
    setNotice(null);
    const activation: Activation = mode === "scheduled" ? { mode, ...scheduleDates } : { mode };
    try {
      const [{ themes: updated }] = await Promise.all([
        apiFetch<{ themes: FullTheme[] }>(`/api/settings/themes/${draft.id}`, {
          method: "PUT",
          body: JSON.stringify({
            name: draft.name,
            colors: draft.colors,
            fonts: draft.fonts,
            logoUrl: draft.logoUrl,
            bannerUrl: draft.bannerUrl,
            announcementText: draft.announcementText,
            activation,
            layout: draft.layout,
          }),
        }),
        apiFetch("/api/settings/appearance", { method: "PUT", body: JSON.stringify(store) }),
      ]);
      setThemes(updated);
      selectTheme(updated, draft.id);
      setNotice({ tone: "success", text: t("Saved. The shop shows the new look on its next page load.") });
    } catch (err) {
      const details = err instanceof ApiError && Array.isArray(err.details) ? (err.details as { reason: string }[]).map((d) => d.reason).join(" ") : "";
      setNotice({ tone: "error", text: details || (err instanceof Error ? err.message : t("Could not save.")) });
    } finally {
      setSaving(false);
    }
  }

  const imageField = (key: ImageKey, label: string, hint: string, value: string | null, size: string) => (
    <div>
      <p className="text-sm font-medium text-shop-ink">{t(label)}</p>
      <p className="text-sm text-shop-muted">{t(hint)}</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {value && <img src={imageSrc(value)} alt="" className={`rounded-md bg-shop-panel ${size}`} />}
        <label className={`${secondaryButton} cursor-pointer`}>
          {uploading === key ? t("Uploading…") : value ? t("Replace") : t("Upload")}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void upload(key, e.target.files?.[0])} />
        </label>
        {value && (
          <button type="button" onClick={() => setImage(key, null)} className={`rounded text-sm text-red-700 underline ${focusRing}`}>
            {t("Remove")}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 text-shop-ink">
      <PageHeader title={t("Appearance")} description={t("How the online shop looks, and the store details customers see.")} />

      <div className="mt-6 flex flex-wrap items-center gap-2" role="tablist" aria-label={t("Themes")}>
        {themes.map((th) => (
          <button
            key={th.id}
            type="button"
            role="tab"
            aria-selected={th.id === selectedId}
            onClick={() => selectTheme(themes, th.id)}
            className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${th.id === selectedId ? "border-shop-ink bg-shop-primary text-white" : "border-shop-line text-shop-ink hover:bg-shop-panel"} ${focusRing}`}
          >
            {th.name}
            {th.live && <span className={`ml-1.5 ${th.id === selectedId ? "text-emerald-300" : "text-emerald-700"}`}>●</span>}
          </button>
        ))}
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={t("New theme name")}
          aria-label={t("New theme name")}
          className="w-40 rounded-full border border-shop-line bg-white px-3 py-1.5 text-sm focus:border-shop-ink focus:outline-none focus:ring-1 focus:ring-shop-ink"
        />
        <Button type="button" disabled={creating || !newName.trim()} onClick={() => void createTheme()} variant="secondary" size="sm">
          {creating ? t("Adding…") : t("+ Add theme")}
        </Button>
      </div>
      <p className="mt-2 text-sm text-shop-muted">
        {draft.name}: <span className={draft.live ? "text-emerald-700" : ""}>{statusLabel(draft, t)}</span>
      </p>

      <div className="mt-6 grid gap-10 lg:grid-cols-[3fr_2fr]">
        <form onSubmit={save} noValidate className="space-y-8">
          <Section title="Name">
            <input value={draft.name} onChange={(e) => setTheme({ name: e.target.value })} disabled={draft.isDefault} className={inputClass} aria-label={t("Theme name")} />
          </Section>

          {!draft.isDefault && (
            <Section title="When should this show" hint="Only one theme is shown at a time; a schedule always wins over 'On now', and ends automatically.">
              <div className="flex flex-wrap gap-4">
                {(["off", "on", "scheduled"] as const).map((m) => (
                  <label key={m} className="flex items-center gap-2 text-sm text-shop-ink">
                    <input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} className="accent-shop-ink" />
                    {m === "off" ? t("Off") : m === "on" ? t("On now") : t("Scheduled")}
                  </label>
                ))}
              </div>
              {mode === "scheduled" && (
                <div className="flex flex-wrap gap-4">
                  <label className="block text-sm font-medium text-shop-ink">
                    {t("Start")}
                    <input type="date" value={scheduleDates.startsAt} onChange={(e) => setScheduleDates({ ...scheduleDates, startsAt: e.target.value })} className={inputClass} />
                  </label>
                  <label className="block text-sm font-medium text-shop-ink">
                    {t("End")}
                    <input type="date" value={scheduleDates.endsAt} onChange={(e) => setScheduleDates({ ...scheduleDates, endsAt: e.target.value })} className={inputClass} />
                  </label>
                </div>
              )}
            </Section>
          )}

          <Section title="Colours">
            <div className="grid gap-4 sm:grid-cols-2">
              {COLOR_FIELDS.map(([key, label, hint]) => (
                <div key={key}>
                  <label htmlFor={`color-${key}`} className="block text-sm font-medium text-shop-ink">
                    {t(label)}
                  </label>
                  <p className="text-xs text-shop-muted">{t(hint)}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      id={`color-${key}`}
                      type="color"
                      value={draft.colors[key]}
                      onChange={(e) => setTheme({ colors: { ...draft.colors, [key]: e.target.value.toUpperCase() } })}
                      className={`h-10 w-12 shrink-0 cursor-pointer rounded-md border border-shop-line bg-white p-1 ${focusRing}`}
                    />
                    <span className="font-mono text-sm text-shop-muted">{draft.colors[key]}</span>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Fonts">
            <div className="grid gap-4 sm:grid-cols-2">
              {(["heading", "body"] as const).map((key) => (
                <div key={key}>
                  <label htmlFor={`font-${key}`} className="block text-sm font-medium text-shop-ink">
                    {key === "heading" ? t("Headings") : t("Body text")}
                  </label>
                  <select id={`font-${key}`} value={draft.fonts[key]} onChange={(e) => setTheme({ fonts: { ...draft.fonts, [key]: e.target.value } })} className={inputClass}>
                    {!FONT_CHOICES.some(([, stack]) => stack === draft.fonts[key]) && <option value={draft.fonts[key]}>{t("Current font")}</option>}
                    {FONT_CHOICES.map(([label, stack]) => (
                      <option key={stack} value={stack}>
                        {t(label)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Logo and banner">
            {imageField("logoUrl", "Logo", "Shown in the shop header instead of the store name. A wide PNG with a clear background works best.", draft.logoUrl, "h-10 w-auto object-cover")}
            {imageField("bannerUrl", "Home page banner", "The large picture on the home page. Without one, the home page shows your products' colours.", draft.bannerUrl, "h-16 w-24 object-cover")}
            <div>
              <label htmlFor="announcement" className="block text-sm font-medium text-shop-ink">
                {t("Announcement")}
              </label>
              <p className="text-sm text-shop-muted">{t("A line across the top of every shop page. Leave empty to hide it.")}</p>
              <input id="announcement" maxLength={200} value={draft.announcementText ?? ""} onChange={(e) => setTheme({ announcementText: e.target.value })} className={inputClass} />
            </div>
          </Section>

          <Section title="Home page" hint="Which sections show on the home page, and in what order.">
            <ul className="space-y-3">
              {draft.layout.map((section, index) => (
                <li key={section.type} className="rounded-lg border border-shop-line p-3">
                  <div className="flex items-center gap-3">
                    <label className="flex flex-1 items-center gap-2 text-sm font-medium text-shop-ink">
                      <input
                        type="checkbox"
                        checked={section.show}
                        onChange={(e) => setTheme({ layout: draft.layout.map((s, i) => (i === index ? { ...s, show: e.target.checked } : s)) })}
                        className="accent-shop-ink"
                      />
                      {t(SECTION_LABEL[section.type])}
                    </label>
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => setTheme({ layout: moveSection(draft.layout, index, -1) })}
                      aria-label={t("Move {section} up", { section: t(SECTION_LABEL[section.type]) })}
                      className={`rounded px-2 py-1 text-sm text-shop-muted hover:bg-shop-panel disabled:opacity-30 ${focusRing}`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={index === draft.layout.length - 1}
                      onClick={() => setTheme({ layout: moveSection(draft.layout, index, 1) })}
                      aria-label={t("Move {section} down", { section: t(SECTION_LABEL[section.type]) })}
                      className={`rounded px-2 py-1 text-sm text-shop-muted hover:bg-shop-panel disabled:opacity-30 ${focusRing}`}
                    >
                      ↓
                    </button>
                  </div>
                  {section.type === "hero" && (
                    <div className="mt-3 space-y-3">
                      <div>
                        <label htmlFor="hero-title" className="block text-sm font-medium text-shop-ink">
                          {t("Headline")}
                        </label>
                        <input
                          id="hero-title"
                          maxLength={200}
                          value={section.title}
                          onChange={(e) => setTheme({ layout: draft.layout.map((s) => (s.type === "hero" ? { ...s, title: e.target.value } : s)) })}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="hero-subtitle" className="block text-sm font-medium text-shop-ink">
                          {t("Subtext")}
                        </label>
                        <input
                          id="hero-subtitle"
                          maxLength={400}
                          value={section.subtitle}
                          onChange={(e) => setTheme({ layout: draft.layout.map((s) => (s.type === "hero" ? { ...s, subtitle: e.target.value } : s)) })}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Store details">
            {STORE_FIELDS.map(([key, label]) => (
              <div key={key}>
                <label htmlFor={key} className="block text-sm font-medium text-shop-ink">
                  {t(label)}
                </label>
                <input id={key} value={store[key] ?? ""} onChange={(e) => setStoreField(key, e.target.value)} className={inputClass} />
              </div>
            ))}
          </Section>

          <Section title="Bank details" hint="Shown to customers who choose bank transfer, with their order number to put in the remarks.">
            {BANK_FIELDS.map(([key, label]) => (
              <div key={key}>
                <label htmlFor={key} className="block text-sm font-medium text-shop-ink">
                  {t(label)}
                </label>
                <input id={key} value={store[key] ?? ""} onChange={(e) => setStoreField(key, e.target.value)} className={inputClass} />
              </div>
            ))}
          </Section>

          <Section title="Fonepay" hint="Checkout offers Fonepay only while a QR is saved here.">
            {imageField("fonepayQrUrl", "Your shop's Fonepay QR", "Save the QR picture from your Fonepay or bank app and upload it. Scan it once yourself to be sure it opens your shop.", store.fonepayQrUrl, "size-40 object-contain")}
          </Section>

          <div className="sticky bottom-0 -mx-6 border-t border-shop-line bg-shop-bg/95 px-6 py-4">
            <div aria-live="polite">{notice && <Notice tone={notice.tone} className="mb-3">{notice.text}</Notice>}</div>
            <Button type="submit" disabled={saving || uploading !== null}>
              {saving ? t("Saving…") : t("Save")}
            </Button>
          </div>
        </form>

        <aside aria-label={t("Preview")} className="lg:sticky lg:top-6 lg:h-fit">
          <p className="text-sm font-medium text-shop-ink">{t("Preview")}</p>
          <div style={themeStyle(draft.colors, draft.fonts)} className="mt-2 overflow-hidden rounded-xl border border-shop-line bg-shop-bg text-shop-ink">
            {draft.announcementText && <p className="bg-shop-primary px-4 py-1.5 text-center text-xs text-white">{draft.announcementText}</p>}
            <div className="flex items-center justify-between border-b border-shop-line px-4 py-3">
              {draft.logoUrl ? <img src={imageSrc(draft.logoUrl)} alt={store.storeName} className="h-6 w-auto" /> : <span className="font-display text-lg">{store.storeName || t("Store name")}</span>}
              <span className="text-xs text-shop-muted">{t("Shop all")} · {t("Cart")} (1)</span>
            </div>
            <div className="grid grid-cols-2 items-center gap-4 p-4">
              <div>
                <p className="font-display text-xl leading-tight">Everyday clothes, from T-shirts to kurta sets</p>
                <span className="mt-3 inline-block rounded-md bg-shop-primary px-3 py-1.5 text-xs text-white">{t("Shop all")}</span>
              </div>
              <div className="aspect-[5/4] overflow-hidden rounded-lg">
                {draft.bannerUrl ? (
                  <img src={imageSrc(draft.bannerUrl)} alt="" className="size-full object-cover" />
                ) : (
                  <ProductVisual image={null} colors={["Maroon", "Green", "White"]} name="Banner preview" />
                )}
              </div>
            </div>
            <div className="mx-4 mb-4 rounded-lg bg-shop-panel p-3 text-sm">
              <p>Cotton Kurta Set</p>
              <p className="text-xs text-shop-muted">Kanung · Rs 3,499</p>
              <p className="mt-1 text-xs text-shop-accent">{t("Only {count} left", { count: 2 })}</p>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
