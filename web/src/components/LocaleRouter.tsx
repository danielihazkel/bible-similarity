import { type ReactNode, startTransition, useCallback, useLayoutEffect, useState } from 'react'
import { Router, UNSAFE_createBrowserHistory as createBrowserHistory } from 'react-router'
import { useLocale } from '../context/localeContext'
import { isEnglishPath } from '../i18n'

/** The browser's router, with the interface language in the address (D174): an English page is at
 * `/en/…`, a Hebrew one has no prefix. The pages and their links never see the prefix (it is the
 * router's basename), and the address follows the language: the switch in the bar, or a link in
 * the other language opened by a viewer who has chosen, puts the same page's other address in the
 * same history entry. */
export function LocaleRouter({ children }: { children: ReactNode }) {
  const { locale } = useLocale()
  const [history] = useState(() => createBrowserHistory({ v5Compat: true }))
  const [state, setState] = useState({ action: history.action, location: history.location })
  const follow = useCallback((next: typeof state) => startTransition(() => setState(next)), [])
  useLayoutEffect(() => history.listen(follow), [history, follow])

  const { pathname, search, hash, state: kept } = state.location
  const english = isEnglishPath(pathname)
  useLayoutEffect(() => {
    if (english === (locale === 'en')) return
    const bare = english ? pathname.slice(3) || '/' : pathname
    history.replace({ pathname: locale === 'en' ? `/en${bare === '/' ? '' : bare}` : bare, search, hash }, kept)
  }, [english, locale, history, pathname, search, hash, kept])

  return (
    <Router basename={english ? '/en' : '/'} location={state.location} navigationType={state.action} navigator={history}>
      {children}
    </Router>
  )
}
