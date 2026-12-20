import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ne } from "./ne.ts";
import { focusRing } from "../lib/ui.ts";

// The English text in the code is the key; ne.ts gives its Nepali. A missing entry falls back to English
// (scripts/check-nepali.mjs, run by `npm run lint`, fails the build when one is missing).

export type Lang = "en" | "ne";
type Vars = Record<string, string | number>;
export type T = (text: string, vars?: Vars) => string;

const KEY = "kanung-lang";

const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all)) : text);


function readLang(): Lang {
  try {
    return localStorage.getItem(KEY) === "ne" ? "ne" : "en";
  } catch {
    return "en";
  }
}

// One current language for the whole page. `t` reads it, so `t` never changes identity: effects can list it
// as a dependency without re-running (and reloading a form) when the language switches. Screens still
// redraw on a switch because the context value below changes with `lang`.
let current: Lang = readLang();
const t: T = (text, vars) => fill(current === "ne" ? (ne[text] ?? text) : text, vars);

const LanguageContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void; t: T }>({ lang: current, setLang: () => undefined, t });

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(current);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((next: Lang) => {
    current = next;
    setLangState(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Private mode: the choice lasts until the page is closed.
    }
  }, []);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs with its provider
export const useT = () => useContext(LanguageContext);

/** "English | नेपाली": each name is written in its own language, so either reader can find it. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { lang, setLang } = useT();
  const option = (value: Lang, label: string, htmlLang: string) => (
    <button
      type="button"
      lang={htmlLang}
      aria-pressed={lang === value}
      onClick={() => setLang(value)}
      className={`rounded px-1 py-1 transition-colors ${lang === value ? "font-medium text-shop-ink" : "text-shop-muted hover:text-shop-ink"} ${focusRing}`}
    >
      {label}
    </button>
  );
  return (
    <div role="group" aria-label="Language / भाषा" className={`flex items-center gap-1 text-sm ${className}`}>
      {option("en", "English", "en")}
      <span aria-hidden className="text-shop-line">
        |
      </span>
      {option("ne", "नेपाली", "ne")}
    </div>
  );
}
