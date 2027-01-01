import { createContext, useContext } from 'react'
import { DEFAULT_LOCALE, EN, isEnglishPath, LOCALES, type Locale, type Messages } from '../i18n'

// The interface language. A viewer's own choice lives in localStorage and wins; one who has made
// none reads a page in the language of its address (`/en/…` is English, D174), so a link opens in
// the language it was sent in. The address then follows the language (`components/LocaleRouter`).
// index.html does the same to set `dir` / `lang` before the first paint.
export const LOCALE_KEY = 'bsim.locale'

/** The language this viewer chose, or the address's. */
export function loadLocale(): Locale {
  try {
    const v = localStorage.getItem(LOCALE_KEY)
    if (LOCALES.some((l) => l.value === v)) return v as Locale
  } catch {
    // storage unavailable (private window, blocked site data)
  }
  return isEnglishPath(window.location.pathname) ? 'en' : DEFAULT_LOCALE
}

export const LocaleContext = createContext<{ locale: Locale; m: Messages; setLocale: (l: Locale) => void }>({
  locale: 'en',
  m: EN,
  setLocale: () => {},
})

export const useLocale = () => useContext(LocaleContext)
/** The interface messages of the current language. */
export const useT = () => useContext(LocaleContext).m
