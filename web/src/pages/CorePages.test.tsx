// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '../context/Locale'
import type { Locale } from '../i18n'
import type { Book, CompareResponse, SearchResponse, UnitSummary, Verse } from '../api/types'
import { BooksPage } from './BooksPage'
import { ComparePage } from './ComparePage'
import { SearchPage } from './SearchPage'

const BOOKS: Book[] = [
  { book_id: 0, name: 'Genesis', he_name: 'בראשית', osis: 'Gen', section: 'Torah', n_chapters: 50 },
  { book_id: 26, name: 'Psalms', he_name: 'תהלים', osis: 'Ps', section: 'Writings', n_chapters: 150 },
]
const verse = (id: number, tokens: string[]): Verse => ({
  verse_id: id,
  book_id: 26,
  chapter: 14,
  verse: id,
  ref: `Ps ${id}`,
  ref_he: 'הפניה',
  text_display: tokens.join(' '),
  display_tokens: tokens,
  ketiv_note: null,
})
const unit = (id: string, label: string, first: number, last: number): UnitSummary => ({
  unit_id: id,
  unit_type: 'chapter',
  label_en: label,
  label_he: label,
  book_id: 26,
  start_verse_id: first,
  end_verse_id: last,
  n_verses: last - first + 1,
  marker: null,
})
const SEARCH: SearchResponse = {
  book: null,
  query: 'נבל',
  normalized: 'נבל',
  tokens: ['נבל'],
  mode: 'fused',
  k: 10,
  hits: [
    {
      rank: 1,
      score: 0.03,
      lex_score: 5,
      lex_rank: 1,
      sem_score: 0.4,
      sem_rank: 2,
      phr_score: null,
      phr_rank: null,
      verse: verse(1, ['אָמַר', 'נָבָל']),
      label_en: 'Psalms 14:1',
      label_he: 'תהלים יד א',
      marks: [1],
      found: 1,
    },
  ],
  n_words: 1,
  not_found: [{ word: 'נבאל', near: [{ word: 'נבל', query: 'נבל', n_verses: 30 }] }],
}
const COMPARE: CompareResponse = {
  a: unit('c:26:14', 'Psalms 14', 1, 1),
  b: unit('c:26:53', 'Psalms 53', 2, 2),
  bma: 0.912,
  a_to_b: [{ src: 1, tgt: 2, cosine: 0.95, shared: [{ lemma: '5036', he_lemma: 'נבל' }] }],
  b_to_a: [{ src: 2, tgt: 1, cosine: 0.95, shared: [{ lemma: '5036', he_lemma: 'נבל' }] }],
  verses: { '1': verse(1, ['אָמַר', 'נָבָל']), '2': verse(2, ['אָמַר', 'נָבָל']) },
}

const DIFF = { a: 1, b: 2, a_marks: {}, b_marks: { '1': 'substitution' }, counts: { same: 1, substitution: 1 }, shared: 0.5, loose: false }
const ALIGN = {
  a: 1,
  b: 2,
  encoder: 'berel_sup',
  min_cos: 0.4,
  links: [
    { a_display: 1, b_display: 1, a_form: 'נבל', b_form: 'נבל', cos: 0.97, same_lemma: true },
    { a_display: 0, b_display: 0, a_form: 'אמר', b_form: 'דבר', cos: 0.61, same_lemma: false },
  ],
}

function Location() {
  const l = useLocation()
  return <output data-testid="loc">{l.pathname + l.search}</output>
}

function mockApi(encoderReady: boolean, encoderError: string | null = null, alignStatus = 200) {
  const calls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(url)
      const p = new URL(url, 'http://x').pathname
      if (p === '/api/align' && alignStatus !== 200) return new Response(JSON.stringify({ detail: 'loading' }), { status: alignStatus })
      const body =
        p === '/api/books'
          ? BOOKS
          : p === '/api/search'
            ? SEARCH
            : p === '/api/compare'
              ? COMPARE
              : p === '/api/meta'
                ? { build: {}, runtime: { encoder_ready: encoderReady, encoder_error: encoderError } }
                : p === '/api/resolve'
                  ? { query: '', unit: null }
                  : p.startsWith('/api/unit/')
                    ? { unit: COMPARE.a, verses: [], parents: [], prev_id: null, next_id: null }
                    : p === '/api/diff'
                      ? DIFF
                      : p === '/api/align'
                        ? ALIGN
                        : null
      return new Response(JSON.stringify(body ?? { detail: 'nope' }), { status: body ? 200 : 404 })
    }),
  )
  return calls
}

