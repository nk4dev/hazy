import { createContext, useContext, useEffect, useState } from "react";
import { IntlProvider } from "use-intl";
import enMessages from "../../messages/en.json";
import jaMessages from "../../messages/ja.json";
import { type AppLocale, routing } from "./routing";

const MESSAGES: Record<AppLocale, typeof enMessages> = {
  en: enMessages,
  ja: jaMessages,
};

const STORAGE_KEY = "hazy_locale";

function readInitialLocale(): AppLocale {
  if (typeof window === "undefined") return routing.defaultLocale;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "en" || stored === "ja") return stored;
  return navigator.language.startsWith("ja") ? "ja" : "en";
}

interface LocaleContextValue {
  locale: AppLocale;
  setLocale: (next: AppLocale) => void;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: routing.defaultLocale,
  setLocale: () => {},
});

export function useSetLocale() {
  return useContext(LocaleContext).setLocale;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(readInitialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.locale = locale;
  }, [locale]);

  function setLocale(next: AppLocale) {
    setLocaleState(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, next);
    }
  }

  return (
    <LocaleContext.Provider value={{ locale, setLocale }}>
      <IntlProvider locale={locale} messages={MESSAGES[locale]}>
        {children}
      </IntlProvider>
    </LocaleContext.Provider>
  );
}
