import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { TRANSLATIONS } from "./translations";

const I18nContext = createContext({
  lang: "en",
  setLang: () => {},
  t: (key) => key
});

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const saved = localStorage.getItem("mediavault.lang");
    return saved === "tr" ? "tr" : "en";
  });

  useEffect(() => {
    localStorage.setItem("mediavault.lang", lang);
    document.documentElement.lang = lang;
    window.mediaVault?.setLanguage?.(lang);
  }, [lang]);

  const setLang = useCallback((next) => {
    setLangState(next === "tr" ? "tr" : "en");
  }, []);

  const t = useCallback(
    (key, vars) => {
      const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
      let str = dict[key] ?? TRANSLATIONS.en[key] ?? key;
      if (vars && typeof vars === "object") {
        for (const [k, v] of Object.entries(vars)) {
          str = str.replaceAll(`{${k}}`, String(v ?? ""));
        }
      }
      return str;
    },
    [lang]
  );

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
