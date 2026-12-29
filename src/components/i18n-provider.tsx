"use client";

import { createContext, useContext, useEffect, useMemo } from "react";
import { makeT, type Dict, type Locale, type T } from "@/lib/i18n/core";

const Ctx = createContext<{ locale: Locale; t: T }>({ locale: "en", t: makeT(null) });

export function I18nProvider({ locale, dict, children }: { locale: Locale; dict: Dict; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, t: makeT(locale === "en" ? null : dict) }), [locale, dict]);
  useEffect(() => {
    document.documentElement.lang = locale;
    try { localStorage.setItem("bt-locale", locale); } catch { /* ignore */ }
  }, [locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Translator for client components: `const t = useT();` */
export const useT = () => useContext(Ctx).t;
export const useLocale = () => useContext(Ctx).locale;
