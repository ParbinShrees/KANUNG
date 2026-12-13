import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import ProductVisual from "../components/ProductVisual.tsx";
import { ApiError, apiFetch } from "../lib/api.ts";
import { imageSrc } from "../lib/products.ts";
import { FONT_CHOICES, themeStyle, type LayoutSection, type ThemeColors, type ThemeFonts } from "../lib/theme.ts";
import { focusRing, inputClass, noticeClass, primaryButton, secondaryButton } from "../lib/ui.ts";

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
}
type Mode = "off" | "on" | "scheduled";
type Activation = { mode: "off" } | { mode: "on" } | { mode: "scheduled"; startsAt: string; endsAt: string };

const today = () => new Date().toISOString().slice(0, 10);
const modeOf = (t: FullTheme): Mode => (t.startsAt ? "scheduled" : t.isActive ? "on" : "off");
const statusLabel = (t: FullTheme): string => {
  if (t.isDefault) return "Shown when nothing else is active";
  if (t.live) return t.startsAt ? `Live now (through ${t.endsAt})` : "Live now";
  if (t.startsAt) return `Scheduled ${t.startsAt} to ${t.endsAt}`;
  return "Off";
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
  return (
    <fieldset className="border-t border-stone-200 pt-6">
      <legend className="float-left w-full text-lg font-medium">{title}</legend>
      {hint && <p className="clear-left pt-1 text-sm text-stone-600">{hint}</p>}
      <div className="clear-left space-y-4 pt-4">{children}</div>
    </fieldset>
  );
}

