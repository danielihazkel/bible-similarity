// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '../context/Locale'
import { loadCatalog } from '../i18n'
import { setCanon } from '../lib/address'
import { NotFoundPage } from './NotFoundPage'

const BOOKS = [
  { book_id: 0, osis: 'Gen', name: 'Genesis', he_name: 'בראשית', section: 'Torah', n_chapters: 2, n_verses: 9 },
  { book_id: 1, osis: 'Ps', name: 'Psalms', he_name: 'תהילים', section: 'Writings', n_chapters: 1, n_verses: 6 },
]
const UNIT = { unit_id: 'c:1:1', unit_type: 'chapter', label_en: 'Psalms 1', label_he: 'תהילים א', book_id: 1 }

function open(path: string, locale: 'en' | 'he' = 'en') {
  const At = () => <output>{useLocation().pathname + useLocation().search}</output>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LocaleProvider initial={locale}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/psalms/1" element={<At />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  )
}

beforeEach(async () => {
  localStorage.clear()
  await loadCatalog('he')
  setCanon({ books: [{ slug: 'genesis', verses: [5, 4] }, { slug: 'psalms', verses: [6] }], pericopes: [], parashot: [] })
  vi.stubGlobal('fetch', async (input: string) => {
    const u = new URL(input, 'http://x')
    const body = u.pathname === '/api/books' ? BOOKS : { query: '', unit: u.searchParams.get('q') === 'ps 1' ? UNIT : null }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
})
afterEach(() => {
  cleanup()
  setCanon(undefined)
  vi.unstubAllGlobals()
})

describe('an address that is no page', () => {
  it('says how long the book is, and leads to its last chapter', async () => {
    open('/genesis/99')
    expect(await screen.findByText(/Genesis has 2 chapters/)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Page not found')
    expect(screen.getByRole('link', { name: 'Genesis 2' }).getAttribute('href')).toBe('/genesis/2')
    expect(screen.getByRole('combobox')).toBeTruthy() // the jump field
  })

  it('says how long the chapter is, by any name of the book', async () => {
    open('/בראשית/2/77', 'he')
    expect(await screen.findByText(/בבראשית ב יש 4 פסוקים/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'בראשית ב' }).getAttribute('href')).toBe('/genesis/2')
  })

  it('goes on to the passage a shorter name means', async () => {
    open('/ps/1?k=20')
    expect((await screen.findByText('/psalms/1?k=20')).tagName).toBe('OUTPUT')
  })

  it('makes no guess where there is none', async () => {
    open('/nowhere')
    expect(await screen.findByRole('combobox')).toBeTruthy()
    expect(screen.queryByText(/has/)).toBeNull()
  })
})
