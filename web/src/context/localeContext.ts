import { createContext, useContext } from 'react'
import { DEFAULT_LOCALE, EN, LOCALES, type Locale, type Messages } from '../i18n'

// The interface language: a per-viewer preference (not view state), so it lives in localStorage,
// not the URL. index.html reads the same key to set `dir` / `lang` before the first paint.
export const LOCALE_KEY = 'bsim.locale'

/** The language this viewer chose, or the default. */
export function loadLocale(): Locale {
  try {
    const v = localStorage.getItem(LOCALE_KEY)
    if (LOCALES.some((l) => l.value === v)) return v as Locale
  } catch {
    // storage unavailable (private window, blocked site data)
  }
  return DEFAULT_LOCALE
}

export const LocaleContext = createContext<{ locale: Locale; m: Messages; setLocale: (l: Locale) => void }>({
  locale: 'en',
  m: EN,
  setLocale: () => {},
})

export const useLocale = () => useContext(LocaleContext)
/** The interface messages of the current language. */
export const useT = () => useContext(LocaleContext).m
