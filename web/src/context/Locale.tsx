import { type ReactNode, useEffect, useState } from 'react'
import { catalogOf, dirOf, EN, loadCatalog, type Locale, type Messages } from '../i18n'
import { LOCALE_KEY, loadLocale, LocaleContext } from './localeContext'

export function LocaleProvider({ children, initial }: { children: ReactNode; initial?: Locale }) {
  // the language shown and its messages change together. A chosen language whose catalog is still
  // loading (Hebrew, a chunk of its own) leaves the current one on screen until it arrives; at the
  // start main.tsx has loaded it before the first render. One that cannot be loaded is given up
  // for this visit, so the page's direction is that of the language shown.
  const [wanted, setWanted] = useState<Locale>(() => initial ?? loadLocale())
  const [shown, setShown] = useState<{ locale: Locale; m: Messages }>(() => {
    const c = catalogOf(wanted)
    return c ? { locale: wanted, m: c } : { locale: 'en', m: EN }
  })
  useEffect(() => {
    if (shown.locale === wanted) return
    let live = true
    loadCatalog(wanted).then(
      (c) => live && setShown({ locale: wanted, m: c }),
      () => live && setWanted(shown.locale),
    )
    return () => {
      live = false
    }
  }, [wanted, shown.locale])
  useEffect(() => {
    if (shown.locale !== wanted) return // index.html set them for the wanted language already
    document.documentElement.lang = shown.locale
    document.documentElement.dir = dirOf(shown.locale)
  }, [shown.locale, wanted])
  const setLocale = (l: Locale) => {
    try {
      localStorage.setItem(LOCALE_KEY, l)
    } catch {
      // ignore
    }
    setWanted(l)
    const c = catalogOf(l)
    if (c) setShown({ locale: l, m: c })
  }
  return <LocaleContext.Provider value={{ locale: shown.locale, m: shown.m, setLocale }}>{children}</LocaleContext.Provider>
}