function renderAt(path: string, routes: ReactNode, locale: Locale = 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <LocaleProvider initial={locale}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>{routes}</Routes>
          <Location />
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('BooksPage', () => {
  it('groups the books by section and links each to its page', async () => {
    mockApi(true)
    renderAt('/browse', <Route path="/browse" element={<BooksPage />} />)
    expect(await screen.findByRole('heading', { name: /Torah/ })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Writings/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /^תהלים\s*Psalms/ }).getAttribute('href')).toBe('/browse/26')
  })
})

describe('Hebrew interface', () => {
  it('names the sections and books in Hebrew only', async () => {
    mockApi(true)
    renderAt('/browse', <Route path="/browse" element={<BooksPage />} />, 'he')
    expect(await screen.findByRole('heading', { name: 'תורה' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'עיון' })).toBeTruthy()
    expect(screen.queryByText('Genesis')).toBeNull()
    expect(screen.getByRole('link', { name: /תהלים.*150 פר׳/ })).toBeTruthy()
  })

  it('labels search hits and controls in Hebrew', async () => {
    mockApi(true)
    renderAt('/search?q=נבל&mode=lexical', <Route path="/search" element={<SearchPage />} />, 'he')
    const hit = await screen.findByRole('link', { name: 'תהלים יד א' })
    expect(hit.getAttribute('href')).toBe('/unit/v%3A1')
    expect(screen.getByRole('radiogroup', { name: 'סוג דמיון' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'מילולי' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('option', { name: 'תהלים' })).toBeTruthy()
  })
})

describe('SearchPage', () => {
  it('marks the words found, says how many, and offers words close to one not found', async () => {
    mockApi(true)
    const { container } = renderAt('/search?q=נבל&mode=lexical&k=20', <Route path="/search" element={<SearchPage />} />)
    expect(await screen.findByText('Psalms 14:1')).toBeTruthy()
    expect(container.querySelector('.hit-text .w-shared')!.textContent).toContain('נָבָל')
    expect(screen.getByText('word found')).toBeTruthy()
    expect(container.querySelector('.hit .score')).toBeNull() // no number that says nothing
    expect(screen.getByText(/No verse has the word “נבאל”/)).toBeTruthy()
    const near = new URL(container.querySelector<HTMLAnchorElement>('.near-words a')!.href)
    expect([near.searchParams.get('q'), near.searchParams.get('k')]).toEqual(['נבל', '20'])
  })

  it('shows what can be searched for where nothing is', async () => {
    mockApi(true)
    renderAt('/search', <Route path="/search" element={<SearchPage />} />)
    expect((await screen.findAllByRole('listitem')).length).toBe(3)
  })

  it('waits for the semantic encoder while it is still loading', async () => {
    const calls = mockApi(false)
    renderAt('/search?q=נבל', <Route path="/search" element={<SearchPage />} />)
    expect(await screen.findByText(/semantic encoder is still loading/)).toBeTruthy()
    expect(screen.getByText('Waiting for the semantic encoder…')).toBeTruthy()
    expect(calls.some((c) => c.startsWith('/api/meta'))).toBe(true)
    expect(calls.some((c) => c.startsWith('/api/search'))).toBe(false)
  })

  it('says when the semantic encoder failed and offers lexical search', async () => {
    const calls = mockApi(false, 'no model')
    renderAt('/search?q=נבל', <Route path="/search" element={<SearchPage />} />)
    expect(await screen.findByText(/failed to load on the server \(no model\)/)).toBeTruthy()
    expect(screen.queryByText(/still loading/)).toBeNull()
    expect(calls.some((c) => c.startsWith('/api/search'))).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Search lexically' }))
    expect(await screen.findByText('Psalms 14:1')).toBeTruthy()
  })

  it('does not check the encoder for lexical search', async () => {
    const calls = mockApi(false)
    renderAt('/search?q=נבל&mode=lexical', <Route path="/search" element={<SearchPage />} />)
    expect(await screen.findByText('Psalms 14:1')).toBeTruthy()
    expect(screen.queryByText(/semantic encoder is still loading/)).toBeNull()
    // /meta once, for what the server offers (useServer); never polled for the encoder
    await new Promise((r) => setTimeout(r, 50))
    expect(calls.filter((c) => c.startsWith('/api/meta')).length).toBeLessThanOrEqual(1)
  })

  it('stays quiet once the encoder is ready', async () => {
    mockApi(true)
    renderAt('/search?q=נבל', <Route path="/search" element={<SearchPage />} />)
    expect(await screen.findByText('Psalms 14:1')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText(/semantic encoder is still loading/)).toBeNull())
  })
})

describe('ComparePage', () => {
  it('asks for two units, then shows the BMA and the verse alignment', async () => {
    mockApi(true)
    const empty = renderAt('/compare', <Route path="/compare" element={<ComparePage />} />)
    expect(await screen.findByText(/Choose two units/)).toBeTruthy()
    empty.unmount()
    const page = renderAt('/compare?a=c:26:14&b=c:26:53', <Route path="/compare" element={<ComparePage />} />)
    expect(await page.findByText('0.912')).toBeTruthy()
    expect(page.container.querySelectorAll('.sim-4').length).toBeGreaterThan(0)
    fireEvent.click(page.getByTitle('Swap A and B'))
    await waitFor(() => expect(page.getByTestId('loc').textContent).toBe('/compare?a=c%3A26%3A53&b=c%3A26%3A14'))
  })

  it('marks the word changes of the hovered pair', async () => {
    Element.prototype.scrollIntoView = vi.fn() // not in jsdom
    const calls = mockApi(true)
    const page = renderAt('/compare?a=c:26:14&b=c:26:53&marks=changes', <Route path="/compare" element={<ComparePage />} />)
    await page.findByText('0.912')
    fireEvent.mouseEnter(page.container.querySelector('.align-row')!)
    await waitFor(() => expect(page.container.querySelectorAll('.align-row .w-diff-substitution')).toHaveLength(1))
    expect(calls.some((c) => c.startsWith('/api/diff?a=1&b=2'))).toBe(true)
    expect(calls.some((c) => c.startsWith('/api/explain'))).toBe(false)
    expect(page.getByText(/50% of the words keep their lemma/)).toBeTruthy()
    fireEvent.click(page.getByRole('button', { name: 'Shared words' }))
    await waitFor(() => expect(page.getByTestId('loc').textContent).toBe('/compare?a=c%3A26%3A14&b=c%3A26%3A53'))
  })

  it('links the words of the hovered pair in meaning', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    const calls = mockApi(true)
    const page = renderAt('/compare?a=c:26:14&b=c:26:53&marks=meaning', <Route path="/compare" element={<ComparePage />} />)
    await page.findByText('0.912')
    fireEvent.mouseEnter(page.container.querySelector('.align-row')!)
    const chips = await page.findAllByRole('button', { name: /↔/ })
    expect(chips.map((c) => c.className.includes('meaning'))).toEqual([false, true])
    expect(calls.some((c) => c.startsWith('/api/align?a=1&b=2'))).toBe(true)
    const row = page.container.querySelector('.align-row')!
    expect(row.querySelectorAll('.w-meaning')).toHaveLength(1)
    expect(row.querySelectorAll('.w-shared')).toHaveLength(1)
    fireEvent.mouseEnter(chips[1])
    expect(row.querySelectorAll('.w-focus')).toHaveLength(1)
    expect(chips[1].title).toBe('cosine 0.610, a link of meaning')
  })

  it('says when the encoder is not ready to link the words', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    mockApi(false, null, 503)
    const page = renderAt('/compare?a=c:26:14&b=c:26:53&marks=meaning', <Route path="/compare" element={<ComparePage />} />)
    await page.findByText('0.912')
    fireEvent.mouseEnter(page.container.querySelector('.align-row')!)
    expect(await page.findByText(/encoder is still loading/)).toBeTruthy()
  })
})
