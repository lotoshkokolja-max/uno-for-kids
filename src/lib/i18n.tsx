import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { en } from "@/i18n/en";
import { uk, type Dict } from "@/i18n/uk";

export type Lang = "uk" | "en";

const KEY = "uno-lang";

const I18nContext = createContext<{ lang: Lang; t: Dict; setLang: (lang: Lang) => void }>({
  lang: "uk",
  t: uk,
  setLang: () => {},
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("uk");

  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    if (saved === "en" || saved === "uk") setLangState(saved);
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    localStorage.setItem(KEY, next);
  };

  const t = lang === "en" ? en : uk;

  useEffect(() => {
    document.documentElement.lang = lang === "uk" ? "uk" : "en";
    document.title = t.appName;
  }, [lang, t.appName]);

  const value = useMemo(() => ({ lang, t, setLang }), [lang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}

export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ""));
}