export default function AppearancePage() {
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
  const [uploading, setUploading] = useState<"logoUrl" | "bannerUrl" | null>(null);

  function selectTheme(list: FullTheme[], id: string) {
    const theme = list.find((t) => t.id === id);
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
        selectTheme(themes, themes.find((t) => t.live)?.id ?? themes[0]?.id ?? "");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load the appearance settings."));
  }, []);

  if (!themes || !store || !draft) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-8 text-stone-900">
        <p role={error ? "alert" : "status"} className={error ? "text-red-700" : "text-stone-600"}>
          {error ?? "Loading…"}
        </p>
      </main>
    );
  }

  const setTheme = (patch: Partial<FullTheme>) => setDraft({ ...draft, ...patch });
  const setStoreField = (key: keyof Store, value: string) => setStore({ ...store, [key]: value });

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
      const created = updated.find((t) => t.name === name);
      if (created) selectTheme(updated, created.id);
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Could not create the theme." });
    } finally {
      setCreating(false);
    }
  }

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
        {draft[key] && <img src={imageSrc(draft[key])} alt="" className={`rounded-md bg-stone-100 object-cover ${key === "logoUrl" ? "h-10 w-auto" : "h-16 w-24"}`} />}
        <label className={`${secondaryButton} cursor-pointer`}>
          {uploading === key ? "Uploading…" : draft[key] ? "Replace" : "Upload"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void upload(key, e.target.files?.[0])} />
        </label>
        {draft[key] && (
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

      <div className="mt-6 flex flex-wrap items-center gap-2" role="tablist" aria-label="Themes">
        {themes.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === selectedId}
            onClick={() => selectTheme(themes, t.id)}
            className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${t.id === selectedId ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 text-stone-800 hover:bg-stone-100"} ${focusRing}`}
          >
            {t.name}
            {t.live && <span className={`ml-1.5 ${t.id === selectedId ? "text-emerald-300" : "text-emerald-700"}`}>●</span>}
          </button>
        ))}
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New theme name"
          aria-label="New theme name"
          className="w-40 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm focus:border-stone-900 focus:outline-none focus:ring-1 focus:ring-stone-900"
        />
        <button type="button" disabled={creating || !newName.trim()} onClick={() => void createTheme()} className={secondaryButton}>
          {creating ? "Adding…" : "+ Add theme"}
        </button>
      </div>
      <p className="mt-2 text-sm text-stone-600">
        {draft.name}: <span className={draft.live ? "text-emerald-700" : ""}>{statusLabel(draft)}</span>
      </p>

      <div className="mt-6 grid gap-10 lg:grid-cols-[3fr_2fr]">
        <form onSubmit={save} noValidate className="space-y-8">
          <Section title="Name">
            <input value={draft.name} onChange={(e) => setTheme({ name: e.target.value })} disabled={draft.isDefault} className={inputClass} aria-label="Theme name" />
          </Section>

          {!draft.isDefault && (
            <Section title="When should this show" hint="Only one theme is shown at a time; a schedule always wins over 'On now', and ends automatically.">
              <div className="flex flex-wrap gap-4">
                {(["off", "on", "scheduled"] as const).map((m) => (
                  <label key={m} className="flex items-center gap-2 text-sm text-stone-800">
                    <input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} className="accent-stone-900" />
                    {m === "off" ? "Off" : m === "on" ? "On now" : "Scheduled"}
                  </label>
                ))}
              </div>
              {mode === "scheduled" && (
                <div className="flex flex-wrap gap-4">
                  <label className="block text-sm font-medium text-stone-800">
                    Start
                    <input type="date" value={scheduleDates.startsAt} onChange={(e) => setScheduleDates({ ...scheduleDates, startsAt: e.target.value })} className={inputClass} />
                  </label>
                  <label className="block text-sm font-medium text-stone-800">
                    End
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
                  <label htmlFor={`color-${key}`} className="block text-sm font-medium text-stone-800">
                    {label}
                  </label>
                  <p className="text-xs text-stone-500">{hint}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      id={`color-${key}`}
                      type="color"
                      value={draft.colors[key]}
                      onChange={(e) => setTheme({ colors: { ...draft.colors, [key]: e.target.value.toUpperCase() } })}
                      className={`h-10 w-12 shrink-0 cursor-pointer rounded-md border border-stone-300 bg-white p-1 ${focusRing}`}
                    />
                    <span className="font-mono text-sm text-stone-700">{draft.colors[key]}</span>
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
                  <select id={`font-${key}`} value={draft.fonts[key]} onChange={(e) => setTheme({ fonts: { ...draft.fonts, [key]: e.target.value } })} className={inputClass}>
                    {!FONT_CHOICES.some(([, stack]) => stack === draft.fonts[key]) && <option value={draft.fonts[key]}>Current font</option>}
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
              <input id="announcement" maxLength={200} value={draft.announcementText ?? ""} onChange={(e) => setTheme({ announcementText: e.target.value })} className={inputClass} />
            </div>
          </Section>

          <Section title="Home page" hint="Which sections show on the home page, and in what order.">
            <ul className="space-y-3">
              {draft.layout.map((section, index) => (
                <li key={section.type} className="rounded-lg border border-stone-200 p-3">
                  <div className="flex items-center gap-3">
                    <label className="flex flex-1 items-center gap-2 text-sm font-medium text-stone-800">
                      <input
                        type="checkbox"
                        checked={section.show}
                        onChange={(e) => setTheme({ layout: draft.layout.map((s, i) => (i === index ? { ...s, show: e.target.checked } : s)) })}
                        className="accent-stone-900"
                      />
                      {SECTION_LABEL[section.type]}
                    </label>
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => setTheme({ layout: moveSection(draft.layout, index, -1) })}
                      aria-label={`Move ${SECTION_LABEL[section.type]} up`}
                      className={`rounded px-2 py-1 text-sm text-stone-700 hover:bg-stone-100 disabled:opacity-30 ${focusRing}`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={index === draft.layout.length - 1}
                      onClick={() => setTheme({ layout: moveSection(draft.layout, index, 1) })}
                      aria-label={`Move ${SECTION_LABEL[section.type]} down`}
                      className={`rounded px-2 py-1 text-sm text-stone-700 hover:bg-stone-100 disabled:opacity-30 ${focusRing}`}
                    >
                      ↓
                    </button>
                  </div>
                  {section.type === "hero" && (
                    <div className="mt-3 space-y-3">
                      <div>
                        <label htmlFor="hero-title" className="block text-sm font-medium text-stone-800">
                          Headline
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
                        <label htmlFor="hero-subtitle" className="block text-sm font-medium text-stone-800">
                          Subtext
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
                <label htmlFor={key} className="block text-sm font-medium text-stone-800">
                  {label}
                </label>
                <input id={key} value={store[key] ?? ""} onChange={(e) => setStoreField(key, e.target.value)} className={inputClass} />
              </div>
            ))}
          </Section>

          <Section title="Bank details" hint="Shown to customers who choose bank transfer, with their order number to put in the remarks.">
            {BANK_FIELDS.map(([key, label]) => (
              <div key={key}>
                <label htmlFor={key} className="block text-sm font-medium text-stone-800">
                  {label}
                </label>
                <input id={key} value={store[key] ?? ""} onChange={(e) => setStoreField(key, e.target.value)} className={inputClass} />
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
          <div style={themeStyle(draft.colors, draft.fonts)} className="mt-2 overflow-hidden rounded-xl border border-stone-200 bg-shop-bg text-shop-ink">
            {draft.announcementText && <p className="bg-shop-primary px-4 py-1.5 text-center text-xs text-white">{draft.announcementText}</p>}
            <div className="flex items-center justify-between border-b border-shop-line px-4 py-3">
              {draft.logoUrl ? <img src={imageSrc(draft.logoUrl)} alt={store.storeName} className="h-6 w-auto" /> : <span className="font-display text-lg">{store.storeName || "Store name"}</span>}
              <span className="text-xs text-shop-muted">Shop all · Cart (1)</span>
            </div>
            <div className="grid grid-cols-2 items-center gap-4 p-4">
              <div>
                <p className="font-display text-xl leading-tight">Everyday clothes, from T-shirts to kurta sets</p>
                <span className="mt-3 inline-block rounded-md bg-shop-primary px-3 py-1.5 text-xs text-white">Shop all</span>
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
              <p className="mt-1 text-xs text-shop-accent">Only 2 left</p>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
