// Interface languages (DESIGN.md §11.1). Hebrew is the default (D172); its catalog
// (`he.ts` and `pages/he/`) is a chunk of its own, loaded before the first render unless the viewer
// chose English. English, the source catalog, ships with the viewer.
import { en, type Messages } from './en'

export type Locale = 'en' | 'he'
export type { Messages }

export const EN: Messages = en

const loaded: Partial<Record<Locale, Messages>> = { en }

/** The interface language of a viewer who has chosen none. */
export const DEFAULT_LOCALE: Locale = 'he'

/** A language's messages if they are loaded (English always is). */
export const catalogOf = (l: Locale): Messages | undefined => loaded[l]

/** Load a language's messages (once). */
export async function loadCatalog(l: Locale): Promise<Messages> {
  if (!loaded[l]) loaded[l] = (await import('./he')).he
  return loaded[l]
}

/** Each language in its own words: `short` is the start of `label`, for a narrow bar. */
export const LOCALES: { value: Locale; label: string; short: string; title: string }[] = [
  { value: 'en', label: 'English', short: 'EN', title: 'English interface' },
  { value: 'he', label: 'עברית', short: 'עב', title: 'ממשק בעברית' },
]

/** Whether an address is an English page's: under `/en` (D174). */
export const isEnglishPath = (pathname: string) => /^\/en(?:\/|$)/.test(pathname)

export const dirOf = (l: Locale) => (l === 'he' ? 'rtl' : 'ltr')
