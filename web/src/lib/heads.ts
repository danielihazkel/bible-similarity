// What the server needs to write a page's head before the viewer runs (DESIGN.md §11.1, D175):
// every page's name and description in both languages, from the same catalogs the viewer reads.
// The build writes it as `dist/pages.json` (vite.config.ts); `src/bsim/api/heads.py` reads it.
// Not part of the viewer's own bundle.

import { en, type Messages } from '../i18n/en'
import { he } from '../i18n/he'
import { ALL_PAGES, NAV_PAGES, navText } from './nav'
import '../i18n/pages/front'
import '../i18n/pages/head'

function textsOf(m: Messages) {
  const own = m.hd.pages as Partial<Record<string, string>>
  const pages: Record<string, [name: string, description: string]> = { '/': [m.site.name, m.fr.lede] }
  for (const p of NAV_PAGES) {
    const { label, hint } = navText(m, p.key)
    pages[p.to] = [label, hint ?? own[p.key] ?? '']
  }
  pages[ALL_PAGES] = [m.site.allPages, m.hd.pages.all]
  const { pages: _, ...words } = m.hd
  return { name: m.site.name, pages, cardTitle: m.fr.title, ...words }
}

export const headTexts = () => ({ he: textsOf(he), en: textsOf(en) })
